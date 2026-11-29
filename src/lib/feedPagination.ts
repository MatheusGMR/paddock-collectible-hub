export const uniqueFeedItems = <T extends { id: string }>(pages: T[][]): T[] => {
  const unique = new Map<string, T>();
  for (const page of pages) {
    for (const item of page) {
      if (!unique.has(item.id)) unique.set(item.id, item);
    }
  }
  return [...unique.values()];
};

export const nextFeedOffset = (currentOffset: number, pageSize: number, hasMore: boolean): number | undefined =>
  hasMore ? currentOffset + pageSize : undefined;
