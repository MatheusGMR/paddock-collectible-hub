import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

interface Lesson {
  id: string; source_field: string | null; original_value: string | null; corrected_value: string | null;
  correction_prompt: string; is_active: boolean; occurrence_count: number | null; distinct_reporters: number;
  baseline_accuracy: number | null; eval_accuracy: number | null; disabled_reason: string | null;
}
interface Learning {
  weekly: { week: string; scans: number; correct: number; wrong: number }[];
  lessons: Lesson[];
  variants: { name: string; is_active: boolean; is_control: boolean; total_uses: number | null; successful_identifications: number | null; error_reports: number | null; accuracy_rate: number | null }[];
  corrections: number;
  catalog: number;
  last_run: { started_at: string; status: string; summary: {
    lessons_activated?: string[]; lessons_rejected?: string[]; lessons_disabled?: string[]; variants_retired?: string[]; catalog_added?: string[];
    problem_values?: { field: string; original: string; corrected: string; corrections: number }[];
    recent_items?: number; unknown_manufacturer?: number;
  } } | null;
}

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(Number(v) * 100)}%`);
const day = (v: string) => new Date(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export function AdminScannerLearning() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-scanner-learning"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_scanner_learning");
      if (error) throw error;
      return data as unknown as Learning;
    },
  });

  const toggle = async (lesson: Lesson, active: boolean) => {
    const { error } = await supabase.rpc("set_scanner_lesson_active", { p_id: lesson.id, p_active: active });
    if (error) return toast.error("Não foi possível alterar a lição.");
    toast.success(active ? "Lição ligada." : "Lição desligada.");
    void queryClient.invalidateQueries({ queryKey: ["admin-scanner-learning"] });
  };

  if (isLoading) return <Skeleton className="mt-6 h-40 w-full" />;
  if (isError || !data) return <p className="mt-6 text-sm text-muted-foreground">Não foi possível carregar o aprendizado do scanner.</p>;

  const run = data.last_run;
  const problems = run?.summary.problem_values ?? [];
  return (
    <div className="mt-6 space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Aprendizado do scanner</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{data.corrections} correções recebidas</Badge>
            <Badge variant="secondary">{data.lessons.filter((l) => l.is_active).length} lições ativas</Badge>
            <Badge variant="secondary">{data.catalog} fabricantes de referência</Badge>
          </div>
          <p className="text-muted-foreground">
            {run
              ? `Última revisão automática: ${day(run.started_at)} (${run.status === "done" ? "concluída" : run.status === "failed" ? "falhou" : "em andamento"}).`
              : "A revisão automática roda uma vez por semana; ainda não houve nenhuma."}
          </p>
          {run && run.summary.recent_items != null && (
            <p className="text-muted-foreground">Últimos 30 dias: {run.summary.unknown_manufacturer ?? 0} de {run.summary.recent_items} carrinhos ficaram sem fabricante identificado.</p>
          )}
          {!!run?.summary.catalog_added?.length && <p>Fabricantes adicionados: {run.summary.catalog_added.join(", ")}</p>}
          {!!run?.summary.variants_retired?.length && <p>Instruções aposentadas: {run.summary.variants_retired.join(", ")}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Acerto por semana</CardTitle></CardHeader>
        <CardContent className="text-sm">
          {data.weekly.length === 0 ? <p className="text-muted-foreground">Ainda sem leituras avaliadas.</p> : (
            <ul className="space-y-1">
              {data.weekly.map((w) => (
                <li key={w.week} className="flex justify-between gap-3">
                  <span>Semana de {day(w.week)}</span>
                  <span className="text-muted-foreground">{w.scans} leituras · {w.correct} confirmadas · {w.wrong} corrigidas · {pct(w.correct + w.wrong ? w.correct / (w.correct + w.wrong) : null)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Lições</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {data.lessons.length === 0 && <p className="text-muted-foreground">Nenhuma lição ainda. Uma lição nasce quando a mesma correção chega 3 vezes, de 2 pessoas diferentes, e passa na prova de segurança.</p>}
          {data.lessons.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium">{l.original_value} → {l.corrected_value}</p>
                <p className="text-xs text-muted-foreground">
                  {l.occurrence_count ?? 0} correções de {l.distinct_reporters} pessoas · prova: {pct(l.baseline_accuracy)} → {pct(l.eval_accuracy)}
                  {l.disabled_reason ? ` · ${l.disabled_reason}` : ""}
                </p>
              </div>
              <Switch checked={l.is_active} onCheckedChange={(v) => void toggle(l, v)} aria-label={`Lição ${l.original_value} para ${l.corrected_value}`} />
            </div>
          ))}
        </CardContent>
      </Card>

      {problems.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Onde o scanner mais erra</CardTitle></CardHeader>
          <CardContent className="text-sm">
            <ul className="space-y-1">
              {problems.map((p, i) => (
                <li key={i} className="flex justify-between gap-3"><span>{p.original} → {p.corrected}</span><span className="text-muted-foreground">{p.corrections}×</span></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Variações de instrução</CardTitle></CardHeader>
        <CardContent className="text-sm">
          <ul className="space-y-1">
            {data.variants.map((v) => (
              <li key={v.name} className="flex justify-between gap-3">
                <span>{v.name}{v.is_control ? " (controle)" : ""}{v.is_active ? "" : " — aposentada"}</span>
                <span className="text-muted-foreground">{(v.successful_identifications ?? 0) + (v.error_reports ?? 0)} avaliadas · {pct(v.accuracy_rate)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
