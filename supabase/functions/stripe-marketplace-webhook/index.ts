import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { confirmMarketplacePayment } from "../_shared/confirmMarketplacePayment.ts";
import { marketplacePaymentEvents } from "../_shared/marketplacePaymentWorkflow.ts";

serve(async req => {
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Método não permitido." }, 405);
  const secret = Deno.env.get("STRIPE_MARKETPLACE_WEBHOOK_SECRET");
  if (!secret) return respond({ error: "Confirmação automática não configurada." }, 503);
  const signature = req.headers.get("stripe-signature");
  if (!signature) return respond({ error: "Assinatura obrigatória." }, 400);
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", { apiVersion: "2025-08-27.basil" });
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, secret, undefined, Stripe.createSubtleCryptoProvider());
  } catch {
    return respond({ error: "Assinatura inválida." }, 400);
  }
  if (!marketplacePaymentEvents.some(type => type === event.type)) return respond({ received: true });
  try {
    const deliveredSession = event.data.object as Stripe.Checkout.Session;
    // Never trust an old delivery to determine the latest paid state.
    const session = await stripe.checkout.sessions.retrieve(deliveredSession.id);
    if (!session.metadata?.listing_id && !session.metadata?.listing_ids) return respond({ received: true });
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    await confirmMarketplacePayment(db, stripe, session);
    return respond({ received: true });
  } catch (error) {
    console.error("Marketplace webhook pending retry", error instanceof Error ? error.name : "Error");
    return respond({ error: "Confirmação pendente; reenvio necessário." }, 500);
  }
});