import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { confirmMarketplacePayment } from "../_shared/confirmMarketplacePayment.ts";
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
    const result = await confirmMarketplacePayment(db, stripe, session);
    return respond(result);
  } catch (error) {
    console.error("confirm-payment failed", error instanceof Error ? error.name : "Error");
    return respond({error:error instanceof Error ? error.message : "Não foi possível confirmar a compra."},500);
  }
});
