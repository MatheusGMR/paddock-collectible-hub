import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useQueuedCapture } from "@/hooks/useQueuedCapture";

afterEach(() => vi.useRealTimers());

describe("useQueuedCapture", () => {
  it("captures immediately on the first tap when the camera is ready", () => {
    const capture = vi.fn();
    const { result } = renderHook(() => useQueuedCapture({ isReady: () => true, isBusy: () => false, capture }));
    act(() => result.current.trigger());
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it("a tap while the camera is starting fires exactly one capture once ready", () => {
    vi.useFakeTimers();
    let ready = false;
    const capture = vi.fn();
    const { result } = renderHook(() => useQueuedCapture({ isReady: () => ready, isBusy: () => false, capture }));
    act(() => { result.current.trigger(); result.current.trigger(); });
    expect(capture).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(true);
    ready = true;
    act(() => { vi.advanceTimersByTime(100); });
    expect(capture).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });

  it("gives up with a notice when the camera never becomes ready", () => {
    vi.useFakeTimers();
    const capture = vi.fn();
    const onTimeout = vi.fn();
    const { result } = renderHook(() => useQueuedCapture({ isReady: () => false, isBusy: () => false, capture, onTimeout, timeoutMs: 500 }));
    act(() => result.current.trigger());
    act(() => { vi.advanceTimersByTime(800); });
    expect(capture).not.toHaveBeenCalled();
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });

  it("ignores taps while a capture is already running", () => {
    const capture = vi.fn();
    const { result } = renderHook(() => useQueuedCapture({ isReady: () => true, isBusy: () => true, capture }));
    act(() => result.current.trigger());
    expect(capture).not.toHaveBeenCalled();
  });
});
