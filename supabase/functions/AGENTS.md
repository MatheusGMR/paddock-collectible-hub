# Payment confirmation

- Keep Pix and card enabled for BRL marketplace Checkout with Adaptive Pricing disabled, so charges stay in the marketplace currency.
- Browser confirmation and signature-verified Stripe webhooks must use the shared marketplace finalizer and session-locked RPC; paid-only finalization and durable push enqueueing avoid lost or duplicate orders when buyers leave Checkout.