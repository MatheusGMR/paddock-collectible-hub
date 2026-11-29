import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObservedFeedItem } from '@/components/feed/ObservedFeedItem';

let notify: IntersectionObserverCallback;
class Observer {
  constructor(callback: IntersectionObserverCallback) { notify = callback; }
  observe() {}
  disconnect() {}
}
const visibility = (ratio: number) => notify([{ isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], {} as IntersectionObserver);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('visualização real do conteúdo', () => {
  it('não considera uma passagem rápida como leitura e registra permanência', () => {
    vi.useFakeTimers();
    vi.stubGlobal('IntersectionObserver', Observer);
    const onView = vi.fn().mockResolvedValue(undefined);
    const candidate = { key: 'post:1', topics: ['brand:ferrari'] };
    render(<ObservedFeedItem candidate={candidate} onView={onView}>conteúdo</ObservedFeedItem>);
    visibility(0.7);
    vi.advanceTimersByTime(500);
    visibility(0);
    vi.advanceTimersByTime(8000);
    expect(onView).not.toHaveBeenCalled();
    visibility(0.7);
    vi.advanceTimersByTime(2000);
    expect(onView).toHaveBeenCalledWith(candidate, 1);
    vi.advanceTimersByTime(6000);
    expect(onView).toHaveBeenCalledWith(candidate, 3);
  });
});