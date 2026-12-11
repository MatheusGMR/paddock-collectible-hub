import { describe, expect, it } from "vitest";
import { isRecentNews, recentNewsFilter } from "@/lib/api/news";

const now = Date.parse("2026-12-11T12:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 864e5).toISOString();

describe("notícias atuais", () => {
  it("mantém notícias de até 7 dias e descarta as mais antigas", () => {
    expect(isRecentNews({ published_at: daysAgo(6.9) }, now)).toBe(true);
    expect(isRecentNews({ published_at: daysAgo(7.1) }, now)).toBe(false);
  });
  it("usa a data de coleta quando não há data de publicação", () => {
    expect(isRecentNews({ published_at: null, fetched_at: daysAgo(2) }, now)).toBe(true);
    expect(isRecentNews({ published_at: null, fetched_at: daysAgo(9) }, now)).toBe(false);
    expect(isRecentNews({ published_at: daysAgo(30), fetched_at: daysAgo(1) }, now)).toBe(false);
  });
  it("busca no servidor a partir de 7 dias atrás", () => {
    expect(recentNewsFilter(now)).toBe("published_at.gte.2026-12-04T12:00:00.000Z,and(published_at.is.null,fetched_at.gte.2026-12-04T12:00:00.000Z)");
  });
});
