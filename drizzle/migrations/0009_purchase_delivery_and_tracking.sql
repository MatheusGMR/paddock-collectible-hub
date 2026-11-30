ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS buyer_delivery jsonb, ADD COLUMN IF NOT EXISTS garage_item_id uuid REFERENCES public.user_collection(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS buyer_received_at timestamptz;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS sale_id uuid REFERENCES public.sales(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_sale_id_idx ON public.notifications(sale_id);
CREATE INDEX IF NOT EXISTS sales_garage_item_id_idx ON public.sales(garage_item_id);
CREATE INDEX IF NOT EXISTS sales_session_idx ON public.sales(stripe_session_id);
REVOKE INSERT ON public.sales FROM anon, authenticated;
DROP POLICY IF EXISTS "Service role inserts sales" ON public.sales;
CREATE POLICY "Service confirms sales" ON public.sales FOR INSERT TO service_role WITH CHECK (true);
CREATE OR REPLACE FUNCTION public.finalize_marketplace_purchase(p_session text, p_buyer uuid, p_records jsonb, p_delivery jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; l public.listings%rowtype; s public.sales%rowtype; linked_item uuid; garage uuid; count_sales integer := 0;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_session,0));
 FOR r IN SELECT value FROM jsonb_array_elements(p_records) LOOP
  SELECT * INTO l FROM public.listings WHERE id = (r->>'listing_id')::uuid FOR UPDATE;
  IF NOT FOUND OR l.user_id IS NULL OR l.user_id = p_buyer THEN RAISE EXCEPTION 'Anúncio inválido'; END IF;
  SELECT * INTO s FROM public.sales WHERE stripe_session_id = p_session AND listing_id = l.id ORDER BY created_at LIMIT 1;
  IF FOUND THEN
   IF s.buyer_id <> p_buyer::text THEN RAISE EXCEPTION 'Comprador inválido'; END IF;
   UPDATE public.sales SET status = 'completed', buyer_delivery = coalesce(buyer_delivery,p_delivery) WHERE id = s.id AND status = 'pending' RETURNING * INTO s;
   IF NOT FOUND THEN SELECT * INTO s FROM public.sales WHERE stripe_session_id = p_session AND listing_id = l.id ORDER BY created_at LIMIT 1; END IF;
  ELSE
   INSERT INTO public.sales(listing_id,seller_id,buyer_id,sale_price,currency,platform_fee_fixed,platform_fee_percent,platform_fee_total,seller_net,stripe_session_id,status,shipping_status,buyer_delivery)
   VALUES(l.id,l.user_id::text,p_buyer::text,(r->>'sale_price')::numeric,'BRL',1.99,4.99,(r->>'platform_fee_total')::numeric,(r->>'seller_net')::numeric,p_session,'completed','confirmed',p_delivery) RETURNING * INTO s;
  END IF;
  IF s.garage_item_id IS NULL THEN
   linked_item := l.item_id;
   IF linked_item IS NULL THEN
    INSERT INTO public.items(real_car_brand,real_car_model) VALUES(l.title,'') RETURNING id INTO linked_item;
   END IF;
   INSERT INTO public.user_collection(user_id,item_id,image_url,original_image_url,acquired_at) VALUES(p_buyer,linked_item,l.image_url,l.image_url,now()) ON CONFLICT(user_id,item_id) DO NOTHING RETURNING id INTO garage;
   IF garage IS NULL THEN SELECT id INTO garage FROM public.user_collection WHERE user_id=p_buyer AND item_id=linked_item; END IF;
   UPDATE public.sales SET garage_item_id=garage WHERE id=s.id;
  END IF;
  UPDATE public.listings SET status='sold' WHERE id=l.id;
  DELETE FROM public.cart_items WHERE user_id=p_buyer::text AND listing_id=l.id;
  count_sales := count_sales+1;
 END LOOP;
 RETURN jsonb_build_object('confirmed',true,'sales_confirmed',count_sales);
END $$;
REVOKE ALL ON FUNCTION public.finalize_marketplace_purchase(text,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_marketplace_purchase(text,uuid,jsonb,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.confirm_purchase_received(p_sale uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.sales SET buyer_received_at=now(),shipping_status='delivered' WHERE id=p_sale AND buyer_id=(select auth.uid())::text AND status IN ('completed','paid','paid_out') AND shipping_status IN ('in_transit','delivered') AND buyer_received_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Só o comprador pode confirmar o recebimento de um pedido em trânsito ou entregue.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.confirm_purchase_received(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_purchase_received(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.protect_purchase_delivery() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('authenticated','anon') AND (NEW.buyer_delivery IS DISTINCT FROM OLD.buyer_delivery OR NEW.buyer_received_at IS DISTINCT FROM OLD.buyer_received_at OR NEW.garage_item_id IS DISTINCT FROM OLD.garage_item_id) THEN RAISE EXCEPTION 'Dados da compra são protegidos'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_purchase_delivery BEFORE UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.protect_purchase_delivery();
CREATE OR REPLACE FUNCTION public.notify_purchase_progress() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE label text; title text;
BEGIN
 IF NEW.status NOT IN ('completed','paid','paid_out') OR NEW.shipping_status IS NOT DISTINCT FROM OLD.shipping_status THEN RETURN NEW; END IF;
 label := CASE NEW.shipping_status WHEN 'preparing' THEN 'Preparando envio' WHEN 'in_transit' THEN 'Em trânsito' WHEN 'delivered' THEN 'Entregue' ELSE NULL END;
 IF label IS NULL THEN RETURN NEW; END IF;
 SELECT l.title INTO title FROM public.listings l WHERE l.id=NEW.listing_id;
 INSERT INTO public.notifications(user_id,actor_id,type,message,listing_id,sale_id) VALUES(NEW.buyer_id::uuid,NEW.seller_id::uuid,'push',label || ': ' || coalesce(title,'Seu colecionável'),NEW.listing_id,NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER notify_purchase_progress AFTER UPDATE OF shipping_status ON public.sales FOR EACH ROW EXECUTE FUNCTION public.notify_purchase_progress();