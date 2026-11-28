import { describe, it, expect } from "vitest";
import { isScrollActiveAt, SCROLL_IDLE_MS } from "../hooks/useScrollIdle";

describe("footer island scroll behaviour", () => {
  it("stays expanded before the user scrolls", () => {
    expect(isScrollActiveAt(0, 1000)).toBe(false);
  });

  it("shrinks while the screen is scrolling", () => {
    expect(isScrollActiveAt(1000, 1000)).toBe(true);
    expect(isScrollActiveAt(1000, 1000 + SCROLL_IDLE_MS - 1)).toBe(true);
  });

  it("expands again once the scroll stops", () => {
    expect(isScrollActiveAt(1000, 1000 + SCROLL_IDLE_MS)).toBe(false);
    expect(isScrollActiveAt(1000, 1000 + SCROLL_IDLE_MS + 500)).toBe(false);
  });

  it("settles fast enough to feel immediate but not twitchy", () => {
    expect(SCROLL_IDLE_MS).toBeGreaterThanOrEqual(120);
    expect(SCROLL_IDLE_MS).toBeLessThanOrEqual(250);
  });
});
