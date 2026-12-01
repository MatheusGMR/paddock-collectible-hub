import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { isStoreStepComplete, type StoreInfo } from "@/lib/sellerSignup";

interface AuthStepStoreProps {
  value: StoreInfo;
  onChange: (value: StoreInfo) => void;
  onNext: () => void;
  onBack: () => void;
}

const inputClass =
  "h-12 bg-muted border-0 text-foreground placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary";

export const AuthStepStore = ({ value, onChange, onNext, onBack }: AuthStepStoreProps) => {
  const set = (k: keyof StoreInfo) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...value, [k]: k === "state" ? e.target.value.toUpperCase().slice(0, 2) : e.target.value });
  const complete = isStoreStepComplete(value);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (complete) onNext();
      }}
      className="space-y-5 w-full"
    >
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </button>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-foreground">Sua loja</h2>
        <p className="text-sm text-muted-foreground">Sua conta também terá garagem e perfil de colecionador.</p>
      </div>
      <div className="space-y-3">
        <Input aria-label="Nome da loja" placeholder="Nome da loja" value={value.businessName} onChange={set("businessName")} className={inputClass} autoFocus />
        <Input aria-label="CPF ou CNPJ" placeholder="CPF ou CNPJ" inputMode="numeric" value={value.document} onChange={set("document")} className={inputClass} />
        <div className="flex gap-3">
          <Input aria-label="Cidade" placeholder="Cidade" value={value.city} onChange={set("city")} className={`${inputClass} flex-1`} />
          <Input aria-label="UF" placeholder="UF" value={value.state} onChange={set("state")} className={`${inputClass} w-20 text-center`} />
        </div>
      </div>
      <Button type="submit" disabled={!complete} className="w-full h-14 font-medium text-base gap-2">
        Continuar
        <ArrowRight className="h-5 w-5" />
      </Button>
    </form>
  );
};
