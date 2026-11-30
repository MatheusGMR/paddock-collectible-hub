export interface OrderPushEvent {
  id: string; user_id: string; title: string; body: string; url: string; attempts: number;
}
export interface OrderPushResult { sent: number; failed: number; alreadySent?: number }
export const orderPushRetryMinutes = (attempts: number) => Math.min(60, 5 * 2 ** Math.min(Math.max(attempts - 1, 0), 4));

/** Operational updates always bypass campaign quiet hours/caps and use stable event references. */
export async function deliverOrderEvents(events: OrderPushEvent[], steps: {
 send: (event: OrderPushEvent, options: { triggerKey: string; refKey: string; inApp: false; retryFailed: true }) => Promise<OrderPushResult>;
 finish: (event: OrderPushEvent, sent: boolean, retryMinutes: number) => Promise<void>;
}) {
 let sent = 0, pending = 0, cursor = 0;
 const worker = async () => {
  while (cursor < events.length) {
   const event = events[cursor++];
   if (!event) continue;
   let delivered = false;
   try {
    const result = await steps.send(event, { triggerKey: "order_status", refKey: event.id, inApp: false, retryFailed: true });
    delivered = result.sent > 0 || (result.alreadySent ?? 0) > 0;
   } catch { /* Keep the durable event for retry, including missing device/provider configuration. */ }
   await steps.finish(event, delivered, orderPushRetryMinutes(event.attempts));
   if (delivered) sent++; else pending++;
  }
 };
 await Promise.all([worker(), worker()]);
 return { sent, pending };
}
