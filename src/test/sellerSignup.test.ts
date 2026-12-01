import { describe, it, expect } from "vitest";
import { isSellerLink, isStoreStepComplete, sellerSignupMetadata } from "@/lib/sellerSignup";

describe("cadastro de lojista", () => {
  it("o link dedicado já escolhe o perfil de lojista", () => {
    expect(isSellerLink(new URLSearchParams("perfil=lojista&origem=landing"))).toBe(true);
    expect(isSellerLink(new URLSearchParams(""))).toBe(false);
  });
  it("exige nome, CPF/CNPJ válido em tamanho, cidade e UF", () => {
    expect(isStoreStepComplete({ businessName: "Garagem X", document: "123.456.789-01", city: "Recife", state: "PE" })).toBe(true);
    expect(isStoreStepComplete({ businessName: "Garagem X", document: "1234", city: "Recife", state: "PE" })).toBe(false);
    expect(isStoreStepComplete({ businessName: "Garagem X", document: "12345678000199", city: "Recife", state: "" })).toBe(false);
  });
  it("envia a intenção de lojista para o servidor criar perfil e loja juntos", () => {
    const m = sellerSignupMetadata({ businessName: " Loja ", document: "12.345.678/0001-99", city: "Recife", state: "pe" }, "landing");
    expect(m).toMatchObject({ account_type: "seller", business_name: "Loja", document_number: "12345678000199", store_state: "PE", signup_origin: "landing" });
  });
});

import { sellerChecklist } from "@/lib/sellerOnboarding";
describe("checklist do lojista", () => {
  it("só fica completo com dados, envio, recebimento e um anúncio ativo", () => {
    const full = { business_name: "L", document_number: "1", address_street: "R", address_number: "1", address_zip: "1", address_city: "C", address_state: "PE", stripe_account_id: "acct" } as any;
    expect(sellerChecklist(full, 1).every((i) => i.done)).toBe(true);
    expect(sellerChecklist({ ...full, stripe_account_id: undefined }, 1).find((i) => i.key === "recebimento")!.done).toBe(false);
    expect(sellerChecklist(full, 0).find((i) => i.key === "anuncio")!.done).toBe(false);
  });
});
