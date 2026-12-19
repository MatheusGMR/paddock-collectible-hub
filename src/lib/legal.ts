export const SUPPORT_EMAIL = "contato@paddockonline.com";
export const TERMS_PATH = "/termos";
export const PRIVACY_PATH = "/privacy";
export const TERMS_UPDATED_AT = "19 de dezembro de 2026";

/** Abre Termos ou Privacidade sem sair da tela atual (preserva um cadastro em andamento). */
export async function openLegalPage(path: string) {
  const { isNativeApp } = await import("@/lib/platform");
  if (isNativeApp()) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: `https://paddockonline.com${path}` });
  } else {
    window.open(path, "_blank", "noopener");
  }
}
