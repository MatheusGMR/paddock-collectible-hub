/** Yield between jobs so photo decoding never monopolizes the main thread. */
export const yieldBatchWork = () => new Promise<void>(resolve => setTimeout(resolve, 200));

export async function runBatchPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
  shouldAbort?: () => boolean,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length && !shouldAbort?.()) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
      await yieldBatchWork();
    }
  }));
  return results;
}