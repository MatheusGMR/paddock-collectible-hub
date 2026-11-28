-- Conversation membership is created by the existing SECURITY DEFINER RPC,
-- never by direct client writes (including attempts to move existing rows).
DROP POLICY "Authenticated users can add participants" ON public.conversation_participants;
REVOKE INSERT, UPDATE ON public.conversation_participants FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, conversation_id, user_id, joined_at, last_read_at), UPDATE (id, conversation_id, user_id, joined_at, last_read_at) ON public.conversation_participants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.conversation_participants TO authenticated;
GRANT UPDATE (last_read_at) ON public.conversation_participants TO authenticated;
GRANT ALL ON public.conversation_participants TO service_role;
REVOKE EXECUTE ON FUNCTION public.find_or_create_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_or_create_conversation(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_user_conversation_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp.conversation_id FROM public.conversation_participants cp
  WHERE cp.user_id = (SELECT auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.current_user_conversation_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_conversation_ids() TO authenticated, service_role;
ALTER POLICY "Users can view participants of their conversations" ON public.conversation_participants
TO authenticated USING (conversation_id IN (SELECT public.current_user_conversation_ids()));
ALTER POLICY "Users can update their own participant record" ON public.conversation_participants
TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX IF NOT EXISTS conversation_participants_user_conversation_idx
ON public.conversation_participants (user_id, conversation_id);

-- These tables are used by service-authenticated ML functions, not client CRUD.
ALTER POLICY "Allow read for all" ON public.ml_corrections TO service_role;
ALTER POLICY "Service role can insert corrections" ON public.ml_corrections TO service_role;
ALTER POLICY "Service role can update corrections" ON public.ml_corrections TO service_role;
REVOKE ALL ON public.ml_corrections FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ml_corrections TO service_role;

ALTER POLICY "Allow read for all" ON public.ml_prompt_variants TO service_role;
ALTER POLICY "Service role can insert variants" ON public.ml_prompt_variants TO service_role;
ALTER POLICY "Service role can update variants" ON public.ml_prompt_variants TO service_role;
REVOKE ALL ON public.ml_prompt_variants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ml_prompt_variants TO service_role;

ALTER POLICY "Allow read for all" ON public.ml_learned_patterns TO service_role;
ALTER POLICY "Service role can insert patterns" ON public.ml_learned_patterns TO service_role;
ALTER POLICY "Service role can update patterns" ON public.ml_learned_patterns TO service_role;
REVOKE ALL ON public.ml_learned_patterns FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ml_learned_patterns TO service_role;

ALTER POLICY "Service can update subscriptions" ON public.user_subscriptions TO service_role;
REVOKE UPDATE ON public.user_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.user_subscriptions TO service_role;

-- Match stored ownership, not a user-controlled filename. Keep legacy owner
-- metadata supported without allowing users to claim another uploader's file.
ALTER POLICY "Users can update their own collection images" ON storage.objects
TO authenticated
USING (
  bucket_id = 'collection-images'
  AND (owner_id = (SELECT auth.uid()::text) OR (owner_id IS NULL AND owner = (SELECT auth.uid())))
)
WITH CHECK (
  bucket_id = 'collection-images'
  AND (owner_id = (SELECT auth.uid()::text) OR (owner_id IS NULL AND owner = (SELECT auth.uid())))
);

-- Abort if the intended privilege boundaries were not applied.
DO $$
DECLARE t text;
BEGIN
  IF has_table_privilege('authenticated', 'public.conversation_participants', 'INSERT')
    OR has_column_privilege('authenticated', 'public.conversation_participants', 'conversation_id', 'UPDATE')
    OR has_column_privilege('authenticated', 'public.conversation_participants', 'user_id', 'UPDATE')
    OR NOT has_column_privilege('authenticated', 'public.conversation_participants', 'last_read_at', 'UPDATE') THEN
    RAISE EXCEPTION 'Conversation membership privileges failed validation';
  END IF;
  IF has_function_privilege('anon', 'public.find_or_create_conversation(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.current_user_conversation_ids()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Conversation function privileges failed validation';
  END IF;
  FOREACH t IN ARRAY ARRAY['ml_corrections', 'ml_prompt_variants', 'ml_learned_patterns'] LOOP
    IF has_table_privilege('authenticated', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE')
      OR has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE')
      OR NOT has_table_privilege('service_role', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'ML privileges failed validation for %', t;
    END IF;
  END LOOP;
  IF has_table_privilege('authenticated', 'public.user_subscriptions', 'UPDATE')
    OR has_table_privilege('anon', 'public.user_subscriptions', 'UPDATE')
    OR NOT has_table_privilege('service_role', 'public.user_subscriptions', 'UPDATE') THEN
    RAISE EXCEPTION 'Subscription privileges failed validation';
  END IF;
END;
$$;