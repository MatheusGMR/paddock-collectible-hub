/** Decode locally before sending pixels to vision; never relabel raw file bytes as JPEG. */
export async function prepareSellerImportImage(file: File): Promise<{ original: string; content: string }> {
  const original = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Não foi possível ler a foto."));
    reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
    reader.readAsDataURL(file);
  });
  const content = await new Promise<string>((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => fail(), 20000);
    const cleanup = () => { window.clearTimeout(timer); image.onload = null; image.onerror = null; image.src = ""; };
    const fail = () => { cleanup(); reject(new Error("Não foi possível abrir esta foto. Exporte em JPG ou PNG e tente novamente.")); };
    image.onerror = fail;
    image.onload = () => {
      try {
        if (!image.naturalWidth || !image.naturalHeight) return fail();
        const ratio = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        const ctx = canvas.getContext("2d");
        if (!ctx) return fail();
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL("image/jpeg", 0.85);
        canvas.width = canvas.height = 0;
        if (!jpeg.startsWith("data:image/jpeg;base64,")) return fail();
        cleanup();
        resolve(jpeg);
      } catch { fail(); }
    };
    image.src = original;
  });
  return { original, content };
}