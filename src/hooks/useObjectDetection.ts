import { useEffect, useRef, useState, useCallback } from "react";

export interface DetectionBox {
  x: number; // percentage 0-100
  y: number;
  width: number;
  height: number;
  score: number;
  label: string;
}

interface DetectionResult {
  detectedCount: number;
  detections: DetectionBox[];
  isModelLoading: boolean;
  isModelReady: boolean;
}

/**
 * Hook that uses COCO-SSD to detect car-like objects in a video feed.
 * Returns bounding boxes as percentages for overlay rendering.
 * Runs entirely on-device (no API calls). Only works with web getUserMedia.
 */
export function useObjectDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean
): DetectionResult {
  const [detectedCount, setDetectedCount] = useState(0);
  const [detections, setDetections] = useState<DetectionBox[]>([]);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [isModelReady, setIsModelReady] = useState(false);
  const modelRef = useRef<any>(null);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Lazy-load model
  const loadModel = useCallback(async () => {
    if (modelRef.current || loadingRef.current) return;
    loadingRef.current = true;
    
    setIsModelLoading(true);
    console.log("[ObjectDetection] Loading COCO-SSD model...");
    
    try {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const cocoSsd = await import("@tensorflow-models/coco-ssd");
      const model = await cocoSsd.load({ base: "lite_mobilenet_v2" });
      if (!mountedRef.current) {
        model.dispose();
        return;
      }
      modelRef.current = model;
      setIsModelReady(true);
      console.log("[ObjectDetection] Model loaded successfully");
    } catch (err) {
      console.error("[ObjectDetection] Failed to load model:", err);
    } finally {
      loadingRef.current = false;
      if (mountedRef.current) setIsModelLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setDetectedCount(0);
      setDetections([]);
      return;
    }

    const timer = setTimeout(() => { void loadModel(); }, 1200);
    return () => clearTimeout(timer);
  }, [enabled, loadModel]);

  // Run detection loop
  useEffect(() => {
    if (!enabled || !isModelReady || !modelRef.current) return;

    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }

    let cancelled = false;
    let busy = false;
    const detect = async () => {
      if (cancelled || busy || document.hidden) return;
      const video = videoRef.current;
      const model = modelRef.current;
      if (!video || !model || video.readyState < 2) return;
      busy = true;

      try {
        const canvas = canvasRef.current;
        if (!canvas || !video.videoWidth || !video.videoHeight) return;
        const scale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight));
        const w = Math.round(video.videoWidth * scale);
        const h = Math.round(video.videoHeight * scale);

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, w, h);
        
        const predictions = await model.detect(canvas);
        if (cancelled) return;
        
        const carClasses = new Set(["car", "truck", "bus"]);
        const cars = predictions.filter(
          (p: any) => carClasses.has(p.class) && p.score > 0.5
        );
        
        // Convert to percentage-based bounding boxes
        const boxes: DetectionBox[] = cars.map((p: any) => ({
          x: (p.bbox[0] / w) * 100,
          y: (p.bbox[1] / h) * 100,
          width: (p.bbox[2] / w) * 100,
          height: (p.bbox[3] / h) * 100,
          score: p.score,
          label: p.class,
        }));
        
        setDetections(boxes);
        setDetectedCount(cars.length);
      } catch {
        // Silently ignore detection errors
      } finally {
        busy = false;
      }
    };

    detect();
    intervalRef.current = setInterval(detect, 1000); // slightly faster for smoother UX

    return () => {
      cancelled = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled, isModelReady, videoRef]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      modelRef.current?.dispose();
      modelRef.current = null;
      canvasRef.current = null;
    };
  }, []);

  return { detectedCount, detections, isModelLoading, isModelReady };
}
