# Project decisions

- Queue status pushes for both parties; shared sender marks success only after provider acceptance, with stable references and durable scheduler retries. Browser dispatch is order-owner-only.

- Require shared delivery confirmation for single and cart checkout, snapshot validated delivery fields in Stripe metadata and paid sales, and finalize sales plus garage entries in a service-only, session-locked transaction; private purchase cards and receipt RPC keep tracking separate from subscription success and labels never print incomplete buyer data.

- Confirm imported listings from returned rows before refreshing desktop/mobile seller inventory; retain failed drafts and expose per-listing WhatsApp links so retries never republish successful rows.

- All photo inputs convert HEIC/HEIF via heicUpload (lazy, serialized, full-res); seller imports also bound JPEG size and verify byte signatures server-side.

- Keep batch photo work in a yielding two-worker pool, serialize file reads and per-photo crops, pause camera inference underneath uploads, bound remote waits and offer explicit retries after visual fallback; this avoids Safari memory spikes and silent retry loops while preserving originals.

- Restrict like-row reads to their authenticated owner and comment reads to authenticated viewers of the parent post; retain aggregate post counts so public pages never disclose individual interactions.

- Persist feed impressions and interest strengths in owner-only history with profile-deletion cascade; use timed visibility and engagement, freeze on-screen order, and skip seen pages so personalization stays private and scrolling remains stable.

- Reuse an eight-feature (capture, identification, rarity, pricing, music, garage, social, marketplace), in-place Embla introduction with realistic photos for first-access guidance and native onboarding, suppressing automatic screen spotlights and push prompts during the tour; never navigate or initialize the camera to demonstrate a feature, and retain the native pricing step separately.

- Serve paginated Senn readings, alerts, preferences, wishes and operational history through this project's JWT-authenticated operator-only control function; sanitized readings are service-written and never include full group conversations or credentials.

- Send signed-out browser homepage visitors to the static presentation only after session restoration; preserve installed-app login, OAuth callbacks and listing deep links to avoid redirect loops or mounting collector flows prematurely.

- Generate public brand/model catalog HTML and sitemap from anonymous-readable active listings at build time, preserving a public snapshot for offline builds; crawlers must receive content without React or access to private collections.
- Validate listing photographs before publication and share verified photo loading across public cards, stores and details; suppress missing/broken/placeholder photos rather than substituting another item, and open the original photo for enlargement.
- Keep catalog prices labelled as seller asking prices and never replace missing product photos with stock or placeholder imagery; listing details remain the source for current availability and checkout.

- Share AppHeader and SocialIconButton across collector screens and keep tab transitions opacity-only; consistent controls and motion must not create transformed ancestors that displace sticky headers or camera overlays.
- Define social interaction timings in global CSS and honor reduced motion; retain Vaul's native drawer gestures rather than overriding its drag transforms.

- Create conversation membership only through the authenticated direct-conversation RPC; allow clients to update only read timestamps, so they cannot join or move into someone else's conversation.
- Use a caller-scoped security-definer membership lookup for participant reads, with authenticated-only execution, to avoid recursive participant policies without leaking unrelated conversations.
- Keep direct ML data access and subscription updates service-only, and bind collection-image updates to the stored uploader, so browser clients cannot change shared intelligence, entitlements, or another user's files.

- Keep Senn operational access in a service-managed operator table, separate from general admin roles, and enforce it in RLS and JWT-authenticated functions; never expose pairing credentials through persistent browser storage.
- Keep Senn preferences, wishes and offers user-scoped, and require verified group participation and group consent before matching; this prevents cross-user and cross-group disclosures.
- Keep Senn WhatsApp transport disabled until the owner's real provider connector is linked; never simulate a connected session or generate placeholder pairing QR codes.

- Keep account deletion in a JWT-authenticated edge function with service-only transactional data cleanup and a shared confirmation item in both settings surfaces; keep the authenticated profile accessible after trial expiration so deletion never requires payment.

- Keep each newly captured collection photo in `user_collection.original_image_url` and its chosen 4:3 presentation in `image_url`, so future adjustments can recover the full frame without changing other items.
- Reuse `CollectiblePhotoEditor` for scanner review, batch review, and owned collection details so framing behavior stays consistent.
- Accept collection-review decisions optimistically through `useBackgroundCollectionSave` and serialize photo saves in a module-owned queue; retain each result/photo snapshot for explicit retries and invalidate the owner's profile only after confirmed saves, so new scans and navigation never redirect late callbacks to another item.
- Share the `RarityContext` shape between scanner review and collection details so special-edition facts persist consistently.
- Open feed collectibles using their `collection_item_id` and the shared collection detail drawer so one tap shows the same item information as the profile.
- Keep route modules warm in browser memory after authentication and use user-scoped, non-persistent query caches for personal data so navigation is fast without exposing previous accounts.- Send all pushes through `supabase/functions/_shared/push.ts` (VAPID-encrypted web push + APNs, logged in `push_deliveries` with unique trigger_key/ref_key), with `push-scheduler` every 5 min handling scheduled campaigns and automatic triggers, so delivery, dedupe and open-rate tracking stay in one place.

- Apply scroll-idle scaling only to the BottomNav inner island, with safe-area spacing and reduced-motion rules in global CSS; keep AppHeader untransformed so headers and camera overlays remain stable.
- Render the scanner in a body portal with a locked page and shared fullscreen viewport measurements; reapply native preview bounds after start/flip to bypass the camera plugin's aspect-fit sizing, and serialize low-resolution web detections so controls remain responsive.
- Route every scanner shutter (camera-preview, web video, native fallback) through `useQueuedCapture` and fire `CaptureButton` on pointer-down; a tap while the camera starts is queued and fired once, so the first tap is never dropped.
- Hide moderated (blocked) collectors from others through RLS on profiles, posts and user_collection using `blocked_user_ids()`, and change blocks only through the operator-only `senn-control` function with an audit event; blocking hides data and never deletes it.
- While the scanner is open, stretch html/body to the shared scanner height (`html[data-scanner-open]`); iOS paints the page background over the native camera wherever the document stops short of the screen.

- Notify wishing collectors in-app from a listings trigger (once per listing via unique index) when an active listing gains its first real photo; matching uses senn_wishes manufacturer/model/max price so it stays server-side and private.

- Seller flag + seller_details are created server-side (signup trigger or `activate_seller_profile` RPC), never by browser updates; sellers keep one collector account.

- Publish feed posts only through `postOutbox` (IndexedDB entry whose id is the post id and storage file name), flushed on enqueue, reconnect, focus and a timer; network failures wait and only server refusals fail, so offline posts survive restarts without duplicates. Collection saves hit by network errors stay accepted and retry on reconnect.
