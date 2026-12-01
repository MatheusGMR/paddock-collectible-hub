CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  INSERT INTO public.profiles (user_id, username, avatar_url, phone, is_seller, city)
  VALUES (NEW.id, final_username,
    COALESCE(meta->>'avatar_url', meta->>'picture'),
    NULLIF(meta->>'phone',''), wants_seller, NULLIF(meta->>'store_city',''))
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
$$;

CREATE OR REPLACE FUNCTION public.activate_seller_profile(
  p_business_name text DEFAULT NULL, p_document text DEFAULT NULL,
  p_city text DEFAULT NULL, p_state text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.profiles SET is_seller = true, updated_at = now() WHERE user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'profile not found'; END IF;
  INSERT INTO public.seller_details (user_id, business_name, document_number, address_city, address_state, address_country)
  VALUES (uid::text, NULLIF(left(trim(p_business_name),120),''),
    NULLIF(regexp_replace(COALESCE(p_document,''),'\D','','g'),''),
    NULLIF(left(trim(p_city),80),''), NULLIF(upper(left(trim(p_state),2)),''), 'BR')
  ON CONFLICT (user_id) DO UPDATE SET
    business_name = COALESCE(seller_details.business_name, EXCLUDED.business_name),
    document_number = COALESCE(seller_details.document_number, EXCLUDED.document_number),
    address_city = COALESCE(seller_details.address_city, EXCLUDED.address_city),
    address_state = COALESCE(seller_details.address_state, EXCLUDED.address_state),
    updated_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.activate_seller_profile(text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.activate_seller_profile(text,text,text,text) TO authenticated, service_role;

INSERT INTO public.seller_details (user_id, phone, address_city, address_country)
SELECT p.user_id::text, p.phone, p.city, 'BR' FROM public.profiles p
WHERE p.is_seller AND NOT EXISTS (SELECT 1 FROM public.seller_details s WHERE s.user_id = p.user_id::text);