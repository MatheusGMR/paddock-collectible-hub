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
import { useFeedPersonalization, usePersonalizedItems } from "@/hooks/useFeedPersonalization";
import { ObservedFeedItem } from "@/components/feed/ObservedFeedItem";
import { topic } from "@/lib/feedPersonalization";
import { PendingPosts } from "@/components/feed/PendingPosts";

type FeedItem =
  | { type: "post"; data: FeedPost }
  | { type: "news"; data: NewsArticle };

const postCandidate = (post: FeedPost) => ({
  key: post.collectionItemId ? `collection:${post.collectionItemId}` : `post:${post.id}`,
  topics: [topic('brand', post.item?.brand), topic('maker', post.item?.manufacturer), topic('scale', post.item?.scale), topic('collector', post.user.id || post.originalOwner?.id)].filter(Boolean),
  data: post,
});
const newsCandidate = (article: NewsArticle) => ({
  key: `news:${article.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/).slice(0, 6).join(' ')}`,
  topics: [topic('category', article.category), topic('subcategory', article.subcategory), topic('source', article.source_name), ...(article.tags || []).slice(0, 12).map(tag => topic('tag', tag))].filter(Boolean),
  data: article,
});

const Index = () => {
  useScreenTips("feed", 500);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>(() => {
    return (localStorage.getItem("paddock-feed-filter") as FeedFilter) || "all";
  });
  const { posts, loading, loadingMore: loadingMorePosts, error, hasMore: hasMorePosts, loadMore: loadMorePosts, refetch } = useFeedPosts();
  const personalization = useFeedPersonalization();
  const { curiosity, loading: curiosityLoading, refresh: refreshCuriosity } = useFeaturedCuriosity();
  const newsCategory = feedFilter === "collectibles" || feedFilter === "motorsport" || feedFilter === "cars" ? feedFilter : null;
  const {
    articles: newsArticles,
    loading: newsLoading,
    loadingMore: loadingMoreNews,
    hasMore: hasMoreNews,
    loadMore: loadMoreNews,
  } = useNewsFeed(newsCategory, feedFilter !== "posts_only");
  const showPosts = feedFilter === "all" || feedFilter === "posts_only";
  const hasMore = (showPosts && hasMorePosts) || hasMoreNews;
  const loadingMore = loadingMorePosts || loadingMoreNews;
  const loadMore = useCallback(() => {
    if (showPosts) loadMorePosts();
    loadMoreNews();
  }, [loadMorePosts, loadMoreNews, showPosts]);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement | null>(null);
  
  // Pull to refresh
  const { pullDistance, isRefreshing, containerRef } = usePullToRefresh({
    onRefresh: async () => {
      await new Promise(resolve => setTimeout(resolve, 300));
      await Promise.all([refetch(), personalization.refresh()]);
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

  const scope = `${personalization.userId}:${feedFilter}`;
  const ready = !personalization.loading && !personalization.error;
  const personalizedPosts = usePersonalizedItems(posts.map(postCandidate), personalization.history, scope, ready);
  const personalizedNews = usePersonalizedItems(filteredNews.map(newsCandidate), personalization.history, scope, ready);
  const unseenCuriosity = curiosityAsPost &&
    !personalization.history.some(entry => entry.key === postCandidate(curiosityAsPost).key) &&
    !personalizedPosts.some(entry => entry.key === postCandidate(curiosityAsPost).key) ? curiosityAsPost : null;
  // Skip fully read pages automatically; an empty filtered page is not the end.
  useEffect(() => {
    if (ready && !loading && !newsLoading && !loadingMore && hasMore &&
      (showPosts ? personalizedPosts.length : 0) + personalizedNews.length < 8) loadMore();
  }, [ready, loading, newsLoading, loadingMore, hasMore, showPosts, personalizedPosts.length, personalizedNews.length, posts.length, newsArticles.length, loadMore]);

  // Build unified feed: interleave 1 news every 3 posts (or after fewer if not enough posts)
  const unifiedFeed: FeedItem[] = useMemo(() => {
    const items: FeedItem[] = [];
    const visiblePosts = showPosts ? personalizedPosts.map(item => item.data) : [];
    const availableNews = personalizedNews.map(item => item.data);
    const curiosityAsPost = unseenCuriosity;
    let newsIndex = 0;

    // Category-only mode: show only news from that category
    if (!showPosts) {
      if (curiosityAsPost) {
        items.push({ type: "post", data: curiosityAsPost });
      }
      availableNews.forEach(article => {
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
      availableNews.forEach(article => {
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
      if (shouldInsertNews && newsIndex < availableNews.length) {
        items.push({ type: "news", data: availableNews[newsIndex] });
        newsIndex++;
      }
    }

    // Once posts run out, keep showing every remaining loaded article so the
    // observer can request the next news page instead of leaving hidden items.
    while (newsIndex < availableNews.length) {
      items.push({ type: "news", data: availableNews[newsIndex] });
      newsIndex++;
    }

    return items;
  }, [personalizedPosts, personalizedNews, unseenCuriosity, curiosity?.id, showPosts]);

  return (
    <div ref={containerRef} className="min-h-screen">
      <FeedHeader />
      
      <PullToRefreshIndicator 
        pullDistance={pullDistance} 
        isRefreshing={isRefreshing} 
      />
      
      <FeedContentFilter value={feedFilter} onChange={handleFilterChange} />
      {showPosts && <PendingPosts />}
      
      {(loading || newsLoading || personalization.loading) && !isRefreshing ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : error || personalization.error ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <p className="text-muted-foreground">{error || 'Não consegui preparar seu feed. Tente novamente em instantes.'}</p>
        </div>
      ) : unifiedFeed.length === 0 && !hasMore && !loadingMore ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <Inbox className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <p className="text-lg font-medium text-foreground mb-2">
            Calma piloto, logo menos te envio mais.
          </p>
          {personalization.history.length === 0 && <p className="text-sm text-muted-foreground">
            Escaneie um carrinho e compartilhe na rede!
          </p>}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {unifiedFeed.map((item) => (
              <ObservedFeedItem key={item.type === "post" ? item.data.id : `news-${item.data.id}`} candidate={item.type === 'post' ? postCandidate(item.data) : newsCandidate(item.data)} onView={personalization.record}>
              {item.type === "post" ? (
                <PostCard post={item.data as FeedPost} />
              ) : (
                <FeedNewsCard article={item.data as NewsArticle} />
              )}
            </ObservedFeedItem>
          ))}
          
          {/* Infinite scroll trigger */}
          <div ref={loadMoreTriggerRef} className="py-8 flex justify-center">
            {loadingMore ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : hasMore ? (
              <div className="h-1" /> 
            ) : unifiedFeed.length > 0 ? (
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
