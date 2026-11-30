import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SellerImport } from "@/components/seller/SellerImport";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), insert: vi.fn(), share: vi.fn(), copy: vi.fn(), count: 0, fail: false }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/lib/sellerImportImage", () => ({ sellerImportImageAccept: "image/*", isHeicUpload: () => false, prepareSellerImportImage: async () => ({ original: "photo", content: "jpeg" }) }));
vi.mock("@/lib/listingPhoto", () => ({ requireListingPhoto: async (url: string) => url }));
vi.mock("@/lib/shareWhatsApp", () => ({ getListingShareUrl: (id: string) => `https://paddockonline.com/listing/${id}`, buildListingShareText: (item: { id: string }) => `https://paddockonline.com/listing/${item.id}`, shareViaWhatsApp: mocks.share }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  functions: { invoke: mocks.invoke },
  storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: "photo.jpg" } }) }) },
  from: (table: string) => ({ insert: (row: object) => {
    if (table === "items") return { select: () => ({ single: async () => ({ data: { id: "car" }, error: null }) }) };
    mocks.insert(row);
    const number = ++mocks.count;
    return { select: () => ({ single: async () => mocks.fail && number === 2 ? { data: null, error: new Error("failed") } : { data: { ...row, id: `listing-${number}`, created_at: "2026-11-30" }, error: null } }) };
  } }),
} }));

beforeEach(() => {
  mocks.count = 0; mocks.fail = false; mocks.insert.mockClear(); mocks.share.mockClear(); mocks.copy.mockClear();
  mocks.invoke.mockResolvedValue({ data: { items: [
    { title: "Opel 1909", suggestedPrice: 159, currency: "BRL" },
    { title: "Matchbox Y-8", suggestedPrice: 160, currency: "BRL" },
  ] }, error: null });
  vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob(["jpeg"], { type: "image/jpeg" }) })));
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: mocks.copy.mockResolvedValue(undefined) } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function prepare() {
  const refresh = vi.fn();
  const view = render(<SellerImport onPublished={refresh} onViewInventory={vi.fn()} />);
  const input = view.container.querySelector('input[accept="image/*"]');
  if (!input) throw new Error("No photo input");
  fireEvent.change(input, { target: { files: [new File(["jpeg"], "photo.jpg")] } });
  await screen.findByText("Revisar Itens");
  for (const photoInput of view.container.querySelectorAll('input[type="file"]')) {
    fireEvent.change(photoInput, { target: { files: [new File(["jpeg"], "replacement.jpg")] } });
  }
  await waitFor(() => expect(screen.getAllByTitle("Remover imagem")).toHaveLength(2));
  fireEvent.click(screen.getAllByRole("button", { name: "Publicar 2 anúncios" })[0]);
  await screen.findByText("Estoque publicado");
  return refresh;
}

describe("publicação de inventário", () => {
  it("publishes both items active for the owner and refreshes inventory after confirmation", async () => {
    const refresh = await prepare();
    expect(mocks.insert.mock.calls.map(([row]) => [row.user_id, row.status, row.price])).toEqual([["owner", "active", 159], ["owner", "active", 160]]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("shares separate links for each confirmed listing", async () => {
    await prepare();
    const buttons = screen.getAllByRole("button", { name: "WhatsApp" });
    buttons.forEach(button => fireEvent.click(button));
    expect(mocks.share.mock.calls).toEqual([["https://paddockonline.com/listing/listing-1"], ["https://paddockonline.com/listing/listing-2"]]);
    fireEvent.click(screen.getByRole("button", { name: "Copiar links separados" }));
    expect(mocks.copy).toHaveBeenCalledWith("Opel 1909\nhttps://paddockonline.com/listing/listing-1\n\nMatchbox Y-8\nhttps://paddockonline.com/listing/listing-2");
  });
  it("retains failed items without retrying the already published listing", async () => {
    mocks.fail = true;
    await prepare();
    fireEvent.click(screen.getByRole("button", { name: "Revisar 1 itens restantes" }));
    expect(screen.queryByText("Opel 1909")).toBeNull();
    expect(screen.getByText("Matchbox Y-8")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Publicar 1 anúncio" })[0]);
    await screen.findByText("Estoque publicado");
    expect(mocks.insert.mock.calls.map(([row]) => row.title)).toEqual(["Opel 1909", "Matchbox Y-8", "Matchbox Y-8"]);
  });
});