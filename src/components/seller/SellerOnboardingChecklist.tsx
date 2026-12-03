import { CheckCircle2, Circle, ChevronRight } from "lucide-react";
import type { SellerDetails } from "@/hooks/useSellerData";
import { sellerChecklist, type SellerChecklistTarget } from "@/lib/sellerOnboarding";

const scrollToSection = (id: string, tries = 20) => {
  const el = document.getElementById(id);
  if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (tries > 0) requestAnimationFrame(() => scrollToSection(id, tries - 1));
};

interface Props {
  sellerDetails: SellerDetails | null;
  activeListings: number;
  onOpen: (target: SellerChecklistTarget) => void;
}

export const SellerOnboardingChecklist = ({ sellerDetails, activeListings, onOpen }: Props) => {
  const items = sellerChecklist(sellerDetails, activeListings);
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;

  return (
    <section aria-label="Configuração da loja" className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-foreground">Complete sua loja</h2>
        <span className="text-xs text-muted-foreground">{done} de {items.length}</span>
      </div>
      <div className="h-1 rounded-full bg-muted overflow-hidden">
        <div className="h-full bg-primary transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.key}>
            <button
              type="button"
              disabled={i.done}
              onClick={() => { onOpen(i.target); scrollToSection(`seller-${i.key}`); }}
              className="flex w-full items-center gap-3 py-2.5 text-left text-sm disabled:cursor-default"
            >
              {i.done ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
              <span className={i.done ? "flex-1 text-muted-foreground line-through" : "flex-1 text-foreground"}>{i.label}</span>
              {!i.done && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
      {!items[2].done && (
        <p className="text-xs text-muted-foreground">Você já pode anunciar. O repasse automático das vendas começa após conectar a conta de recebimento.</p>
      )}
    </section>
  );
};
