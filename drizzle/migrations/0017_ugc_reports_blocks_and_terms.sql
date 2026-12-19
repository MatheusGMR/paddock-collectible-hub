-- 1) Aceite dos termos
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  base_username text;
  final_username text;
  suffix int := 0;
  meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  wants_seller boolean := (meta->>'account_type') = 'seller';
BEGIN
  base_username := COALESCE(
    meta->>'username',
    NULLIF(regexp_replace(lower(COALESCE(meta->>'full_name', meta->>'name', split_part(COALESCE(NEW.email,''), '@', 1))), '[^a-z0-9_]', '', 'g'), ''),
    'user_' || LEFT(NEW.id::text, 8)
  );
  final_username := base_username;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = final_username) LOOP
    suffix := suffix + 1;
    final_username := base_username || suffix::text;
  END LOOP;

  INSERT INTO public.profiles (user_id, username, avatar_url, phone, is_seller, city, terms_accepted_at)
  VALUES (NEW.id, final_username,
    COALESCE(meta->>'avatar_url', meta->>'picture'),
    NULLIF(meta->>'phone',''), wants_seller, NULLIF(meta->>'store_city',''),
    CASE WHEN meta->>'terms_accepted' = 'true' THEN now() END)
  ON CONFLICT (user_id) DO NOTHING;

  IF wants_seller THEN
    INSERT INTO public.seller_details (user_id, business_name, document_number, phone, address_city, address_state, address_country)
    VALUES (NEW.id::text,
      NULLIF(left(trim(meta->>'business_name'),120),''),
      NULLIF(regexp_replace(COALESCE(meta->>'document_number',''),'\D','','g'),''),
      NULLIF(meta->>'phone',''),
      NULLIF(left(trim(meta->>'store_city'),80),''),
      NULLIF(upper(left(trim(meta->>'store_state'),2)),''),
      'BR')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

-- 2) Bloqueios entre usuários
CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_id_idx ON public.user_blocks (blocked_id);
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;
GRANT ALL ON public.user_blocks TO service_role;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own blocks" ON public.user_blocks FOR SELECT TO authenticated USING (blocker_id = (select auth.uid()));
CREATE POLICY "Users create own blocks" ON public.user_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = (select auth.uid()));
CREATE POLICY "Users remove own blocks" ON public.user_blocks FOR DELETE TO authenticated USING (blocker_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_user_block() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM public.follows
   WHERE (follower_id = NEW.blocker_id AND following_id = NEW.blocked_id)
      OR (follower_id = NEW.blocked_id AND following_id = NEW.blocker_id);
  RETURN NEW;
END $$;
CREATE TRIGGER user_blocks_unfollow AFTER INSERT ON public.user_blocks
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_block();

-- 3) Denúncias
CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('post','comment','profile','listing','message')),
  content_id uuid NOT NULL,
  reported_user_id uuid,
  reason text NOT NULL CHECK (reason IN ('spam','inappropriate','fraud','harassment','intellectual_property','other')),
  details text CHECK (char_length(details) <= 1000),
  content_snapshot text CHECK (char_length(content_snapshot) <= 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','content_removed','account_blocked','dismissed')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_reports_once_per_reporter UNIQUE (reporter_id, content_type, content_id)
);
CREATE INDEX content_reports_status_created_idx ON public.content_reports (status, created_at DESC);
CREATE INDEX content_reports_content_idx ON public.content_reports (content_type, content_id);
CREATE INDEX content_reports_reported_user_idx ON public.content_reports (reported_user_id);
GRANT SELECT ON public.content_reports TO authenticated;
GRANT ALL ON public.content_reports TO service_role;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reporters and admins read reports" ON public.content_reports FOR SELECT TO authenticated
  USING (reporter_id = (select auth.uid()) OR (select public.is_admin()));

-- 4) Funções de visibilidade (chamadas dentro das regras de acesso)
CREATE OR REPLACE FUNCTION public.hidden_user_ids() RETURNS SETOF uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT blocked_id FROM public.user_blocks WHERE blocker_id = (select auth.uid())
  UNION
  SELECT blocker_id FROM public.user_blocks WHERE blocked_id = (select auth.uid())
$$;
CREATE OR REPLACE FUNCTION public.reported_content_ids(p_type text) RETURNS SETOF uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT content_id FROM public.content_reports
   WHERE reporter_id = (select auth.uid()) AND content_type = p_type
$$;
CREATE OR REPLACE FUNCTION public.purchased_listing_ids() RETURNS SETOF uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT listing_id FROM public.sales WHERE buyer_id = (select auth.uid())::text
$$;
REVOKE ALL ON FUNCTION public.hidden_user_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reported_content_ids(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purchased_listing_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hidden_user_ids() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reported_content_ids(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purchased_listing_ids() TO anon, authenticated, service_role;

-- 5) Regras de leitura
DROP POLICY "Anyone can view posts of unblocked profiles" ON public.posts;
CREATE POLICY "Anyone can view posts of unblocked profiles" ON public.posts FOR SELECT TO public USING (
  user_id = (select auth.uid()) OR (select public.is_admin()) OR (select public.is_senn_operator())
  OR (user_id NOT IN (select public.blocked_user_ids())
      AND user_id NOT IN (select public.hidden_user_ids())
      AND id NOT IN (select public.reported_content_ids('post')))
);

DROP POLICY "Anyone can view collections of unblocked profiles" ON public.user_collection;
CREATE POLICY "Anyone can view collections of unblocked profiles" ON public.user_collection FOR SELECT TO public USING (
  user_id = (select auth.uid()) OR (select public.is_admin()) OR (select public.is_senn_operator())
  OR (user_id NOT IN (select public.blocked_user_ids())
      AND user_id NOT IN (select public.hidden_user_ids()))
);

DROP POLICY "Authenticated users can read comments on visible posts" ON public.post_comments;
CREATE POLICY "Authenticated users can read comments on visible posts" ON public.post_comments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.posts WHERE posts.id = post_comments.post_id)
  AND (user_id = (select auth.uid()) OR (select public.is_admin())
       OR (user_id NOT IN (select public.blocked_user_ids())
           AND user_id NOT IN (select public.hidden_user_ids())
           AND id NOT IN (select public.reported_content_ids('comment'))))
);

DROP POLICY "Anyone can view listings" ON public.listings;
CREATE POLICY "Anyone can view listings" ON public.listings FOR SELECT TO public USING (
  status = ANY (ARRAY['active'::text, 'sold'::text])
  AND (user_id IS NULL
       OR user_id = (select auth.uid())
       OR id IN (select public.purchased_listing_ids())
       OR (user_id NOT IN (select public.hidden_user_ids())
           AND id NOT IN (select public.reported_content_ids('listing'))))
);

DROP POLICY "Users can view messages in their conversations" ON public.messages;
CREATE POLICY "Users can view messages in their conversations" ON public.messages FOR SELECT TO public USING (
  EXISTS (SELECT 1 FROM public.conversation_participants
           WHERE conversation_participants.conversation_id = messages.conversation_id
             AND conversation_participants.user_id = auth.uid())
  AND (sender_id = (select auth.uid())
       OR (sender_id NOT IN (select public.hidden_user_ids())
           AND id NOT IN (select public.reported_content_ids('message'))))
);

-- 6) Regras de interação: quem foi bloqueado não interage com quem bloqueou
DROP POLICY "Users can create comments" ON public.post_comments;
CREATE POLICY "Users can create comments" ON public.post_comments FOR INSERT TO public WITH CHECK (
  auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.posts WHERE posts.id = post_comments.post_id)
);

DROP POLICY "Users can like posts" ON public.post_likes;
CREATE POLICY "Users can like posts" ON public.post_likes FOR INSERT TO public WITH CHECK (
  auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.posts WHERE posts.id = post_likes.post_id)
);

DROP POLICY "Users can follow" ON public.follows;
CREATE POLICY "Users can follow" ON public.follows FOR INSERT TO public WITH CHECK (
  auth.uid() = follower_id AND following_id NOT IN (select public.hidden_user_ids())
);

DROP POLICY "Users can send messages to their conversations" ON public.messages;
CREATE POLICY "Users can send messages to their conversations" ON public.messages FOR INSERT TO public WITH CHECK (
  sender_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.conversation_participants
               WHERE conversation_participants.conversation_id = messages.conversation_id
                 AND conversation_participants.user_id = auth.uid())
  AND NOT EXISTS (SELECT 1 FROM public.conversation_participants cp
                   WHERE cp.conversation_id = messages.conversation_id
                     AND cp.user_id IN (select public.hidden_user_ids()))
);

CREATE OR REPLACE FUNCTION public.find_or_create_conversation(other_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    existing_conversation_id UUID;
    new_conversation_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF other_user_id IN (SELECT public.hidden_user_ids()) THEN
        RAISE EXCEPTION 'Conversa indisponível';
    END IF;

    SELECT cp1.conversation_id INTO existing_conversation_id
    FROM public.conversation_participants cp1
    INNER JOIN public.conversation_participants cp2
        ON cp1.conversation_id = cp2.conversation_id
    WHERE cp1.user_id = auth.uid()
    AND cp2.user_id = other_user_id
    AND (
        SELECT COUNT(*) FROM public.conversation_participants
        WHERE conversation_id = cp1.conversation_id
    ) = 2
    LIMIT 1;

    IF existing_conversation_id IS NOT NULL THEN
        RETURN existing_conversation_id;
    END IF;

    INSERT INTO public.conversations DEFAULT VALUES
    RETURNING id INTO new_conversation_id;

    INSERT INTO public.conversation_participants (conversation_id, user_id)
    VALUES
        (new_conversation_id, auth.uid()),
        (new_conversation_id, other_user_id);

    RETURN new_conversation_id;
END;
$function$;

-- 7) Resolução de denúncias pelo administrador
CREATE OR REPLACE FUNCTION public.resolve_content_report(p_report uuid, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r public.content_reports%ROWTYPE;
  new_status text;
  target_name text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem resolver denúncias';
  END IF;
  SELECT * INTO r FROM public.content_reports WHERE id = p_report FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Denúncia não encontrada';
  END IF;

  IF p_action = 'remove_content' THEN
    IF r.content_type = 'post' THEN
      DELETE FROM public.posts WHERE id = r.content_id;
    ELSIF r.content_type = 'comment' THEN
      DELETE FROM public.post_comments WHERE id = r.content_id;
    ELSIF r.content_type = 'listing' THEN
      UPDATE public.listings SET status = 'removed' WHERE id = r.content_id AND status = 'active';
    ELSIF r.content_type = 'message' THEN
      DELETE FROM public.messages WHERE id = r.content_id;
    ELSIF r.content_type = 'profile' THEN
      UPDATE public.profiles SET bio = NULL, avatar_url = NULL WHERE user_id = r.content_id;
    END IF;
    new_status := 'content_removed';
    UPDATE public.content_reports SET status = new_status, resolved_by = auth.uid(), resolved_at = now()
     WHERE status = 'pending' AND content_type = r.content_type AND content_id = r.content_id;
  ELSIF p_action = 'block_account' THEN
    IF r.reported_user_id IS NULL THEN
      RAISE EXCEPTION 'Esta denúncia não tem uma conta associada';
    END IF;
    INSERT INTO public.user_moderation (user_id, blocked, reason, updated_by, updated_at)
    VALUES (r.reported_user_id, true, 'Denúncia: ' || r.reason, auth.uid(), now())
    ON CONFLICT (user_id) DO UPDATE SET blocked = true, reason = EXCLUDED.reason, updated_by = EXCLUDED.updated_by, updated_at = now();
    SELECT username INTO target_name FROM public.profiles WHERE user_id = r.reported_user_id;
    INSERT INTO public.senn_events (actor_user_id, action, summary)
    VALUES (auth.uid(), 'moderate', '@' || COALESCE(target_name, r.reported_user_id::text) || ': perfil bloqueado (denúncia: ' || r.reason || ').');
    new_status := 'account_blocked';
    UPDATE public.content_reports SET status = new_status, resolved_by = auth.uid(), resolved_at = now()
     WHERE status = 'pending' AND reported_user_id = r.reported_user_id;
  ELSIF p_action = 'dismiss' THEN
    UPDATE public.content_reports SET status = 'dismissed', resolved_by = auth.uid(), resolved_at = now()
     WHERE status = 'pending' AND content_type = r.content_type AND content_id = r.content_id;
  ELSE
    RAISE EXCEPTION 'Ação inválida';
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.resolve_content_report(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_content_report(uuid, text) TO authenticated, service_role;