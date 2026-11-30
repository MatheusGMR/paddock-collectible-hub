import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { dispatchOrderPush } from "../_shared/orderPush.ts";
import { deliverySchema, deliveryFields } from "../_shared/delivery.ts";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version" };
serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, {headers: corsHeaders});
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{...corsHeaders,"Content-Type":"application/json"}});
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return respond({error:"Faça login para confirmar a compra."},401);
    const {data: auth, error: authError} = await db.auth.getUser(token);
    if (authError || !auth.user) return respond({error:"Sessão inválida."},401);
    const {session_id} = await req.json();
    if (typeof session_id !== "string" || !session_id.startsWith("cs_")) return respond({error:"Pedido inválido."},400);
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {apiVersion:"2025-08-27.basil"});
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.metadata?.user_id !== auth.user.id) return respond({error:"Compra de outro usuário."},403);
    if (session.mode !== "payment") return respond({confirmed:false,reason:"not_marketplace_payment"});
    if (session.payment_status !== "paid") return respond({confirmed:false,reason:"payment_not_paid"});
    const metadata = session.metadata ?? {};
    const listingIds: string[] = metadata.listing_ids ? JSON.parse(metadata.listing_ids) : metadata.listing_id ? [metadata.listing_id] : [];
    if (!listingIds.length) throw new Error("Não foi possível identificar os itens da compra.");
    const {data: listings,error} = await db.from("listings").select("id,price").in("id",listingIds);
    if (error || listings?.length !== new Set(listingIds).size) throw new Error("Itens da compra não encontrados.");
    // Stripe line amounts, not a price edited after checkout, are the source of truth.
    const lines = await stripe.checkout.sessions.listLineItems(session_id,{limit:100});
    if (lines.has_more || lines.data.length !== listingIds.length) throw new Error("Não foi possível conferir os valores do pedido.");
    const records = listingIds.map((id,index) => {
      const line = lines.data[index];
      const salePrice = (line?.amount_total ?? 0) / 100;
      if (!line || salePrice <= 0 || line.currency !== "brl") throw new Error("Valor do pedido inválido.");
      const totalFee = Math.round((1.99 + salePrice * 0.0499) * 100) / 100;
      return {listing_id:id,sale_price:salePrice,platform_fee_total:totalFee,seller_net:Math.round((salePrice-totalFee)*100)/100};
    });
    const parsed = deliverySchema.safeParse(Object.fromEntries(deliveryFields.map(([key]) => [key,metadata[`delivery_${key}`] ?? ""])));
    const {data: result,error: saveError} = await db.rpc("finalize_marketplace_purchase", {p_session:session_id,p_buyer:auth.user.id,p_records:records,p_delivery:parsed.success ? parsed.data : null});
    if (saveError) throw saveError;
    // Confirmation events are durable; an unavailable push provider must never fail a paid purchase.
    EdgeRuntime.waitUntil((async () => {
    try {
      const {data: sales} = await db.from("sales").select("id,listing_id").eq("stripe_session_id",session_id).eq("buyer_id",auth.user.id).order("created_at",{ascending:false});
      const seen = new Set<string>();
      for (const sale of sales ?? []) {
        if (seen.has(sale.listing_id)) continue;
        seen.add(sale.listing_id);
        await db.rpc("enqueue_order_status_push",{p_sale:sale.id,p_event:"confirmed"});
        await dispatchOrderPush(sale.id);
      }
    } catch { console.error("Order push pending for automatic retry"); }
    })());
    return respond(result);
  } catch (error) {
    console.error("confirm-payment failed", error instanceof Error ? error.name : "Error");
    return respond({error:error instanceof Error ? error.message : "Não foi possível confirmar a compra."},500);
  }
});
