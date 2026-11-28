CREATE TABLE public.senn_readings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 group_id uuid NOT NULL REFERENCES public.senn_groups(id) ON DELETE CASCADE,
 message_key text NOT NULL,
 summary text NOT NULL,
 model text,
 manufacturer text,
 scale text,
 price_brl numeric,
 outcome text NOT NULL DEFAULT 'processed',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(group_id, message_key)
);
GRANT SELECT ON public.senn_readings TO authenticated;
GRANT ALL ON public.senn_readings TO service_role;
ALTER TABLE public.senn_readings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Senn operator reads authorized history" ON public.senn_readings FOR SELECT TO authenticated USING ((select public.is_senn_operator()));
CREATE INDEX senn_readings_group_created_idx ON public.senn_readings(group_id, created_at DESC);
CREATE INDEX senn_readings_created_idx ON public.senn_readings(created_at DESC);
COMMENT ON TABLE public.senn_readings IS 'Sanitized authorized offer-reading history; transport must be linked before real ingestion. No full conversations or credentials.';