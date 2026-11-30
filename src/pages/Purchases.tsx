import { useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { getPurchaseOrders } from "@/lib/purchaseOrders";
import { PurchaseOrderCard } from "@/components/mercado/PurchaseOrderCard";
export default function Purchases(){
 const {user}=useAuth(); const navigate=useNavigate(); const [params]=useSearchParams();
 const {data:orders=[],isPending,error,refetch}=useQuery({queryKey:["purchases",user?.id],enabled:!!user,queryFn:()=>getPurchaseOrders(user?.id ?? ""),refetchInterval:30000,refetchOnWindowFocus:true});
 useEffect(()=>{const sale=params.get("sale");if(sale && orders.length) document.getElementById(`purchase-${sale}`)?.scrollIntoView({block:"start"});},[params,orders]);
 return <div className="min-h-screen bg-background pb-safe"><header className="border-b border-border pt-safe"><div className="mx-auto flex max-w-3xl items-center gap-3 p-4"><Button variant="ghost" size="icon" aria-label="Voltar" onClick={()=>navigate("/profile")}><ArrowLeft /></Button><h1 className="text-lg font-semibold">Minhas compras</h1></div></header><main className="mx-auto max-w-3xl p-4">
  {isPending ? <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" /> : error ? <div className="py-12 text-center"><p>Não foi possível carregar as compras.</p><Button variant="outline" onClick={()=>void refetch()}>Tentar novamente</Button></div> : !orders.length ? <div className="py-12 text-center text-muted-foreground"><Package className="mx-auto mb-4 h-8 w-8" /><p>Nenhuma compra ainda</p></div> : <div className={orders.length === 1 ? "mx-auto grid max-w-md gap-6" : "grid gap-6 sm:grid-cols-2"}>{orders.map(order=><PurchaseOrderCard key={order.id} order={order} onUpdated={()=>void refetch()} />)}</div>}
 </main></div>;
}
