import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { retryFailedCollectionSaves, useBackgroundCollectionSave } from "@/hooks/useBackgroundCollectionSave";
import { hasPendingCollectionSaves } from "@/lib/collectionSaveQueue";

const mocks = vi.hoisted(() => ({ toast: vi.fn(), getSession: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: mocks.getSession } } }));

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function setup(results: object[]) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const onAccept = vi.fn();
  const onRestore = vi.fn();
  const hook = renderHook(
    ({ items }) => useBackgroundCollectionSave({ results: items, userId: "collector", onAccept, onRestore }),
    { initialProps: { items: results }, wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> },
  );
  return { ...hook, onAccept, onRestore, invalidate };
}

beforeEach(() => {
  mocks.toast.mockReset();
  mocks.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: "collector" } } } });
});
afterEach(cleanup);

describe("adições silenciosas em segundo plano", () => {
  it("libera duas decisões imediatamente sem aguardar os salvamentos e sem notificações de sucesso", async () => {
    const first = { photo: "original-1" };
    const second = { photo: "original-2" };
    const firstSave = deferred<string>();
    const secondSave = vi.fn(async () => "item-2");
    const hook = setup([first, second]);
    let a: Promise<string | void> = Promise.resolve();
    let b: Promise<string | void> = Promise.resolve();
    act(() => {
      a = hook.result.current(first, () => firstSave.promise);
      b = hook.result.current(second, secondSave);
    });
    expect(hook.onAccept.mock.calls).toEqual([[0], [1]]);
    expect(secondSave).not.toHaveBeenCalled();
    expect(hasPendingCollectionSaves()).toBe(true);
    await act(async () => { firstSave.resolve("item-1"); await Promise.all([a, b]); });
    expect(secondSave).toHaveBeenCalledTimes(1);
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(hasPendingCollectionSaves()).toBe(false);
    expect(hook.invalidate).toHaveBeenCalledWith({ queryKey: ["own-profile", "collector"] });
  });

  it("um toque duplicado não salva duas cópias do mesmo carrinho", async () => {
    const item = {};
    const pending = deferred<string>();
    const save = vi.fn(() => pending.promise);
    const hook = setup([item]);
    let a: Promise<string | void> = Promise.resolve();
    let b: Promise<string | void> = Promise.resolve();
    act(() => { a = hook.result.current(item, save); b = hook.result.current(item, save); });
    expect(hook.onAccept).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve("saved"); await Promise.all([a, b]); });
    await act(async () => { await hook.result.current(item, save); });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("uma falha devolve o item à revisão e só repete o envio por escolha explícita", async () => {
    const item = { original: "full-frame", crop: "chosen-frame" };
    const save = vi.fn().mockRejectedValueOnce(new Error("Sem conexão")).mockResolvedValueOnce("saved");
    const hook = setup([item]);
    await act(async () => { await hook.result.current(item, () => save(item)); });
    expect(hook.onRestore).toHaveBeenCalledWith(0);
    expect(save).toHaveBeenCalledTimes(1);
    const failure = mocks.toast.mock.calls[0][0];
    await act(async () => { failure.action.props.onClick(); await hook.result.current(item, () => save(item)); });
    expect(save.mock.calls).toEqual([[item], [item]]);
    expect(hook.onAccept).toHaveBeenCalledTimes(2);
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it("continuar com outro lote não aplica o resultado atrasado ao novo índice", async () => {
    const oldItem = {};
    const pending = deferred<string>();
    const hook = setup([oldItem]);
    let save: Promise<string | void> = Promise.resolve();
    act(() => { save = hook.result.current(oldItem, () => pending.promise); });
    hook.rerender({ items: [{}] });
    await act(async () => { pending.resolve("old-saved"); await save; });
    expect(hook.onAccept.mock.calls).toEqual([[0]]);
    expect(hook.onRestore).not.toHaveBeenCalled();
  });

  it("sair da revisão não cancela o envio e a coleção é atualizada após a confirmação", async () => {
    const item = {};
    const pending = deferred<string>();
    const hook = setup([item]);
    let save: Promise<string | void> = Promise.resolve();
    act(() => { save = hook.result.current(item, () => pending.promise); });
    hook.unmount();
    pending.resolve("saved-after-close");
    expect(await save).toBe("saved-after-close");
    expect(hook.invalidate).toHaveBeenCalledWith({ queryKey: ["own-profile", "collector"] });
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("preserva todas as fotos que falharam após sair da revisão, mesmo com um único aviso", async () => {
    const first = { photo: "full-frame-1" };
    const second = { photo: "full-frame-2" };
    const a = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce("saved-1");
    const b = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce("saved-2");
    const hook = setup([first, second]);
    let pendingA: Promise<string | void> = Promise.resolve();
    let pendingB: Promise<string | void> = Promise.resolve();
    act(() => {
      pendingA = hook.result.current(first, () => a(first.photo));
      pendingB = hook.result.current(second, () => b(second.photo));
    });
    hook.unmount();
    await Promise.all([pendingA, pendingB]);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(hook.onRestore).not.toHaveBeenCalled();
    await retryFailedCollectionSaves();
    expect(a.mock.calls).toEqual([["full-frame-1"], ["full-frame-1"]]);
    expect(b.mock.calls).toEqual([["full-frame-2"], ["full-frame-2"]]);
  });

  it("não envia fotos se a conta mudou enquanto o trabalho aguardava na fila", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "another-collector" } } } });
    const item = {};
    const save = vi.fn(async () => "saved");
    const hook = setup([item]);
    await act(async () => { await hook.result.current(item, save); });
    expect(save).not.toHaveBeenCalled();
    expect(hook.onRestore).toHaveBeenCalledWith(0);
  });
});