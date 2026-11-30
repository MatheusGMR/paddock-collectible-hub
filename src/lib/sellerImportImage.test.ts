import { describe, it, expect, vi, afterEach } from "vitest";
import { isHeicUpload, prepareSellerImportImage } from "./sellerImportImage";
import { normalizeImportImage } from "../../supabase/functions/process-seller-import/image-input";

vi.mock("heic-to/csp", () => ({ heicTo: vi.fn() }));
import { heicTo } from "heic-to/csp";

afterEach(() => { vi.restoreAllMocks(); vi.mocked(heicTo).mockReset(); });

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
  it.each([
    ["IMG_1234.HEIC", ""], ["catalog.heif", "application/octet-stream"],
    ["photo", "image/heic"], ["photo", "image/heif"],
  ])("recognizes HEIC/HEIF %s with MIME %s", (name, type) => {
    expect(isHeicUpload(new File(["heic"], name, { type }))).toBe(true);
  });
  it("does not convert a regular JPEG as HEIC", () => {
    expect(isHeicUpload(new File(["jpeg"], "photo.jpg", { type: "image/jpeg" }))).toBe(false);
  });
  it("converts HEIC into a real JPEG before decoding for vision and cropping", async () => {
    const jpegBlob = new Blob(["jpeg"], { type: "image/jpeg" });
    vi.mocked(heicTo).mockResolvedValue(jpegBlob);
    const jpeg = `data:image/jpeg;base64,${btoa("\xff\xd8\xffconverted")}`;
    const read = vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function () {
      Object.defineProperty(this, "result", { value: jpeg });
      this.onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>);
    });
    vi.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (value) {
      if (!value) return;
      Object.defineProperty(this, "naturalWidth", { value: 4032 });
      Object.defineProperty(this, "naturalHeight", { value: 3024 });
      this.onload?.(new Event("load"));
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as ReturnType<HTMLCanvasElement["getContext"]>);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(jpeg);
    const file = new File(["heic"], "IMG.HEIC", { type: "image/heic" });
    expect(await prepareSellerImportImage(file)).toEqual({ original: jpeg, content: jpeg });
    expect(heicTo).toHaveBeenCalledWith({ blob: file, type: "image/jpeg", quality: 0.95 });
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ name: "IMG.jpg", type: "image/jpeg" }));
  });
  it("reports conversion failure without forwarding HEIC bytes", async () => {
    vi.mocked(heicTo).mockRejectedValue(new Error("bad HEIC"));
    const read = vi.spyOn(FileReader.prototype, "readAsDataURL");
    await expect(prepareSellerImportImage(new File(["bad"], "broken.heic"))).rejects.toThrow("Não foi possível converter esta foto HEIC");
    expect(read).not.toHaveBeenCalled();
  });
});