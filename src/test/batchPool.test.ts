import { describe, expect, it, vi, afterEach } from 'vitest';
import { runBatchPool } from '@/lib/batchPool';
import { MAX_PHOTOS_PER_BATCH, PARALLEL_PROCESSING_LIMIT, COUNT_PARALLEL_LIMIT } from '@/components/profile/batch-upload/types';

afterEach(() => vi.useRealTimers());

describe('lote de fotos sem saturação', () => {
  it('processa dez fotos em ordem com no máximo dois trabalhos ativos', async () => {
    vi.useFakeTimers();
    let active = 0;
    let peak = 0;
    const photos = Array.from({ length: 10 }, (_, i) => i);
    const work = runBatchPool(photos, PARALLEL_PROCESSING_LIMIT, async n => {
      active++;
      peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 50));
      active--;
      return `foto-${n}`;
    });
    await vi.runAllTimersAsync();
    expect(await work).toEqual(photos.map(n => `foto-${n}`));
    expect(peak).toBe(2);
    expect(COUNT_PARALLEL_LIMIT).toBe(2);
    expect(MAX_PHOTOS_PER_BATCH).toBe(10);
  });

  it('aguarda 200 milissegundos antes de iniciar a próxima foto', async () => {
    vi.useFakeTimers();
    const worker = vi.fn(async n => n);
    const work = runBatchPool([1, 2], 1, worker);
    await vi.advanceTimersByTimeAsync(199);
    expect(worker).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(worker).toHaveBeenCalledTimes(2);
    await vi.runAllTimersAsync();
    expect(await work).toEqual([1, 2]);
  });

  it('cancelar preserva concluídas e não inicia novas fotos', async () => {
    vi.useFakeTimers();
    let canceled = false;
    const worker = vi.fn(async n => { canceled = true; return n; });
    const work = runBatchPool([1, 2, 3], 1, worker, () => canceled);
    await vi.runAllTimersAsync();
    const result = await work;
    expect(worker).toHaveBeenCalledTimes(1);
    expect(result[0]).toBe(1);
    expect(result[1]).toBeUndefined();
  });
});