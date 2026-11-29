import { useCallback, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { FeedCandidate, FeedHistoryEntry, personalizeFeed } from '@/lib/feedPersonalization';

const historySchema = z.array(z.object({ key: z.string(), topics: z.array(z.string()), interest: z.number(), viewedAt: z.string() }));

export function useFeedPersonalization() {
  const { user } = useAuth();
  const { data: history = [], isLoading, error, refetch } = useQuery({
    queryKey: ['feed-history', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_feed_history');
      if (error) throw error;
      return historySchema.parse(data).map(entry => ({
        key: entry.key || '', topics: entry.topics || [],
        interest: entry.interest ?? 1, viewedAt: entry.viewedAt || '',
      }));
    },
    enabled: !!user,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const recorded = useRef(new Map<string, number>());
  const record = useCallback(async (candidate: FeedCandidate, interest: number) => {
    if (!user) return;
    const recordKey = `${user.id}:${candidate.key}`;
    const previous = recorded.current.get(recordKey) || 0;
    if (previous >= interest) return;
    recorded.current.set(recordKey, interest);
    const { error } = await supabase.rpc('record_feed_view', {
      p_key: candidate.key, p_topics: candidate.topics, p_interest: interest,
    });
    if (error) {
      recorded.current.delete(recordKey);
      console.warn('Não foi possível salvar a visualização do feed.');
    }
  }, [user?.id]);
  return { history, loading: isLoading, error, record, refresh: refetch, userId: user?.id };
}

export function usePersonalizedItems<T extends FeedCandidate>(items: T[], history: FeedHistoryEntry[], scope: string, ready: boolean) {
  const order = useRef<{ scope: string; keys: string[] }>({ scope, keys: [] });
  return useMemo(() => {
    if (!ready) return [];
    if (order.current.scope !== scope) order.current = { scope, keys: [] };
    const eligible = personalizeFeed(items, history);
    const byKey = new Map(eligible.map(item => [item.key, item]));
    const existing = new Set(order.current.keys);
    order.current.keys.push(...eligible.filter(item => !existing.has(item.key)).map(item => item.key));
    return order.current.keys.flatMap(key => {
      const item = byKey.get(key);
      return item ? [item] : [];
    });
  }, [items, history, scope, ready]);
}