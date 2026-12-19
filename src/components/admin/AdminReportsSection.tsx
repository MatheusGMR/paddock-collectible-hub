import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { CONTENT_LABELS, reasonLabel, ReportContentType } from "@/lib/moderation";

interface ReportRow {
  id: string; reporter_id: string; content_type: string; content_id: string; reported_user_id: string | null;
  reason: string; details: string | null; content_snapshot: string | null; created_at: string;
}
type Action = "remove_content" | "block_account" | "dismiss";

const isImage = (line: string) => /^https?:\/\/\S+$/.test(line);

/** Denúncias pendentes, agrupadas por conteúdo, com as três decisões do administrador. */
export const AdminReportsSection = () => {
  const { toast } = useToast();
  const [working, setWorking] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const { data: reports, error } = await supabase.from("content_reports")
        .select("id, reporter_id, content_type, content_id, reported_user_id, reason, details, content_snapshot, created_at")
        .eq("status", "pending").order("created_at", { ascending: true }).order("id").limit(200);
      if (error) throw error;
      const ids = [...new Set((reports ?? []).flatMap((row) => [row.reporter_id, row.reported_user_id]).filter(Boolean) as string[])];
      const { data: profiles } = ids.length ? await supabase.from("profiles").select("user_id, username").in("user_id", ids) : { data: [] as { user_id: string; username: string }[] };
      const names = new Map((profiles ?? []).map((profile) => [profile.user_id, profile.username]));
      const groups = new Map<string, ReportRow[]>();
      for (const row of (reports ?? []) as ReportRow[]) {
        const key = `${row.content_type}:${row.content_id}`;
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      return { groups: [...groups.values()], names };
    },
  });

  const resolve = async (report: ReportRow, action: Action) => {
    const question = action === "remove_content" ? "Remover este conteúdo do Paddock?"
      : action === "block_account" ? "Bloquear a conta denunciada? O conteúdo dela deixa de aparecer para todos."
      : "Descartar esta denúncia sem alterar o conteúdo?";
    if (!confirm(question)) return;
    setWorking(report.id);
    const { error } = await supabase.rpc("resolve_content_report", { p_report: report.id, p_action: action });
    setWorking(null);
    toast({
      title: error ? "Não foi possível concluir" : action === "remove_content" ? "Conteúdo removido" : action === "block_account" ? "Conta bloqueada" : "Denúncia descartada",
      description: error?.message,
      variant: error ? "destructive" : "default",
    });
    void refetch();
  };

  if (isLoading) return <Skeleton className="h-64 rounded-2xl" />;
  if (isError || !data) return <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">Não foi possível carregar as denúncias.</p>;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Denúncias pendentes ({data.groups.length})</h3>
        <p className="text-xs text-muted-foreground">Prazo de análise: 24 horas</p>
      </div>
      {data.groups.length === 0 && <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">Nenhuma denúncia pendente.</p>}
      {data.groups.map((group) => {
        const first = group[0];
        const lines = (first.content_snapshot ?? "").split("\n").filter(Boolean);
        const image = lines.find(isImage);
        const busy = group.some((row) => row.id === working);
        return (
          <article key={first.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <div className="flex gap-3">
              {image && <img src={image} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-xl bg-muted object-cover" />}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {CONTENT_LABELS[first.content_type as ReportContentType]?.replace(/^./, (c) => c.toUpperCase()) ?? first.content_type}
                  {first.reported_user_id && <span className="font-normal text-muted-foreground"> de @{data.names.get(first.reported_user_id) ?? "conta removida"}</span>}
                </p>
                {lines.filter((line) => !isImage(line)).map((line) => <p key={line} className="break-words text-xs text-muted-foreground line-clamp-3">{line}</p>)}
              </div>
            </div>
            <ul className="space-y-1 border-t border-border pt-2">
              {group.map((row) => (
                <li key={row.id} className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{reasonLabel(row.reason)}</span>
                  {" · "}@{data.names.get(row.reporter_id) ?? "—"} · {format(new Date(row.created_at), "dd/MM HH:mm")}
                  {row.details && <span className="block break-words text-foreground/80">"{row.details}"</span>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="destructive" className="rounded-xl" disabled={busy} onClick={() => resolve(first, "remove_content")}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Remover conteúdo"}
              </Button>
              {first.reported_user_id && <Button size="sm" variant="outline" className="rounded-xl" disabled={busy} onClick={() => resolve(first, "block_account")}>Bloquear conta</Button>}
              <Button size="sm" variant="ghost" className="rounded-xl" disabled={busy} onClick={() => resolve(first, "dismiss")}>Descartar</Button>
            </div>
          </article>
        );
      })}
    </section>
  );
};
