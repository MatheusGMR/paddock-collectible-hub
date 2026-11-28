import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sennControl } from "@/hooks/useSenn";
import { useAuth } from "@/contexts/AuthContext";

type Report = "readings" | "alerts" | "preferences" | "wishes" | "events";
interface Row {
  id?: string; user_id?: string; actor_user_id?: string; group_id?: string; summary?: string; model?: string;
  manufacturer?: string; scale?: string; price_brl?: number | null; outcome?: string; title?: string; body?: string;
  preferred_name?: string; brands?: string[]; manufacturers?: string[]; scales?: string[]; alerts_enabled?: boolean;
  consent_at?: string | null; updated_at?: string; created_at?: string; max_price_brl?: number | null; enabled?: boolean;
}
interface Result { rows: Row[]; total: number }
const labels: Record<Report, string> = { readings: "Leituras", alerts: "Alertas", preferences: "Preferências", wishes: "Desejos", events: "Operações" };
const money = (value: number | null | undefined) => value == null ? "Preço não informado" : Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value?: string | null) => value ? new Date(value).toLocaleString("pt-BR") : "Não informado";

export function AdminSennRecords({ users, groups }: { users: { user_id: string; username: string }[]; groups: { id: string; name: string }[] }) {
  const { user } = useAuth();
  const [report, setReport] = useState<Report>("readings");
  const [page, setPage] = useState(0);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState("all");
  const [group, setGroup] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const validPeriod = !from || !to || from <= to;
  const query = useQuery({
    queryKey: ["senn-admin-report", user?.id, report, page, search, person, group, from, to], enabled: Boolean(user) && validPeriod,
    queryFn: () => sennControl<Result>({ action: "report", report, page, page_size: 25, search, ...(person !== "all" && report !== "readings" ? { user_id: person } : {}), ...(group !== "all" && ["readings", "alerts"].includes(report) ? { group_id: group } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }),
  });
  const username = (id?: string) => users.find(person => person.user_id === id)?.username ? `@${users.find(person => person.user_id === id)?.username}` : "Conta não disponível";
  const groupName = (id?: string) => groups.find(group => group.id === id)?.name ?? "Grupo não disponível";
  const total = query.data?.total ?? 0;
  const changeReport = (value: string) => { setReport(value as Report); setPage(0); setPerson("all"); setGroup("all"); setSearch(""); setDraftSearch(""); };
  return <section className="space-y-5 border-t border-border pt-6">
    <h3 className="text-lg font-semibold">Histórico e personalização</h3>
    <Tabs value={report} onValueChange={changeReport}><TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">{Object.entries(labels).map(([key, label]) => <TabsTrigger key={key} value={key} className="px-3 py-2">{label}</TabsTrigger>)}</TabsList></Tabs>
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setSearch(draftSearch.trim()); setPage(0); }}><Input aria-label={`Buscar ${labels[report].toLowerCase()}`} placeholder={`Buscar ${labels[report].toLowerCase()}`} value={draftSearch} maxLength={120} onChange={event => setDraftSearch(event.target.value)} /><Button size="icon" variant="outline" type="submit" aria-label="Buscar registros"><Search /></Button><Button size="icon" variant="outline" type="button" aria-label="Atualizar registros" disabled={query.isFetching} onClick={() => query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin" : ""} /></Button></form>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {report !== "readings" && <Select value={person} onValueChange={value => { setPerson(value); setPage(0); }}><SelectTrigger aria-label="Filtrar por colecionador"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os colecionadores</SelectItem>{users.map(person => <SelectItem key={person.user_id} value={person.user_id}>@{person.username}</SelectItem>)}</SelectContent></Select>}
      {["readings", "alerts"].includes(report) && <Select value={group} onValueChange={value => { setGroup(value); setPage(0); }}><SelectTrigger aria-label="Filtrar por grupo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os grupos</SelectItem>{groups.map(group => <SelectItem key={group.id} value={group.id}>{group.name}</SelectItem>)}</SelectContent></Select>}
      <div className="space-y-1"><Label htmlFor="senn-from">De (UTC)</Label><Input id="senn-from" type="date" value={from} onChange={event => { setFrom(event.target.value); setPage(0); }} /></div>
      <div className="space-y-1"><Label htmlFor="senn-to">Até (UTC)</Label><Input id="senn-to" type="date" value={to} min={from || undefined} onChange={event => { setTo(event.target.value); setPage(0); }} /></div>
    </div>
    {!validPeriod ? <p className="text-sm text-destructive">A data final deve ser igual ou posterior à inicial.</p> : query.isLoading ? <p className="text-sm text-muted-foreground">Carregando registros…</p> : query.isError ? <div className="space-y-2"><p className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : "Não foi possível carregar os registros."}</p><Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button></div> : <>
      <p className="text-sm text-muted-foreground">{total} registros encontrados</p>
      <div className="divide-y divide-border">{query.data?.rows.map((row, index) => <article key={row.id ?? row.user_id ?? index} className="space-y-2 py-4 break-words">
        <div className="flex flex-wrap items-start justify-between gap-2"><h4 className="font-medium">{report === "preferences" ? row.preferred_name || username(row.user_id) : report === "wishes" ? row.model : report === "alerts" ? row.title : report === "readings" ? row.model || "Leitura de oferta" : "Operação Senn"}</h4><time className="text-xs text-muted-foreground">{date(row.created_at ?? row.updated_at)}</time></div>
        {row.group_id && <p className="text-xs text-primary">{groupName(row.group_id)}</p>}
        {(row.user_id || row.actor_user_id) && <p className="text-xs text-muted-foreground">{username(row.user_id ?? row.actor_user_id)}</p>}
        {(row.summary || row.body) && <p className="text-sm whitespace-pre-wrap">{row.summary ?? row.body}</p>}
        {report === "preferences" && <dl className="grid gap-2 text-sm sm:grid-cols-2">{[["Marcas", row.brands?.join(", ") || "Todas"], ["Fabricantes", row.manufacturers?.join(", ") || "Todos"], ["Escalas", row.scales?.join(", ") || "Todas"], ["Alertas", row.alerts_enabled ? "Ativados" : "Desativados"], ["Consentimento", row.consent_at ? date(row.consent_at) : "Não autorizado"]].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}</dl>}
        {["readings", "wishes"].includes(report) && <p className="text-sm text-muted-foreground">{[row.manufacturer, row.scale].filter(Boolean).join(" · ")}</p>}
        {["readings", "alerts"].includes(report) && <p className="text-sm">{money(row.price_brl)}</p>}
        {report === "wishes" && <p className="text-sm">{row.max_price_brl == null ? "Sem preço máximo" : `Até ${money(row.max_price_brl)}`} · {row.enabled ? "Ativo" : "Pausado"}</p>}
        {report === "readings" && <p className="text-xs text-muted-foreground">Resultado: {({ processed: "Processada", matched: "Correspondência encontrada", ignored: "Ignorada", failed: "Falha" } as Record<string, string>)[row.outcome ?? ""] ?? "Registrada"}</p>}
      </article>)}</div>
      {!query.data?.rows.length && <p className="py-6 text-sm text-muted-foreground">{report === "readings" ? "Nenhuma leitura registrada. O WhatsApp ainda não está conectado." : "Nenhum registro para os filtros selecionados."}</p>}
      <div className="flex items-center justify-between gap-3"><Button variant="outline" size="icon" aria-label="Página anterior" disabled={page === 0 || query.isFetching} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><span className="text-sm text-muted-foreground">Página {page + 1} de {Math.max(1, Math.ceil(total / 25))}</span><Button variant="outline" size="icon" aria-label="Próxima página" disabled={(page + 1) * 25 >= total || query.isFetching} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div>
    </>}
  </section>;
}