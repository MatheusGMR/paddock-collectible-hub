import { supabase } from "@/integrations/supabase/client";
import { isNetworkError, isOffline } from "@/lib/network";

/**
 * Posts the collector already confirmed, kept on the device until the network accepts them.
 * The entry id is the post id and names the stored file, so repeating a send never duplicates.
 */
export interface PendingPost {
  id: string;
  userId: string;
  kind: "image" | "video";
  /** Data URI, an already hosted image address, or the recorded video. */
  media: string | Blob;
  caption?: string;
  collectionItemId?: string;
  itemTitle?: string;
  /** Sent without the collector asking for a post (a car added to the garage). */
  automatic?: boolean;
  createdAt: number;
  mediaUrl?: string;
  status: "pending" | "failed";
  error?: string;
}

export interface OutboxStorage {
  all(): Promise<PendingPost[]>;
  put(post: PendingPost): Promise<void>;
  remove(id: string): Promise<void>;
}

const STEP_TIMEOUT_MS = 60_000;
const RETRY_INTERVAL_MS = 20_000;

function indexedDbStorage(): OutboxStorage {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("paddock-outbox", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("posts", { keyPath: "id" }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction("posts", mode);
        const request = work(tx.objectStore("posts"));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  };
  return {
    all: () => run("readonly", store => store.getAll() as IDBRequest<PendingPost[]>),
    put: async (post) => { await run("readwrite", store => store.put(post)); },
    remove: async (id) => { await run("readwrite", store => store.delete(id)); },
  };
}

const noStorage: OutboxStorage = { all: async () => [], put: async () => {}, remove: async () => {} };

let storage: OutboxStorage = noStorage;
let entries: PendingPost[] = [];
let loaded: Promise<void> | undefined;
let flushing: Promise<void> | undefined;
let flushAgain = false;
const listeners = new Set<() => void>();
const publishedListeners = new Set<(post: PendingPost) => void>();

const notify = () => listeners.forEach(listener => listener());
// Device storage is chosen while loading, so every write waits for it.
const persist = (work: (target: OutboxStorage) => Promise<void>) =>
  load().then(() => work(storage)).catch(error => console.warn("[outbox] Não foi possível guardar no aparelho:", error));

function load() {
  loaded ??= (async () => {
    if (storage === noStorage && typeof indexedDB !== "undefined") storage = indexedDbStorage();
    try {
      const stored = await storage.all();
      const known = new Set(entries.map(entry => entry.id));
      entries = [...stored.filter(entry => !known.has(entry.id)), ...entries].sort((a, b) => a.createdAt - b.createdAt);
      notify();
    } catch (error) {
      console.warn("[outbox] Não foi possível ler as publicações guardadas:", error);
    }
  })();
  return loaded;
}

function update(id: string, patch: Partial<PendingPost>) {
  const current = entries.find(entry => entry.id === id);
  if (!current) return;
  const next = { ...current, ...patch };
  entries = entries.map(entry => (entry.id === id ? next : entry));
  notify();
  void persist(target => target.put(next));
}

function drop(id: string) {
  entries = entries.filter(entry => entry.id !== id);
  notify();
  void persist(target => target.remove(id));
}

function withTimeout<T>(work: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Network request timed out")), STEP_TIMEOUT_MS);
    Promise.resolve(work).then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

function dataUriToBlob(dataUri: string): Blob {
  const [header, body = ""] = dataUri.split(",");
  const type = /^data:([^;]+)/.exec(header)?.[1] || "image/jpeg";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

const alreadyStored = (error: { message?: string; statusCode?: string | number }) =>
  String(error.statusCode) === "409" || /already exists|duplicate/i.test(error.message ?? "");

async function publish(entry: PendingPost): Promise<"done" | "wait" | "skip" | "failed"> {
  try {
    const { data, error: sessionError } = await withTimeout(supabase.auth.getSession());
    if (sessionError) throw sessionError;
    // Another account (or none) is signed in: keep the post for its owner.
    if (data.session?.user.id !== entry.userId) return "skip";

    let mediaUrl = entry.mediaUrl;
    if (!mediaUrl) {
      if (typeof entry.media === "string" && !entry.media.startsWith("data:")) {
        mediaUrl = entry.media;
      } else {
        const blob = typeof entry.media === "string" ? dataUriToBlob(entry.media) : entry.media;
        const path = `${entry.userId}/${entry.id}.${entry.kind === "video" ? "webm" : "jpg"}`;
        const { error } = await withTimeout(supabase.storage.from("post-images").upload(path, blob, {
          contentType: entry.kind === "video" ? "video/webm" : blob.type || "image/jpeg",
          upsert: false,
        }));
        if (error && !alreadyStored(error)) throw error;
        mediaUrl = supabase.storage.from("post-images").getPublicUrl(path).data.publicUrl;
      }
      update(entry.id, { mediaUrl });
    }

    const { error } = await withTimeout(supabase.from("posts").insert({
      id: entry.id,
      user_id: entry.userId,
      image_url: mediaUrl,
      caption: entry.caption || null,
      collection_item_id: entry.collectionItemId || null,
    }));
    // 23505: an earlier attempt was accepted but its answer never arrived.
    if (error && error.code !== "23505") throw error;

    drop(entry.id);
    publishedListeners.forEach(listener => listener(entry));
    return "done";
  } catch (error) {
    if (isNetworkError(error)) return "wait";
    console.error("[outbox] Publicação recusada:", error);
    update(entry.id, { status: "failed", error: error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error) });
    return "failed";
  }
}

/** Send everything that is waiting; stops at the first network problem and resumes later. */
export function flushPostOutbox(): Promise<void> {
  if (flushing) {
    flushAgain = true;
    return flushing;
  }
  flushing = (async () => {
    await load();
    do {
      flushAgain = false;
      if (isOffline()) return;
      for (const id of entries.filter(entry => entry.status === "pending").map(entry => entry.id)) {
        const entry = entries.find(item => item.id === id);
        if (!entry || entry.status !== "pending") continue;
        if (await publish(entry) === "wait") return;
      }
    } while (flushAgain);
  })().finally(() => { flushing = undefined; });
  return flushing;
}

export function enqueuePost(input: Omit<PendingPost, "id" | "createdAt" | "status" | "mediaUrl" | "error">): PendingPost {
  const post: PendingPost = { ...input, id: crypto.randomUUID(), createdAt: Date.now(), status: "pending" };
  entries = [...entries, post];
  notify();
  void persist(target => target.put(post));
  void flushPostOutbox();
  return post;
}

/** Every car added to a garage is shared with the network, with no extra step. */
export function publishCollectionItem(item: { userId: string; collectionItemId: string; imageUrl?: string | null; itemTitle?: string }) {
  if (!item.imageUrl) return undefined;
  return enqueuePost({
    userId: item.userId,
    kind: "image",
    media: item.imageUrl,
    collectionItemId: item.collectionItemId,
    itemTitle: item.itemTitle,
    automatic: true,
  });
}

export function retryPendingPost(id: string) {
  update(id, { status: "pending", error: undefined });
  return flushPostOutbox();
}

export const discardPendingPost = (id: string) => drop(id);
export const getPendingPosts = () => entries;
export function subscribeToPendingPosts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function onPostPublished(listener: (post: PendingPost) => void) {
  publishedListeners.add(listener);
  return () => { publishedListeners.delete(listener); };
}

/** Resume waiting posts when the connection or the app comes back. */
export function startPostOutbox() {
  const flush = () => { void flushPostOutbox(); };
  const onVisible = () => { if (document.visibilityState === "visible") flush(); };
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", onVisible);
  const timer = setInterval(() => { if (entries.some(entry => entry.status === "pending")) flush(); }, RETRY_INTERVAL_MS);
  flush();
  return () => {
    window.removeEventListener("online", flush);
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(timer);
  };
}

/** Tests only: start from a clean outbox, optionally on a chosen device storage. */
export function resetPostOutboxForTests(next: OutboxStorage = noStorage) {
  storage = next;
  entries = [];
  loaded = undefined;
  flushing = undefined;
  flushAgain = false;
  listeners.clear();
  publishedListeners.clear();
}
