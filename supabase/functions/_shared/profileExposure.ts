export interface ExposureProfile {
  phone?: string | null; document_number?: string | null; address_street?: string | null;
  address_zip?: string | null; bio?: string | null; city?: string | null;
}

const phonePattern = /(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s.]?\d{4}/;
const emailPattern = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const cpfPattern = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/;

/** Lists the personal data a profile exposes, labelled for the operator. */
export function profileExposures(profile: ExposureProfile): string[] {
  const found: string[] = [];
  const filled = (value?: string | null) => Boolean(value && value.trim());
  if (filled(profile.phone)) found.push("Telefone");
  if (filled(profile.document_number)) found.push("Documento");
  if (filled(profile.address_street) || filled(profile.address_zip)) found.push("Endereço");
  const bio = profile.bio ?? "";
  if (cpfPattern.test(bio)) found.push("CPF na bio");
  else if (phonePattern.test(bio)) found.push("Telefone na bio");
  if (emailPattern.test(bio)) found.push("E-mail na bio");
  return found;
}
