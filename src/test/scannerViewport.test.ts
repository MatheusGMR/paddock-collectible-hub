import { describe, expect, it } from "vitest";
import { scannerViewportSize, nativeFullscreenBounds } from "../lib/scannerViewport";

const metrics = { width: 393, height: 792, clientHeight: 792, visualHeight: 792, screenHeight: 852, fullscreen: true };

describe("scanner viewport coverage", () => {
  it("covers the bottom of a standalone iPhone even when its layout viewport is shorter", () => {
    expect(scannerViewportSize(metrics)).toEqual({ width: 393, height: 852 });
  });
  it("does not put browser camera controls below the visible viewport", () => {
    expect(scannerViewportSize({ ...metrics, fullscreen: false })).toEqual({ width: 393, height: 792 });
  });
  it("preserves a taller visible viewport after resizing", () => {
    expect(scannerViewportSize({ ...metrics, visualHeight: 860 })).toEqual({ width: 393, height: 860 });
  });
  it("bypasses both native aspect-fit branches without adding bottom padding", () => {
    expect(nativeFullscreenBounds({ width: 393, height: 852 })).toEqual({ x: -1, y: 0, width: 393, height: 853 });
  });
});