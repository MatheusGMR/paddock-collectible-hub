import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarketValueCard } from "@/components/scanner/MarketValueCard";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "collector" } }) }));
vi.mock("@/lib/database", () => ({ savePriceEstimate: vi.fn() }));

const marketValue = { min: 40, max: 80, currency: "BRL", source: "IA", confidence: "medium" as const };
afterEach(cleanup);

describe("palpite e valor pago no card da captura", () => {
  it("aceita o palpite e o valor pago antes de o carrinho ser adicionado à coleção", () => {
    const onPricesChange = vi.fn();
    const view = render(<MarketValueCard marketValue={marketValue} prices={{}} onPricesChange={onPricesChange} />);
    const guess = screen.getByRole("button", { name: /Meu palpite/ });
    expect(guess).toBeEnabled();
    expect(screen.getByRole("button", { name: /Quanto paguei/ })).toBeEnabled();

    fireEvent.click(guess);
    fireEvent.change(screen.getByLabelText("Quanto acha que vale, em reais"), { target: { value: "1.250,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar valor" }));
    expect(onPricesChange).toHaveBeenCalledWith({ guess: 1250.5 });

    view.rerender(<MarketValueCard marketValue={marketValue} prices={{ guess: 1250.5 }} onPricesChange={onPricesChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Quanto paguei/ }));
    fireEvent.change(screen.getByLabelText("Quanto pagou, em reais"), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar valor" }));
    expect(onPricesChange).toHaveBeenLastCalledWith({ guess: 1250.5, paid: 60 });
  });
});
