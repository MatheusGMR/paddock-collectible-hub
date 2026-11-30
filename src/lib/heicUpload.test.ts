import { afterEach, describe, expect, it, vi } from "vitest";
import { convertHeicUpload } from "./heicUpload";
vi.mock("heic-to/csp", () => ({ heicTo: vi.fn() }));
import { heicTo } from "heic-to/csp";

afterEach(() => vi.mocked(heicTo).mockReset());

describe("shared HEIC uploads", () => {
  it.each(["image/jpeg", "image/png", "video/mp4"])("preserves existing %s files", async (type) => {
    const file = new File(["original"], "media", { type });
    expect(await convertHeicUpload(file)).toBe(file);
    expect(heicTo).not.toHaveBeenCalled();
  });
  it("serializes multiple HEIC conversions and keeps real JPEG metadata", async () => {
    let release: ((blob: Blob) => void) | undefined;
    vi.mocked(heicTo).mockImplementationOnce(() => new Promise<Blob>((resolve) => { release = resolve; }));
    vi.mocked(heicTo).mockResolvedValueOnce(new Blob(["second"], { type: "image/jpeg" }));
    const first = convertHeicUpload(new File(["heic"], "one.HEIC", { lastModified: 100 }));
    const second = convertHeicUpload(new File(["heif"], "two.heif"));
    await vi.waitFor(() => expect(heicTo).toHaveBeenCalledTimes(1));
    if (!release) throw new Error("Conversion did not start");
    release(new Blob(["first"], { type: "image/jpeg" }));
    expect(await first).toMatchObject({ name: "one.jpg", type: "image/jpeg", lastModified: 100 });
    expect(await second).toMatchObject({ name: "two.jpg", type: "image/jpeg" });
    expect(heicTo).toHaveBeenCalledTimes(2);
  });
});