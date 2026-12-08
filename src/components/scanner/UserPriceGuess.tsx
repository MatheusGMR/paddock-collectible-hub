import { useState } from "react";
import { Loader2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { savePriceEstimate } from "@/lib/database";

interface UserPriceGuessProps {
  itemId?: string;
  type: "guess" | "paid";
  /** Before the car is in the collection: keep the value to register when it is added. */
  onValue?: (value: number) => void;
  initialValue?: number;
  onSaved?: () => void;
  onCancel?: () => void;
}

export const UserPriceGuess = ({ itemId, type, onSaved, onCancel, onValue, initialValue }: UserPriceGuessProps) => {
  const [value, setValue] = useState(initialValue ? String(initialValue).replace(".", ",") : "");
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const handleSave = async () => {
    const cleaned = value.replace(/[^\d.,]/g, "");
    const numValue = parseFloat(cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned);
    if (isNaN(numValue) || numValue <= 0) {
      toast({ title: "Valor inválido", description: "Digite um valor válido em Reais.", variant: "destructive" });
      return;
    }

    if (onValue && !itemId) {
      onValue(numValue);
      onSaved?.();
      return;
    }

    if (!user) {
      toast({ title: "Faça login", description: "Você precisa estar logado para dar um palpite.", variant: "destructive" });
      return;
    }

    if (!itemId) {
      toast({ title: "Erro", description: "Item não identificado. Adicione à coleção primeiro.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      await savePriceEstimate({
        item_id: itemId,
        user_id: user.id,
        source: type === "paid" ? "user_paid" : "user_guess",
        price_brl: numValue,
      });
      toast({ title: "Salvo!", description: type === "paid" ? "Valor pago registrado." : "Palpite registrado." });
      onSaved?.();
    } catch (err) {
      console.error("[PriceGuess] Error:", err);
      toast({ title: "Erro", description: "Não foi possível salvar.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
        <Input
          type="text"
          inputMode="decimal"
          placeholder={type === "paid" ? "Quanto pagou?" : "Quanto acha que vale?"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="pl-10 h-9 text-sm"
          autoFocus
          onKeyDown={(event) => { if (event.key === "Enter") void handleSave(); }}
          aria-label={type === "paid" ? "Quanto pagou, em reais" : "Quanto acha que vale, em reais"}
        />
      </div>
      <Button size="icon" aria-label="Confirmar valor" className="h-9 w-9 shrink-0" onClick={handleSave} disabled={saving || !value || (!itemId && !onValue)}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
      </Button>
      <Button size="icon" variant="ghost" aria-label="Cancelar" className="h-9 w-9 shrink-0" onClick={onCancel}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
};
