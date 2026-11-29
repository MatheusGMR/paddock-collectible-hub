// A listing must reference a product photograph, never a generated text tile.
const placeholderHosts = new Set(["placehold.co", "placehold.it", "placeholder.com", "via.placeholder.com", "dummyimage.com", "dummy-images.com", "picsum.photos", "loremflickr.com"]);

export function getListingPhotoUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (/\/storage\/v1\/object\/(sign|authenticated)\//i.test(url.pathname) || url.searchParams.has("token")) return null;
    if (placeholderHosts.has(url.hostname.toLowerCase()) || /(?:^|\/)(?:placeholder|no[-_]?image|sem[-_]?foto)(?:[./_-]|$)/i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export const hasListingPhoto = (listing: { image_url?: unknown }) => getListingPhotoUrl(listing.image_url) !== null;

export async function requireListingPhoto(value: unknown): Promise<string> {
  const url = getListingPhotoUrl(value);
  if (!url) throw new Error("Adicione uma foto real do colecionável antes de publicar o anúncio.");
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = setTimeout(() => {
      image.onload = null;
      image.onerror = null;
      reject(new Error("Não foi possível carregar a foto. Tente novamente antes de publicar."));
    }, 15000);
    image.onload = () => {
      clearTimeout(timer);
      if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(url);
      else reject(new Error("Escolha uma foto válida do colecionável."));
    };
    image.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Não foi possível carregar a foto. Escolha outra imagem."));
    };
    image.src = url;
  });
}