import { describe, expect, it, vi } from "vitest";
import { confirmMarketplaceSession, marketplaceCheckoutMethods, marketplacePaymentEvents } from "../../supabase/functions/_shared/marketplacePaymentWorkflow";

const paid = { id: "cs_pix", mode: "payment", payment_status: "paid", metadata: { user_id: "buyer", listing_id: "car" } };
function dependencies() {
  return {
    readLines: vi.fn(async () => ({ has_more: false, data: [{ amount_total: 6000, currency: "brl" }] })),
    verifyListings: vi.fn(async () => undefined),
    finalize: vi.fn(async () => ({ confirmed: true })),
    enqueuePush: vi.fn(async () => undefined),
  };
}
describe("Pix intermediado pelo Stripe", () => {
  it("oferece Pix e mantém cartão", () => { expect([...marketplaceCheckoutMethods]).toEqual(["card", "pix"]); });
  it("confirma mesmo sem retorno ao app pelo evento de pagamento assíncrono", () => {
    expect([...marketplacePaymentEvents]).toEqual(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);
  });
  it("não contabiliza Pix aguardando pagamento", async () => {
    const deps = dependencies();
    expect(await confirmMarketplaceSession({ ...paid, payment_status: "unpaid" }, deps)).toEqual({ confirmed: false, reason: "payment_not_paid" });
    expect(deps.finalize).not.toHaveBeenCalled(); expect(deps.enqueuePush).not.toHaveBeenCalled();
  });
  it("contabiliza os R$ 60 confirmados pelo Stripe e avisa os participantes", async () => {
    const deps = dependencies();
    expect(await confirmMarketplaceSession(paid, deps)).toEqual({ confirmed: true });
    expect(deps.finalize).toHaveBeenCalledWith("buyer", [{ listing_id: "car", sale_price: 60, platform_fee_total: 4.98, seller_net: 55.02 }]);
    expect(deps.enqueuePush).toHaveBeenCalledWith("buyer");
  });
  it("não mistura assinatura com compra de carrinho", async () => {
    const deps = dependencies();
    await confirmMarketplaceSession({ ...paid, mode: "subscription" }, deps);
    expect(deps.finalize).not.toHaveBeenCalled();
  });
  it("recusa moeda diferente de BRL", async () => {
    const deps = dependencies(); deps.readLines.mockResolvedValue({ has_more: false, data: [{ amount_total: 6000, currency: "usd" }] });
    await expect(confirmMarketplaceSession(paid, deps)).rejects.toThrow("Valor do pedido inválido.");
    expect(deps.finalize).not.toHaveBeenCalled();
  });
  it("pede reenvio quando a contabilização falha", async () => {
    const deps = dependencies(); deps.finalize.mockRejectedValue(new Error("temporário"));
    await expect(confirmMarketplaceSession(paid, deps)).rejects.toThrow("temporário");
    expect(deps.enqueuePush).not.toHaveBeenCalled();
  });
  it("pede reenvio quando não conseguiu guardar os avisos", async () => {
    const deps = dependencies(); deps.enqueuePush.mockRejectedValue(new Error("temporário"));
    await expect(confirmMarketplaceSession(paid, deps)).rejects.toThrow("temporário");
  });
});