export const imageUploadAccept = "image/*,.heic,.heif";

export function isHeicUpload(file: File): boolean {
  return /\.(heic|heif)$/i.test(file.name) || /^image\/(heic|heif)(-sequence)?$/i.test(file.type);
}

let conversionQueue: Promise<unknown> = Promise.resolve();

/** Lazy, serialized decoding; regular photos/videos are left untouched. */
export function convertHeicUpload(file: File): Promise<File> {
  if (!isHeicUpload(file)) return Promise.resolve(file);
  const job = conversionQueue.then(async () => {
    try {
      const { heicTo } = await import("heic-to/csp");
      const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.95 });
      return new File([jpeg], `${file.name.replace(/\.(heic|heif)$/i, "")}.jpg`, {
        type: "image/jpeg", lastModified: file.lastModified,
      });
    } catch {
      throw new Error("Não foi possível converter esta foto HEIC. O arquivo pode estar danificado; tente outra foto.");
    }
  });
  conversionQueue = job.catch(() => undefined);
  return job;
}

export async function readUploadDataUrl(file: File): Promise<string> {
  const readable = await convertHeicUpload(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Não foi possível ler a foto."));
    reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
    reader.readAsDataURL(readable);
  });
}