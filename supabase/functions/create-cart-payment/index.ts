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
    const { listing_ids, delivery, delivery_confirmed } = await req.json();
    const parsedDelivery = deliverySchema.safeParse(delivery);
    if (!parsedDelivery.success || delivery_confirmed !== true) return new Response(JSON.stringify({ error: "Confirme os dados completos de entrega antes do pagamento." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const deliveryMetadata = Object.fromEntries(Object.entries(parsedDelivery.data).map(([key, value]) => [`delivery_${key}`, value]));

    if (!listing_ids || !Array.isArray(listing_ids) || listing_ids.length === 0) {
      throw new Error("listing_ids array is required");
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Authorization required");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabaseClient.auth.getUser(token);
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated");

    // Fetch all listings
    const { data: listings, error: listingsError } = await supabaseClient
      .from("listings")
      .select("*")
      .in("id", listing_ids)
      .eq("status", "active");

    if (listingsError) throw listingsError;
    if (!listings || listings.length !== new Set(listing_ids).size) throw new Error("No active listings found");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    const customerId = customers.data.length > 0 ? customers.data[0].id : undefined;

    // Collect unique seller IDs to look up their Stripe accounts
    const sellerIds = [...new Set(listings.map((l) => l.user_id).filter(Boolean))];

    // Fetch seller Stripe account IDs
    const sellerAccountMap: Record<string, string> = {};
    if (sellerIds.length > 0) {
      const { data: sellerDetailsList } = await supabaseAdmin
        .from("seller_details")
        .select("user_id, stripe_account_id")
        .in("user_id", sellerIds);

      if (sellerDetailsList) {
        for (const sd of sellerDetailsList) {
          if (sd.stripe_account_id) {
            sellerAccountMap[sd.user_id] = sd.stripe_account_id;
          }
        }
      }
    }

    // Determine if all listings go to the same connected account (for transfer_data)
    const connectedAccounts = [...new Set(Object.values(sellerAccountMap))];
    const allSameSeller = connectedAccounts.length === 1 && sellerIds.length === 1;

    const lineItems = listings.map((listing) => ({
      price_data: {
        currency: "brl",
        product_data: {
          name: listing.title,
          description: listing.description || undefined,
          images: listing.image_url ? [listing.image_url] : undefined,
        },
        unit_amount: Math.round(listing.price * 100),
      },
      quantity: 1,
    }));

    const origin = req.headers.get("origin") || "https://paddock-collectible-hub.lovable.app";

    // Calculate total fees for the cart
    const totalPrice = listings.reduce((sum, l) => sum + l.price, 0);
    const totalFees = calculateFees(totalPrice);
    const applicationFeeInCents = Math.round(totalFees.platform_fee_total * 100);

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      payment_method_types: [...marketplaceCheckoutMethods],
      adaptive_pricing: { enabled: false },
      line_items: lineItems,
      mode: "payment",
      success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}&cart=true`,
      cancel_url: `${origin}/payment-canceled?cart=true`,
      metadata: {
        ...deliveryMetadata,
        listing_ids: JSON.stringify(listings.map(l => l.id)),
        user_id: user.id,
        is_cart: "true",
      },
    };

    // If all items are from one seller with a connected account, route the payment
    if (allSameSeller && connectedAccounts[0]) {
      sessionParams.payment_intent_data = {
        application_fee_amount: applicationFeeInCents,
        transfer_data: {
          destination: connectedAccounts[0],
        },
      };
      console.log(`Cart payment routed to Connected Account: ${connectedAccounts[0]}, fee: ${applicationFeeInCents}`);
    } else if (connectedAccounts.length > 1) {
      // Multiple sellers: we'll handle transfers after payment via separate transfers
      // For now, collect payment normally and log for manual/automated payout
      console.log(`Cart has multiple sellers (${connectedAccounts.length}). Payment collected centrally.`);
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Cart payment error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
