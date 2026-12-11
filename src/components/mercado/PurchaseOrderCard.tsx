import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Loader2, Package, Send, Star } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { OrderTimeline } from "@/components/seller/OrderTimeline";
import { CreatePostDialog } from "@/components/posts/CreatePostDialog";
import { canConfirmReceipt, type PurchaseOrder } from "@/lib/purchaseOrders";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { DeliveryConfirmation } from "@/components/checkout/DeliveryConfirmation";
import type { DeliveryData } from "@/lib/delivery";

export function PurchaseOrderCard({order,onUpdated,reveal=false}:{order:PurchaseOrder;onUpdated:()=>void;reveal?:boolean}) {
 const [confirmOpen,setConfirmOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [postOpen,setPostOpen]=useState(false);
 const [deliveryOpen,setDeliveryOpen]=useState(false);
 const {toast}=useToast(); const navigate=useNavigate(); const reduced=useReducedMotion();
 const listing=order.listings;
 if(!listing) return null;
 const receive=async()=>{
  setBusy(true);
  const {error}=await supabase.rpc("confirm_purchase_received",{p_sale:order.id});
  setBusy(false);
  if(error) toast({variant:"destructive",title:"Não foi possível confirmar o recebimento"});
  else {setConfirmOpen(false);onUpdated();toast({title:"Recebimento confirmado!"});void supabase.functions.invoke("order-push",{body:{sale_id:order.id}});}
 };
 const saveDelivery=async(delivery:DeliveryData)=>{
  setBusy(true);
  const {data,error}=await supabase.functions.invoke("update-purchase-delivery",{body:{sale_id:order.id,delivery}});
  setBusy(false);
  if(error || data?.error) toast({variant:"destructive",title:"Não foi possível confirmar os dados de entrega"});
  else {setDeliveryOpen(false);onUpdated();toast({title:"Dados de entrega confirmados"});}
 };
 return <motion.article id={`purchase-${order.id}`} initial={reveal && !reduced ? {opacity:0,rotateY:30} : false} animate={{opacity:1,rotateY:0}} transition={{duration:.55}} className="overflow-hidden rounded-2xl border border-border bg-card">
   <div className="aspect-[4/3] bg-muted"><img loading="lazy" decoding="async" src={listing.image_url} alt={listing.title} className="h-full w-full object-contain" /></div>
   <div className="space-y-4 p-4">
    <div><p className="text-xs text-muted-foreground">Pedido #{order.id.slice(0,8)}</p><h2 className="mt-1 text-lg font-semibold text-foreground">{listing.title}</h2><p className="text-sm text-muted-foreground">{listing.source_name} · {new Intl.NumberFormat("pt-BR",{style:"currency",currency:order.currency}).format(order.sale_price)}</p></div>
    {listing.items && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{listing.items.collectible_manufacturer}</span><span>{listing.items.collectible_scale}</span>{listing.items.price_index != null && <Badge variant="secondary" className="gap-1"><Star className="h-3 w-3" />Índice de raridade: {listing.items.price_index}/100</Badge>}</div>}
    {order.garage_item_id && <Button variant="ghost" className="h-auto w-full justify-start gap-2 whitespace-normal px-0 text-primary" onClick={()=>navigate("/profile")}><Check className="h-4 w-4 shrink-0" />Adicionado à sua garagem do Paddock</Button>}
    <div className="border-t border-border pt-4"><OrderTimeline status={order.shipping_status} confirmedLabel="Compra confirmada" /></div>
    {order.tracking_code && <p className="break-all text-sm text-foreground">Rastreamento: <strong>{order.tracking_code}</strong></p>}
    {!order.buyer_delivery && <Button variant="outline" onClick={()=>setDeliveryOpen(true)} className="w-full gap-2"><Package className="h-4 w-4" />Confirmar dados de entrega</Button>}
    {order.buyer_received_at ? <p className="flex items-center gap-2 text-sm text-primary"><Check className="h-4 w-4" />Recebimento confirmado</p> : canConfirmReceipt(order) && <Button className="w-full gap-2" onClick={()=>setConfirmOpen(true)} disabled={busy}><Package className="h-4 w-4" />Recebi meu carrinho</Button>}
    {order.garage_item_id && <Button variant="outline" className="w-full gap-2" onClick={()=>setPostOpen(true)}><Send className="h-4 w-4" />Compartilhar no feed</Button>}
   </div>
   <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Seu carrinho chegou?</AlertDialogTitle><AlertDialogDescription>Confirme apenas depois de receber o colecionável.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Ainda não</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e=>{e.preventDefault();void receive();}}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar recebimento</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
   <DeliveryConfirmation confirmLabel="Confirmar dados de entrega" open={deliveryOpen} onOpenChange={setDeliveryOpen} busy={busy} onConfirm={saveDelivery} />
   <CreatePostDialog open={postOpen} onOpenChange={setPostOpen} imageBase64={listing.image_url} collectionItemId={order.garage_item_id ?? undefined} itemTitle={listing.title} />
 </motion.article>;
}
