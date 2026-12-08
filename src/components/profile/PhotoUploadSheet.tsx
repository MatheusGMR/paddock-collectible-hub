import { useState, useRef, useCallback, useEffect } from "react";
import { Upload, Camera, X, ImagePlus, Video, AlertCircle, RefreshCw } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { addToCollection, saveUserPrices } from "@/lib/database";
import { storeCollectionPhotos } from "@/lib/collectionPhoto";
import { runBatchPool } from "@/lib/batchPool";
import { imageUploadAccept, readUploadDataUrl } from "@/lib/heicUpload";
import { useBackgroundCollectionSave } from "@/hooks/useBackgroundCollectionSave";
import { usePostPrompt } from "@/hooks/usePostPrompt";
import { publishCollectionItem } from "@/lib/postOutbox";
import { LoadingFacts } from "@/components/scanner/LoadingFacts";
import { useNavigate } from "react-router-dom";
import {
  BatchCarouselView,
  BatchConfirmGrid,
  MediaQueueGrid,
  useParallelProcessing,
  useBatchPersistence,
  QueuedMedia,
  ConsolidatedResult,
  MAX_PHOTOS_PER_BATCH,
  MAX_VIDEO_SIZE_MB,
} from "./batch-upload";

interface PhotoUploadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCollectionUpdated?: () => void;
}

type Phase = "selecting" | "preparing" | "counting" | "confirming" | "processing" | "retry-failed" | "reprocessing" | "reviewing";

export const PhotoUploadSheet = ({
  open,
  onOpenChange,
  onCollectionUpdated,
}: PhotoUploadSheetProps) => {
  const [phase, setPhase] = useState<Phase>("selecting");
  const [mediaQueue, setMediaQueue] = useState<QueuedMedia[]>([]);
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);
  const [consolidatedResults, setConsolidatedResults] = useState<ConsolidatedResult[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [addedIndices, setAddedIndices] = useState<Set<number>>(new Set());
  const [skippedIndices, setSkippedIndices] = useState<Set<number>>(new Set());
  const [failedMediaIndices, setFailedMediaIndices] = useState<number[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const retryInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [retryTargetIndex, setRetryTargetIndex] = useState<number | null>(null);
  const [replaceTargetIndex, setReplaceTargetIndex] = useState<number | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const { hasPendingResults, pendingResults, saveResults, clearResults } = useBatchPersistence();
  const { askToPost, postPrompt } = usePostPrompt();
  const saveInBackground = useBackgroundCollectionSave({
    results: consolidatedResults,
    userId: user?.id,
    onAccept: (index) => setAddedIndices(previous => new Set(previous).add(index)),
    onRestore: (index) => setAddedIndices(previous => {
      const next = new Set(previous);
      next.delete(index);
      return next;
    }),
    onSaved: onCollectionUpdated,
  });

  const handleMediaUpdate = useCallback((updatedMedia: QueuedMedia) => {
    setMediaQueue((prev) =>
      prev.map((m) => (m.id === updatedMedia.id ? updatedMedia : m))
    );
  }, []);

  const handleProgress = useCallback((current: number, total: number) => {
    setProgress({ current, total });
  }, []);

  const { isProcessing, isCounting, processQueue, quickCountQueue, cancelProcessing } = useParallelProcessing({
    userId: user?.id,
    onProgress: handleProgress,
    onMediaUpdate: handleMediaUpdate,
  });

  // Check for pending results on open
  useEffect(() => {
    if (open && hasPendingResults && phase === "selecting") {
      setConsolidatedResults(pendingResults);
      setPhase("reviewing");
    }
  }, [open, hasPendingResults, pendingResults, phase]);

  // Marca a revisão como ativa para reabrir automaticamente se a tela recarregar.
  useEffect(() => {
    try {
      if (open && phase === "reviewing") localStorage.setItem("paddock_batch_review_active", "1");
    } catch { /* ignore */ }
  }, [open, phase]);

  // Salva o progresso a cada carrinho adicionado/descartado, para não recomeçar o fluxo.
  useEffect(() => {
    if (phase !== "reviewing" || consolidatedResults.length === 0) return;
    if (addedIndices.size === 0 && skippedIndices.size === 0) return;
    const remaining = consolidatedResults
      .filter((_, i) => !addedIndices.has(i) && !skippedIndices.has(i))
      .map((r) => {
        const media = mediaQueue.find((m) => m.id === r.mediaId && !m.isVideo);
        return { ...r, originalImage: r.originalImage || media?.base64 };
      });
    if (remaining.length === 0) {
      clearResults();
      try { localStorage.removeItem("paddock_batch_review_active"); } catch { /* ignore */ }
    } else {
      saveResults(remaining);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addedIndices, skippedIndices]);

  const fileToBase64 = readUploadDataUrl;

  const consolidateResults = (processedQueue: QueuedMedia[]) => {
    const consolidated: ConsolidatedResult[] = [];
    const failed: number[] = [];

    processedQueue.forEach((media, mediaIndex) => {
      const originalIndex = mediaQueue.findIndex((queued) => queued.id === media.id);
      const stableMediaIndex = originalIndex >= 0 ? originalIndex : mediaIndex;
      if (media.results && media.results.length > 0) {
        media.results.forEach((result) => {
          consolidated.push({
            ...result,
            mediaId: media.id,
            mediaIndex: stableMediaIndex,
            originalImage: media.isVideo ? undefined : media.base64,
            isSelected: !result.isDuplicate,
          });
        });
      } else if (!media.skipped) {
        failed.push(stableMediaIndex);
      }
    });

    return { consolidated, failed };
  };

  /** Step 1: Select files → quick count */
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const filesToProcess = Array.from(files).slice(0, MAX_PHOTOS_PER_BATCH);
    
    if (files.length > MAX_PHOTOS_PER_BATCH) {
      toast({
        title: `Limite de ${MAX_PHOTOS_PER_BATCH} fotos`,
        description: `Apenas as primeiras ${MAX_PHOTOS_PER_BATCH} serão processadas`,
        variant: "default",
      });
    }

    const accepted: { file: File; isVideo: boolean; index: number }[] = [];

    filesToProcess.forEach((file, i) => {
      const isVideo = file.type.startsWith("video/");

      if (isVideo && file.size > MAX_VIDEO_SIZE_MB * 1024 * 1024) {
        toast({
          title: t.scanner.videoTooLarge || "Vídeo muito grande",
          description: `${t.scanner.maxVideoSize || "Máximo"} ${MAX_VIDEO_SIZE_MB}MB`,
          variant: "destructive",
        });
        return;
      }

      accepted.push({ file, isVideo, index: i });
    });

    if (accepted.length === 0) return;
    setPhase("preparing");
    setProgress({ current: 0, total: accepted.length });
    // Reading ten full-resolution originals simultaneously spikes Safari memory.
    const batchId = Date.now();
    let newMedia: QueuedMedia[];
    try {
      newMedia = await runBatchPool(accepted, 1, async ({ file, isVideo, index }) => {
        const base64 = await fileToBase64(file);
        setProgress({ current: index + 1, total: accepted.length });
        return { id: `${batchId}-${index}`, base64, isVideo, status: "pending" as const };
      });
    } catch {
      setPhase("selecting");
      toast({ title: t.common.error, description: "Não foi possível carregar as fotos. Tente novamente.", variant: "destructive" });
      return;
    }


    if (newMedia.length === 0) return;

    if (fileInputRef.current) fileInputRef.current.value = "";

    // For single image, skip counting and go straight to full analysis
    if (newMedia.length === 1) {
      setMediaQueue(newMedia);
      setPhase("processing");
      setProgress({ current: 0, total: 1 });
      await runFullAnalysis(newMedia);
      return;
    }

    // Multiple images: run quick count first
    setMediaQueue(newMedia);
    setPhase("counting");
    setProgress({ current: 0, total: newMedia.length });

    try {
      const countedQueue = await quickCountQueue(newMedia);
      setMediaQueue(countedQueue);
      setPhase("confirming");
    } catch (error) {
      console.error("[BatchUpload] Quick count failed:", error);
      toast({
        title: t.common.error,
        description: "Falha na detecção. Tente novamente.",
        variant: "destructive",
      });
      setPhase("selecting");
    }
  };

  /** Step 2: After user confirms counts, run full analysis */
  const handleConfirmAndAnalyze = async () => {
    // Photos the user deliberately set to zero are skipped silently; photos the
    // automatic count missed still go through analysis instead of being dropped.
    const skippedIds = new Set(
      mediaQueue
        .filter((m) => m.manuallyAdjusted && (m.vehicleCount || 0) === 0)
        .map((m) => m.id)
    );

    if (skippedIds.size > 0) {
      setMediaQueue((prev) =>
        prev.map((m) => (skippedIds.has(m.id) ? { ...m, skipped: true } : m))
      );
    }

    const validMedia = mediaQueue.filter((m) => !skippedIds.has(m.id));

    if (validMedia.length === 0) {
      toast({
        title: "Nenhum veículo",
        description: "Nenhuma foto com veículos detectados",
        variant: "destructive",
      });
      return;
    }

    setPhase("processing");
    setProgress({ current: 0, total: validMedia.length });
    await runFullAnalysis(validMedia.map((m) => ({ ...m, skipped: false })));
  };

  /** Run full analysis on a set of media items */
  const runFullAnalysis = async (media: QueuedMedia[]) => {
    let processedQueue: QueuedMedia[] = media;
    try {
      processedQueue = await processQueue(media);
      const mergedQueue = (() => {
        // `mediaQueue` may still hold the pre-update value when analysis starts
        // in the same tick as setMediaQueue (single-photo path), so fall back to
        // the media passed in and append any item that isn't in the queue yet.
        const updated = mediaQueue.length > 0 ? [...mediaQueue] : [...media];
        const processedIds = new Set<string>();
        processedQueue.forEach((processed) => {
          processedIds.add(processed.id);
          const idx = updated.findIndex((m) => m.id === processed.id);
          if (idx !== -1) updated[idx] = processed;
          else updated.push(processed);
        });
        // Anything left out of this run was intentionally skipped by the user
        return updated.map((m) =>
          processedIds.has(m.id) ? m : { ...m, skipped: true }
        );
      })();

      const first = consolidateResults(mergedQueue);
      const finalQueue = mergedQueue;
      const consolidated = first.consolidated;
      const failed = first.failed;
      // Visual recovery already ran per photo. Never restart the whole failed
      // subset silently; offer explicit retries alongside successful results.

      setMediaQueue(finalQueue);
      setConsolidatedResults(consolidated);
      setFailedMediaIndices(failed);

      if (failed.length > 0) {
        setPhase("retry-failed");
      } else if (consolidated.length > 0) {
        setPhase("reviewing");
      } else {
        // All failed with no results - show retry screen instead of resetting
        setPhase("retry-failed");
      }

      // Persistência é best-effort: nunca pode derrubar a revisão
      if (consolidated.length > 0) {
        try {
          saveResults(consolidated);
        } catch (e) {
          console.warn("[BatchUpload] Failed to persist results:", e);
        }
      }
    } catch (error) {
      console.error("[BatchUpload] Processing failed:", error);
      // Never reset to selecting - keep whatever was already identified
      const { consolidated, failed } = consolidateResults(processedQueue);
      setConsolidatedResults(consolidated);

      if (consolidated.length > 0 && failed.length === 0) {
        setPhase("reviewing");
        return;
      }

      setFailedMediaIndices(failed.length > 0 ? failed : media.map((_, i) => i));
      setPhase("retry-failed");
      toast({
        title: t.common.error,
        description: "Falha no processamento. Você pode substituir as imagens e tentar novamente.",
        variant: "destructive",
      });
    }
  };


  /** Update vehicle count for a specific image (user adjustment) */
  const handleUpdateCount = (index: number, newCount: number) => {
    setMediaQueue((prev) =>
      prev.map((m, i) => (
        i === index
          ? {
              ...m,
              vehicleCount: Math.max(0, newCount),
              manuallyAdjusted: true,
            }
          : m
      ))
    );
  };

  /** Replace an image during the confirming phase */
  const handleReplaceInConfirm = (index: number) => {
    setReplaceTargetIndex(index);
    replaceInputRef.current?.click();
  };

  const handleReplaceFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || replaceTargetIndex === null) return;

    const file = files[0];
    let base64: string;
    try { base64 = await fileToBase64(file); }
    catch (err) {
      toast({ title: t.common.error, description: err instanceof Error ? err.message : "Não foi possível abrir a foto.", variant: "destructive" });
      e.target.value = "";
      return;
    }

    // Replace the image and re-count
    const updatedQueue = [...mediaQueue];
    updatedQueue[replaceTargetIndex] = {
      ...updatedQueue[replaceTargetIndex],
      base64,
      isVideo: file.type.startsWith("video/"),
      status: "pending",
      vehicleCount: undefined,
      detectedVehicles: undefined,
      manuallyAdjusted: false,
    };
    setMediaQueue(updatedQueue);

    if (replaceInputRef.current) replaceInputRef.current.value = "";

    // Re-count only this image
    setPhase("counting");
    setProgress({ current: 0, total: 1 });
    try {
      const recounted = await quickCountQueue([updatedQueue[replaceTargetIndex]]);
      const finalQueue = [...updatedQueue];
      finalQueue[replaceTargetIndex] = recounted[0];
      setMediaQueue(finalQueue);
      setPhase("confirming");
    } catch {
      setPhase("confirming");
    }
    setReplaceTargetIndex(null);
  };

  // ── Retry failed handlers (same as before) ──
  const handleRetryReplace = (failedIndex: number) => {
    setRetryTargetIndex(failedIndex);
    retryInputRef.current?.click();
  };

  const handleRetryFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || retryTargetIndex === null) return;
    const file = files[0];
    let base64: string;
    try { base64 = await fileToBase64(file); }
    catch (err) {
      toast({ title: t.common.error, description: err instanceof Error ? err.message : "Não foi possível abrir a foto.", variant: "destructive" });
      e.target.value = "";
      return;
    }
    const updatedQueue = [...mediaQueue];
    const replacement: QueuedMedia = {
      ...updatedQueue[retryTargetIndex],
      base64,
      isVideo: file.type.startsWith("video/"),
      status: "pending",
      results: undefined,
      error: undefined,
      vehicleCount: undefined,
      detectedVehicles: undefined,
      manuallyAdjusted: false,
    };
    updatedQueue[retryTargetIndex] = replacement;
    setMediaQueue(updatedQueue);
    setFailedMediaIndices((prev) => prev.filter((i) => i !== retryTargetIndex));
    if (retryInputRef.current) retryInputRef.current.value = "";

    // A replacement is a different photo: detect its vehicles again instead of
    // reusing stale boxes/counts from the failed image.
    try {
      const [recounted] = await quickCountQueue([replacement]);
      if (recounted) {
        setMediaQueue((prev) => prev.map((item) => item.id === replacement.id
          ? { ...recounted, status: "pending" }
          : item));
      }
    } catch (error) {
      console.error("[BatchUpload] Replacement count failed:", error);
    }
    setRetryTargetIndex(null);
  };

  const handleRetrySkip = (failedIndex: number) => {
    setFailedMediaIndices((prev) => prev.filter((i) => i !== failedIndex));
  };

  const handleRetryProcess = async () => {
    const itemsToReprocess = mediaQueue.filter((m) => m.status === "pending");
    if (itemsToReprocess.length === 0) {
      if (consolidatedResults.length > 0) saveResults(consolidatedResults);
      setPhase("reviewing");
      return;
    }
    setPhase("reprocessing");
    setProgress({ current: 0, total: itemsToReprocess.length });
    try {
      const reprocessedQueue = await processQueue(itemsToReprocess);
      const updatedQueue = [...mediaQueue];
      reprocessedQueue.forEach((reprocessed) => {
        const idx = updatedQueue.findIndex((m) => m.id === reprocessed.id);
        if (idx !== -1) updatedQueue[idx] = reprocessed;
      });
      setMediaQueue(updatedQueue);
      const { consolidated } = consolidateResults(updatedQueue);
      setConsolidatedResults(consolidated);
      setFailedMediaIndices([]);
      if (consolidated.length > 0) saveResults(consolidated);
      setPhase("reviewing");
    } catch (error) {
      console.error("[BatchUpload] Reprocessing failed:", error);
      toast({ title: t.common.error, description: "Falha no reprocessamento.", variant: "destructive" });
      setPhase("retry-failed");
    }
  };

  const handleSkipAllFailed = () => {
    setFailedMediaIndices([]);
    if (consolidatedResults.length > 0) saveResults(consolidatedResults);
    setPhase("reviewing");
  };

  /** Reanalyze the same failed images (no replacement needed) */
  const handleRetrySameImages = async () => {
    const targets = failedMediaIndices
      .map((idx) => mediaQueue[idx])
      .filter(Boolean)
      .map((m) => ({ ...m, status: "pending" as const, results: undefined, error: undefined, errorKind: undefined }));

    if (targets.length === 0) return;

    setPhase("reprocessing");
    setProgress({ current: 0, total: targets.length });
    try {
      // Recount to refresh missing or inaccurate boxes. Preserve the count the
      // user confirmed when the fresh automatic count cannot find anything.
      const recounted = await quickCountQueue(targets);
      const refreshedTargets = recounted.map((item, index) => ({
        ...item,
        status: "pending" as const,
        vehicleCount: (item.vehicleCount || 0) > 0
          ? item.vehicleCount
          : targets[index].vehicleCount,
        manuallyAdjusted: targets[index].manuallyAdjusted,
      }));
      const reprocessed = await processQueue(refreshedTargets);
      const updatedQueue = [...mediaQueue];
      reprocessed.forEach((item) => {
        const idx = updatedQueue.findIndex((m) => m.id === item.id);
        if (idx !== -1) updatedQueue[idx] = item;
      });
      setMediaQueue(updatedQueue);
      const { consolidated, failed } = consolidateResults(updatedQueue);
      setConsolidatedResults(consolidated);
      setFailedMediaIndices(failed);
      if (failed.length > 0) {
        setPhase("retry-failed");
      } else if (consolidated.length > 0) {
        saveResults(consolidated);
        setPhase("reviewing");
      } else {
        setPhase("retry-failed");
      }
    } catch (error) {
      console.error("[BatchUpload] Retry same images failed:", error);
      setPhase("retry-failed");
    }
  };

  // ── Collection add handlers ──
  const handleAddToCollectionSingle = async (index: number): Promise<string | void> => {
    if (!user) {
      toast({ title: t.common.error, description: "Faça login para adicionar à coleção", variant: "destructive" });
      return;
    }
    const result = consolidatedResults[index];
    if (!result) return;
    const mediaItem = mediaQueue.find(m => m.id === result.mediaId);
    const original = (mediaItem?.isVideo ? undefined : mediaItem?.base64) || result.originalImage;
    const imageToSave = result.croppedImage || original;
    const userId = user.id;
    const itemTitle = `${result.realCar.brand} ${result.realCar.model}`.trim();
    // Ask now, while the car is saved in the background; publish once it exists.
    const postDecision = askToPost(imageToSave, itemTitle);
    return saveInBackground(result, async () => {
      const photos = await storeCollectionPhotos(userId, imageToSave, original);
      const item = await addToCollection(userId, {
        real_car_brand: result.realCar.brand,
        real_car_model: result.realCar.model,
        real_car_year: result.realCar.year,
        historical_fact: result.realCar.historicalFact,
        collectible_manufacturer: result.collectible.manufacturer,
        collectible_scale: result.collectible.scale,
        collectible_year: result.collectible.estimatedYear,
        collectible_origin: result.collectible.origin,
        collectible_series: result.collectible.series,
        collectible_condition: result.collectible.condition,
        collectible_notes: result.collectible.notes,
        collectible_color: result.collectible.color,
        price_index: result.priceIndex?.score || null,
        rarity_tier: result.priceIndex?.tier || null,
        index_breakdown: result.priceIndex?.breakdown || null,
        music_suggestion: result.musicSuggestion || null,
        music_selection_reason: result.musicSelectionReason || null,
        real_car_photos: result.realCarPhotos || null,
        estimated_value_min: result.marketValue?.min || null,
        estimated_value_max: result.marketValue?.max || null,
      }, photos.imageUrl, photos.originalUrl);
      void postDecision.then((decision) => {
        if (decision) publishCollectionItem({ userId, collectionItemId: item.id, imageUrl: photos.imageUrl, itemTitle, caption: decision.caption });
      });
      if (!(await saveUserPrices(item.item_id, userId, result.userPrices))) {
        toast({ title: "Carrinho adicionado", description: "Não foi possível registrar seu palpite ou valor pago." });
      }
      return item.item_id;
    });
  };
  
  const handleSkipSingle = (index: number) => {
    setSkippedIndices(prev => new Set([...prev, index]));
  };
  
  const handleComplete = () => {
    clearResults();
    try { localStorage.removeItem("paddock_batch_review_active"); } catch { /* ignore */ }
    resetState();
    onOpenChange(false);
    onCollectionUpdated?.();
  };

  const handleSkipAll = () => {
    clearResults();
    try { localStorage.removeItem("paddock_batch_review_active"); } catch { /* ignore */ }
    resetState();
  };

  const handleScanWithCamera = () => {
    onOpenChange(false);
    navigate("/scanner");
  };

  const resetState = () => {
    setPhase("selecting");
    setMediaQueue([]);
    setCurrentMediaIndex(0);
    setConsolidatedResults([]);
    setProgress({ current: 0, total: 0 });
    setAddedIndices(new Set());
    setSkippedIndices(new Set());
    setFailedMediaIndices([]);
    setRetryTargetIndex(null);
    setReplaceTargetIndex(null);
  };

  const currentMedia = mediaQueue[currentMediaIndex];

  const handleSheetClose = useCallback(() => {
    if (isProcessing || isCounting || phase === "preparing") {
      toast({ title: "Processando...", description: "Aguarde a conclusão da análise" });
      return;
    }
    if (consolidatedResults.length > 0) {
      const remaining = consolidatedResults
        .filter((_, i) => !addedIndices.has(i) && !skippedIndices.has(i))
        .map((r) => {
          const media = mediaQueue.find((m) => m.id === r.mediaId && !m.isVideo);
          return { ...r, originalImage: r.originalImage || media?.base64 };
        });
      saveResults(remaining);
      setConsolidatedResults(remaining);
      setAddedIndices(new Set());
      setSkippedIndices(new Set());
    }
    try { localStorage.removeItem("paddock_batch_review_active"); } catch { /* ignore */ }
    onOpenChange(false);
  }, [consolidatedResults, isProcessing, isCounting, phase, saveResults, onOpenChange, toast, addedIndices, skippedIndices, mediaQueue]);

  return (
    <Sheet
      open={open}
      onOpenChange={(val) => {
        // A revisão só pode ser encerrada pelos comandos explícitos da tela.
        // Isso evita que gestos do Sheet ou o fechamento de diálogos internos
        // desmontem o lote enquanto o usuário adiciona vários itens.
        if (val) onOpenChange(true);
      }}
    >
      <SheetContent side="bottom" className="z-[80] h-[100dvh] max-h-[100dvh] p-0 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] rounded-none border-t-0 flex flex-col gap-0 isolate" onInteractOutside={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <SheetHeader className="relative z-10 px-4 py-3 border-b border-border flex-shrink-0 bg-background">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-lg font-semibold">
              {phase === "confirming" ? "Confirmar veículos" : t.profile.uploadPhotos}
            </SheetTitle>
            <Button variant="ghost" size="icon" onClick={handleSheetClose} className="h-11 w-11 touch-manipulation" aria-label="Fechar">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-hidden flex flex-col">
          {/* Initial State - Upload Prompt */}
          {phase === "selecting" && !hasPendingResults && (
            <div className="flex flex-col items-center justify-center flex-1 p-8 gap-6">
              <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center">
                <ImagePlus className="h-10 w-10 text-primary" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-lg font-semibold text-foreground">{t.profile.selectPhotos}</h3>
                <p className="text-sm text-foreground-secondary max-w-xs">{t.profile.uploadDescription}</p>
                <div className="flex items-center justify-center gap-2 mt-2">
                  <Badge variant="secondary" className="text-xs">Máximo {MAX_PHOTOS_PER_BATCH} fotos</Badge>
                </div>
              </div>
              <div className="flex flex-col gap-3 w-full max-w-xs">
                <Button onClick={() => fileInputRef.current?.click()} className="w-full">
                  <Upload className="h-4 w-4 mr-2" />
                  {t.profile.chooseFiles || "Escolher arquivos"}
                </Button>
                <Button variant="outline" onClick={handleScanWithCamera} className="w-full">
                  <Camera className="h-4 w-4 mr-2" />
                  {t.profile.useCamera}
                </Button>
              </div>
              <input ref={fileInputRef} type="file" accept={`${imageUploadAccept},video/mp4,video/webm,video/quicktime`} multiple onChange={handleFileSelect} className="hidden" />
            </div>
          )}

          {/* Counting State (quick detection) */}
          {(phase === "preparing" || phase === "counting") && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 gap-4">
              <div className="h-12 w-12 border-3 border-primary border-t-transparent rounded-full animate-spin" />
              <h3 className="text-lg font-semibold text-foreground">{phase === "preparing" ? "Preparando fotos..." : "Detectando veículos..."}</h3>
              <p className="text-sm text-foreground-secondary">
                {progress.current} de {progress.total} fotos {phase === "preparing" ? "carregadas" : "analisadas"}
              </p>
            </div>
          )}

          {/* Confirming State - User reviews detected counts */}
          {phase === "confirming" && (
            <>
              <BatchConfirmGrid
                mediaQueue={mediaQueue}
                onConfirm={handleConfirmAndAnalyze}
                onReplaceImage={handleReplaceInConfirm}
                onUpdateCount={handleUpdateCount}
              />
              <input ref={replaceInputRef} type="file" accept={imageUploadAccept} onChange={handleReplaceFileSelect} className="hidden" />
            </>
          )}

          {/* Processing / Reprocessing State */}
          {(phase === "processing" || phase === "reprocessing") && (
            <>
              <MediaQueueGrid mediaQueue={mediaQueue} currentIndex={currentMediaIndex} />
              <div className="flex-1 flex flex-col items-center justify-center relative">
                {currentMedia && (
                  <div className="absolute inset-0 opacity-30">
                    {currentMedia.isVideo ? (
                      <div className="w-full h-full bg-muted flex items-center justify-center">
                        <Video className="h-16 w-16 text-muted-foreground" />
                      </div>
                    ) : (
                      <img src={currentMedia.base64} alt="Analyzing" className="w-full h-full object-cover" />
                    )}
                  </div>
                )}
                <LoadingFacts isVideo={currentMedia?.isVideo} />
                <div className="absolute bottom-8 left-0 right-0 text-center">
                  <p className="text-sm text-white/80 font-medium">
                    {phase === "reprocessing"
                      ? `Reanalisadas ${progress.current} de ${progress.total}`
                      : `Analisadas ${progress.current} de ${progress.total}`}
                  </p>
                  {phase === "processing" && (
                    <Button variant="ghost" size="sm" onClick={cancelProcessing} className="mt-2 text-white/60 hover:text-white">
                      Cancelar
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Retry Failed Images */}
          {phase === "retry-failed" && (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-full bg-destructive/20 flex items-center justify-center mx-auto mb-3">
                  <AlertCircle className="h-8 w-8 text-destructive" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  {failedMediaIndices.length} {failedMediaIndices.length === 1 ? "imagem não identificada" : "imagens não identificadas"}
                </h3>
                <p className="text-sm text-foreground-secondary mt-1">
                  {consolidatedResults.length > 0
                    ? `${consolidatedResults.length} ${consolidatedResults.length === 1 ? "veículo identificado" : "veículos identificados"} com sucesso`
                    : "Nenhum veículo identificado"}
                </p>
                <p className="text-xs text-foreground-secondary mt-2">
                  {failedMediaIndices.some((i) => mediaQueue[i]?.errorKind === "technical")
                    ? "Houve uma falha ao processar. Tente novamente estas fotos."
                    : "Substitua as imagens com problema ou pule para ver os resultados"}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-6">
                {failedMediaIndices.map((failedIdx) => {
                  const media = mediaQueue[failedIdx];
                  if (!media) return null;
                  const isReplaced = media.status === "pending";
                  return (
                    <div key={media.id} className={`relative rounded-xl overflow-hidden border-2 ${isReplaced ? "border-primary" : "border-destructive/50"}`}>
                      <img src={media.base64} alt={`Foto ${failedIdx + 1}`} className="w-full aspect-square object-cover" />
                      {isReplaced && (
                        <div className="absolute top-2 right-2 bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full">Substituída</div>
                      )}
                      {!isReplaced && (
                        <div className="absolute inset-0 bg-background/60 flex flex-col items-center justify-center gap-2">
                          <AlertCircle className="h-6 w-6 text-destructive" />
                          <span className="text-xs text-foreground font-medium">
                            {media.errorKind === "technical" ? "Falha ao processar" : "Não identificado"}
                          </span>
                        </div>
                      )}
                      <div className="absolute bottom-0 left-0 right-0 flex gap-1 p-2">
                        <Button size="sm" variant={isReplaced ? "outline" : "default"} className="flex-1 h-8 text-xs" onClick={() => handleRetryReplace(failedIdx)}>
                          <RefreshCw className="h-3 w-3 mr-1" />
                          {isReplaced ? "Trocar" : "Substituir"}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => handleRetrySkip(failedIdx)}>Pular</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-col gap-3 max-w-sm mx-auto">
                {mediaQueue.some((m) => m.status === "pending") && (
                  <Button onClick={handleRetryProcess} className="w-full">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Reanalisar imagens substituídas
                  </Button>
                )}
                {failedMediaIndices.length > 0 && (
                  <Button variant="secondary" onClick={handleRetrySameImages} className="w-full">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Tentar novamente estas fotos
                  </Button>
                )}
                <Button variant="outline" onClick={handleSkipAllFailed} className="w-full">
                  {consolidatedResults.length > 0
                    ? `Ver ${consolidatedResults.length} ${consolidatedResults.length === 1 ? "resultado" : "resultados"}`
                    : "Pular e fechar"}
                </Button>
              </div>
              <input ref={retryInputRef} type="file" accept={imageUploadAccept} onChange={handleRetryFileSelect} className="hidden" />
            </div>
          )}

          {/* Results Review State */}
          {phase === "reviewing" && (
            <BatchCarouselView
              results={consolidatedResults}
              getOriginalPhoto={(index) => mediaQueue.find((media) => media.id === consolidatedResults[index]?.mediaId && !media.isVideo)?.base64 || consolidatedResults[index]?.originalImage}
              onAdjustPhoto={(index, image) => {
                setConsolidatedResults((previous) => {
                  const updated = previous.map((result, i) => i === index ? { ...result, croppedImage: image, photoAdjusted: true } : result);
                  return updated;
                });
              }}
              onUserPricesChange={(index, prices) => setConsolidatedResults((previous) => previous.map((result, i) => i === index ? { ...result, userPrices: prices } : result))}
              onAddToCollection={handleAddToCollectionSingle}
              onSkip={handleSkipSingle}
              onComplete={handleComplete}
              onSkipAll={handleSkipAll}
              addedIndices={addedIndices}
              skippedIndices={skippedIndices}
            />
          )}
        </div>
      </SheetContent>
      {postPrompt}
    </Sheet>
  );
};
