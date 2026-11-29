import { ReactNode, useEffect, useRef } from 'react';
import { FeedCandidate } from '@/lib/feedPersonalization';

interface Props {
  candidate: FeedCandidate;
  onView: (candidate: FeedCandidate, interest: number) => Promise<void>;
  children: ReactNode;
}

export function ObservedFeedItem({ candidate, onView, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let visible = false;
    let viewTimer: ReturnType<typeof setTimeout> | undefined;
    let readingTimer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { clearTimeout(viewTimer); clearTimeout(readingTimer); };
    const unobstructed = () => {
      if (!document.elementFromPoint) return true;
      const bounds = element.getBoundingClientRect();
      const top = document.elementFromPoint(bounds.left + bounds.width / 2, Math.max(0, bounds.top) + Math.min(bounds.height, window.innerHeight - Math.max(0, bounds.top)) / 2);
      return !!top && element.contains(top);
    };
    const start = () => {
      clear();
      if (!visible || document.visibilityState !== 'visible') return;
      viewTimer = setTimeout(() => { if (unobstructed()) void onView(candidate, 1); }, 2000);
      readingTimer = setTimeout(() => { if (unobstructed()) void onView(candidate, 3); }, 8000);
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.6);
      start();
    }, { threshold: [0, 0.6] });
    observer.observe(element);
    document.addEventListener('visibilitychange', start);
    return () => { clear(); observer.disconnect(); document.removeEventListener('visibilitychange', start); };
  }, [candidate.key, onView]);
  return <div ref={ref} data-feed-key={candidate.key} onClickCapture={() => { void onView(candidate, 5); }}>{children}</div>;
}