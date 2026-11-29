import { useCallback } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { deduplicateArticles, getNewsArticles } from "@/lib/api/news";
import { nextFeedOffset, uniqueFeedItems } from "@/lib/feedPagination";

const PAGE_SIZE = 15;

export const useNewsFeed = (category?: string | null, enabled = true) => {
  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ["feed-news", category || "all"],
    queryFn: ({ pageParam }) => getNewsArticles({ limit: PAGE_SIZE, offset: pageParam, category }),
    enabled,
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      nextFeedOffset(lastPageParam, PAGE_SIZE, lastPage.hasMore),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });

  const loadMore = useCallback(() => {
    if (!isFetchingNextPage && hasNextPage) void fetchNextPage();
  }, [isFetchingNextPage, hasNextPage, fetchNextPage]);

  return {
    articles: deduplicateArticles(uniqueFeedItems(data?.pages.map((page) => page.articles) || [])),
    loading: isLoading,
    loadingMore: isFetchingNextPage,
    hasMore: enabled && !!hasNextPage,
    loadMore,
  };
};
