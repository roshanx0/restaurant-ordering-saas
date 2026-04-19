import { supabase } from "../config/supabase";

export const createPaymentIntent = async (params: {
  amount: number;
  currency?: string;
  restaurant_id: string;
  customer_name: string;
  customer_phone: string;
  // optional metadata for server-side logging
  subtotal?: number;
  tax?: number;
  delivery_fee?: number;
  tip_amount?: number;
  coupon_code?: string;
}) => {
  const { data, error } = await supabase.functions.invoke(
    "create-payment-intent",
    {
      body: {
        amount: Math.round(params.amount * 100), // Stripe expects cents
        currency: params.currency || "cad",
        restaurant_id: params.restaurant_id,
        metadata: {
          customer_name: params.customer_name,
          customer_phone: params.customer_phone,
        },
      },
    }
  );

  if (error) {
    throw new Error(error.message || "Failed to create payment intent");
  }

  return data as { clientSecret: string };
};
