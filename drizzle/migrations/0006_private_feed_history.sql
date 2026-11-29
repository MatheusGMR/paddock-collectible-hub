CREATE TABLE public.feed_history (
 user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 content_key text NOT NULL CHECK (length(content_key) BETWEEN 1 AND 1000),
 topics text[] NOT NULL DEFAULT '{}',
 interest integer NOT NULL DEFAULT 1 CHECK (interest BETWEEN 1 AND 5),
 viewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, content_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feed_history TO authenticated;
GRANT ALL ON public.feed_history TO service_role;
ALTER TABLE public.feed_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY feed_history_select ON public.feed_history FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY feed_history_insert ON public.feed_history FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY feed_history_update ON public.feed_history FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY feed_history_delete ON public.feed_history FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE FUNCTION public.get_feed_history() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('key', content_key, 'topics', topics, 'interest', interest, 'viewedAt', viewed_at)), '[]'::jsonb) FROM public.feed_history WHERE user_id = (select auth.uid());
$$;
CREATE FUNCTION public.record_feed_view(p_key text, p_topics text[], p_interest integer DEFAULT 1) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login necessário'; END IF;
 IF cardinality(p_topics) > 20 OR EXISTS (SELECT 1 FROM unnest(p_topics) t WHERE length(t) > 150) THEN RAISE EXCEPTION 'Interesses inválidos'; END IF;
 INSERT INTO public.feed_history(user_id, content_key, topics, interest) VALUES (auth.uid(), p_key, p_topics, p_interest)
 ON CONFLICT(user_id, content_key) DO UPDATE SET interest = greatest(feed_history.interest, excluded.interest);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_feed_history() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_feed_view(text,text[],integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feed_history(), public.record_feed_view(text,text[],integer) TO authenticated, service_role;