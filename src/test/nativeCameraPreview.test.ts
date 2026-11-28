import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const camera = vi.hoisted(() => ({
  start: vi.fn(), stop: vi.fn(), setPreviewSize: vi.fn(), setZoom: vi.fn(),
  capture: vi.fn(), flip: vi.fn(), setFocus: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" } }));
vi.mock("@capgo/camera-preview", () => ({ CameraPreview: camera }));
import { useNativeCameraPreview } from "../hooks/useNativeCameraPreview";

describe("native camera controls", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    camera.start.mockResolvedValue({ width: 393, height: 698 });
    camera.stop.mockResolvedValue(undefined);
    camera.setPreviewSize.mockResolvedValue({ width: 393, height: 853 });
    camera.flip.mockResolvedValue(undefined);
    camera.capture.mockResolvedValue({ value: "photo" });
  });
  it("applies fullscreen bounds after the plugin starts, without a slow optional zoom call", async () => {
    const { result } = renderHook(useNativeCameraPreview);
    await act(async () => { expect(await result.current.start()).toBe(true); });
    expect(camera.start.mock.calls[0][0]).toMatchObject({ aspectRatio: `${Math.ceil(window.innerHeight)}:${window.innerWidth}`, paddingBottom: 0, toBack: true });
    expect(camera.start.mock.calls[0][0]).not.toHaveProperty("height");
    expect(camera.setPreviewSize.mock.calls[0][0]).toMatchObject({ x: -1, y: 0 });
    expect(camera.setZoom).not.toHaveBeenCalled();
    expect(await result.current.capture()).toEqual({ base64Image: "data:image/jpeg;base64,photo" });
  });
  it("restores full coverage after switching camera", async () => {
    const { result } = renderHook(useNativeCameraPreview);
    await act(async () => { await result.current.start(); await result.current.flip(); });
    expect(camera.flip).toHaveBeenCalledTimes(1);
    expect(camera.setPreviewSize).toHaveBeenCalledTimes(2);
  });
  it("ignores a late native start after the user closes the scanner", async () => {
    let resolveStart: ((value: object) => void) | undefined;
    camera.start.mockImplementation(() => new Promise(resolve => { resolveStart = resolve; }));
    const { result } = renderHook(useNativeCameraPreview);
    let started: Promise<boolean> | undefined;
    await act(async () => {
      started = result.current.start();
      await result.current.stop();
      resolveStart?.({});
      expect(await started).toBe(false);
    });
    expect(result.current.isStarted).toBe(false);
    expect(camera.setPreviewSize).not.toHaveBeenCalled();
    expect(await result.current.capture()).toBeNull();
  });
});