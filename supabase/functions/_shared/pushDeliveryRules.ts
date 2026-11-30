export interface DeliveryReference { campaignId?: string; triggerKey?: string; refKey?: string }
export function newPushDelivery(userId: string, opts: DeliveryReference) {
 return { user_id: userId, campaign_id: opts.campaignId ?? null, trigger_key: opts.triggerKey ?? null, ref_key: opts.refKey ?? null, status: "pending" };
}
export const canResumePushDelivery = (status: string) => ["pending", "failed"].includes(status);
