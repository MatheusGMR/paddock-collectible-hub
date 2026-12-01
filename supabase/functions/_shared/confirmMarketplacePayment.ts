import type Stripe from "npm:stripe@18.5.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { deliverySchema, deliveryFields } from "./delivery.ts";
import { dispatchOrderPush } from "./orderPush.ts";
import { confirmMarketplaceSession } from "./marketplacePaymentWorkflow.ts";

export async function confirmMarketplacePayment(db: SupabaseClient, stripe: Stripe, session: Stripe.Checkout.Session) {
  const metadata = session.metadata ?? {};
  return confirmMarketplaceSession(session, {
    verifyListings: async ids => {
      const { data, error } = await db.from("listings").select("id").in("id", ids);
      if (error || data?.length !== ids.length) throw new Error("Itens da compra não encontrados.");
    },
    readLines: () => stripe.checkout.sessions.listLineItems(session.id, { limit: 100 }),
    finalize: async (buyer, records) => {
      const parsed = deliverySchema.safeParse(Object.fromEntries(deliveryFields.map(([key]) => [key, metadata[`delivery_${key}`] ?? ""])));
      const { data, error } = await db.rpc("finalize_marketplace_purchase", {
        p_session: session.id, p_buyer: buyer, p_records: records, p_delivery: parsed.success ? parsed.data : null,
      });
      if (error) throw error;
      return data;
    },
    enqueuePush: async buyer => {
      const { data: sales, error } = await db.from("sales").select("id,listing_id").eq("stripe_session_id", session.id).eq("buyer_id", buyer);
      if (error) throw error;
      const seen = new Set<string>();
      for (const sale of sales ?? []) {
        if (seen.has(sale.listing_id)) continue;
        seen.add(sale.listing_id);
        const { error: enqueueError } = await db.rpc("enqueue_order_status_push", { p_sale: sale.id, p_event: "confirmed" });
        if (enqueueError) throw enqueueError;
      }
      EdgeRuntime.waitUntil(dispatchOrderPush().catch(() => { console.error("Order push pending for automatic retry"); }));
    },
  });
}