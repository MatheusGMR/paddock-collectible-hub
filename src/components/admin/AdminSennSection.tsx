import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, History, QrCode, RefreshCw, Save, ShieldCheck, Unplug, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { sennControl, useSennOperator } from "@/hooks/useSenn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface SennStatus {
  settings: { instance_name: string; paused: boolean };
  groups: { id: string; name: string; consent_confirmed: boolean; enabled: boolean }[];
  events: { id: string; action: string; summary: string; created_at: string }[];
  memberships: { id: string; user_id: string; group_id: string }[];
  users: { user_id: string; username: string }[];
  connection: { configured: boolean; connected: boolean; reason: string };
}

export function AdminSennSection() {
  const { user } = useAuth();
  const { isOperator, isLoading: checking } = useSennOperator();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [instanceName, setInstanceName] = useState("paddock-senn");
  const [busy, setBusy] = useState(false);
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [verified, setVerified] = useState(false);
  const [filter, setFilter] = useState("");
  const queryKey = ["senn-admin", user?.id];
  const status = useQuery({ queryKey, enabled: isOperator, queryFn: () => sennControl<SennStatus>({ action: "status" }) });
  useEffect(() => { if (status.data) setInstanceName(status.data.settings.instance_name); }, [status.data]);
  const mutate = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    try { await sennControl(body); await qc.invalidateQueries({ queryKey }); toast({ title: "Senn atualizado." }); }
    catch (error) { toast({ title: error instanceof Error ? error.message : "Não foi possível atualizar o Senn.", variant: "destructive" }); }
    finally { setBusy(false); }
  };
  if (checking) return <p className="text-muted-foreground">Verificando acesso…</p>;
  if (!isOperator) return <p className="text-destructive">Gestão exclusiva do proprietário do Paddock.</p>;
  if (status.isLoading) return <p className="text-muted-foreground">Carregando Senn…</p>;
  if (!status.data) return <div className="space-y-3"><p className="text-destructive">{status.error instanceof Error ? status.error.message : "Não foi possível acessar o Senn."}</p><Button variant="outline" onClick={() => status.refetch()}><RefreshCw /> Tentar novamente</Button></div>;
  const data = status.data;
  const events = data.events.filter((event) => `${event.summary} ${event.action}`.toLocaleLowerCase("pt-BR").includes(filter.toLocaleLowerCase("pt-BR")));
  return <div className="space-y-8">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-semibold flex items-center gap-2"><Bot className="text-primary" /> Senn</h2><p className="mt-1 text-sm text-muted-foreground flex items-center gap-1"><ShieldCheck className="h-4 w-4" /> Gestão exclusiva do proprietário</p></div><Button variant="outline" size="icon" title="Atualizar Senn" aria-label="Atualizar Senn" onClick={() => status.refetch()} disabled={status.isFetching}><RefreshCw className={status.isFetching ? "animate-spin" : ""} /></Button></div>
    <section className="grid gap-6 md:grid-cols-2 border-y border-border py-6">
      <div className="space-y-4"><h3 className="font-semibold flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" /> WhatsApp</h3>
        <p className="text-sm text-muted-foreground flex items-center gap-2"><Unplug className="h-4 w-4" /> {data.connection.connected ? "Conectado" : "Aguardando conexão"}</p>
        {!data.connection.configured && <p className="text-sm text-muted-foreground">O serviço Evolution API do X-Mental ainda precisa ser vinculado ao Paddock, com uma conexão própria para o Senn.</p>}
        <div className="space-y-2"><Label htmlFor="senn-instance">Nome da conexão</Label><Input id="senn-instance" value={instanceName} maxLength={60} onChange={(e) => setInstanceName(e.target.value)} /></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !/^[a-zA-Z0-9_-]{1,60}$/.test(instanceName)} onClick={() => mutate({ action: "settings", instance_name: instanceName, paused: data.settings.paused })}><Save /> Salvar conexão</Button><Button disabled={busy || !data.connection.configured} onClick={() => mutate({ action: "connect" })}><QrCode /> Gerar QR Code</Button></div>
      </div>
      <div className="space-y-4"><h3 className="font-semibold">Monitoramento</h3><div className="flex items-center justify-between gap-3"><Label htmlFor="senn-monitor">{data.settings.paused ? "Pausado" : "Ativo"}</Label><Switch id="senn-monitor" checked={!data.settings.paused} disabled={busy || !data.connection.connected} onCheckedChange={(enabled) => mutate({ action: "settings", instance_name: instanceName, paused: !enabled })} /></div><p className="text-sm text-muted-foreground">A leitura só pode começar em grupos autorizados, com ciência dos participantes. A automação não oficial do WhatsApp pode sofrer bloqueios.</p><p className="text-sm text-muted-foreground">As ofertas ficam restritas aos participantes confirmados de cada grupo; suas preferências e desejos permanecem privados.</p></div>
    </section>
    <section className="space-y-4"><h3 className="font-semibold flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Grupos autorizados</h3>
      {!data.groups.length && <p className="text-sm text-muted-foreground">Nenhum grupo sincronizado. Aguardando a conexão do WhatsApp.</p>}
      {data.groups.map((group) => <div key={group.id} className="border-b border-border py-3 space-y-3"><div className="flex items-center justify-between gap-3"><p className="font-medium break-words">{group.name}</p><Switch aria-label={`Monitorar ${group.name}`} checked={group.enabled} disabled={busy || !group.consent_confirmed} onCheckedChange={(enabled) => mutate({ action: "group", id: group.id, consent_confirmed: group.consent_confirmed, enabled })} /></div><label className="flex items-start gap-2 text-xs text-muted-foreground"><Checkbox checked={group.consent_confirmed} disabled={busy} onCheckedChange={(checked) => mutate({ action: "group", id: group.id, consent_confirmed: checked === true, enabled: checked === true && group.enabled })} /><span>Confirmo a autorização do administrador e a ciência dos participantes para atuação do Senn.</span></label></div>)}
      {data.groups.length > 0 && <div className="space-y-3 border-t border-border pt-4"><h4 className="text-sm font-medium">Confirmar participação</h4><div className="grid gap-3 sm:grid-cols-2"><Select value={selectedGroup} onValueChange={setSelectedGroup}><SelectTrigger aria-label="Grupo"><SelectValue placeholder="Selecione o grupo" /></SelectTrigger><SelectContent>{data.groups.filter((g) => g.consent_confirmed).map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select><Select value={selectedUser} onValueChange={setSelectedUser}><SelectTrigger aria-label="Colecionador"><SelectValue placeholder="Selecione o colecionador" /></SelectTrigger><SelectContent>{data.users.map((u) => <SelectItem key={u.user_id} value={u.user_id}>@{u.username}</SelectItem>)}</SelectContent></Select></div><label className="flex items-start gap-2 text-xs text-muted-foreground"><Checkbox checked={verified} onCheckedChange={(checked) => setVerified(checked === true)} /><span>Verifiquei que este colecionador participa deste grupo.</span></label><Button variant="outline" disabled={busy || !selectedUser || !selectedGroup || !verified} onClick={() => mutate({ action: "membership", group_id: selectedGroup, user_id: selectedUser, verified: true })}><ShieldCheck /> Confirmar participante</Button>
      {data.memberships.map((m) => <div key={m.id} className="flex items-center justify-between gap-2 text-sm"><span className="break-words">@{data.users.find((u) => u.user_id === m.user_id)?.username ?? "Conta excluída"} · {data.groups.find((g) => g.id === m.group_id)?.name}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => mutate({ action: "membership", group_id: m.group_id, user_id: m.user_id, verified: false })}>Revogar</Button></div>)}
      </div>}
    </section>
    <section className="space-y-3"><h3 className="font-semibold flex items-center gap-2"><History className="h-5 w-5 text-primary" /> Histórico operacional</h3><Input aria-label="Filtrar histórico do Senn" placeholder="Buscar no histórico" value={filter} onChange={(e) => setFilter(e.target.value)} /><div className="divide-y divide-border">{events.map((event) => <div key={event.id} className="py-3"><p className="text-sm break-words">{event.summary}</p><p className="text-xs text-muted-foreground mt-1">{new Date(event.created_at).toLocaleString("pt-BR")}</p></div>)}</div>{!events.length && <p className="text-sm text-muted-foreground">Nenhum registro encontrado.</p>}<p className="text-xs text-muted-foreground">Últimos 100 registros. Conversas pessoais dos grupos não são exibidas aqui.</p></section>
  </div>;
}