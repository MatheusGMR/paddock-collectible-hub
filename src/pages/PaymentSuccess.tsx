import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, ArrowRight, PartyPopper, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { supabase } from "@/integrations/supabase/client";
import { PurchaseOrderCard } from "@/components/mercado/PurchaseOrderCard";
import type { PurchaseOrder } from "@/lib/purchaseOrders";
export default function PaymentSuccess(){
 const location=useLocation(); const navigate=useNavigate(); const [params]=useSearchParams(); const {user}=useAuth(); const {checkSubscription}=useSubscription(); const queryClient=useQueryClient();
 const {t}=useLanguage();
 const subscription=location.pathname==="/subscription-success";
 const isSubscription=subscription; const showContent=true; const handleContinue=()=>navigate("/",{replace:true});
 const session=params.get("session_id");
 const [orders,setOrders]=useState<PurchaseOrder[]>([]); const [loading,setLoading]=useState(!subscription); const [error,setError]=useState(""); const [attempt,setAttempt]=useState(0);
 useEffect(()=>{if(!subscription) return; void checkSubscription(); const timer=setTimeout(()=>navigate("/",{replace:true}),5000); return()=>clearTimeout(timer);},[subscription,checkSubscription,navigate]);
 useEffect(()=>{
  if(subscription || !user) return;
  let active=true;
  const confirm=async()=>{
   setLoading(true);setError("");
   try {
    if(!session) throw new Error("Não foi possível identificar a compra. Consulte Minhas compras.");
    const {data,error}=await supabase.functions.invoke("confirm-payment",{body:{session_id:session}});
    if(error || !data?.confirmed) throw new Error("Ainda não foi possível confirmar o pagamento. Tente novamente.");
    const {data:result,error:readError}=await supabase.functions.invoke("get-purchase-items",{body:{session_id:session}});
    if(readError || !result?.orders?.length) throw new Error("Pagamento confirmado. Não foi possível carregar os carrinhos agora.");
    if(active) setOrders(result.orders);
    void queryClient.invalidateQueries({queryKey:["own-profile",user.id]}); void queryClient.invalidateQueries({queryKey:["purchases",user.id]});
   }catch(err){if(active)setError(err instanceof Error ? err.message : "Não foi possível confirmar a compra.");}
   finally{if(active)setLoading(false);}
  };
  void confirm(); return()=>{active=false;};
 },[subscription,session,user,attempt,queryClient]);
 const refresh=async()=>{if(!session)return;const {data}=await supabase.functions.invoke("get-purchase-items",{body:{session_id:session}});if(data?.orders)setOrders(data.orders);};
 useEffect(()=>{if(subscription || !orders.length)return; const timer=setInterval(()=>void refresh(),30000);return()=>clearInterval(timer);},[subscription,orders.length,session]);
 if(subscription) return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
      <div className={`transform transition-all duration-500 ${showContent ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
        {/* Success Icon */}
        <div className="relative mb-6">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-24 w-24 rounded-full bg-primary/20 animate-ping" />
          </div>
          <CheckCircle2 className="relative h-24 w-24 text-primary" />
        </div>

        <h1 className="text-2xl font-bold text-foreground mb-2 flex items-center justify-center gap-2">
          <PartyPopper className="h-6 w-6 text-accent-foreground" />
          {isSubscription
            ? (t.onboarding?.subscriptionSuccess || "Bem-vindo ao Paddock!")
            : (t.checkout?.paymentSuccess || "Pagamento Aprovado!")}
        </h1>

        <p className="text-muted-foreground max-w-sm mb-8">
          {isSubscription
            ? (t.onboarding?.subscriptionSuccessDesc || "Sua assinatura foi ativada com sucesso. Aproveite todos os recursos premium!")
            : (t.checkout?.paymentSuccessDesc || "Seu pagamento foi processado com sucesso.")}
        </p>

        {isSubscription && (
          <div className="bg-primary/10 border border-primary/30 rounded-xl p-4 mb-6 max-w-sm">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Sparkles className="w-5 h-5 text-primary" />
              <span className="font-semibold text-foreground">{t.onboarding?.rememberChallenge || "Lembre-se do desafio!"}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {t.onboarding?.challengeReminder || "Escaneie 50 carrinhos para ganhar o 1º mês grátis e 50% de desconto permanente!"}
            </p>
          </div>
        )}

        <div className="space-y-3 w-full max-w-xs">
          <Button onClick={handleContinue} className="w-full gap-2" size="lg">
            {isSubscription
              ? (t.onboarding?.startExploring || "Começar a Explorar")
              : (t.checkout?.backToMarket || "Voltar ao Mercado")}
            <ArrowRight className="h-4 w-4" />
          </Button>
          {!isSubscription && (
            <Button onClick={() => navigate("/profile")} variant="outline" className="w-full" size="lg">
              {t.checkout?.viewOrder || "Ver Pedido"}
            </Button>
          )}
        </div>

        {isSubscription && (
          <p className="mt-6 text-xs text-muted-foreground">
            {t.onboarding?.autoRedirect || "Você será redirecionado automaticamente em 5 segundos..."}
          </p>
        )}

        {!isSubscription && (
          <p className="mt-8 text-sm text-muted-foreground">
            {t.checkout?.orderConfirmed || "Pedido Confirmado"}
          </p>
        )}
      </div>
    </div>
  );
 return <div className="min-h-screen bg-background pb-safe"><header className="border-b border-border pt-safe"><div className="mx-auto flex max-w-3xl items-center justify-between gap-2 p-4"><h1 className="font-semibold">Sua compra</h1><Button variant="ghost" onClick={()=>navigate("/purchases")}>Minhas compras</Button></div></header><main className="mx-auto max-w-3xl p-4 pb-8">
 {loading ? <div className="flex flex-col items-center gap-3 py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /><p className="text-sm text-muted-foreground">Confirmando sua compra…</p></div> : error ? <div className="space-y-4 py-12 text-center"><p role="alert">{error}</p><Button onClick={()=>setAttempt(v=>v+1)}>Tentar novamente</Button></div> : <><div className="py-6 text-center"><CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-primary" /><h2 className="text-2xl font-semibold">Parabéns pela compra!</h2><p className="mt-2 text-sm text-muted-foreground">{orders.length>1 ? "Seus carrinhos foram adicionados" : "Seu carrinho foi adicionado"} à garagem do Paddock.</p></div><div className={orders.length === 1 ? "mx-auto grid max-w-md gap-6" : "grid gap-6 sm:grid-cols-2"}>{orders.map(order=><PurchaseOrderCard key={order.id} order={order} onUpdated={()=>void refresh()} reveal />)}</div><div className="mt-6 flex flex-wrap justify-center gap-3"><Button onClick={()=>navigate("/profile")}>Ver minha garagem</Button><Button variant="outline" onClick={()=>navigate("/mercado")}>Voltar ao mercado</Button></div></>}
 </main></div>;
}
