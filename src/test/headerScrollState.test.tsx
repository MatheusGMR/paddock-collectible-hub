import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppHeader } from "@/components/layout/AppHeader";
import { SCROLL_IDLE_MS } from "@/hooks/useScrollIdle";

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const header = () => document.querySelector("header.app-header") as HTMLElement;

describe("app header scroll state", () => {
  afterEach(cleanup);

  it("stays solid before the user scrolls", () => {
    render(<AppHeader title={<h1>Paddock</h1>} />);
    expect(header().dataset.scrolling).toBe("false");
  });

  it("goes see-through while the page is being scrolled", async () => {
    render(<AppHeader title={<h1>Paddock</h1>} />);

    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await nextFrame();
    });

    expect(header().dataset.scrolling).toBe("true");
  });

  it("turns solid again once the scroll settles", async () => {
    render(<AppHeader title={<h1>Paddock</h1>} />);

    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await nextFrame();
    });
    expect(header().dataset.scrolling).toBe("true");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, SCROLL_IDLE_MS + 60));
    });

    expect(header().dataset.scrolling).toBe("false");
  });
});
