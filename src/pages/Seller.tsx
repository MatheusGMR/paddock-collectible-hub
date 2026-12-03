import { SellerOnboardingChecklist } from "@/components/seller/SellerOnboardingChecklist";
import { Routes, Route } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { SellerSidebar } from "@/components/seller/SellerSidebar";
import { SellerInventory } from "@/components/seller/SellerInventory";
import { SellerFinanceiro } from "@/components/seller/SellerFinanceiro";
import { SellerConta } from "@/components/seller/SellerConta";
import { SellerClientes } from "@/components/seller/SellerClientes";
import { SellerImport } from "@/components/seller/SellerImport";
import { SellerAnalytics } from "@/components/seller/SellerAnalytics";
import { SellerOrders } from "@/components/seller/SellerOrders";
import { OrderDetails } from "@/components/seller/OrderDetails";
import { useSellerData } from "@/hooks/useSellerData";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Loader2, Store, ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
import { shareViaWhatsApp } from "@/lib/shareWhatsApp";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";

const ShareStoreButton = ({ storeName, storeUrl }: { storeName: string; storeUrl: string }) => {
  const { toast } = useToast();

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(storeUrl);
      toast({ title: "Link copiado!", description: "Cole onde quiser para compartilhar" });
    } catch {
      toast({ title: "Erro ao copiar", variant: "destructive" });
    }
  };

  const handleWhatsApp = () => {
    const text = [
      `🏁 *${storeName}* na Paddock`,
      ``,
      `Miniaturas exclusivas, peças raras e colecionáveis selecionados a dedo.`,
      ``,
      `🔍 Veja o catálogo completo:`,
      storeUrl,
      ``,
      `📦 Envio para todo o Brasil`,
      `💳 Pagamento seguro via Pix, Apple Pay, Google Pay e cartão`,
    ].join("\n");
    shareViaWhatsApp(text);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Share2 className="h-4 w-4" />
          Compartilhar Loja
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2" align="end">
        <button
          onClick={handleCopyLink}
          className="flex items-center gap-3 w-full rounded-md px-3 py-2.5 text-sm hover:bg-accent transition-colors"
        >
          <Copy className="h-4 w-4 text-muted-foreground" />
          Copiar link
        </button>
        <button
          onClick={handleWhatsApp}
          className="flex items-center gap-3 w-full rounded-md px-3 py-2.5 text-sm hover:bg-accent transition-colors"
        >
          <MessageCircle className="h-4 w-4 text-green-500" />
          Enviar via WhatsApp
        </button>
      </PopoverContent>
    </Popover>
  );
};

const SellerPage = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activating, setActivating] = useState(false);
  const {
    isSeller,
    sellerDetails,
    inventory,
    customers,
    receivables,
    loading,
    saveSellerDetails,
    activateSeller,
    loadInventory,
  } = useSellerData();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth", { replace: true });
    }
  }, [authLoading, user, navigate]);

  // Auto-activate seller if profile says is_seller but useSellerData hasn't caught up yet
  useEffect(() => {
    const autoActivate = async () => {
      if (!loading && !isSeller && user) {
        const { data } = await supabase
          .from("profiles")
          .select("is_seller")
          .eq("user_id", user.id)
          .maybeSingle();
        if (data?.is_seller) {
          await activateSeller();
        }
      }
    };
    autoActivate();
  }, [loading, isSeller, user, activateSeller]);

  // Still loading
  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Not a seller — show activation prompt
  if (!isSeller) {
    const handleActivate = async () => {
      setActivating(true);
      await activateSeller();
      setActivating(false);
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full border-border">
          <CardHeader className="text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <Store className="h-8 w-8 text-primary" />
            </div>
            <CardTitle>Tornar-se Lojista</CardTitle>
            <CardDescription>
              Ative o modo lojista para acessar o painel de estoque, financeiro, clientes e gerenciar suas vendas na Paddock.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button onClick={handleActivate} disabled={activating} className="w-full gap-2">
              {activating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}
              Ativar Modo Lojista
            </Button>
            <Button variant="ghost" onClick={() => navigate("/profile")} className="w-full gap-2">
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Perfil
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <SellerSidebar />
        <main className="flex-1 overflow-auto">
          <header className="h-14 flex items-center gap-3 border-b border-border px-6 pt-safe box-content">
            <SidebarTrigger />
            <h1 className="text-lg font-semibold text-foreground flex-1">Painel do Lojista</h1>
            <ShareStoreButton
              storeName={sellerDetails?.business_name || "minha loja"}
              storeUrl={`${window.location.origin}/store/${user?.id}`}
            />
          </header>
          <div className="p-6 space-y-6">
            <SellerOnboardingChecklist
              sellerDetails={sellerDetails}
              activeListings={inventory?.total_active ?? 0}
              onOpen={(t) => navigate(t === "conta" ? "/seller/conta" : "/seller/importar")}
            />
            <Routes>
              <Route
                index
                element={<SellerInventory inventory={inventory} loading={false} onRefresh={loadInventory} storeName={sellerDetails?.business_name} />}
              />
              <Route
                path="financeiro"
                element={<SellerFinanceiro receivables={receivables} loading={false} />}
              />
              <Route
                path="conta"
                element={
                  <SellerConta
                    sellerDetails={sellerDetails}
                    onSave={saveSellerDetails}
                    loading={false}
                  />
                }
              />
              <Route
                path="clientes"
                element={<SellerClientes customers={customers} loading={false} />}
              />
              <Route
                path="importar"
                element={<SellerImport onPublished={loadInventory} onViewInventory={() => navigate("/seller")} storeName={sellerDetails?.business_name} />}
              />
              <Route
                path="pedidos"
                element={<SellerOrders />}
              />
              <Route
                path="analytics"
                element={<SellerAnalytics />}
              />
              <Route
                path="order/:saleId"
                element={<OrderDetails />}
              />
            </Routes>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
};

export default SellerPage;
