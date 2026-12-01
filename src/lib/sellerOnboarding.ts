import type { SellerDetails } from "@/hooks/useSellerData";

export type SellerChecklistTarget = "conta" | "importar";
export interface SellerChecklistItem { key: string; label: string; done: boolean; target: SellerChecklistTarget }

export const sellerChecklist = (d: SellerDetails | null, activeListings: number): SellerChecklistItem[] => [
  { key: "loja", label: "Dados da loja", done: !!(d?.business_name && d?.document_number), target: "conta" },
  { key: "envio", label: "Endereço de envio", done: !!(d?.address_street && d?.address_number && d?.address_zip && d?.address_city && d?.address_state), target: "conta" },
  { key: "recebimento", label: "Conta de recebimento", done: !!d?.stripe_account_id, target: "conta" },
  { key: "anuncio", label: "Primeiro anúncio", done: activeListings > 0, target: "importar" },
];
