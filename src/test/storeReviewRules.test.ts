import { describe, expect, it } from "vitest";
import { effectiveSubscriptionStatus } from "@/lib/platform";
import { reportError } from "@/lib/moderation";

describe("recursos no app das lojas", () => {
  it("libera tudo no app nativo, mesmo com o teste expirado ou cancelado", () => {
    expect(effectiveSubscriptionStatus("expired", true)).toBe("active");
    expect(effectiveSubscriptionStatus("canceled", true)).toBe("active");
    expect(effectiveSubscriptionStatus("trial", true)).toBe("active");
  });

  it("mantém o primeiro acesso identificável no app nativo", () => {
    expect(effectiveSubscriptionStatus("none", true)).toBe("none");
  });

  it("não muda nada na web", () => {
    for (const status of ["none", "trial", "active", "expired", "canceled"] as const) {
      expect(effectiveSubscriptionStatus(status, false)).toBe(status);
    }
  });
});

describe("denúncia", () => {
  it("exige um motivo", () => {
    expect(reportError(null, "")).toBe("Escolha um motivo");
  });

  it("aceita os motivos listados sem texto, mas exige explicação em Outro", () => {
    expect(reportError("spam", "")).toBeNull();
    expect(reportError("other", " ")).toBe("Descreva o problema");
    expect(reportError("other", "Perfil falso se passando por loja")).toBeNull();
  });
});
