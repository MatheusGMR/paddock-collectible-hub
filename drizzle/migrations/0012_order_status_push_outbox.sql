CREATE TABLE public.order_push_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, audience text NOT NULL, event_key text NOT NULL, title text NOT NULL, body text NOT NULL, url text NOT NULL,
 state text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0, available_at timestamptz NOT NULL DEFAULT now(), locked_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz, UNIQUE(sale_id,audience,event_key)
);
GRANT ALL ON public.order_push_events TO service_role;
ALTER TABLE public.order_push_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages order push events" ON public.order_push_events FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX order_push_events_user_idx ON public.order_push_events(user_id);
CREATE INDEX order_push_events_due_idx ON public.order_push_events(available_at) WHERE state <> 'sent';
CREATE OR REPLACE FUNCTION public.enqueue_order_status_push(p_sale uuid,p_event text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.sales%rowtype; title text; label text;
BEGIN
 SELECT * INTO s FROM public.sales WHERE id=p_sale;
 IF NOT FOUND THEN RETURN; END IF;
 IF p_event IN ('canceled','refunded') THEN
  IF s.status NOT IN ('canceled','cancelled','refunded') THEN RETURN; END IF;
 ELSE
  IF s.status NOT IN ('completed','paid','paid_out') THEN RETURN; END IF;
  IF p_event='received' AND s.buyer_received_at IS NULL THEN RETURN; END IF;
  IF p_event IN ('preparing','in_transit','delivered') AND s.shipping_status<>p_event THEN RETURN; END IF;
 END IF;
 label := CASE p_event WHEN 'confirmed' THEN 'confirmada' WHEN 'preparing' THEN 'Preparando envio' WHEN 'in_transit' THEN 'Em trânsito' WHEN 'delivered' THEN 'Entregue' WHEN 'received' THEN 'Recebimento confirmado' WHEN 'canceled' THEN 'cancelada' WHEN 'refunded' THEN 'reembolsada' ELSE NULL END;
 IF label IS NULL THEN RETURN; END IF;
 SELECT l.title INTO title FROM public.listings l WHERE l.id=s.listing_id;
 INSERT INTO public.order_push_events(sale_id,user_id,audience,event_key,title,body,url) VALUES
 (s.id,s.buyer_id::uuid,'buyer',p_event,CASE WHEN p_event IN ('confirmed','canceled','refunded') THEN 'Compra '||label ELSE label END,coalesce(title,'Seu colecionável'),'/purchases?sale='||s.id),
 (s.id,s.seller_id::uuid,'seller',p_event,CASE WHEN p_event IN ('confirmed','canceled','refunded') THEN 'Venda '||label ELSE label END,coalesce(title,'Seu colecionável'),'/seller/order/'||s.id)
 ON CONFLICT(sale_id,audience,event_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_order_status_push(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_order_status_push(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.queue_order_status_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.status IN ('completed','paid','paid_out') THEN PERFORM public.enqueue_order_status_push(NEW.id,'confirmed'); END IF;
 ELSE
  IF NEW.status IS DISTINCT FROM OLD.status THEN
   IF OLD.status NOT IN ('completed','paid','paid_out') AND NEW.status IN ('completed','paid','paid_out') THEN PERFORM public.enqueue_order_status_push(NEW.id,'confirmed'); END IF;
   IF NEW.status IN ('canceled','cancelled') THEN PERFORM public.enqueue_order_status_push(NEW.id,'canceled'); END IF;
   IF NEW.status='refunded' THEN PERFORM public.enqueue_order_status_push(NEW.id,'refunded'); END IF;
  END IF;
  IF NEW.shipping_status IS DISTINCT FROM OLD.shipping_status THEN PERFORM public.enqueue_order_status_push(NEW.id,NEW.shipping_status); END IF;
  IF NEW.buyer_received_at IS NOT NULL AND OLD.buyer_received_at IS NULL THEN PERFORM public.enqueue_order_status_push(NEW.id,'received'); END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER queue_order_status_push AFTER INSERT OR UPDATE OF status,shipping_status,buyer_received_at ON public.sales FOR EACH ROW EXECUTE FUNCTION public.queue_order_status_push();
CREATE OR REPLACE FUNCTION public.claim_order_push_events(p_sale uuid DEFAULT NULL) RETURNS SETOF public.order_push_events LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 WITH due AS (SELECT id FROM public.order_push_events WHERE state<>'sent' AND available_at<=now() AND (locked_until IS NULL OR locked_until<now()) AND (p_sale IS NULL OR sale_id=p_sale) ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED)
 UPDATE public.order_push_events e SET locked_until=now()+interval '5 minutes',attempts=attempts+1 FROM due WHERE e.id=due.id RETURNING e.*;
$$;
REVOKE ALL ON FUNCTION public.claim_order_push_events(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_push_events(uuid) TO service_role;