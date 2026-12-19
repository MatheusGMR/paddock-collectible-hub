import { Capacitor } from "@capacitor/core";

/** App instalado pelas lojas (iOS/Android), onde não há compra de recursos digitais. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

export type SubscriptionStatus = "none" | "trial" | "active" | "expired" | "canceled";

/**
 * No app nativo todos os recursos ficam liberados para quem tem conta: nenhum estado
 * de assinatura pode levar a uma tela de cobrança. "none" é mantido apenas para
 * identificar o primeiro acesso e mostrar a apresentação inicial.
 */
export const effectiveSubscriptionStatus = (status: SubscriptionStatus, native: boolean): SubscriptionStatus =>
  native && status !== "none" ? "active" : status;
