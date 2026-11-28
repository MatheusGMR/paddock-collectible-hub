CREATE TABLE public.senn_operators (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.senn_operators TO authenticated;
GRANT ALL ON public.senn_operators TO service_role;
ALTER TABLE public.senn_operators ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_operator_self ON public.senn_operators FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
INSERT INTO public.senn_operators(user_id) SELECT user_id FROM public.profiles WHERE user_id = '62d52723-e72c-47ea-880a-656a46b7ce80';
CREATE FUNCTION public.is_senn_operator() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS(SELECT 1 FROM public.senn_operators WHERE user_id = (select auth.uid())); $$;
REVOKE EXECUTE ON FUNCTION public.is_senn_operator() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_senn_operator() TO authenticated, service_role;
CREATE TABLE public.senn_settings (
 id integer PRIMARY KEY DEFAULT 1 CHECK(id = 1),
 instance_name text NOT NULL DEFAULT 'paddock-senn' CHECK(instance_name ~ '^[a-zA-Z0-9_-]{1,60}$'),
 paused boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.senn_settings TO authenticated;
GRANT ALL ON public.senn_settings TO service_role;
ALTER TABLE public.senn_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_settings_owner ON public.senn_settings FOR SELECT TO authenticated USING ((select public.is_senn_operator()));
INSERT INTO public.senn_settings(id) VALUES(1);
CREATE TABLE public.senn_groups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 remote_jid text NOT NULL UNIQUE CHECK(remote_jid ~ '^[0-9-]{5,80}@g.us$'),
 consent_confirmed boolean NOT NULL DEFAULT false,
 enabled boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(NOT enabled OR consent_confirmed)
);
GRANT SELECT ON public.senn_groups TO authenticated;
GRANT ALL ON public.senn_groups TO service_role;
ALTER TABLE public.senn_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_groups_owner ON public.senn_groups FOR SELECT TO authenticated USING ((select public.is_senn_operator()));
CREATE TABLE public.senn_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_user_id uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
 action text NOT NULL,
 summary text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.senn_events TO authenticated;
GRANT ALL ON public.senn_events TO service_role;
ALTER TABLE public.senn_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_events_owner ON public.senn_events FOR SELECT TO authenticated USING ((select public.is_senn_operator()));
CREATE INDEX senn_events_created_idx ON public.senn_events(created_at DESC);
CREATE INDEX senn_events_actor_idx ON public.senn_events(actor_user_id);
CREATE TABLE public.senn_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 preferred_name text NOT NULL DEFAULT '' CHECK(length(preferred_name) <= 80),
 brands text[] NOT NULL DEFAULT '{}',
 manufacturers text[] NOT NULL DEFAULT '{}',
 scales text[] NOT NULL DEFAULT '{}',
 alerts_enabled boolean NOT NULL DEFAULT false,
 consent_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(NOT alerts_enabled OR consent_at IS NOT NULL),
 CHECK(cardinality(brands) <= 30 AND cardinality(manufacturers) <= 30 AND cardinality(scales) <= 30)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.senn_preferences TO authenticated;
GRANT ALL ON public.senn_preferences TO service_role;
ALTER TABLE public.senn_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_preferences_read ON public.senn_preferences FOR SELECT TO authenticated USING(user_id = (select auth.uid()));
CREATE POLICY senn_preferences_insert ON public.senn_preferences FOR INSERT TO authenticated WITH CHECK(user_id = (select auth.uid()));
CREATE POLICY senn_preferences_update ON public.senn_preferences FOR UPDATE TO authenticated USING(user_id = (select auth.uid())) WITH CHECK(user_id = (select auth.uid()));
CREATE POLICY senn_preferences_delete ON public.senn_preferences FOR DELETE TO authenticated USING(user_id = (select auth.uid()));
CREATE TABLE public.senn_wishes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 model text NOT NULL CHECK(length(model) BETWEEN 1 AND 120),
 manufacturer text NOT NULL DEFAULT '' CHECK(length(manufacturer) <= 80),
 scale text NOT NULL DEFAULT '' CHECK(length(scale) <= 20),
 max_price_brl numeric CHECK(max_price_brl IS NULL OR max_price_brl > 0),
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.senn_wishes TO authenticated;
GRANT ALL ON public.senn_wishes TO service_role;
ALTER TABLE public.senn_wishes ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_wishes_read ON public.senn_wishes FOR SELECT TO authenticated USING(user_id = (select auth.uid()));
CREATE POLICY senn_wishes_insert ON public.senn_wishes FOR INSERT TO authenticated WITH CHECK(user_id = (select auth.uid()));
CREATE POLICY senn_wishes_update ON public.senn_wishes FOR UPDATE TO authenticated USING(user_id = (select auth.uid())) WITH CHECK(user_id = (select auth.uid()));
CREATE POLICY senn_wishes_delete ON public.senn_wishes FOR DELETE TO authenticated USING(user_id = (select auth.uid()));
CREATE INDEX senn_wishes_user_idx ON public.senn_wishes(user_id, created_at DESC);
CREATE TABLE public.senn_group_memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 group_id uuid NOT NULL REFERENCES public.senn_groups(id) ON DELETE CASCADE,
 verified_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, group_id)
);
GRANT SELECT ON public.senn_group_memberships TO authenticated;
GRANT ALL ON public.senn_group_memberships TO service_role;
ALTER TABLE public.senn_group_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_memberships_read ON public.senn_group_memberships FOR SELECT TO authenticated USING(user_id = (select auth.uid()) OR (select public.is_senn_operator()));
CREATE INDEX senn_memberships_group_idx ON public.senn_group_memberships(group_id);
CREATE TABLE public.senn_alerts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 group_id uuid NOT NULL REFERENCES public.senn_groups(id) ON DELETE CASCADE,
 message_key text NOT NULL,
 title text NOT NULL,
 body text NOT NULL,
 price_brl numeric,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, group_id, message_key)
);
GRANT SELECT ON public.senn_alerts TO authenticated;
GRANT ALL ON public.senn_alerts TO service_role;
ALTER TABLE public.senn_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY senn_alerts_private ON public.senn_alerts FOR SELECT TO authenticated USING(user_id = (select auth.uid()));
CREATE INDEX senn_alerts_user_idx ON public.senn_alerts(user_id, created_at DESC);
CREATE INDEX senn_alerts_group_idx ON public.senn_alerts(group_id);