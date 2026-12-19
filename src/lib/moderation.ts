import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ReportContentType = "post" | "comment" | "profile" | "listing" | "message";

export const REPORT_REASONS = [
  { value: "spam", label: "Spam" },
  { value: "inappropriate", label: "Conteúdo impróprio" },
  { value: "fraud", label: "Golpe ou fraude" },
  { value: "harassment", label: "Assédio" },
  { value: "intellectual_property", label: "Propriedade intelectual" },
  { value: "other", label: "Outro" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_DETAILS_MAX = 500;
export const CONTENT_LABELS: Record<ReportContentType, string> = {
  post: "publicação", comment: "comentário", profile: "perfil", listing: "anúncio", message: "mensagem",
};
export const reasonLabel = (reason: string) => REPORT_REASONS.find((item) => item.value === reason)?.label ?? reason;

/** "Outro" precisa de uma explicação; os demais motivos aceitam o texto como complemento. */
export function reportError(reason: ReportReason | null, details: string): string | null {
  if (!reason) return "Escolha um motivo";
  const text = details.trim();
  if (text.length > REPORT_DETAILS_MAX) return `Use até ${REPORT_DETAILS_MAX} caracteres`;
  if (reason === "other" && text.length < 5) return "Descreva o problema";
  return null;
}

// Conteúdo e pessoas ocultados nesta sessão: some na hora, antes de o servidor responder de novo.
const hiddenContent = new Set<string>();
const hiddenUsers = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const notify = () => { version += 1; listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const hideContent = (type: ReportContentType, id: string) => { hiddenContent.add(`${type}:${id}`); notify(); };
export const setUserHidden = (userId: string, hidden: boolean) => {
  if (hidden) hiddenUsers.add(userId); else hiddenUsers.delete(userId);
  notify();
};
export const resetHidden = () => { hiddenContent.clear(); hiddenUsers.clear(); notify(); };

// Ao sair da conta, nada do que foi ocultado vale para a próxima pessoa neste aparelho.
supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") resetHidden(); });

export function useHidden() {
  useSyncExternalStore(subscribe, () => version, () => version);
  return {
    isContentHidden: (type: ReportContentType, id: string) => hiddenContent.has(`${type}:${id}`),
    isUserHidden: (userId?: string | null) => !!userId && hiddenUsers.has(userId),
  };
}

export async function submitReport(input: {
  type: ReportContentType; id: string; reason: ReportReason; details?: string; block?: boolean;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke("report-content", {
    body: { content_type: input.type, content_id: input.id, reason: input.reason, details: input.details?.trim() || null, block: !!input.block },
  });
  if (error || !data?.ok) throw new Error("Não foi possível enviar a denúncia");
  hideContent(input.type, input.id);
  if (input.block && data.reported_user_id) setUserHidden(data.reported_user_id, true);
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Entre na sua conta para continuar");
  return id;
}

export async function blockUser(userId: string): Promise<void> {
  const me = await currentUserId();
  const { error } = await supabase.from("user_blocks").insert({ blocker_id: me, blocked_id: userId });
  if (error && error.code !== "23505") throw error;
  setUserHidden(userId, true);
}

export async function unblockUser(userId: string): Promise<void> {
  const me = await currentUserId();
  const { error } = await supabase.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", userId);
  if (error) throw error;
  setUserHidden(userId, false);
}

export interface BlockedUser { user_id: string; username: string; avatar_url: string | null }

export async function fetchBlockedUsers(): Promise<BlockedUser[]> {
  const me = await currentUserId();
  const { data: blocks, error } = await supabase.from("user_blocks").select("blocked_id, created_at")
    .eq("blocker_id", me).order("created_at", { ascending: false });
  if (error) throw error;
  const ids = (blocks ?? []).map((row) => row.blocked_id);
  if (!ids.length) return [];
  const { data: profiles } = await supabase.from("profiles").select("user_id, username, avatar_url").in("user_id", ids);
  const byId = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
  return ids.map((id) => byId.get(id) ?? { user_id: id, username: "Usuário", avatar_url: null });
}
