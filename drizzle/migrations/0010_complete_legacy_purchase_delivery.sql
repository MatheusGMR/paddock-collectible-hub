CREATE OR REPLACE FUNCTION public.complete_purchase_delivery(p_sale uuid,p_buyer uuid,p_delivery jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_delivery IS NULL OR EXISTS (SELECT 1 FROM unnest(ARRAY['name','document_number','phone','address_zip','address_street','address_number','address_neighborhood','city','address_state']) AS k WHERE coalesce(trim(p_delivery->>k),'')='') THEN RAISE EXCEPTION 'Dados de entrega incompletos'; END IF;
 UPDATE public.sales SET buyer_delivery=p_delivery WHERE id=p_sale AND buyer_id=p_buyer::text AND buyer_delivery IS NULL AND status IN ('completed','paid','paid_out');
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado ou dados já confirmados'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.complete_purchase_delivery(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_purchase_delivery(uuid,uuid,jsonb) TO service_role;