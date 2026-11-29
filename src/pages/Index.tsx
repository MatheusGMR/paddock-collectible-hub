import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import { FeedHeader } from "@/components/feed/FeedHeader";
import { PostCard } from "@/components/feed/PostCard";
import { FeedNewsCard } from "@/components/feed/FeedNewsCard";
import { PullToRefreshIndicator } from "@/components/feed/PullToRefreshIndicator";
import { FeedContentFilter, FeedFilter } from "@/components/feed/FeedContentFilter";
import { useFeedPosts, FeedPost } from "@/hooks/useFeedPosts";
import { useFeaturedCuriosity } from "@/hooks/useFeaturedCuriosity";
import { useNewsFeed } from "@/hooks/useNewsFeed";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { Loader2, Inbox } from "lucide-react";
import { NewsArticle } from "@/lib/api/news";
import { useScreenTips } from "@/hooks/useScreenTips";

type FeedItem =
  | { type: "post"; data: FeedPost }
  | { type: "news"; data: NewsArticle };

const Index = () => {
  useScreenTips("feed", 500);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>(() => {
    return (localStorage.getItem("paddock-feed-filter") as FeedFilter) || "all";
  });
  const { posts, loading, loadingMore: loadingMorePosts, error, hasMore: hasMorePosts, loadMore: loadMorePosts, refetch } = useFeedPosts();
  const { curiosity, loading: curiosityLoading, refresh: refreshCuriosity } = useFeaturedCuriosity();
  const newsCategory = feedFilter === "collectibles" || feedFilter === "motorsport" || feedFilter === "cars" ? feedFilter : null;
  const {
    articles: newsArticles,
    loading: newsLoading,
    loadingMore: loadingMoreNews,
    hasMore: hasMoreNews,
    loadMore: loadMoreNews,
  } = useNewsFeed(newsCategory, feedFilter !== "posts_only");
  const hasMore = hasMorePosts || hasMoreNews;
  const loadingMore = loadingMorePosts || loadingMoreNews;
  const loadMore = useCallback(() => {
    loadMorePosts();
    loadMoreNews();
  }, [loadMorePosts, loadMoreNews]);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement | null>(null);
  
  // Pull to refresh
  const { pullDistance, isRefreshing, containerRef } = usePullToRefresh({
    onRefresh: async () => {
      await new Promise(resolve => setTimeout(resolve, 300));
      refetch();
      refreshCuriosity();
    },
    threshold: 80,
  });
  

  // Stable refs for observer
  const hasMoreRef = useRef(hasMore);
  const loadingMoreRef = useRef(loadingMore);
  const loadMoreRef = useRef(loadMore);
  
  useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);
  useEffect(() => { loadingMoreRef.current = loadingMore; }, [loadingMore]);
  useEffect(() => { loadMoreRef.current = loadMore; }, [loadMore]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMoreRef.current && !loadingMoreRef.current) {
          loadMoreRef.current();
        }
      },
      { threshold: 0.1, rootMargin: "100px" }
    );
    observerRef.current = observer;
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const observer = observerRef.current;
    const trigger = loadMoreTriggerRef.current;
    if (observer && trigger) {
      observer.observe(trigger);
      return () => observer.unobserve(trigger);
    }
  }, [posts.length, newsArticles.length, feedFilter]);

  // Transform curiosity into a post format
  const curiosityAsPost: FeedPost | null = useMemo(() => {
    if (!curiosity) return null;
    return {
      id: `curiosity-${curiosity.id}`,
      collectionItemId: curiosity.id,
      user: {
        id: undefined,
        username: "Coleções de Destaque",
        avatar: "https://api.dicebear.com/7.x/shapes/svg?seed=destaque&backgroundColor=f59e0b",
      },
      image: curiosity.imageUrl,
      caption: `Da coleção de @${curiosity.owner.username}`,
      historicalFact: curiosity.historicalFact,
      likes: 0,
      comments: 0,
      item: {
        brand: curiosity.carBrand,
        model: curiosity.carModel,
        year: curiosity.carYear,
        scale: curiosity.scale,
        manufacturer: curiosity.manufacturer,
      },
      createdAt: "Destaque",
      topComment: null,
      isFromFollowing: false,
      isCuriosity: true,
      originalOwner: {
        id: curiosity.owner.id,
        username: curiosity.owner.username,
      },
    };
  }, [curiosity]);

  const handleFilterChange = useCallback((filter: FeedFilter) => {
    setFeedFilter(filter);
    localStorage.setItem("paddock-feed-filter", filter);
  }, []);

  // Filter news by category
  const filteredNews = useMemo(() => {
    if (feedFilter === "posts_only") return [];
    if (feedFilter === "all") return newsArticles;
    return newsArticles.filter((a) => a.category === feedFilter);
  }, [newsArticles, feedFilter]);

  // Whether to show posts based on filter
  const showPosts = feedFilter === "all" || feedFilter === "posts_only";

  // Build unified feed: interleave 1 news every 3 posts (or after fewer if not enough posts)
  const unifiedFeed: FeedItem[] = useMemo(() => {
    const items: FeedItem[] = [];
    const visiblePosts = showPosts ? posts : [];
    let newsIndex = 0;

    // Category-only mode: show only news from that category
    if (!showPosts) {
      if (curiosityAsPost) {
        items.push({ type: "post", data: curiosityAsPost });
      }
      filteredNews.forEach(article => {
        items.push({ type: "news", data: article });
      });
      return items;
    }

    const curiosityPosition = curiosityAsPost && visiblePosts.length > 0
      ? Math.min(5, visiblePosts.length)
      : -1;
    const hash = curiosity?.id?.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) || 0;
    const actualCuriosityPos = curiosityPosition > 0 ? (hash % curiosityPosition) + 1 : -1;

    // If no posts, show news directly
    if (visiblePosts.length === 0) {
      if (curiosityAsPost) {
        items.push({ type: "post", data: curiosityAsPost });
      }
      filteredNews.forEach(article => {
        items.push({ type: "news", data: article });
      });
      return items;
    }

    for (let i = 0; i < visiblePosts.length; i++) {
      items.push({ type: "post", data: visiblePosts[i] });

      if (i + 1 === actualCuriosityPos && curiosityAsPost) {
        items.push({ type: "post", data: curiosityAsPost });
      }

      const shouldInsertNews = (i + 1) % 3 === 0 || (visiblePosts.length < 3 && i === visiblePosts.length - 1);
      if (shouldInsertNews && newsIndex < filteredNews.length) {
        items.push({ type: "news", data: filteredNews[newsIndex] });
        newsIndex++;
      }
    }

    // Once posts run out, keep showing every remaining loaded article so the
    // observer can request the next news page instead of leaving hidden items.
    while (newsIndex < filteredNews.length) {
      items.push({ type: "news", data: filteredNews[newsIndex] });
      newsIndex++;
    }

    return items;
  }, [posts, filteredNews, curiosityAsPost, curiosity?.id, showPosts]);

  return (
    <div ref={containerRef} className="min-h-screen">
      <FeedHeader />
      
      <PullToRefreshIndicator 
        pullDistance={pullDistance} 
        isRefreshing={isRefreshing} 
      />
      
      <FeedContentFilter value={feedFilter} onChange={handleFilterChange} />
      
      {(loading || newsLoading) && !isRefreshing ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <p className="text-muted-foreground">{error}</p>
        </div>
      ) : posts.length === 0 && !curiosityAsPost && filteredNews.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <Inbox className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <p className="text-lg font-medium text-foreground mb-2">
            Nenhum post ainda
          </p>
          <p className="text-sm text-muted-foreground">
            Escaneie um carrinho e compartilhe na rede!
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {unifiedFeed.map((item) => (
              <div key={item.type === "post" ? item.data.id : `news-${(item.data as NewsArticle).id}`}>
              {item.type === "post" ? (
                <PostCard post={item.data as FeedPost} />
              ) : (
                <FeedNewsCard article={item.data as NewsArticle} />
              )}
            </div>
          ))}
          
          {/* Infinite scroll trigger */}
          <div ref={loadMoreTriggerRef} className="py-8 flex justify-center">
            {loadingMore ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : hasMore ? (
              <div className="h-1" /> 
            ) : posts.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Calma piloto, logo menos te envio mais.
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default Index;
