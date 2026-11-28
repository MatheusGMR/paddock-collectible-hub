CREATE OR REPLACE FUNCTION public.blocked_user_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT user_id FROM public.user_moderation WHERE blocked
$$;
REVOKE EXECUTE ON FUNCTION public.blocked_user_ids() FROM public;
GRANT EXECUTE ON FUNCTION public.blocked_user_ids() TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can view profiles" ON public.profiles;
CREATE POLICY "Anyone can view unblocked profiles" ON public.profiles FOR SELECT TO public
USING (user_id NOT IN (SELECT public.blocked_user_ids()) OR user_id = (select auth.uid()) OR (select public.is_admin()) OR (select public.is_senn_operator()));

DROP POLICY IF EXISTS "Anyone can view posts" ON public.posts;
CREATE POLICY "Anyone can view posts of unblocked profiles" ON public.posts FOR SELECT TO public
USING (user_id NOT IN (SELECT public.blocked_user_ids()) OR user_id = (select auth.uid()) OR (select public.is_admin()) OR (select public.is_senn_operator()));

DROP POLICY IF EXISTS "Anyone can view user collections" ON public.user_collection;
CREATE POLICY "Anyone can view collections of unblocked profiles" ON public.user_collection FOR SELECT TO public
USING (user_id NOT IN (SELECT public.blocked_user_ids()) OR user_id = (select auth.uid()) OR (select public.is_admin()) OR (select public.is_senn_operator()));