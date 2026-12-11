import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, ShieldAlert, ShieldOff, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { sennControl } from "@/hooks/useSenn";

type Filter = "all" | "exposed" | "blocked";
interface ProfileRow {
  user_id: string; username: string; avatar_url: string | null; city: string | null; is_seller: boolean;
  created_at: string; exposures: string[]; blocked: boolean; reason: string | null;
}
interface Result { rows: ProfileRow[]; total: number; exposed: number }
const filters: Record<Filter, string> = { all: "Todos", exposed: "Dados expostos", blocked: "Bloqueados" };

export function AdminSennProfiles() {
  const { user } = useAuth();
  const { toast } = useToast();
  const client = useQueryClient();
  const [filter, setFilter] = useState<Filter>("exposed");
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<ProfileRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["senn-admin-profiles", user?.id, filter, page, search], enabled: Boolean(user),
    queryFn: () => sennControl<Result>({ action: "profiles", filter, page, search }),
  });
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 25));

  const moderate = async (row: ProfileRow, blocked: boolean, why = "") => {
    setBusy(true);
    try {
      await sennControl({ action: "moderate", user_id: row.user_id, blocked, reason: why });
      toast({ title: blocked ? `@${row.username} bloqueado` : `@${row.username} desbloqueado`, description: blocked ? "O perfil, as publicações e a coleção ficaram ocultos para outras pessoas." : "O perfil voltou a aparecer para todos." });
      setTarget(null);
      await client.invalidateQueries({ queryKey: ["senn-admin-profiles"] });
    } catch (error) {
      toast({ title: "Não foi possível atualizar o perfil", description: error instanceof Error ? error.message : undefined, variant: "destructive" });
    } finally { setBusy(false); }
  };

  return <section className="space-y-5 border-t border-border pt-6">
    <div className="space-y-1">
      <h3 className="text-lg font-semibold flex items-center gap-2"><UserRound className="h-5 w-5 text-primary" /> Perfis de colecionadores</h3>
      <p className="text-sm text-muted-foreground">Perfis com telefone, documento, endereço ou contatos na bio aparecem como expostos. Ao bloquear, o perfil, as publicações e a coleção deixam de aparecer para outras pessoas.</p>
      {query.data && query.data.exposed > 0 && <p className="text-sm text-destructive">{query.data.exposed} perfis com dados expostos ainda visíveis</p>}
    </div>
    <Tabs value={filter} onValueChange={(value) => { setFilter(value as Filter); setPage(0); }}><TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">{Object.entries(filters).map(([key, label]) => <TabsTrigger key={key} value={key} className="px-3 py-2">{label}</TabsTrigger>)}</TabsList></Tabs>
    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(draft.trim()); setPage(0); }}>
      <Input aria-label="Buscar perfil" placeholder="Buscar @usuário" value={draft} maxLength={60} onChange={(event) => setDraft(event.target.value)} />
      <Button size="icon" variant="outline" type="submit" aria-label="Buscar perfis"><Search /></Button>
    </form>
    {query.isLoading ? <p className="text-sm text-muted-foreground">Carregando perfis…</p> : query.isError ? <div className="space-y-2"><p className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : "Não foi possível carregar os perfis."}</p><Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button></div> : <>
      <p className="text-sm text-muted-foreground">{total} perfis encontrados</p>
      <div className="divide-y divide-border">{query.data?.rows.map((row) => <article key={row.user_id} className="flex items-start gap-3 py-4">
        {row.avatar_url ? <img loading="lazy" decoding="async" src={row.avatar_url} alt="" className="h-10 w-10 flex-shrink-0 rounded-full object-cover" /> : <div className="h-10 w-10 flex-shrink-0 rounded-full bg-muted" />}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium break-words">@{row.username}{row.is_seller && <span className="text-xs text-muted-foreground"> · Lojista</span>}</p>
          <p className="text-xs text-muted-foreground">{row.city || "Cidade não informada"} · desde {new Date(row.created_at).toLocaleDateString("pt-BR")}</p>
          <div className="flex flex-wrap gap-1">
            {row.blocked && <Badge variant="destructive">Bloqueado</Badge>}
            {row.exposures.map((item) => <Badge key={item} variant="outline" className="border-destructive/50 text-destructive">{item}</Badge>)}
            {!row.exposures.length && !row.blocked && <Badge variant="outline">Sem dados expostos</Badge>}
          </div>
          {row.blocked && row.reason && <p className="text-xs text-muted-foreground break-words">Motivo: {row.reason}</p>}
        </div>
        {row.blocked
          ? <Button size="sm" variant="outline" disabled={busy || row.user_id === user?.id} onClick={() => moderate(row, false)}><ShieldOff /> Desbloquear</Button>
          : <Button size="sm" variant="destructive" disabled={busy || row.user_id === user?.id} onClick={() => { setTarget(row); setReason(row.exposures.length ? `Dados expostos: ${row.exposures.join(", ")}` : ""); }}><ShieldAlert /> Bloquear</Button>}
      </article>)}</div>
      {pages > 1 && <div className="flex items-center justify-between"><Button size="icon" variant="outline" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><span className="text-sm text-muted-foreground">Página {page + 1} de {pages}</span><Button size="icon" variant="outline" aria-label="Próxima página" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div>}
    </>}
    <AlertDialog open={Boolean(target)} onOpenChange={(open) => !open && setTarget(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Bloquear @{target?.username}?</AlertDialogTitle>
          <AlertDialogDescription>O perfil, as publicações e a coleção deixam de aparecer para outras pessoas. Nenhum dado é apagado e você pode desbloquear quando quiser.</AlertDialogDescription>
        </AlertDialogHeader>
        <Input aria-label="Motivo do bloqueio" placeholder="Motivo (opcional)" value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); if (target) moderate(target, true, reason.trim()); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Bloquear perfil</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
