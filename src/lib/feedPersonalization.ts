export interface FeedHistoryEntry {
  key: string;
  topics: string[];
  interest: number;
  viewedAt: string;
}

export interface FeedCandidate {
  key: string;
  topics: string[];
}

export const topic = (kind: string, value?: string | null) =>
  value ? `${kind}:${value.toLocaleLowerCase('pt-BR').trim()}`.slice(0, 150) : '';

export function interestScores(history: FeedHistoryEntry[], now = Date.now()) {
  const scores = new Map<string, number>();
  for (const entry of history) {
    // Older interests gradually lose weight without forgetting seen content.
    const ageDays = Math.max(0, (now - Date.parse(entry.viewedAt)) / 86400000);
    const weight = entry.interest / (1 + ageDays / 30);
    for (const tag of entry.topics) scores.set(tag, (scores.get(tag) || 0) + weight);
  }
  return scores;
}

export function personalizeFeed<T extends FeedCandidate>(items: T[], history: FeedHistoryEntry[]): T[] {
  const seen = new Set(history.map(entry => entry.key));
  const unique = new Set<string>();
  const unread = items.filter(item => {
    if (seen.has(item.key) || unique.has(item.key)) return false;
    unique.add(item.key);
    return true;
  });
  const scores = interestScores(history);
  const score = (item: T) => item.topics.reduce((sum, tag) => sum + (scores.get(tag) || 0), 0);
  const result: T[] = [];
  // Rank fixed batches, so loading older pages cannot reorder existing cards.
  for (let offset = 0; offset < unread.length; offset += 15) {
    const batch = unread.slice(offset, offset + 15);
    const ranked = [...batch].sort((a, b) => score(b) - score(a));
    while (ranked.length) {
      // Keep room for discovery rather than trapping the collector in one topic.
      const discovery = result.length % 4 === 3;
      const next = discovery ? batch.find(item => ranked.includes(item)) : ranked[0];
      if (!next) break;
      result.push(next);
      ranked.splice(ranked.indexOf(next), 1);
    }
  }
  return result;
}