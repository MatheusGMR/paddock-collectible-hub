WITH ranked AS (
  SELECT id, first_value(id) OVER w AS keep_id, row_number() OVER w AS rn
  FROM public.sales WHERE stripe_session_id IS NOT NULL
  WINDOW w AS (PARTITION BY stripe_session_id, listing_id ORDER BY (garage_item_id IS NULL), created_at)
), dups AS (SELECT id, keep_id FROM ranked WHERE rn > 1)
UPDATE public.order_push_events e SET sale_id = d.keep_id FROM dups d WHERE e.sale_id = d.id;
WITH ranked AS (
  SELECT id, first_value(id) OVER w AS keep_id, row_number() OVER w AS rn
  FROM public.sales WHERE stripe_session_id IS NOT NULL
  WINDOW w AS (PARTITION BY stripe_session_id, listing_id ORDER BY (garage_item_id IS NULL), created_at)
), dups AS (SELECT id, keep_id FROM ranked WHERE rn > 1)
UPDATE public.notifications n SET sale_id = d.keep_id FROM dups d WHERE n.sale_id = d.id;
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY stripe_session_id, listing_id ORDER BY (garage_item_id IS NULL), created_at) AS rn
  FROM public.sales WHERE stripe_session_id IS NOT NULL
)
DELETE FROM public.sales s USING ranked r WHERE s.id = r.id AND r.rn > 1;
CREATE UNIQUE INDEX IF NOT EXISTS sales_session_listing_unique ON public.sales(stripe_session_id, listing_id) WHERE stripe_session_id IS NOT NULL;