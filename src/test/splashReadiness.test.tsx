import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SplashScreen } from "@/components/SplashScreen";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SplashScreen readiness", () => {
  it("does not open the app before its session and initial screen are ready", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const { rerender } = render(<SplashScreen ready={false} minimumDuration={450} onComplete={onComplete} />);

    act(() => { vi.advanceTimersByTime(2000); });
    expect(onComplete).not.toHaveBeenCalled();

    rerender(<SplashScreen ready minimumDuration={450} onComplete={onComplete} />);
    act(() => { vi.advanceTimersByTime(629); });
    expect(onComplete).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(1); });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
