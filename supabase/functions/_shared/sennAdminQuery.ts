export type SennReport = "readings" | "alerts" | "preferences" | "wishes" | "events";
export const sennReportSources: Record<SennReport, { table: string; columns: string; date: string; search: string }> = {
  readings: { table: "senn_readings", columns: "id,group_id,summary,model,manufacturer,scale,price_brl,outcome,created_at", date: "created_at", search: "summary" },
  alerts: { table: "senn_alerts", columns: "id,user_id,group_id,title,body,price_brl,created_at", date: "created_at", search: "body" },
  preferences: { table: "senn_preferences", columns: "user_id,preferred_name,brands,manufacturers,scales,alerts_enabled,consent_at,updated_at", date: "updated_at", search: "preferred_name" },
  wishes: { table: "senn_wishes", columns: "id,user_id,model,manufacturer,scale,max_price_brl,enabled,created_at", date: "created_at", search: "model" },
  events: { table: "senn_events", columns: "id,actor_user_id,action,summary,created_at", date: "created_at", search: "summary" },
};
export function sennPageRange(page: number, size: number): [number, number] {
  if (!Number.isInteger(page) || page < 0 || page > 10000 || !Number.isInteger(size) || size < 1 || size > 100) throw new Error("Paginação inválida.");
  return [page * size, (page + 1) * size - 1];
}