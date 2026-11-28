import { useEffect, useState } from "react";

/** How long the screen must stay still before the header island grows back. */
export const SCROLL_IDLE_MS = 170;

/**
 * Pure rule behind the header island: the bar stays compact while a scroll
 * happened inside the idle window, and expands again once it has passed.
 */
export const isScrollActiveAt = (
  lastScrollAt: number,
  now: number,
  idleMs: number = SCROLL_IDLE_MS,
): boolean => lastScrollAt > 0 && now - lastScrollAt < idleMs;

/** True while the page is being scrolled, false once it settles. */
export const useScrollIdle = (idleMs: number = SCROLL_IDLE_MS) => {
  const [isScrolling, setIsScrolling] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    let frame = 0;

    const settle = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        setIsScrolling(false);
      }, idleMs);
    };

    const onScroll = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        setIsScrolling(true);
        settle();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [idleMs]);

  return isScrolling;
};
