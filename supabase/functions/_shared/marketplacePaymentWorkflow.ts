export interface MarketplaceSession {
  id: string;
  mode: string | null;
  payment_status: string;
  metadata: Record<string, string> | null;
}
export const marketplaceCheckoutMethods = ["card", "pix"] as const;
export const marketplacePaymentEvents = ["checkout.session.completed", "checkout.session.async_payment_succeeded"] as const;

export interface PaidSaleRecord {
  listing_id: string;
  sale_price: number;
  platform_fee_total: number;
  seller_net: number;
}
interface Dependencies {
  readLines: () => Promise<{ has_more: boolean; data: { amount_total: number; currency: string }[] }>;
  verifyListings: (ids: string[]) => Promise<void>;
  finalize: (buyer: string, records: PaidSaleRecord[]) => Promise<unknown>;
  enqueuePush: (buyer: string) => Promise<void>;
}

// Both browser confirmation and signed Stripe delivery pass a freshly retrieved session.
export async function confirmMarketplaceSession(session: MarketplaceSession, deps: Dependencies) {
  if (session.mode !== "payment") return { confirmed: false, reason: "not_marketplace_payment" };
  if (session.payment_status !== "paid") return { confirmed: false, reason: "payment_not_paid" };
  const metadata = session.metadata ?? {};
  const buyer = metadata.user_id;
  if (!buyer) throw new Error("Comprador não identificado.");
  const ids: unknown = metadata.listing_ids ? JSON.parse(metadata.listing_ids) : metadata.listing_id ? [metadata.listing_id] : [];
  if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== "string") || new Set(ids).size !== ids.length) {
    throw new Error("Não foi possível identificar os itens da compra.");
  }
  const listingIds = ids as string[];
  await deps.verifyListings(listingIds);
  const lines = await deps.readLines();
  if (lines.has_more || lines.data.length !== listingIds.length) throw new Error("Não foi possível conferir os valores do pedido.");
  const records = listingIds.map((id, index) => {
    const line = lines.data[index];
    if (!line || line.amount_total <= 0 || line.currency !== "brl") throw new Error("Valor do pedido inválido.");
    const salePrice = line.amount_total / 100;
    const totalFee = Math.round((1.99 + salePrice * 0.0499) * 100) / 100;
    return { listing_id: id, sale_price: salePrice, platform_fee_total: totalFee, seller_net: Math.round((salePrice - totalFee) * 100) / 100 };
  });
  const result = await deps.finalize(buyer, records);
  // Persist notifications before acknowledging Stripe, so failures are retried by Stripe.
  await deps.enqueuePush(buyer);
  return result;
}