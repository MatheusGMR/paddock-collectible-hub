import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { enqueueCollectionSave } from "@/lib/collectionSaveQueue";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

// One notice can recover every failed photo, even after the review was closed.
const failedSaves = new Map<symbol, () => Promise<string | void>>();
let failureNotice: ReturnType<typeof toast> | undefined;
export function retryFailedCollectionSaves() {
  return Promise.all([...failedSaves.values()].map(retry => retry()));
}

interface Options<T> {
  results: T[];
  userId?: string;
  onAccept: (index: number) => void;
  onRestore: (index: number) => void;
  onSaved?: () => void;
}

// Each task owns its photo snapshot, rather than an index in a later scan.
export function useBackgroundCollectionSave<T extends object>(options: Options<T>) {
  const latest = useRef(options);
  latest.current = options;
  const tasks = useRef(new WeakMap<T, () => Promise<string | void>>());
  const queryClient = useQueryClient();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  return (result: T, save: () => Promise<string | void>): Promise<string | void> => {
    const existing = tasks.current.get(result);
    if (existing) return existing();
    const userId = latest.current.userId;
    if (!userId) return Promise.resolve();
    let running: Promise<string | void> | undefined;
    let completed = false;
    let savedId: string | void;
    const taskId = Symbol();

    const updateReview = (accepted: boolean) => {
      const current = latest.current;
      if (!mounted.current || current.userId !== userId) return;
      const index = current.results.indexOf(result);
      if (index < 0) return;
      if (accepted) current.onAccept(index);
      else current.onRestore(index);
    };

    const run = (): Promise<string | void> => {
      if (running) return running;
      if (completed) return Promise.resolve(savedId);
      updateReview(true);
      running = enqueueCollectionSave(async () => {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user.id !== userId) {
          throw new Error("Entre na mesma conta para concluir a adição deste carrinho.");
        }
        return save();
      }).then((id) => {
        completed = true;
        savedId = id;
        failedSaves.delete(taskId);
        if (failedSaves.size === 0) failureNotice?.dismiss();
        void queryClient.invalidateQueries({ queryKey: ["own-profile", userId] });
        if (mounted.current && latest.current.userId === userId) latest.current.onSaved?.();
        return id;
      }, (error: unknown) => {
        updateReview(false);
        failedSaves.set(taskId, run);
        failureNotice = toast({
          title: "Não foi possível adicionar o carrinho",
          description: error instanceof Error ? error.message : "A foto foi preservada. Tente novamente.",
          variant: "destructive",
          duration: Infinity,
          action: <ToastAction altText="Tentar adicionar os carrinhos pendentes novamente" onClick={() => { void retryFailedCollectionSaves(); }}>Tentar novamente</ToastAction>,
        });
      }).finally(() => { running = undefined; });
      return running;
    };
    tasks.current.set(result, run);
    return run();
  };
}