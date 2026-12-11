-- Speed: indexes for the hottest feed queries
CREATE INDEX IF NOT EXISTS news_articles_feed_idx ON public.news_articles (category, language, published_at DESC NULLS LAST, fetched_at DESC) WHERE image_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS news_articles_fetched_at_idx ON public.news_articles (fetched_at DESC);
CREATE INDEX IF NOT EXISTS user_collection_recent_photos_idx ON public.user_collection (created_at DESC) WHERE image_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS user_collection_item_id_idx ON public.user_collection (item_id);
CREATE INDEX IF NOT EXISTS posts_created_at_idx ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_user_created_idx ON public.posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ml_ab_results_user_pending_idx ON public.ml_ab_results (user_id, created_at DESC) WHERE was_successful IS NULL;

-- Corrections: who reported, so lessons need distinct people
ALTER TABLE public.ml_corrections ADD COLUMN IF NOT EXISTS reporter_ids uuid[] NOT NULL DEFAULT '{}';

-- Lessons: explicit lifecycle
ALTER TABLE public.ml_learned_patterns
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS source_field text,
  ADD COLUMN IF NOT EXISTS original_value text,
  ADD COLUMN IF NOT EXISTS corrected_value text,
  ADD COLUMN IF NOT EXISTS distinct_reporters integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS baseline_accuracy numeric,
  ADD COLUMN IF NOT EXISTS eval_accuracy numeric,
  ADD COLUMN IF NOT EXISTS activated_at timestamptz,
  ADD COLUMN IF NOT EXISTS disabled_at timestamptz,
  ADD COLUMN IF NOT EXISTS disabled_reason text;
CREATE UNIQUE INDEX IF NOT EXISTS ml_learned_patterns_lesson_key ON public.ml_learned_patterns (source_field, lower(original_value), lower(corrected_value)) WHERE source_field IS NOT NULL;

CREATE OR REPLACE FUNCTION public.get_active_patterns(p_limit integer DEFAULT 10)
 RETURNS TABLE(pattern_type text, trigger_condition text, correction_prompt text, effectiveness_score numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT lp.pattern_type, lp.trigger_condition, lp.correction_prompt, lp.effectiveness_score
  FROM ml_learned_patterns lp
  WHERE lp.is_active
  ORDER BY lp.occurrence_count DESC, lp.activated_at DESC NULLS LAST
  LIMIT p_limit;
$$;
REVOKE EXECUTE ON FUNCTION public.get_active_patterns(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_patterns(integer) TO service_role;

-- Reference catalog of diecast manufacturers
CREATE TABLE public.scanner_reference_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  lines text[] NOT NULL DEFAULT '{}',
  typical_scales text[] NOT NULL DEFAULT '{}',
  visual_cues text,
  source text NOT NULL DEFAULT 'seed',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX scanner_reference_catalog_manufacturer_key ON public.scanner_reference_catalog (lower(manufacturer));
GRANT ALL ON public.scanner_reference_catalog TO service_role;
ALTER TABLE public.scanner_reference_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages scanner catalog" ON public.scanner_reference_catalog FOR ALL TO service_role USING (true) WITH CHECK (true);

INSERT INTO public.scanner_reference_catalog (manufacturer, aliases, lines, typical_scales, visual_cues) VALUES
 ('Hot Wheels', '{HW,Mattel}', '{Mainline,Premium,Car Culture,Boulevard,RLC,Treasure Hunt,Super Treasure Hunt,Pop Culture,Team Transport,Fast & Furious}', '{1:64}', 'Base com logo da chama e "Mattel"; rodas 5 raios/PR5 nas básicas, Real Riders (pneu de borracha) nas premium; chama TH ou pintura Spectraflame em Treasure Hunts; proporções exageradas e rake traseiro.'),
 ('Matchbox', '{MBX,Mattel}', '{Mainline,Moving Parts,Collectors,Superfast}', '{1:64}', 'Base com "Matchbox" e "Mattel"; proporções realistas, veículos de serviço e utilitários; rodas discretas; peças móveis na linha Moving Parts.'),
 ('Majorette', '{}', '{Street Cars,Premium Cars,Vintage,Deluxe,Racing}', '{1:64,1:60}', 'Base metálica com "Majorette" e escala gravada; suspensão funcional, portas/capô que abrem, engate traseiro; faróis em plástico transparente.'),
 ('Mini GT', '{MiniGT,TSM}', '{Mainline,Kaido House}', '{1:64}', 'Espelhos retrovisores separados, pneus de borracha, tampos e lanternas em peça transparente; base com "MINI GT" e número MGT; caixa acrílica ou blister numerado.'),
 ('Tarmac Works', '{Tarmac}', '{Global64,Hobby64,Collab64,Road64}', '{1:64}', 'Decoração de corrida muito detalhada, pneus de borracha, frequentemente com mini contêiner ou acessório; base com "Tarmac Works".'),
 ('Greenlight', '{GL,GreenLight Collectibles}', '{Hollywood,Hot Pursuit,GL Muscle,Running on Empty,Green Machine}', '{1:64,1:43,1:24,1:18}', 'Proporção realista, pneus de borracha, base metálica com "GreenLight"; Green Machine tem chassi/rodas verdes; muitos carros de filmes e viaturas.'),
 ('Tomica', '{Takara Tomy,Tomy}', '{Regular,Premium,Limited Vintage,Limited Vintage Neo}', '{1:64,1:62,1:66}', 'Base com "TOMICA", número do modelo e escala variável gravada; suspensão macia, portas que abrem; carros japoneses e kei cars.'),
 ('Kyosho', '{}', '{Mini Car Collection,64 Collection}', '{1:64,1:43,1:18}', 'Acabamento fino, rodas fiéis ao original, base plástica preta com "KYOSHO"; proporção exata.'),
 ('Maisto', '{}', '{Fresh Metal,Special Edition,Design,Assembly Line}', '{1:64,1:24,1:18}', 'Base com "Maisto"; em 1:24/1:18 portas e capô abrem com dobradiças aparentes; em 1:64 rodas simples cromadas.'),
 ('Bburago', '{Burago}', '{Race & Play,Signature,Street Fire}', '{1:43,1:24,1:18}', 'Base com "Bburago"; forte em Ferrari licenciada; detalhes de interior simples, dobradiças aparentes.'),
 ('Inno64', '{INNO Models,Inno}', '{}', '{1:64}', 'Carros japoneses e de turismo com decoração de corrida fiel, pneus de borracha, caixa acrílica com base preta; base com "INNO64".'),
 ('Pop Race', '{POPRACE}', '{}', '{1:64}', 'Pneus de borracha, rodas detalhadas, base com "POP RACE"; JDM e supercarros com livery.'),
 ('Auto World', '{AW}', '{Premium,Ultra Red,Vintage Muscle}', '{1:64,1:18}', 'Escala 1:64 exata, capô que abre, pneus de borracha; Ultra Red com pneus/chassi vermelhos; muscle cars americanos.'),
 ('Johnny Lightning', '{JL}', '{Muscle Cars USA,Classic Gold,White Lightning}', '{1:64}', 'Base metálica pesada, capô que abre; White Lightning com pneus ou base brancos.'),
 ('M2 Machines', '{M2}', '{Auto-Thentics,Auto-Trucks,Detroit Muscle,Chase}', '{1:64,1:24}', 'Capô e portas que abrem em 1:64, base acrílica com parafuso, detalhes cromados; Chase com detalhes dourados.'),
 ('Siku', '{}', '{Super,Farmer}', '{1:55,1:50,1:87}', 'Escala 1:55 (maior que 1:64), base metálica com "SIKU" e número de 4 dígitos; engate traseiro; marcas alemãs e veículos agrícolas.'),
 ('Welly', '{}', '{NEX}', '{1:60,1:38,1:24}', 'Base com "Welly" e número; fricção (pull-back) em 1:38; acabamento simples.'),
 ('Schuco', '{}', '{Edition 1:64,Pro.R}', '{1:64,1:43,1:18}', 'Marcas alemãs clássicas, base com "Schuco"; acabamento de colecionador.'),
 ('Minichamps', '{Paul''s Model Art}', '{}', '{1:43,1:18,1:64}', 'Base/caixa com "Minichamps"; réplicas de F1 e carros de corrida, fixado em base de exposição.'),
 ('Jada Toys', '{Jada}', '{Fast & Furious,Bigtime Muscle,Hollywood Rides}', '{1:32,1:24,1:64}', 'Rodas grandes cromadas, proporções estilizadas, base com "Jada"; muitos carros de filmes.'),
 ('California Minis', '{Welly California Minis}', '{}', '{1:64}', 'Marca vendida no Brasil sobre moldes Welly; cartela "California Minis"; acabamento simples.'),
 ('BR Classics', '{Carros Nacionais}', '{}', '{1:64,1:43}', 'Carros brasileiros (Fusca, Opala, Kombi, Chevette) em cartela nacional; base simples.');

-- Weekly learning runs
CREATE TABLE public.ml_learning_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  summary jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX ml_learning_runs_started_idx ON public.ml_learning_runs (started_at DESC);
GRANT ALL ON public.ml_learning_runs TO service_role;
ALTER TABLE public.ml_learning_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages learning runs" ON public.ml_learning_runs FOR ALL TO service_role USING (true) WITH CHECK (true);

-- A/B results: a scan is "pending" until the collector's action rates it
CREATE OR REPLACE FUNCTION public.record_ab_result(p_variant_id uuid, p_item_id uuid DEFAULT NULL::uuid, p_user_id uuid DEFAULT NULL::uuid, p_was_successful boolean DEFAULT NULL::boolean, p_error_field text DEFAULT NULL::text, p_response_time_ms integer DEFAULT NULL::integer, p_model_used text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_result_id uuid;
BEGIN
  INSERT INTO ml_ab_results (variant_id, item_id, user_id, was_successful, error_field, response_time_ms, model_used)
  VALUES (p_variant_id, p_item_id, p_user_id, p_was_successful, p_error_field, p_response_time_ms, p_model_used)
  RETURNING id INTO v_result_id;
  UPDATE ml_prompt_variants SET total_uses = coalesce(total_uses,0) + 1 WHERE id = p_variant_id;
  RETURN v_result_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_ab_result(uuid, uuid, uuid, boolean, text, integer, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_ab_result(uuid, uuid, uuid, boolean, text, integer, text) TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_scan_outcome(p_user_id uuid, p_success boolean, p_error_field text DEFAULT NULL, p_variant_id uuid DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_id uuid; v_variant uuid; v_prev boolean;
BEGIN
  IF p_user_id IS NULL THEN RETURN; END IF;
  -- An error report overrides an earlier automatic "success" of the same scan.
  SELECT id, variant_id, was_successful INTO v_id, v_variant, v_prev
  FROM ml_ab_results
  WHERE user_id = p_user_id
    AND created_at > now() - interval '60 minutes'
    AND (p_variant_id IS NULL OR variant_id = p_variant_id)
    AND (was_successful IS NULL OR (p_success = false AND was_successful = true))
  ORDER BY created_at DESC LIMIT 1
  FOR UPDATE;
  IF v_id IS NULL THEN RETURN; END IF;
  UPDATE ml_ab_results SET was_successful = p_success, error_field = p_error_field WHERE id = v_id;
  UPDATE ml_prompt_variants v SET
    successful_identifications = greatest(0, coalesce(successful_identifications,0) + CASE WHEN p_success THEN 1 WHEN v_prev IS TRUE THEN -1 ELSE 0 END),
    error_reports = coalesce(error_reports,0) + CASE WHEN p_success THEN 0 ELSE 1 END
  WHERE v.id = v_variant;
  UPDATE ml_prompt_variants v SET accuracy_rate = CASE WHEN (successful_identifications + error_reports) > 0
      THEN successful_identifications::numeric / (successful_identifications + error_reports) ELSE NULL END
  WHERE v.id = v_variant;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_scan_outcome(uuid, boolean, text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_scan_outcome(uuid, boolean, text, uuid) TO service_role;

-- Adding the scanned car to the garage counts as a correct reading
CREATE OR REPLACE FUNCTION public.mark_scan_success_on_collect()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    BEGIN
      PERFORM public.resolve_scan_outcome(NEW.user_id, true);
    EXCEPTION WHEN OTHERS THEN NULL; -- learning must never block a save
    END;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mark_scan_success_on_collect() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS user_collection_scan_success ON public.user_collection;
CREATE TRIGGER user_collection_scan_success AFTER INSERT ON public.user_collection
  FOR EACH ROW EXECUTE FUNCTION public.mark_scan_success_on_collect();

-- Old results were all recorded as "success" automatically: reset to unrated
UPDATE public.ml_ab_results SET was_successful = NULL WHERE was_successful IS TRUE;
UPDATE public.ml_prompt_variants SET successful_identifications = 0, error_reports = 0, accuracy_rate = NULL WHERE true;

-- Admin overview + lesson switch
CREATE OR REPLACE FUNCTION public.get_admin_scanner_learning()
 RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN json_build_object(
    'weekly', (SELECT coalesce(json_agg(w ORDER BY w.week), '[]'::json) FROM (
        SELECT date_trunc('week', created_at)::date AS week,
               count(*) AS scans,
               count(*) FILTER (WHERE was_successful) AS correct,
               count(*) FILTER (WHERE was_successful = false) AS wrong
        FROM ml_ab_results WHERE created_at > now() - interval '12 weeks' GROUP BY 1) w),
    'lessons', (SELECT coalesce(json_agg(l ORDER BY l.is_active DESC, l.updated_at DESC), '[]'::json) FROM (
        SELECT id, source_field, original_value, corrected_value, correction_prompt, is_active, occurrence_count,
               distinct_reporters, baseline_accuracy, eval_accuracy, activated_at, disabled_at, disabled_reason, updated_at
        FROM ml_learned_patterns) l),
    'variants', (SELECT coalesce(json_agg(v ORDER BY v.name), '[]'::json) FROM (
        SELECT name, is_active, is_control, total_uses, successful_identifications, error_reports, accuracy_rate FROM ml_prompt_variants) v),
    'corrections', (SELECT count(*) FROM ml_corrections),
    'catalog', (SELECT count(*) FROM scanner_reference_catalog WHERE is_active),
    'last_run', (SELECT row_to_json(r) FROM (SELECT started_at, finished_at, status, summary FROM ml_learning_runs ORDER BY started_at DESC LIMIT 1) r)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_scanner_learning() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_scanner_learning() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_scanner_lesson_active(p_id uuid, p_active boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE ml_learned_patterns SET
    is_active = p_active,
    activated_at = CASE WHEN p_active THEN now() ELSE activated_at END,
    disabled_at = CASE WHEN p_active THEN NULL ELSE now() END,
    disabled_reason = CASE WHEN p_active THEN NULL ELSE 'Desligada pelo administrador' END,
    updated_at = now()
  WHERE id = p_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_scanner_lesson_active(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_scanner_lesson_active(uuid, boolean) TO authenticated, service_role;