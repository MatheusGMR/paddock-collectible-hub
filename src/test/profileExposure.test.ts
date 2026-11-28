import { describe, expect, it } from "vitest";
import { profileExposures } from "../../supabase/functions/_shared/profileExposure";

describe("profile exposure detection", () => {
  it("flags filled contact, document and address fields", () => {
    expect(profileExposures({ phone: "11999998888", document_number: "123", address_zip: "01000-000" })).toEqual(["Telefone", "Documento", "Endereço"]);
  });
  it("flags phone, CPF and e-mail written in the bio", () => {
    expect(profileExposures({ bio: "Chama no (11) 98888-7777" })).toEqual(["Telefone na bio"]);
    expect(profileExposures({ bio: "cpf 123.456.789-09 a@b.com" })).toEqual(["CPF na bio", "E-mail na bio"]);
  });
  it("does not flag a clean profile", () => {
    expect(profileExposures({ phone: " ", bio: "Coleciono Hot Wheels desde 1998", city: "São Paulo" })).toEqual([]);
  });
});
