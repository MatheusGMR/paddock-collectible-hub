import { z } from "npm:zod@3.25.76";

export const deliveryFields = [
  ["name", "Nome completo"], ["document_number", "CPF ou CNPJ"], ["phone", "Celular"],
  ["address_zip", "CEP"], ["address_street", "Rua / avenida"], ["address_number", "Número"],
  ["address_complement", "Complemento (opcional)"], ["address_neighborhood", "Bairro"],
  ["city", "Cidade"], ["address_state", "UF"],
] as const;
const required = (label: string, max = 150) => z.string().trim().min(1, `Preencha ${label}.`).max(max);
const digits = (value: string) => value.replace(/\D/g, "");
export const deliverySchema = z.object({
  name: required("o nome completo").refine(v => v.split(/\s+/).length >= 2, "Informe nome e sobrenome."),
  document_number: required("o CPF/CNPJ", 25).transform(digits).refine(v => [11, 14].includes(v.length) && !/^(\d)\1+$/.test(v), "Informe um CPF ou CNPJ válido."),
  phone: required("o celular", 25).transform(digits).refine(v => [10, 11].includes(v.length), "Informe o celular com DDD."),
  address_zip: required("o CEP", 15).transform(digits).refine(v => v.length === 8, "O CEP deve ter 8 dígitos."),
  address_street: required("a rua"), address_number: required("o número (ou S/N)", 20),
  address_complement: z.string().trim().max(150).default(""), address_neighborhood: required("o bairro"), city: required("a cidade"),
  address_state: required("a UF", 2).transform(v => v.toUpperCase()).refine(v => "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ").includes(v), "Informe uma UF válida."),
});
export type DeliveryData = z.infer<typeof deliverySchema>;
export const emptyDelivery = Object.fromEntries(deliveryFields.map(([key]) => [key, ""])) as DeliveryData;
