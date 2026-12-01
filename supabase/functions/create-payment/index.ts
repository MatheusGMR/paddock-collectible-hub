import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";

import { deliverySchema } from "../_shared/delivery.ts";
import { marketplaceCheckoutMethods } from "../_shared/marketplacePaymentWorkflow.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PLATFORM_FEE_FIXED = 1.99;
const PLATFORM_FEE_PERCENT = 4.99;

function calculateFees(salePrice: number) {
  const percentFee = salePrice * (PLATFORM_FEE_PERCENT / 100);
  const totalFee = PLATFORM_FEE_FIXED + percentFee;
  const sellerNet = salePrice - totalFee;
  return {
    platform_fee_fixed: PLATFORM_FEE_FIXED,
    platform_fee_percent: PLATFORM_FEE_PERCENT,
    platform_fee_total: Math.round(totalFee * 100) / 100,
    seller_net: Math.round(sellerNet * 100) / 100,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { listing_id, delivery, delivery_confirmed } = await req.json();
    const parsedDelivery = deliverySchema.safeParse(delivery);
    if (!parsedDelivery.success || delivery_confirmed !== true) return new Response(JSON.stringify({ error: "Confirme os dados completos de entrega antes do pagamento." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const deliveryMetadata = Object.fromEntries(Object.entries(parsedDelivery.data).map(([key, value]) => [`delivery_${key}`, value]));

    if (!listing_id) {
      throw new Error("listing_id is required");
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Fetch listing details
    const { data: listing, error: listingError } = await supabaseClient
      .from("listings")
      .select("*")
      .eq("id", listing_id)
      .single();

    if (listingError || !listing) {
      throw new Error("Listing not found");
    }

    // Get authenticated user
    let userEmail: string | undefined;
    let userId: string | undefined;
    let customerId: string | undefined;

    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const { data } = await supabaseClient.auth.getUser(token);
      userEmail = data.user?.email;
      userId = data.user?.id;
    }

    if (!userId || !userEmail) throw new Error("Faça login para comprar.");
    if (listing.status !== "active") throw new Error("Anúncio indisponível para compra.");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    if (userEmail) {
      const customers = await stripe.customers.list({ email: userEmail, limit: 1 });
      if (customers.data.length > 0) {
        customerId = customers.data[0].id;
      }
    }

    const amountInCents = Math.round(listing.price * 100);
    const origin = req.headers.get("origin") || "https://paddock-collectible-hub.lovable.app";

    // Look up seller's Stripe Connected Account
    let sellerStripeAccountId: string | null = null;
    if (listing.user_id) {
      const { data: sellerDetails } = await supabaseAdmin
        .from("seller_details")
        .select("stripe_account_id")
        .eq("user_id", listing.user_id)
        .single();

      sellerStripeAccountId = sellerDetails?.stripe_account_id || null;
    }

    const fees = calculateFees(listing.price);
    const applicationFeeInCents = Math.round(fees.platform_fee_total * 100);

    // Build checkout session params
    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      customer_email: customerId ? undefined : userEmail,
      payment_method_types: [...marketplaceCheckoutMethods],
      adaptive_pricing: { enabled: false },
      line_items: [
        {
          price_data: {
            currency: "brl",
            product_data: {
              name: listing.title,
              description: listing.description || undefined,
              images: listing.image_url ? [listing.image_url] : undefined,
            },
            unit_amount: amountInCents,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}&listing_id=${listing_id}`,
      cancel_url: `${origin}/payment-canceled?listing_id=${listing_id}`,
      metadata: {
        ...deliveryMetadata,
        listing_id: listing_id,
        listing_title: listing.title,
        user_id: userId || "",
        seller_id: listing.user_id || "",
      },
    };

    // If seller has a connected Stripe account, route payment via Connect
    if (sellerStripeAccountId) {
      sessionParams.payment_intent_data = {
        application_fee_amount: applicationFeeInCents,
        transfer_data: {
          destination: sellerStripeAccountId,
        },
      };
      console.log(`Routing payment to Connected Account: ${sellerStripeAccountId}, fee: ${applicationFeeInCents}`);
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    // Sale record is now created in confirm-payment after successful payment
    // This prevents stale "pending" records from abandoned checkouts

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Payment error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
