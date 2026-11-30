import { admin, sendToUsers } from "./push.ts";
import { deliverOrderEvents } from "./orderPushWorkflow.ts";

export async function dispatchOrderPush(saleId?: string) {
 const db = admin();
 const { data: events, error } = await db.rpc("claim_order_push_events", { p_sale: saleId ?? null });
 if (error) throw error;
 return deliverOrderEvents(events ?? [], {
  send: (event, options) => sendToUsers([event.user_id], { title: event.title, body: event.body, url: event.url, tag: `order-${event.id}` }, options),
  finish: async (event, sent, retryMinutes) => {
   const { error } = await db.from("order_push_events").update({
    state: sent ? "sent" : "pending", locked_until: null,
    sent_at: sent ? new Date().toISOString() : null,
    available_at: new Date(Date.now() + retryMinutes * 60000).toISOString(),
   }).eq("id", event.id);
   if (error) throw error;
  },
 });
}
