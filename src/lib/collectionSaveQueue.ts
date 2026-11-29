// Keep uploads alive when their review unmounts, without overlapping photo work.
let tail: Promise<unknown> = Promise.resolve();
let pending = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

export const hasPendingCollectionSaves = () => pending > 0;
export function subscribeToCollectionSaves(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function enqueueCollectionSave<T>(save: () => Promise<T>): Promise<T> {
  pending++;
  notify();
  const result = tail.then(save).finally(() => {
    pending--;
    notify();
  });
  tail = result.catch(() => undefined);
  return result;
}