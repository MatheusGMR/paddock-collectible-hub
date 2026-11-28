import { describe, expect, it } from "vitest";
import { canManageSenn, canMonitorGroup, matchesSennWish, personalizedSennAlert } from "../../supabase/functions/_shared/sennRules";

const preference = { user_id: "colecionador-a", preferred_name: "Matheus", alerts_enabled: true, consent_at: "2026-11-28T19:00:00Z" };
const wish = { user_id: "colecionador-a", model: "Porsche 911", manufacturer: "Hot Wheels", scale: "1:64", max_price_brl: 120, enabled: true };
const offer = { group_id: "grupo-autorizado", model: "Porsche 911 GT3", manufacturer: "Hot Wheels", scale: "1:64", price_brl: 100 };

describe("Senn privado e personalizado", () => {
  it("reserva QR Code, controle e histórico ao proprietário designado, não a outros administradores", () => {
    expect(canManageSenn("proprietario", ["proprietario"])).toBe(true);
    expect(canManageSenn("outro-admin", ["proprietario"])).toBe(false);
    expect(canManageSenn("", ["proprietario"])).toBe(false);
  });
  it("não usa os desejos de outro usuário", () => {
    expect(matchesSennWish(preference, wish, offer, [offer.group_id])).toBe(true);
    expect(matchesSennWish({ ...preference, user_id: "colecionador-b" }, wish, offer, [offer.group_id])).toBe(false);
  });
  it("só revela ofertas de grupos com participação verificada", () => {
    expect(matchesSennWish(preference, wish, offer, ["outro-grupo"])).toBe(false);
  });
  it("respeita o orçamento individual e não pressupõe preço desconhecido", () => {
    expect(matchesSennWish(preference, wish, { ...offer, price_brl: 121 }, [offer.group_id])).toBe(false);
    expect(matchesSennWish(preference, wish, { ...offer, price_brl: 120 }, [offer.group_id])).toBe(true);
    expect(matchesSennWish(preference, wish, { ...offer, price_brl: null }, [offer.group_id])).toBe(false);
  });
  it("não envia alertas sem consentimento ou após desativação", () => {
    expect(matchesSennWish({ ...preference, consent_at: null }, wish, offer, [offer.group_id])).toBe(false);
    expect(matchesSennWish({ ...preference, alerts_enabled: false }, wish, offer, [offer.group_id])).toBe(false);
  });
  it("não monitora grupos sem autorização nem enquanto pausado", () => {
    expect(canMonitorGroup(true, true, false)).toBe(true);
    expect(canMonitorGroup(false, true, false)).toBe(false);
    expect(canMonitorGroup(true, true, true)).toBe(false);
  });
  it("personaliza a oferta com o nome escolhido sem misturar identidades", () => {
    expect(personalizedSennAlert(preference, offer).startsWith("Matheus, encontrei")).toBe(true);
    expect(personalizedSennAlert({ ...preference, preferred_name: "Ana" }, offer).startsWith("Ana, encontrei")).toBe(true);
  });
});