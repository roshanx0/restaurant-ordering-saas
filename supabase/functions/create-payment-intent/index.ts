// supabase/functions/create-payment-intent/index.ts
// Deploy with: supabase functions deploy create-payment-intent
// Set secret: supabase secrets set STRIPE_SECRET_KEY=sk_...

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.14.0?target=deno";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecretKey) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }

    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: "2023-10-16",
    });

    const { amount, currency, restaurant_id, metadata, subtotal, tax, delivery_fee, tip_amount, coupon_code } = await req.json();

    if (!amount || amount < 50) {
      throw new Error("Amount must be at least 50 cents");
    }

    // If coupon_code is provided, validate it server-side using the service role key
    let finalAmount = amount; // in cents
    try {
      const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
      const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

      if (coupon_code && SUPABASE_URL && SERVICE_ROLE_KEY) {
        const url = `${SUPABASE_URL}/rest/v1/coupons?restaurant_id=eq.${restaurant_id}&code=eq.${encodeURIComponent(coupon_code)}&is_active=eq.true&select=*`;
        const res = await fetch(url, {
          headers: {
            apikey: SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            Accept: "application/json",
          },
        });

        if (res.ok) {
          const rows = await res.json();
          const coupon = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
          if (!coupon) {
            throw new Error("Invalid or expired coupon");
          }

          // basic expiry/min_amount checks
          if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
            throw new Error("Coupon expired");
          }

          const subtotalCents = subtotal ?? 0;
          let discount = 0;
          if (coupon.type === 'percent') {
            discount = Math.round((Number(coupon.value) / 100) * subtotalCents);
          } else {
            // fixed amount in cents expected in coupon.value
            discount = Math.round(Number(coupon.value) || 0);
          }

          // compute server-side expected final amount from breakdown when available
          const computed = (Number(subtotal ?? 0) || 0) + (Number(tax ?? 0) || 0) + (Number(delivery_fee ?? 0) || 0) + (Number(tip_amount ?? 0) || 0) - discount;
          // computed is in cents if inputs were cents
          if (computed > 0 && computed !== amount) {
            // enforce server-side computed amount
            finalAmount = computed;
          }
        } else {
          throw new Error("Failed to validate coupon");
        }
      }
    } catch (e) {
      // If coupon validation fails, return error
      const msg = e instanceof Error ? e.message : 'Coupon validation failed';
      return new Response(JSON.stringify({ error: msg }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: finalAmount,
      currency: currency || "cad",
      automatic_payment_methods: { enabled: true },
      metadata: {
        restaurant_id: restaurant_id || "",
        customer_name: metadata?.customer_name || "",
        customer_phone: metadata?.customer_phone || "",
        coupon_code: coupon_code || null,
        tip_amount: tip_amount ?? null,
      },
    });

    return new Response(
      JSON.stringify({ clientSecret: paymentIntent.client_secret }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
