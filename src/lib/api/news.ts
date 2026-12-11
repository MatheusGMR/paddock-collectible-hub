import { supabase } from '@/integrations/supabase/client';

// O texto integral da notícia chega a centenas de KB e nenhuma tela o exibe: as listas não o baixam.
const NEWS_LIST_COLUMNS = 'id,title,summary,image_url,source_url,source_name,source_logo,category,subcategory,published_at,fetched_at,language,tags,is_featured,view_count,is_launch' as '*';

export interface NewsArticle {
  id: string;
  title: string;
  summary: string | null;
  content: string | null;
  image_url: string | null;
  source_url: string;
  source_name: string;
  source_logo: string | null;
  category: string;
  subcategory: string | null;
  published_at: string | null;
  fetched_at: string;
  language: string;
  tags: string[] | null;
  is_featured: boolean;
  view_count: number;
}

export interface NewsPreferences {
  id: string;
  user_id: string;
  categories: string[];
  subcategories: string[] | null;
  sources: string[] | null;
  language: string;
  notifications_enabled: boolean;
}

export interface NewsSource {
  id: string;
  name: string;
  code: string;
  url: string;
  rss_url: string | null;
  logo_url: string | null;
  category: string;
  language: string;
  is_active: boolean;
  fetch_method: string;
}

// Valid categories (excluding aeromodeling and planes)
const VALID_CATEGORIES = ['collectibles', 'motorsport', 'cars'];

// Normalize title for duplicate detection
function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^a-z0-9\s]/g, '') // Remove special chars
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 6) // Compare first 6 words
    .join(' ');
}

// Check if two articles are duplicates
function areDuplicates(a: NewsArticle, b: NewsArticle): boolean {
  const normA = normalizeTitle(a.title);
  const normB = normalizeTitle(b.title);
  
  // Check for significant overlap
  if (normA === normB) return true;
  
  // Check if one contains the other (for shortened titles)
  if (normA.includes(normB) || normB.includes(normA)) return true;
  
  // Check word overlap (if 70%+ words match, likely duplicate)
  const wordsA = normA.split(' ');
  const wordsB = normB.split(' ');
  const commonWords = wordsA.filter(w => wordsB.includes(w) && w.length > 3);
  const overlapRatio = commonWords.length / Math.min(wordsA.length, wordsB.length);
  
  return overlapRatio >= 0.7;
}

// Remove duplicate articles, keeping Portuguese version when available
// O feed só mostra notícias dos últimos 7 dias; sem data de publicação, vale a data em que foi coletada.
export const NEWS_MAX_AGE_DAYS = 7;
const newsCutoff = (now = Date.now()) => new Date(now - NEWS_MAX_AGE_DAYS * 864e5).toISOString();
export const recentNewsFilter = (now = Date.now()) =>
  `published_at.gte.${newsCutoff(now)},and(published_at.is.null,fetched_at.gte.${newsCutoff(now)})`;
export const isRecentNews = (article: { published_at?: string | null; fetched_at?: string | null }, now = Date.now()) => {
  const date = article.published_at || article.fetched_at;
  return Boolean(date) && new Date(date as string).getTime() >= now - NEWS_MAX_AGE_DAYS * 864e5;
};

export function deduplicateArticles(articles: NewsArticle[]): NewsArticle[] {
  const seen: NewsArticle[] = [];
  
  for (const article of articles) {
    const duplicate = seen.find(s => areDuplicates(s, article));
    
    if (!duplicate) {
      seen.push(article);
    } else if (article.language === 'pt' && duplicate.language !== 'pt') {
      // Replace with Portuguese version
      const idx = seen.indexOf(duplicate);
      seen[idx] = article;
    }
    // If duplicate exists and current isn't Portuguese, skip it
  }
  
  return seen;
}

// Fetch news articles from database with Portuguese priority and deduplication
export async function getNewsArticles(options: {
  category?: string | null;
  language?: string;
  limit?: number;
  offset?: number;
  search?: string;
}): Promise<{ articles: NewsArticle[]; hasMore: boolean }> {
  const { category, limit = 20, offset = 0, search } = options;
  
  // Fetch more articles to account for deduplication
  const fetchLimit = limit * 2;
  
  // If a specific category is selected, fetch normally
  if (category) {
    // Fetch Portuguese articles first - only with images
    let ptQuery = supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .eq('category', category)
      .eq('language', 'pt')
      .not('image_url', 'is', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('fetched_at', { ascending: false })
      .range(offset, offset + fetchLimit);
    
    if (search) {
      ptQuery = ptQuery.or(`title.ilike.%${search}%,summary.ilike.%${search}%`);
    }
    
    // Fetch English articles as fallback - only with images
    let enQuery = supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .eq('category', category)
      .eq('language', 'en')
      .not('image_url', 'is', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('fetched_at', { ascending: false })
      .range(offset, offset + fetchLimit);
    
    if (search) {
      enQuery = enQuery.or(`title.ilike.%${search}%,summary.ilike.%${search}%`);
    }
    
    const [ptResult, enResult] = await Promise.all([ptQuery, enQuery]);
    
    if (ptResult.error) {
      console.error('Error fetching PT news:', ptResult.error);
      throw ptResult.error;
    }
    
    // Combine: Portuguese first, then English
    const combined = [...(ptResult.data || []), ...(enResult.data || [])];
    
    // Remove duplicates
    const deduplicated = deduplicateArticles(combined);
    
    // Sort by date, Portuguese first for same date
    const sorted = deduplicated.sort((a, b) => {
      const dateA = a.published_at ? new Date(a.published_at).getTime() : 0;
      const dateB = b.published_at ? new Date(b.published_at).getTime() : 0;
      
      // If same day, prioritize Portuguese
      if (Math.abs(dateA - dateB) < 86400000) { // Within 24h
        if (a.language === 'pt' && b.language !== 'pt') return -1;
        if (b.language === 'pt' && a.language !== 'pt') return 1;
      }
      
      return dateB - dateA;
    });
    
    // Deduplication can leave exactly `limit` visible items even when both
    // language queries confirm that older articles still exist.
    const rawResultCount = (ptResult.data?.length || 0) + (enResult.data?.length || 0);
    return {
      articles: sorted.slice(0, limit),
      hasMore: rawResultCount > fetchLimit,
    };
  }
  
  // For "all" category, fetch balanced from each category with PT priority
  // We maintain strict category balance by interleaving, not sorting by date globally
  const perCategory = Math.ceil((limit * 2) / 3); // Fetch more per category for deduplication
  const categoryOffset = Math.floor(offset / 3);
  
  const fetchCategory = async (cat: string) => {
    // Fetch Portuguese first - only with images
    const ptQuery = supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .eq('category', cat)
      .eq('language', 'pt')
      .not('image_url', 'is', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('fetched_at', { ascending: false })
      .range(categoryOffset, categoryOffset + perCategory);
    
    // Fetch English as fallback - only with images
    const enQuery = supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .eq('category', cat)
      .eq('language', 'en')
      .not('image_url', 'is', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('fetched_at', { ascending: false })
      .range(categoryOffset, categoryOffset + perCategory);
    
    const [ptResult, enResult] = await Promise.all([ptQuery, enQuery]);
    
    // Combine and deduplicate within category
    const combined = [...(ptResult.data || []), ...(enResult.data || [])];
    const deduplicated = deduplicateArticles(combined);
    
    // Sort by date within category, Portuguese priority
    const articles = deduplicated.sort((a, b) => {
      const dateA = a.published_at ? new Date(a.published_at).getTime() : 0;
      const dateB = b.published_at ? new Date(b.published_at).getTime() : 0;
      
      // If same day, prioritize Portuguese
      if (Math.abs(dateA - dateB) < 86400000) {
        if (a.language === 'pt' && b.language !== 'pt') return -1;
        if (b.language === 'pt' && a.language !== 'pt') return 1;
      }
      
      return dateB - dateA;
    });
    return { articles, rawCount: (ptResult.data?.length || 0) + (enResult.data?.length || 0) };
  };
  
  // Fetch from all 3 categories in parallel
  const [collectiblesResult, motorsportResult, carsResult] = await Promise.all([
    fetchCategory('collectibles'),
    fetchCategory('motorsport'),
    fetchCategory('cars'),
  ]);
  const collectibles = collectiblesResult.articles;
  const motorsport = motorsportResult.articles;
  const cars = carsResult.articles;
  
  // Interleave articles for STRICTLY balanced display
  // This ensures equal representation regardless of category count
  const balanced: NewsArticle[] = [];
  const targetPerCategory = Math.ceil(limit / 3);
  
  for (let i = 0; i < targetPerCategory; i++) {
    // Add one from each category in round-robin fashion
    if (collectibles[i]) balanced.push(collectibles[i]);
    if (motorsport[i]) balanced.push(motorsport[i]);
    if (cars[i]) balanced.push(cars[i]);
  }
  
  // Final deduplication across categories (in case same article appears in multiple)
  const deduplicated = deduplicateArticles(balanced);
  
  // DO NOT re-sort by date - preserve the balanced interleaving
  
  return {
    articles: deduplicated.slice(0, limit),
    hasMore: collectiblesResult.rawCount > perCategory ||
             motorsportResult.rawCount > perCategory ||
             carsResult.rawCount > perCategory,
  };
}

// Fetch featured articles
export async function getFeaturedArticles(limit = 3): Promise<NewsArticle[]> {
  const { data, error } = await supabase
    .from('news_articles')
    .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
    .eq('is_featured', true)
    .order('published_at', { ascending: false })
    .limit(limit);
  
  if (error) {
    console.error('Error fetching featured news:', error);
    // Fall back to most recent articles
    const fallback = await supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(limit);
    
    return fallback.data || [];
  }
  
  // If no featured, return most recent
  if (!data || data.length === 0) {
    const fallback = await supabase
      .from('news_articles')
      .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(limit);
    
    return fallback.data || [];
  }
  
  return data;
}

// Refresh news from sources
export async function refreshNews(category?: string): Promise<void> {
  const { error } = await supabase.functions.invoke('fetch-news', {
    body: { category, forceRefresh: true },
  });
  
  if (error) {
    console.error('Error refreshing news:', error);
    throw error;
  }
}

// Get user preferences
export async function getUserNewsPreferences(userId: string): Promise<NewsPreferences | null> {
  const { data, error } = await supabase
    .from('user_news_preferences')
    .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
    .eq('user_id', userId)
    .single();
  
  if (error) {
    if (error.code === 'PGRST116') {
      // No preferences found
      return null;
    }
    console.error('Error fetching preferences:', error);
    throw error;
  }
  
  return data;
}

// Save user preferences
export async function saveUserNewsPreferences(
  userId: string,
  preferences: Partial<Omit<NewsPreferences, 'id' | 'user_id'>>
): Promise<void> {
  const { error } = await supabase
    .from('user_news_preferences')
    .upsert({
      user_id: userId,
      ...preferences,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id',
    });
  
  if (error) {
    console.error('Error saving preferences:', error);
    throw error;
  }
}

// Get available news sources
export async function getNewsSources(): Promise<NewsSource[]> {
  const { data, error } = await supabase
    .from('news_sources')
    .select(NEWS_LIST_COLUMNS)
      .or(recentNewsFilter())
    .eq('is_active', true)
    .order('name');
  
  if (error) {
    console.error('Error fetching sources:', error);
    throw error;
  }
  
  return data || [];
}

// Increment view count for an article (optional enhancement - requires database function)
export async function incrementViewCount(articleId: string): Promise<void> {
  // This would require a database function to work properly
  // For now, we'll skip this as it's not critical
  console.log('View count increment for:', articleId);
}

// Format relative time
export function formatRelativeTime(dateString: string | null): string {
  if (!dateString) return '';
  
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  
  if (diffMins < 1) return 'agora';
  if (diffMins < 60) return `${diffMins}min`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays < 7) return `${diffDays}d`;
  
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}
