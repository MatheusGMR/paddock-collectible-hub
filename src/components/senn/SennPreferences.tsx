import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Plus, Save, Trash2 } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const wishSchema = z.object({ model: z.string().trim().min(1).max(120), manufacturer: z.string().trim().max(80), scale: z.string().max(20), max_price_brl: z.number().positive().nullable() });
const values = (value: string) => value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30);

export function SennPreferences() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [brands, setBrands] = useState("");
  const [manufacturers, setManufacturers] = useState("");
  const [alerts, setAlerts] = useState(false);
  const [consent, setConsent] = useState(false);
  const [model, setModel] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [scale, setScale] = useState("any");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const preferences = useQuery({
    queryKey: ["senn-preferences", user?.id], enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("senn_preferences").select("*").eq("user_id", user?.id ?? "").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const wishes = useQuery({
    queryKey: ["senn-wishes", user?.id], enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("senn_wishes").select("*").eq("user_id", user?.id ?? "").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    const p = preferences.data;
    setName(p?.preferred_name ?? ""); setBrands(p?.brands.join(", ") ?? "");
    setManufacturers(p?.manufacturers.join(", ") ?? ""); setAlerts(p?.alerts_enabled ?? false); setConsent(Boolean(p?.consent_at));
  }, [preferences.data, user?.id]);

  const save = async () => {
    if (!user || busy || (alerts && !consent)) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("senn_preferences").upsert({ user_id: user.id, preferred_name: name.trim(), brands: values(brands), manufacturers: values(manufacturers), alerts_enabled: alerts, consent_at: consent ? preferences.data?.consent_at ?? new Date().toISOString() : null, updated_at: new Date().toISOString() });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["senn-preferences", user.id] });
      toast({ title: "Preferências do Senn salvas." });
    } catch { toast({ title: "Não foi possível salvar suas preferências.", variant: "destructive" }); }
    finally { setBusy(false); }
  };
  const addWish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || busy) return;
    const parsed = wishSchema.safeParse({ model, manufacturer, scale: scale === "any" ? "" : scale, max_price_brl: price.trim() ? Number(price) : null });
    if (!parsed.success) return toast({ title: "Informe o modelo e um preço máximo válido.", variant: "destructive" });
    setBusy(true);
    try {
      const { error } = await supabase.from("senn_wishes").insert({ user_id: user.id, model: model.trim(), manufacturer: manufacturer.trim(), scale: scale === "any" ? "" : scale, max_price_brl: parsed.data.max_price_brl });
      if (error) throw error;
      setModel(""); setManufacturer(""); setPrice("");
      await qc.invalidateQueries({ queryKey: ["senn-wishes", user.id] });
      toast({ title: "Miniatura adicionada aos seus desejos." });
    } catch { toast({ title: "Não foi possível adicionar o desejo.", variant: "destructive" }); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("senn_wishes").delete().eq("id", id).eq("user_id", user.id);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["senn-wishes", user.id] });
    } catch { toast({ title: "Não foi possível remover o desejo.", variant: "destructive" }); }
    finally { setBusy(false); }
  };
  if (!user) return null;
  return <section className="space-y-4 border-t border-border pt-5">
    <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Bot className="h-4 w-4 text-primary" /> Senn · Suas preferências</h3>
    {preferences.isLoading || wishes.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : preferences.isError || wishes.isError ? <div className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar suas preferências.</p><Button variant="outline" onClick={() => { preferences.refetch(); wishes.refetch(); }}>Tentar novamente</Button></div> : <>
      <div className="space-y-2"><Label htmlFor="senn-name">Como quer ser chamado?</Label><Input id="senn-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="senn-brands">Marcas favoritas</Label><Input id="senn-brands" placeholder="Porsche, Ferrari, BMW" value={brands} maxLength={1000} onChange={(e) => setBrands(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="senn-makers">Fabricantes favoritos</Label><Input id="senn-makers" placeholder="Hot Wheels, Mini GT, Tomica" value={manufacturers} maxLength={1000} onChange={(e) => setManufacturers(e.target.value)} /></div>
      <div className="flex items-center justify-between gap-3"><Label htmlFor="senn-alerts">Alertas personalizados</Label><Switch id="senn-alerts" checked={alerts} onCheckedChange={setAlerts} /></div>
      <label className="flex items-start gap-2 text-xs text-muted-foreground"><Checkbox checked={consent} onCheckedChange={(checked) => { setConsent(checked === true); if (checked !== true) setAlerts(false); }} /><span>Autorizo o uso das minhas preferências e desejos para receber ofertas personalizadas de grupos autorizados dos quais participo.</span></label>
      <Button size="sm" onClick={save} disabled={busy || (alerts && !consent)}><Save /> Salvar preferências</Button>
      <div className="border-t border-border pt-4 space-y-3"><h4 className="font-medium text-foreground">Lista de desejos</h4>
        {(wishes.data ?? []).map((wish) => <div key={wish.id} className="flex items-center justify-between gap-2 border-b border-border py-2"><div className="min-w-0"><p className="text-sm font-medium break-words">{wish.model}</p><p className="text-xs text-muted-foreground">{[wish.manufacturer, wish.scale, wish.max_price_brl ? `Até ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(wish.max_price_brl)}` : ""].filter(Boolean).join(" · ")}</p></div><Button size="icon" variant="ghost" aria-label={`Remover ${wish.model}`} title={`Remover ${wish.model}`} disabled={busy} onClick={() => remove(wish.id)}><Trash2 className="text-destructive" /></Button></div>)}
        {!wishes.data?.length && <p className="text-sm text-muted-foreground">Nenhuma miniatura na sua lista.</p>}
        <form onSubmit={addWish} className="space-y-3">
          <div className="space-y-1"><Label htmlFor="senn-model">Modelo desejado</Label><Input id="senn-model" required maxLength={120} placeholder="Porsche 911 GT3" value={model} onChange={(e) => setModel(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="senn-manufacturer">Fabricante</Label><Input id="senn-manufacturer" maxLength={80} placeholder="Qualquer fabricante" value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="senn-scale">Escala</Label><Select value={scale} onValueChange={setScale}><SelectTrigger id="senn-scale"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">Qualquer</SelectItem>{["1:18", "1:24", "1:32", "1:43", "1:64", "1:87"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label htmlFor="senn-price">Máximo (R$)</Label><Input id="senn-price" type="number" min="0.01" step="0.01" placeholder="Sem limite" value={price} onChange={(e) => setPrice(e.target.value)} /></div></div>
          <Button type="submit" size="sm" variant="outline" disabled={busy}><Plus /> Adicionar desejo</Button>
        </form>
      </div>
    </>}
  </section>;
}