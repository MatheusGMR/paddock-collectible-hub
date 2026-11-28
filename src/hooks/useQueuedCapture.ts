import { useCallback, useEffect, useRef, useState } from "react";

export const CAPTURE_QUEUE_TIMEOUT_MS = 3000;

interface QueuedCaptureOptions {
  /** True when a photo can be taken right now (camera live and first frame ready). */
  isReady: () => boolean;
  /** True while a capture or analysis is already in progress. */
  isBusy: () => boolean;
  capture: () => void | Promise<void>;
  onTimeout?: () => void;
  timeoutMs?: number;
}

/**
 * Never drops a shutter tap: when the camera is still starting, the tap is
 * remembered and fired exactly once as soon as the camera becomes ready.
 */
export function useQueuedCapture({ isReady, isBusy, capture, onTimeout, timeoutMs = CAPTURE_QUEUE_TIMEOUT_MS }: QueuedCaptureOptions) {
  const [pending, setPending] = useState(false);
  const pendingSinceRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const latest = useRef({ isReady, isBusy, capture, onTimeout, timeoutMs });
  latest.current = { isReady, isBusy, capture, onTimeout, timeoutMs };

  const cancel = useCallback(() => {
    pendingSinceRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    setPending(false);
  }, []);

  const poll = useCallback(() => {
    frameRef.current = null;
    const since = pendingSinceRef.current;
    if (since === null) return;
    const opts = latest.current;
    if (opts.isReady() && !opts.isBusy()) {
      cancel();
      void opts.capture();
      return;
    }
    if (Date.now() - since >= opts.timeoutMs) {
      cancel();
      opts.onTimeout?.();
      return;
    }
    frameRef.current = requestAnimationFrame(poll);
  }, [cancel]);

  const trigger = useCallback(() => {
    const opts = latest.current;
    if (pendingSinceRef.current !== null || opts.isBusy()) return;
    if (opts.isReady()) {
      void opts.capture();
      return;
    }
    pendingSinceRef.current = Date.now();
    setPending(true);
    frameRef.current = requestAnimationFrame(poll);
  }, [poll]);

  useEffect(() => cancel, [cancel]);

  return { trigger, pending, cancel };
}
