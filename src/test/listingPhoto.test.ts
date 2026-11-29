import { afterEach, describe, expect, it, vi } from "vitest";
import { getListingPhotoUrl, hasListingPhoto, requireListingPhoto } from "@/lib/listingPhoto";

const productPhoto = "https://example.com/colecionaveis/foto-do-item.jpg";
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("fotos obrigatórias dos anúncios", () => {
  it("só mantém na vitrine anúncios com referência de foto real", () => {
    const listings = [{ id: "photo", image_url: productPhoto }, { id: "missing", image_url: "" }, { id: "text-tile", image_url: "https://placehold.co/400x400?text=Ferrari" }];
    expect(listings.filter(hasListingPhoto).map(listing => listing.id)).toEqual(["photo"]);
  });

  it("não aceita uma imagem genérica ou um endereço inválido como foto do colecionável", () => {
    for (const source of [undefined, null, "  ", "not-a-url", "https://dummyimage.com/400x400", "https://picsum.photos/400", "https://example.com/placeholder.jpg"]) {
      expect(getListingPhotoUrl(source)).toBeNull();
    }
    expect(getListingPhotoUrl(`  ${productPhoto} `)).toBe(productPhoto);
  });

  it("não publica referências de fotos privadas assinadas", () => {
    expect(getListingPhotoUrl("https://example.com/storage/v1/object/sign/collection-images/private.jpg?token=private")).toBeNull();
  });

  it("autoriza a publicação somente depois de carregar uma foto válida", async () => {
    let image: { onload: (() => void) | null; naturalWidth: number; naturalHeight: number } | undefined;
    vi.stubGlobal("Image", class {
      onload = null;
      onerror = null;
      naturalWidth = 800;
      naturalHeight = 600;
      src = "";
      constructor() { image = this; }
    });
    const accepted = vi.fn();
    const verification = requireListingPhoto(productPhoto).then(accepted);
    expect(accepted).not.toHaveBeenCalled();
    image?.onload?.();
    await verification;
    expect(accepted).toHaveBeenCalledWith(productPhoto);
  });

  it("bloqueia a publicação quando a foto não carrega, sem usar substituta", async () => {
    vi.stubGlobal("Image", class {
      onload = null;
      onerror: (() => void) | null = null;
      set src(_source: string) { queueMicrotask(() => this.onerror?.()); }
    });
    await expect(requireListingPhoto(productPhoto)).rejects.toThrow();
    await expect(requireListingPhoto("https://placehold.co/400x400")).rejects.toThrow();
  });

  it("encerra uma verificação travada após 15 segundos", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Image", class { onload = null; onerror = null; src = ""; });
    const result = requireListingPhoto(productPhoto);
    const rejection = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(15000);
    await rejection;
  });
});