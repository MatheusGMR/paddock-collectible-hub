export interface SennPreference {
  user_id: string;
  preferred_name: string;
  alerts_enabled: boolean;
  consent_at: string | null;
}

export interface SennWish {
  user_id: string;
  model: string;
  manufacturer: string;
  scale: string;
  max_price_brl: number | null;
  enabled: boolean;
}

export interface SennOffer {
  group_id: string;
  model: string;
  manufacturer: string;
  scale: string;
  price_brl: number | null;
}

export function canManageSenn(userId: string, operatorIds: string[]): boolean {
  return Boolean(userId) && operatorIds.includes(userId);
}

export function canMonitorGroup(consentConfirmed: boolean, enabled: boolean, paused: boolean): boolean {
  return consentConfirmed && enabled && !paused;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function matchesSennWish(
  preference: SennPreference,
  wish: SennWish,
  offer: SennOffer,
  verifiedGroupIds: string[],
): boolean {
  if (!preference.alerts_enabled || !preference.consent_at || !wish.enabled) return false;
  if (preference.user_id !== wish.user_id || !verifiedGroupIds.includes(offer.group_id)) return false;
  const model = normalize(wish.model);
  if (!model || !(" " + normalize(offer.model) + " ").includes(" " + model + " ")) return false;
  if (wish.manufacturer && normalize(wish.manufacturer) !== normalize(offer.manufacturer)) return false;
  if (wish.scale && normalize(wish.scale) !== normalize(offer.scale)) return false;
  if (wish.max_price_brl !== null && (offer.price_brl === null || offer.price_brl > wish.max_price_brl)) return false;
  return true;
}

export function personalizedSennAlert(preference: SennPreference, offer: SennOffer): string {
  const name = preference.preferred_name.trim();
  const price = offer.price_brl === null ? "preço não informado" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(offer.price_brl);
  return `${name ? name + ", encontrei" : "Encontrei"} ${offer.model} na sua lista de desejos: ${price}.`;
}