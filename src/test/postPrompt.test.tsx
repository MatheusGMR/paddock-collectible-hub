import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreatePostDialog } from "@/components/posts/CreatePostDialog";

const mocks = vi.hoisted(() => ({ enqueuePost: vi.fn() }));
vi.mock("@/lib/postOutbox", () => ({ enqueuePost: mocks.enqueuePost }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "collector" } }) }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: { posts: { createPost: "Criar Post", writeCaption: "Escreva uma legenda...", publish: "Publicar", postError: "", postErrorDesc: "" }, common: { cancel: "Cancelar" }, scanner: {} } }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { username: "matheus", avatar_url: null } }) }) }) }) },
}));

function open(props: { onPublish: (caption?: string) => void; onDecline: () => void }) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CreatePostDialog open onOpenChange={() => {}} imageBase64="data:image/jpeg;base64,AAAA" itemTitle="Porsche 911" {...props} />
    </QueryClientProvider>,
  );
}
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("pergunta de publicação ao adicionar à coleção", () => {
  it("mostra a prévia do post e publica com a legenda escrita", () => {
    const onPublish = vi.fn();
    const onDecline = vi.fn();
    open({ onPublish, onDecline });
    expect(screen.getByText("Publicar na rede?")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Prévia da publicação" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Legenda da publicação"), { target: { value: "  Achado do dia  " } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
    expect(onPublish).toHaveBeenCalledWith("Achado do dia");
    expect(onDecline).not.toHaveBeenCalled();
    expect(mocks.enqueuePost).not.toHaveBeenCalled();
  });

  it("'Agora não' mantém o carrinho na coleção sem publicar", () => {
    const onPublish = vi.fn();
    const onDecline = vi.fn();
    open({ onPublish, onDecline });
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onPublish).not.toHaveBeenCalled();
  });
});
