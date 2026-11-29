import { describe, expect, it } from "vitest";
import { nextFeedOffset, uniqueFeedItems } from "@/lib/feedPagination";

describe("feed pagination", () => {
  it("keeps only the first occurrence when separate pages contain the same item", () => {
    const first = { id: "post-1", title: "original" };
    const result = uniqueFeedItems([
      [first, { id: "post-2", title: "segundo" }],
      [{ id: "post-1", title: "duplicado" }, { id: "post-3", title: "terceiro" }],
    ]);

    expect(result).toEqual([first, { id: "post-2", title: "segundo" }, { id: "post-3", title: "terceiro" }]);
  });

  it("advances by the full page while more content exists and stops at the real end", () => {
    expect(nextFeedOffset(0, 15, true)).toBe(15);
    expect(nextFeedOffset(15, 15, true)).toBe(30);
    expect(nextFeedOffset(30, 15, false)).toBeUndefined();
  });
});
