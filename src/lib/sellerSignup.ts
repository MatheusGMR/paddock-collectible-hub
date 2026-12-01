export interface StoreInfo {
  businessName: string;
  document: string;
  city: string;
  state: string;
}

export const SELLER_INTENT_KEY = "paddock_signup_intent";

export const emptyStoreInfo: StoreInfo = { businessName: "", document: "", city: "", state: "" };

export const isSellerLink = (params: URLSearchParams) =>
  ["lojista", "loja", "seller"].includes((params.get("perfil") || "").toLowerCase());

export const isStoreStepComplete = (s: StoreInfo) => {
  const digits = s.document.replace(/\D/g, "");
  return s.businessName.trim().length >= 2 && (digits.length === 11 || digits.length === 14) && s.city.trim().length >= 2 && /^[A-Za-z]{2}$/.test(s.state.trim());
};

export const sellerSignupMetadata = (s: StoreInfo, origin?: string | null): Record<string, string> => ({
  account_type: "seller",
  business_name: s.businessName.trim(),
  document_number: s.document.replace(/\D/g, ""),
  store_city: s.city.trim(),
  store_state: s.state.trim().toUpperCase(),
  ...(origin ? { signup_origin: origin.slice(0, 60) } : {}),
});
