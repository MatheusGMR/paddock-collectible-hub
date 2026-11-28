import { useCallback, useMemo, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { CameraPreview, CameraPreviewOptions, CameraPreviewPictureOptions } from "@capgo/camera-preview";

export interface NativeCameraPreviewResult {
  base64Image: string;
}

/**
 * Hook for using embedded camera preview on iOS/Android via @capgo/camera-preview
 * This provides a live camera feed rendered behind the WebView for an immersive experience
 * Includes setFocus support for tap-to-focus
 */
const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms)),
  ]);

export const useNativeCameraPreview = () => {
  const isNative = Capacitor.isNativePlatform();
  const isStartedRef = useRef(false);

  const getPreviewSize = useCallback(() => {
    const platform = Capacitor.getPlatform();
    // Native preview coordinates are WebView points, never physical screen pixels.
    const width = Math.round(window.innerWidth || document.documentElement.clientWidth);
    const height = Math.round(window.innerHeight || document.documentElement.clientHeight);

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
        container.style.height = "100dvh";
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
        // Request a 16:9 camera session; size the preview separately to the full viewport.
        aspectRatio: "16:9",
        initialZoomLevel: 1,
        positioning: "center",
        enableOpacity: true,
        lockAndroidOrientation: platform === "android",
      };

      console.log("[CameraPreview] Starting with options:", JSON.stringify({ width, height, platform }));

      const startedBounds = await withTimeout(CameraPreview.start(options), 8000, "start");
      // The native session is live from here on: mark it so capture/stop always work,
      // even if the optional sizing/zoom calls below fail.
      isStartedRef.current = true;
      console.log("[CameraPreview] Started bounds:", JSON.stringify(startedBounds));

      // The plugin fits a 9:16 preview inside tall iPhones by default, leaving
      // bands. Fill the viewport once with its native aspect-fill layer instead.
      try {
      if (width > 0 && height > 0) {
        // Explicit dimensions must differ from UIScreen bounds: otherwise the
        // plugin runs its 9:16 contain calculation again and leaves bands.
        // One extra point is imperceptible but bypasses that second fit.
        await withTimeout(CameraPreview.setPreviewSize({ x: -1, y: -1, width: width + 1, height: height + 1 }), 2000, "setPreviewSize");
      }
      await withTimeout(CameraPreview.setZoom({ level: 1, ramp: false, autoFocus: true }), 2000, "setZoom");
      } catch (adjustError) {
        console.warn("[CameraPreview] Optional preview adjustments failed:", adjustError);
      }

      console.log("[CameraPreview] Camera preview started successfully", startedBounds);
      return true;
    } catch (error) {
      console.error("[CameraPreview] Error starting camera:", error);
      isStartedRef.current = false;
      return false;
    }
  }, [getPreviewSize, isNative]);

  const stop = useCallback(async (): Promise<void> => {
    if (!isNative) return;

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
    if (!isNative || !isStartedRef.current) return;

    try {
      console.log("[CameraPreview] Flipping camera...");
      await CameraPreview.flip();
      console.log("[CameraPreview] Camera flipped");
    } catch (error) {
      console.error("[CameraPreview] Error flipping camera:", error);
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
