import { useEffect, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { deliverySchema, deliveryFields, emptyDelivery, type DeliveryData } from "@/lib/delivery";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const autocomplete: Partial<Record<keyof DeliveryData, string>> = {
  name: "name", phone: "tel-national", address_zip: "postal-code",
  address_street: "address-line1", address_complement: "address-line2",
  city: "address-level2", address_state: "address-level1",
};

export function DeliveryConfirmation({ open, onOpenChange, onConfirm, busy = false, confirmLabel = "Confirmar e ir para o pagamento" }: {
  open: boolean; onOpenChange: (open: boolean) => void; onConfirm: (data: DeliveryData) => Promise<void>; busy?: boolean; confirmLabel?: string;
}) {
  const { user } = useAuth();
  const [values, setValues] = useState<DeliveryData>(emptyDelivery);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open || !user) return;
    let active = true;
    setLoading(true); setConfirmed(false); setError("");
    supabase.from("profiles").select("city,phone,address_street,address_number,address_complement,address_neighborhood,address_state,address_zip,document_number").eq("user_id", user.id).single().then(({data, error}) => {
      if (!active) return;
      setValues({ ...emptyDelivery, ...Object.fromEntries(Object.entries(data ?? {}).map(([k,v]) => [k,v ?? ""])), name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? "" });
      if (error) setError("Não foi possível recuperar os dados salvos. Preencha os dados de entrega.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [open, user]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = deliverySchema.safeParse(values);
    if (!result.success) {
      const issue = result.error.issues[0];
      setError(issue?.message ?? "Confira os dados.");
      const field = document.getElementById(`delivery-${issue?.path[0]}`);
      field?.scrollIntoView({ block: "center" });
      field?.focus();
      return;
    }
    if (!confirmed) { setError("Confirme os dados de entrega."); return; }
    setError("");
    await onConfirm(result.data);
  };
  return <Dialog open={open} onOpenChange={busy ? undefined : onOpenChange}>
    <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-lg" onClick={e => e.stopPropagation()} onOpenAutoFocus={e => e.preventDefault()}>
      <DialogHeader className="shrink-0 pr-5"><DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" />Dados de entrega</DialogTitle><DialogDescription>Destinatário da etiqueta e da declaração de conteúdo.</DialogDescription></DialogHeader>
      {loading ? <Loader2 className="mx-auto h-6 w-6 animate-spin" /> : <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
        <div className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto px-1 pb-1">{deliveryFields.map(([key,label]) => <div key={key} className={key === "name" || key === "address_street" || key === "address_complement" ? "col-span-2" : "min-w-0"}>
          <Label htmlFor={`delivery-${key}`}>{label}</Label>
          <Input id={`delivery-${key}`} name={key} autoComplete={autocomplete[key]} type={key === "phone" ? "tel" : "text"} inputMode={["phone", "document_number", "address_zip"].includes(key) ? "numeric" : "text"} autoCapitalize={key === "address_state" ? "characters" : "words"} value={values[key]} required={key !== "address_complement"} maxLength={key === "address_state" ? 2 : 150} disabled={busy} onChange={e => {setValues(v => ({...v,[key]:key === "address_state" ? e.target.value.toUpperCase() : e.target.value})); setConfirmed(false);}} />
        </div>)}</div>
        <div className="shrink-0 space-y-3">
        <div className="flex items-start gap-2"><Checkbox id="delivery-confirm" checked={confirmed} disabled={busy} onCheckedChange={v => setConfirmed(v === true)} /><Label htmlFor="delivery-confirm" className="leading-5">Confirmo que os dados e o endereço estão completos e corretos.</Label></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy || !confirmed} className="h-auto min-h-10 w-full gap-2 whitespace-normal">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{confirmLabel}</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>;
}
