# Payment confirmation

- Keep Pix and card enabled for BRL marketplace Checkout with Adaptive Pricing disabled, so charges stay in the marketplace currency.
- Browser confirmation and signature-verified Stripe webhooks must use the shared marketplace finalizer and session-locked RPC; paid-only finalization and durable push enqueueing avoid lost or duplicate orders when buyers leave Checkout.

# Scanner learning

- `ml-feedback` only records corrections (with reporter ids) and scan outcomes; lessons are created, safety-tested on confirmed collection photos and switched on/off only by the weekly cron-authenticated `ml-learn`, using the pure rules in `_shared/scannerLearningRules.ts`, so one user or one bad lesson cannot degrade recognition.
- A scan's A/B result stays unrated until the collector acts (garage insert trigger, like or error report via `resolve_scan_outcome`); never record success at scan time.
- `analyze-collectible` appends the cached `scanner_reference_catalog` to its prompt and accepts candidate lessons only with the cron secret header.
