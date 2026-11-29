ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS listing_id uuid REFERENCES public.listings(id) ON DELETE CASCADE;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('like','comment','follow','mention','push','listing_photo'));
CREATE UNIQUE INDEX IF NOT EXISTS notifications_listing_photo_once ON public.notifications (user_id, listing_id) WHERE type = 'listing_photo';

CREATE OR REPLACE FUNCTION public.listing_has_real_photo(_url text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT _url IS NOT NULL AND _url ~* '^https?://'
    AND _url !~* '^https?://(www\.)?(placehold\.co|placehold\.it|placeholder\.com|via\.placeholder\.com|dummyimage\.com|dummy-images\.com|picsum\.photos|loremflickr\.com)'
    AND _url !~* '/storage/v1/object/(sign|authenticated)/'
    AND _url !~* '(^|/)(placeholder|no[-_]?image|sem[-_]?foto)([./_-]|$)'
$$;

CREATE OR REPLACE FUNCTION public.notify_wished_listing_photo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' AND public.listing_has_real_photo(NEW.image_url)
     AND NOT public.listing_has_real_photo(OLD.image_url) THEN
    INSERT INTO public.notifications (user_id, actor_id, type, listing_id, message)
    SELECT DISTINCT w.user_id, NEW.user_id, 'listing_photo', NEW.id,
      'O ' || NEW.title || ' que você procura ganhou foto na vitrine.'
    FROM public.senn_wishes w
    WHERE w.enabled AND w.user_id <> NEW.user_id
      AND (coalesce(w.manufacturer,'') <> '' OR coalesce(w.model,'') <> '')
      AND (coalesce(w.manufacturer,'') = '' OR NEW.title ILIKE '%' || w.manufacturer || '%')
      AND (coalesce(w.model,'') = '' OR NEW.title ILIKE '%' || w.model || '%')
      AND (w.max_price_brl IS NULL OR NEW.price IS NULL OR NEW.price <= w.max_price_brl)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_wished_listing_photo() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS on_listing_photo_added ON public.listings;
CREATE TRIGGER on_listing_photo_added AFTER UPDATE OF image_url, status ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.notify_wished_listing_photo();