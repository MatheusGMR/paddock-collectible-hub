import { useCallback, useMemo, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { CameraPreview, CameraPreviewOptions, CameraPreviewPictureOptions } from "@capgo/camera-preview";
import { nativeFullscreenAspectRatio, nativeFullscreenBounds, readScannerViewport } from "@/lib/scannerViewport";

export interface NativeCameraPreviewResult {
  base64Image: string;
}

/**
 * Hook for using embedded camera preview on iOS/Android via @capgo/camera-preview
 * This provides a live camera feed rendered behind the WebView for an immersive experience
 * Includes setFocus support for tap-to-focus
 */
const withTimeout = async <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
};

export const useNativeCameraPreview = () => {
  const isNative = Capacitor.isNativePlatform();
  const isStartedRef = useRef(false);
  const sessionRef = useRef(0);
  const flipBusyRef = useRef(false);

  const getPreviewSize = useCallback(() => {
    const platform = Capacitor.getPlatform();
    const { width, height } = readScannerViewport(true);

    return {
      width,
      height,
      platform,
    };
  }, []);


  const start = useCallback(async (): Promise<boolean> => {
    if (!isNative) {
      console.log("[CameraPreview] Not on native platform, skipping");
      return false;
    }

    const session = ++sessionRef.current;
    try {
      console.log("[CameraPreview] Starting camera preview...");

      // Always do a hard restart to avoid stale native sessions after capture/reset
      if (isStartedRef.current) {
        console.log("[CameraPreview] Restarting existing preview session...");
        try {
          await withTimeout(CameraPreview.stop(), 2500, "stop");
        } catch (stopError) {
          console.warn("[CameraPreview] Stop before restart failed:", stopError);
        }
        isStartedRef.current = false;
        await new Promise((resolve) => setTimeout(resolve, 80));
      }

      const { width, height, platform } = getPreviewSize();

      const container = document.getElementById("camera-preview-container");
      if (container) {
        container.style.display = "";
        container.style.width = "100vw";
        container.style.height = `${height}px`;
        container.style.position = "fixed";
        container.style.top = "0";
        container.style.left = "0";
        container.style.right = "0";
        container.style.bottom = "0";
      }

      const options: CameraPreviewOptions = {
        position: "rear",
        toBack: true,
        parent: "camera-preview-container",
        className: "camera-preview",
        disableAudio: true,
        storeToFile: false,
        // Fill the whole screen (header to footer), like the native iOS camera.
        x: 0,
        y: 0,
        // iOS accepts any W:H; a screen-matching ratio covers the safe areas.
        aspectRatio: (platform === "ios"
          ? nativeFullscreenAspectRatio({ width, height })
          : "16:9") as CameraPreviewOptions["aspectRatio"],
        paddingBottom: 0,
        initialZoomLevel: 1,
        positioning: "center",
        enableOpacity: true,
        lockAndroidOrientation: platform === "android",
      };

      console.log("[CameraPreview] Starting with options:", JSON.stringify({ width, height, platform }));

      const startPromise = CameraPreview.start(options);
      void startPromise.then(() => {
        if (session !== sessionRef.current) void CameraPreview.stop().catch(() => {});
      }, () => {});
      const startedBounds = await withTimeout(startPromise, 8000, "start");
      if (session !== sessionRef.current) return false;
      // The native session is live from here on: mark it so capture/stop always work,
      // even if the optional sizing/zoom calls below fail.
      isStartedRef.current = true;
      console.log("[CameraPreview] Started bounds:", JSON.stringify(startedBounds));

      try {
        await withTimeout(CameraPreview.setPreviewSize(nativeFullscreenBounds({ width, height })), 1500, "setPreviewSize");
      } catch (adjustError) {
        console.warn("[CameraPreview] Optional preview adjustments failed:", adjustError);
      }

      console.log("[CameraPreview] Camera preview started successfully", startedBounds);
      return true;
    } catch (error) {
      console.error("[CameraPreview] Error starting camera:", error);
      if (session === sessionRef.current) sessionRef.current++;
      isStartedRef.current = false;
      return false;
    }
  }, [getPreviewSize, isNative]);

  const stop = useCallback(async (): Promise<void> => {
    if (!isNative) return;
    sessionRef.current++;
    isStartedRef.current = false;

    try {
      console.log("[CameraPreview] Stopping camera preview...");
      // Always attempt to stop: a half-started session must never stay alive behind the UI.
      await withTimeout(CameraPreview.stop(), 2500, "stop");
      isStartedRef.current = false;
      console.log("[CameraPreview] Camera preview stopped");
    } catch (error) {
      console.error("[CameraPreview] Error stopping camera:", error);
      isStartedRef.current = false;
    }
  }, [isNative]);

  const capture = useCallback(async (): Promise<NativeCameraPreviewResult | null> => {
    if (!isNative) {
      console.log("[CameraPreview] Not on native platform");
      return null;
    }

    if (!isStartedRef.current) {
      console.log("[CameraPreview] Camera not started");
      return null;
    }

    try {
      console.log("[CameraPreview] Capturing photo...");

      const options: CameraPreviewPictureOptions = {
        quality: 90,
      };

      const result = await withTimeout(CameraPreview.capture(options), 6000, "capture");

      if (!result.value) {
        console.error("[CameraPreview] No image data returned");
        return null;
      }

      console.log("[CameraPreview] Photo captured successfully");

      return {
        base64Image: `data:image/jpeg;base64,${result.value}`,
      };
    } catch (error) {
      console.error("[CameraPreview] Error capturing photo:", error);
      return null;
    }
  }, [isNative]);

  const flip = useCallback(async (): Promise<void> => {
    if (!isNative || !isStartedRef.current || flipBusyRef.current) return;
    flipBusyRef.current = true;

    try {
      console.log("[CameraPreview] Flipping camera...");
      await withTimeout(CameraPreview.flip(), 2500, "flip");
      if (isStartedRef.current) {
        await withTimeout(CameraPreview.setPreviewSize(nativeFullscreenBounds(readScannerViewport(true))), 1500, "setPreviewSize");
      }
      console.log("[CameraPreview] Camera flipped");
    } catch (error) {
      console.error("[CameraPreview] Error flipping camera:", error);
    } finally {
      flipBusyRef.current = false;
    }
  }, [isNative]);

  /**
   * Set focus point on the camera (tap-to-focus)
   * @param x normalized x coordinate (0-1) relative to preview bounds
   * @param y normalized y coordinate (0-1) relative to preview bounds
   */
  const setFocus = useCallback(async (x: number, y: number): Promise<void> => {
    if (!isNative || !isStartedRef.current) return;

    try {
      console.log(`[CameraPreview] Setting focus at (${x.toFixed(2)}, ${y.toFixed(2)})`);
      await CameraPreview.setFocus({ x, y });
      console.log("[CameraPreview] Focus set successfully");
    } catch (error) {
      console.error("[CameraPreview] Error setting focus:", error);
    }
  }, [isNative]);

  const setZoom = useCallback(async (level: number): Promise<void> => {
    if (!isNative || !isStartedRef.current) return;
    try {
      await CameraPreview.setZoom({ level, ramp: false, autoFocus: false });
    } catch (error) {
      console.warn("[CameraPreview] Could not set zoom:", error);
    }
  }, [isNative]);

  return useMemo(
    () => ({
      isNative,
      start,
      stop,
      capture,
      flip,
      setFocus,
      setZoom,
      get isStarted() {
        return isStartedRef.current;
      },
    }),
    [isNative, start, stop, capture, flip, setFocus, setZoom]
  );
};
