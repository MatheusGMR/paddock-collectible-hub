import { describe, it, expect, vi, afterEach } from "vitest";
import { prepareSellerImportImage } from "./sellerImportImage";
import { normalizeImportImage } from "../../supabase/functions/process-seller-import/image-input";

afterEach(() => vi.restoreAllMocks());

describe("seller import image validation", () => {
  it.each([
    ["\xff\xd8\xff", "jpeg"], ["\x89PNG\r\n\x1a\n", "png"],
    ["GIF89a", "gif"], ["RIFF1234WEBP", "webp"],
  ])("detects actual %s bytes regardless of MIME", (bytes, format) => {
    const payload = btoa(bytes + "123456789012345678901234567890");
    expect(normalizeImportImage(`data:application/octet-stream;base64,${payload}`)).toBe(`data:image/${format};base64,${payload}`);
  });
  it.each(["", "%%%%", btoa("0000ftypheic000000000000000000000000"), btoa("<svg>not a bitmap</svg>")])("rejects unsupported bytes %s", (payload) => {
    expect(() => normalizeImportImage(payload)).toThrow();
  });
  it("decodes and re-encodes images, keeping the original for crops", async () => {
    const original = `data:image/bmp;base64,${btoa("BMoriginal")}`;
    vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function () {
      Object.defineProperty(this, "result", { value: original });
      this.onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>);
    });
    vi.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (value) {
      if (!value) return;
      Object.defineProperty(this, "naturalWidth", { value: 3840 });
      Object.defineProperty(this, "naturalHeight", { value: 2160 });
      this.onload?.(new Event("load"));
    });
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as ReturnType<HTMLCanvasElement["getContext"]>);
    const encoded = `data:image/jpeg;base64,${btoa("\xff\xd8\xffconverted")}`;
    const encode = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(encoded);
    expect(await prepareSellerImportImage(new File(["BM"], "catalog.bmp"))).toEqual({ original, content: encoded });
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLImageElement), 0, 0, 1920, 1080);
    expect(encode).toHaveBeenCalledWith("image/jpeg", 0.85);
  });
});