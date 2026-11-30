REVOKE ALL ON public.order_push_events FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.order_push_events TO service_role;