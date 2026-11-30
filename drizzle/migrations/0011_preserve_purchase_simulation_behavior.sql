DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.finalize_marketplace_purchase(text,uuid,jsonb,jsonb)'::regprocedure) INTO definition;
 EXECUTE replace(definition, ' OR l.user_id = p_buyer', '');
END $$;