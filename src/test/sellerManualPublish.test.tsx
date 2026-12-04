import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewListingSheet } from "@/components/seller/NewListingSheet";

const mocks = vi.hoisted(() => ({ single: vi.fn(), insert: vi.fn(), share: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "seller-test" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/listingPhoto", () => ({ hasListingPhoto: ({image_url}: {image_url: string}) => !!image_url, requireListingPhoto: async (url: string) => url }));
vi.mock("@/lib/heicUpload", () => ({ convertHeicUpload: async (file: File) => file, imageUploadAccept: "image/*" }));
vi.mock("@/lib/shareWhatsApp", () => ({ shareListingViaWhatsApp: mocks.share }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({ insert: mocks.insert }),
  storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: "/real-photo.jpg" } }) }) },
} }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function publish() {
  const onCreated = vi.fn();
  mocks.insert.mockReturnValue({ select: () => ({ single: mocks.single }) });
  render(<MemoryRouter><NewListingSheet open onOpenChange={vi.fn()} onCreated={onCreated} /></MemoryRouter>);
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!fileInput) throw new Error("Missing upload");
  fireEvent.change(fileInput, { target: { files: [new File(["photo"], "photo.jpg", {type: "image/jpeg"})] } });
  await screen.findByAltText("Novo anúncio");
  fireEvent.change(screen.getByLabelText("Título"), { target: {value: "Porsche 911"} });
  fireEvent.change(screen.getByLabelText("Preço (BRL)"), { target: {value: "60"} });
  fireEvent.click(screen.getByRole("button", { name: "Publicar anúncio" }));
  return onCreated;
}
describe("publicação manual confirmada", () => {
  it("compartilha o anúncio retornado e atualiza o estoque só após confirmação", async () => {
    const row = { id: "listing-confirmed", title: "Porsche 911", price: 60, currency: "BRL", image_url: "/real-photo.jpg" };
    mocks.single.mockResolvedValue({ data: row, error: null });
    const onCreated = await publish();
    fireEvent.click(await screen.findByRole("button", { name: "Compartilhar no WhatsApp" }));
    expect(mocks.share).toHaveBeenCalledWith(row);
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });
  it("preserva o rascunho quando a publicação não foi confirmada", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { message: "failed" } });
    const onCreated = await publish();
    await waitFor(() => expect(screen.getByRole("button", { name: "Publicar anúncio" })).toBeEnabled());
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Título")).toHaveValue("Porsche 911");
  });
});