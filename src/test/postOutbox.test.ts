import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), upload: vi.fn(), insert: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mocks.getSession },
    storage: { from: () => ({ upload: mocks.upload, getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }) }) },
    from: () => ({ insert: mocks.insert }),
  },
}));

import {
  enqueuePost, flushPostOutbox, getPendingPosts, onPostPublished, publishCollectionItem, resetPostOutboxForTests,
  type OutboxStorage, type PendingPost,
} from "@/lib/postOutbox";

const photo = "data:image/jpeg;base64,/9j/4AAQ";
const setOnline = (online: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

function deviceStorage(saved = new Map<string, PendingPost>()): OutboxStorage & { saved: Map<string, PendingPost> } {
  return {
    saved,
    all: async () => [...saved.values()],
    put: async (post) => { saved.set(post.id, post); },
    remove: async (id) => { saved.delete(id); },
  };
}
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); await flushPostOutbox(); for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe("fila de publicações sem internet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setOnline(true);
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "collector" } } }, error: null });
    mocks.upload.mockResolvedValue({ data: {}, error: null });
    mocks.insert.mockResolvedValue({ error: null });
  });
  afterEach(() => setOnline(true));

  it("sem internet, a publicação fica guardada e é enviada quando a rede volta", async () => {
    const device = deviceStorage();
    resetPostOutboxForTests(device);
    const published = vi.fn();
    onPostPublished(published);
    setOnline(false);

    const post = enqueuePost({ userId: "collector", kind: "image", media: photo, caption: "Meu Porsche" });
    await settle();
    expect(getPendingPosts().map(entry => entry.status)).toEqual(["pending"]);
    expect(device.saved.has(post.id)).toBe(true);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();

    setOnline(true);
    await settle();
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ id: post.id, user_id: "collector", caption: "Meu Porsche", image_url: `https://cdn/collector/${post.id}.jpg` }));
    expect(getPendingPosts()).toEqual([]);
    expect(device.saved.size).toBe(0);
    expect(published).toHaveBeenCalledTimes(1);
  });

  it("uma publicação guardada sobrevive ao fechamento do app e é retomada", async () => {
    const device = deviceStorage();
    resetPostOutboxForTests(device);
    setOnline(false);
    const post = enqueuePost({ userId: "collector", kind: "image", media: photo });
    await settle();

    resetPostOutboxForTests(deviceStorage(device.saved));
    setOnline(true);
    await settle();
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert.mock.calls[0][0].id).toBe(post.id);
  });

  it("queda de rede no meio do envio não falha nem duplica a publicação", async () => {
    resetPostOutboxForTests(deviceStorage());
    mocks.insert.mockResolvedValue({ error: { message: "TypeError: Failed to fetch" } });
    const post = enqueuePost({ userId: "collector", kind: "image", media: photo });
    await settle();
    expect(getPendingPosts().map(entry => entry.status)).toEqual(["pending"]);

    // A resposta anterior se perdeu, mas o servidor já tinha aceitado o post.
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "duplicate key" } });
    await settle();
    expect(getPendingPosts()).toEqual([]);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(new Set(mocks.insert.mock.calls.map(call => call[0].id))).toEqual(new Set([post.id]));
  });

  it("uma recusa do servidor fica marcada como falha, sem novas tentativas automáticas", async () => {
    resetPostOutboxForTests(deviceStorage());
    mocks.insert.mockResolvedValue({ error: { code: "42501", message: "new row violates row-level security policy" } });
    enqueuePost({ userId: "collector", kind: "image", media: photo });
    await settle();
    await settle();
    expect(getPendingPosts().map(entry => entry.status)).toEqual(["failed"]);
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });

  it("não publica pela conta errada quando outra pessoa entrou no aparelho", async () => {
    resetPostOutboxForTests(deviceStorage());
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "someone-else" } } }, error: null });
    enqueuePost({ userId: "collector", kind: "image", media: photo });
    await settle();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(getPendingPosts().map(entry => entry.status)).toEqual(["pending"]);
  });

  it("usa diretamente uma foto que já está hospedada", async () => {
    resetPostOutboxForTests(deviceStorage());
    enqueuePost({ userId: "collector", kind: "image", media: "https://cdn/listing.jpg" });
    await settle();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ image_url: "https://cdn/listing.jpg" }));
  });

  it("um carrinho da coleção é publicado com a legenda escolhida, ligado ao item", async () => {
    resetPostOutboxForTests(deviceStorage());
    const post = publishCollectionItem({ userId: "collector", collectionItemId: "garage-item", imageUrl: "https://cdn/car.jpg", itemTitle: "Porsche 911", caption: "Achado do dia" });
    await settle();
    expect(post?.caption).toBe("Achado do dia");
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "collector", collection_item_id: "garage-item", image_url: "https://cdn/car.jpg", caption: "Achado do dia" }));
  });

  it("um carrinho sem foto entra na coleção sem gerar publicação", async () => {
    resetPostOutboxForTests(deviceStorage());
    expect(publishCollectionItem({ userId: "collector", collectionItemId: "garage-item", imageUrl: null })).toBeUndefined();
    await settle();
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
