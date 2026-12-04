import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeliveryConfirmation } from "@/components/checkout/DeliveryConfirmation";

const mocks = vi.hoisted(() => ({user: {id: "buyer", user_metadata: {full_name: "Ana Silva"}}}));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({user: mocks.user}) }));
vi.mock("@/integrations/supabase/client", () => ({supabase: {from: () => ({select: () => ({eq: () => ({single: async () => ({data: {document_number: "12345678901", phone: "11999999999", address_zip: "01310100", address_street: "Avenida Paulista", address_number: "100", address_neighborhood: "Bela Vista", city: "São Paulo", address_state: "SP"}, error: null})})})})}}));
afterEach(cleanup);
describe("revisão dos dados do comprador", () => {
  it("usa os dados salvos mas exige nova confirmação após qualquer edição", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(<DeliveryConfirmation open onOpenChange={vi.fn()} onConfirm={onConfirm} />);
    const name = await screen.findByLabelText("Nome completo");
    expect(name).toHaveValue("Ana Silva");
    const button = screen.getByRole("button", {name: "Confirmar e ir para o pagamento"});
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Número"), {target: {value: "200"}});
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({name: "Ana Silva", address_number: "200", address_state: "SP"}));
  });
});