import { useState, useCallback, useRef, useEffect } from "react";
import { runBatchPool as runPool } from "@/lib/batchPool";
import { supabase } from "@/integrations/supabase/client";
import { cropImageByBoundingBox, BoundingBox } from "@/lib/imageCrop";
import { checkDuplicateInCollection } from "@/lib/database";
import {
  QueuedMedia,
  AnalysisResult,
  PARALLEL_PROCESSING_LIMIT,
  COUNT_PARALLEL_LIMIT,
  DetectedVehicle,
} from "./types";

/** Cache of already-downscaled payloads to avoid re-encoding the same photo twice */
const downscaleCache = new Map<string, string>();
const cacheKey = (base64: string, maxDim: number, quality: number) =>
  `${maxDim}|${quality}|${base64.length}|${base64.slice(-96)}`;

/** Downscale a base64 image to reduce payload size before API call */
function downscaleBase64(base64: string, maxDim = 768, quality = 0.68): Promise<string> {
  const key = cacheKey(base64, maxDim, quality);
  const cached = downscaleCache.get(key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const finish = (value: string) => {
      if (downscaleCache.size > 40) downscaleCache.clear();
      downscaleCache.set(key, value);
      resolve(value);
    };
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim) { finish(base64); return; }
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) { finish(base64); return; }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);
      finish(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(base64);
    img.src = base64;
  });
}

/** Memoized duplicate lookups (same car appearing across several photos) */
const duplicateCache = new Map<string, { isDuplicate: boolean; existingItemImage?: string }>();


interface UseParallelProcessingProps {
  userId: string | undefined;
  onProgress: (current: number, total: number) => void;
  onMediaUpdate: (media: QueuedMedia) => void;
}

export function useParallelProcessing({
  userId,
  onProgress,
  onMediaUpdate,
}: UseParallelProcessingProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCounting, setIsCounting] = useState(false);
  const abortRef = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  useEffect(() => () => {
    abortRef.current = true;
    requestController.current?.abort();
    downscaleCache.clear();
  }, []);

  /** Quick count: detect number of vehicles per image (fast & cheap) */
  const quickCountQueue = useCallback(
    async (queue: QueuedMedia[]): Promise<QueuedMedia[]> => {
      setIsCounting(true);
      abortRef.current = false;
      requestController.current = new AbortController();

      const results: QueuedMedia[] = [...queue];
      let done = 0;

      // Mark everything as counting up-front so the grid animates immediately
      queue.forEach((media, idx) => {
        results[idx] = { ...media, status: "counting" };
        onMediaUpdate(results[idx]);
      });

      await runPool(
        queue,
        COUNT_PARALLEL_LIMIT,
        async (media, index) => {
          let counted: QueuedMedia;
          try {
            const optimized = media.isVideo
              ? media.base64
              : await downscaleBase64(media.base64, 640, 0.62);

            const { data, error } = await supabase.functions.invoke("analyze-collectible", {
              body: { imageBase64: optimized, countOnly: true },
              signal: requestController.current?.signal,
              timeout: 20000,
            });

            if (error) throw error;

            counted = {
              ...media,
              status: "counted",
              vehicleCount: data?.count || 0,
              detectedVehicles: Array.isArray(data?.vehicles) ? data.vehicles : [],
            };
          } catch (err) {
            console.error("[QuickCount] Error:", err);
            counted = {
              ...media,
              status: "counted",
              vehicleCount: 0,
              detectedVehicles: [],
            };
          }

          results[index] = counted;
          onMediaUpdate(counted);
          done++;
          onProgress(done, queue.length);
          return counted;
        },
        () => abortRef.current
      );

      setIsCounting(false);
      return results;
    },
    [onProgress, onMediaUpdate]
  );

  const analyzeMedia = useCallback(
    async (
      mediaBase64: string,
      isVideo: boolean,
      confirmedVehicleCount?: number,
      detectedVehicles?: DetectedVehicle[],
    ): Promise<AnalysisResult[]> => {
      const normalizedHints = Array.isArray(detectedVehicles)
        ? detectedVehicles
            .filter(
              (vehicle) =>
                vehicle?.boundingBox &&
                vehicle.boundingBox.width > 0 &&
                vehicle.boundingBox.height > 0
            )
            .slice(0, 10)
        : [];

      const normalizeItemsFromResponse = (raw: any): AnalysisResult[] => {
        const rawItems: any[] = Array.isArray(raw?.items) ? raw.items : [];

        return rawItems
          .filter((item: any) => item != null && typeof item === "object")
          .map((item: any) => {
            const realCar = item.realCar || item.real_car || item.car || {};
            const collectible = item.collectible || {};
            const rawMV = item.marketValue || item.market_value || {};
            const marketValue = rawMV.min != null && rawMV.max != null
              ? {
                  min: Number(rawMV.min),
                  max: Number(rawMV.max),
                  currency: rawMV.currency || "BRL",
                  source: rawMV.source || "",
                  confidence: rawMV.confidence || "low",
                }
              : undefined;

            return {
              ...item,
              realCar: {
                brand: realCar.brand || item.brand || "Desconhecido",
                model: realCar.model || item.model || "Desconhecido",
                year: realCar.year || item.year || "",
                historicalFact: realCar.historicalFact || realCar.historical_fact || "",
              },
              collectible: {
                manufacturer: collectible.manufacturer || "",
                scale: collectible.scale || "",
                estimatedYear: collectible.estimatedYear || collectible.estimated_year || collectible.year || "",
                origin: collectible.origin || "",
                series: collectible.series || "",
                condition: collectible.condition || "",
                color: collectible.color || item.color || "",
                notes: collectible.notes || "",
              },
              marketValue,
            } as AnalysisResult;
          });
      };

      const invokeRemoteAnalysis = async (
        sourceBase64: string,
        options?: {
          confirmedCount?: number;
          hints?: DetectedVehicle[];
          maxDim?: number;
          quality?: number;
        }
      ): Promise<AnalysisResult[]> => {
        if (abortRef.current) throw new Error("Análise cancelada");
        const optimizedBase64 = isVideo
          ? sourceBase64
          : await downscaleBase64(
              sourceBase64,
              options?.maxDim ?? 640,
              options?.quality ?? 0.70
            );

        const { data, error } = await supabase.functions.invoke("analyze-collectible", {
          signal: requestController.current?.signal,
          timeout: 60000,
          body: {
            imageBase64: optimizedBase64,
            skipML: true,
            skipFallback: true,
            vehicleCount: options?.confirmedCount,
            skipVehicleDetectionValidation: Boolean(options?.confirmedCount && options.confirmedCount > 0),
            detectedVehicles: options?.hints,
          },
        });

        if (error) throw error;

        const raw = data as any;
        const responseType = raw?.detectedType || "collectible";

        console.log("[BatchProcessing] Response:", {
          identified: raw?.identified,
          count: raw?.count,
          itemsLength: Array.isArray(raw?.items) ? raw.items.length : 0,
          responseType,
          hintsLength: options?.hints?.length || 0,
        });

        if (responseType === "real_car") {
          // In batch upload the user has already confirmed these are collection
          // items. Do not silently discard a usable identification if the model
          // mislabeled the scale of the photographed vehicle.
          if (options?.confirmedCount && raw?.car) {
            const car = raw.car;
            return [{
              realCar: {
                brand: car.brand || "Desconhecido",
                model: car.model || "Desconhecido",
                year: car.year || "",
                historicalFact: "",
              },
              collectible: {
                manufacturer: "",
                scale: "",
                estimatedYear: "",
                origin: "",
                series: "",
                condition: "Bom",
                color: car.color || "",
                notes: "",
              },
            }];
          }
          console.log("[BatchProcessing] Real car detected, skipping");
          return [];
        }

        const items = normalizeItemsFromResponse(raw);
        const identified = Boolean(raw?.identified) || items.length > 0;

        if (!identified && items.length === 0) {
          console.log("[BatchProcessing] Not identified and no items");
          return [];
        }

        return items;
      };

      let items = await invokeRemoteAnalysis(mediaBase64, confirmedVehicleCount && confirmedVehicleCount > 0
        ? {
            confirmedCount: confirmedVehicleCount,
            hints: normalizedHints,
            maxDim: 1280,
            quality: 0.82,
          }
        : undefined);

      if (
        items.length === 0 &&
        !isVideo &&
        confirmedVehicleCount &&
        confirmedVehicleCount > 0
      ) {
        console.log("[BatchProcessing] Full-image analysis failed, starting visual recovery");

        // Count responses may contain a correct total but omit bounding boxes.
        // In that case retry the original photo at higher fidelity instead of
        // silently skipping the only recovery path.
        if (normalizedHints.length === 0) {
          items = await invokeRemoteAnalysis(mediaBase64, {
            confirmedCount: confirmedVehicleCount,
            maxDim: 1600,
            quality: 0.90,
          });
        }

        const cropCandidates = normalizedHints.slice(0, confirmedVehicleCount);
        if (items.length === 0 && cropCandidates.length > 0) {
          const croppedSettled = await runPool(
            cropCandidates, 1, async (vehicle, index) => {
            try {
            const box = vehicle.boundingBox;
            const paddingX = Math.max(4, box.width * 0.18);
            const paddingY = Math.max(4, box.height * 0.25);
            const paddedBox: BoundingBox = {
              x: Math.max(0, box.x - paddingX),
              y: Math.max(0, box.y - paddingY),
              width: Math.min(100 - Math.max(0, box.x - paddingX), box.width + paddingX * 2),
              height: Math.min(100 - Math.max(0, box.y - paddingY), box.height + paddingY * 2),
            };
            const croppedBase64 = await cropImageByBoundingBox(
              mediaBase64,
              paddedBox
            );
            const [item] = await invokeRemoteAnalysis(croppedBase64, {
              confirmedCount: 1,
              maxDim: 1024,
              quality: 0.85,
            });

            if (!item) return null;

            return {
              ...item,
              boundingBox: item.boundingBox || vehicle.boundingBox,
              photoIndex: index,
            } as AnalysisResult;
            } catch { return null; }
            }, () => abortRef.current
          );

          const recoveredItems = croppedSettled.filter((result): result is AnalysisResult => Boolean(result));

          if (recoveredItems.length > 0) {
            console.log("[BatchProcessing] Recovery via crops succeeded:", recoveredItems.length);
            items = recoveredItems;
          }
        }
      }

      // Decode a bounded working copy once; keep the full original for editing/saving.
      const cropSource = isVideo ? mediaBase64 : await downscaleBase64(mediaBase64, 1600, 0.9);
      const itemsWithCrops = await runPool(
        items, 1, async (item) => {
          if (!isVideo && item.boundingBox && mediaBase64) {
            try {
              const box = item.boundingBox as BoundingBox;
              // Generous padding so the whole car fits inside the card image
              const padX = Math.max(3, box.width * 0.2);
              const padY = Math.max(3, box.height * 0.28);
              const paddedBox: BoundingBox = {
                x: Math.max(0, box.x - padX),
                y: Math.max(0, box.y - padY),
                width: Math.min(100 - Math.max(0, box.x - padX), box.width + padX * 2),
                height: Math.min(100 - Math.max(0, box.y - padY), box.height + padY * 2),
              };
              const croppedImage = await cropImageByBoundingBox(cropSource, paddedBox);
              return { ...item, croppedImage: croppedImage || mediaBase64 };
            } catch (error) {
              console.error("[BatchProcessing] Failed to crop image:", error);
              return { ...item, croppedImage: mediaBase64 };
            }
          }
          return { ...item, croppedImage: isVideo ? undefined : mediaBase64 };
        }
      );


      console.log("[BatchProcessing] After crop stage:", itemsWithCrops.length, "of", items.length);

      const itemsWithDuplicateCheck = await runPool(
        itemsWithCrops, 1, async (item) => {
          if (userId) {
            const key = `${userId}|${item.realCar.brand}|${item.realCar.model}|${item.collectible?.color || ""}`.toLowerCase();
            try {
              let duplicate = duplicateCache.get(key);
              if (!duplicate) {
                duplicate = await checkDuplicateInCollection(
                  userId,
                  item.realCar.brand,
                  item.realCar.model,
                  item.collectible?.color
                );
                if (duplicateCache.size > 200) duplicateCache.clear();
                duplicateCache.set(key, duplicate);
              }
              return {
                ...item,
                isDuplicate: duplicate.isDuplicate,
                existingItemImage: duplicate.existingItemImage,
              };
            } catch (error) {
              console.error("Failed to check duplicate:", error);
              return item;
            }
          }
          return item;
        }
      );

      return itemsWithDuplicateCheck;
    },
    [userId]
  );

  const processMediaItem = useCallback(
    async (media: QueuedMedia): Promise<QueuedMedia> => {
      try {
        const results = await analyzeMedia(
          media.base64,
          media.isVideo,
          media.vehicleCount,
          media.detectedVehicles
        );
        console.log("[BatchProcessing] Final items for media", media.id, results.length);
        if (results.length === 0) {
          return {
            ...media,
            status: "error",
            errorKind: "empty",
            error: "Nenhum veículo reconhecido nesta foto",
          };
        }
        return {
          ...media,
          status: "success",
          errorKind: undefined,
          error: undefined,
          results,
        };
      } catch (error) {
        console.error("[BatchProcessing] Analysis error for media:", media.id, error);
        return {
          ...media,
          status: "error",
          errorKind: "technical",
          error: error instanceof Error ? error.message : "Falha na análise",
        };
      }
    },
    [analyzeMedia]
  );

  const processQueue = useCallback(
    async (queue: QueuedMedia[]): Promise<QueuedMedia[]> => {
      setIsProcessing(true);
      abortRef.current = false;
      requestController.current = new AbortController();

      const results: QueuedMedia[] = [...queue];
      let processedCount = 0;

      // Mark all as analyzing immediately for instant feedback
      queue.forEach((media, idx) => {
        results[idx] = { ...media, status: "analyzing" };
        onMediaUpdate(results[idx]);
      });

      // Continuous pool: a new photo starts the moment a slot frees up
      await runPool(
        queue,
        PARALLEL_PROCESSING_LIMIT,
        async (media, index) => {
          let processed: QueuedMedia;
          try {
            processed = await processMediaItem(media);
          } catch (reason) {
            processed = {
              ...results[index],
              status: "error",
              error: String(reason ?? "Falha inesperada"),
            };
          }

          results[index] = processed;
          onMediaUpdate(processed);
          processedCount++;
          onProgress(processedCount, queue.length);
          return processed;
        },
        () => abortRef.current
      );


      setIsProcessing(false);
      return results;
    },
    [processMediaItem, onProgress, onMediaUpdate]
  );

  const cancelProcessing = useCallback(() => {
    abortRef.current = true;
    requestController.current?.abort();
  }, []);

  return {
    isProcessing,
    isCounting,
    processQueue,
    quickCountQueue,
    cancelProcessing,
  };
}
