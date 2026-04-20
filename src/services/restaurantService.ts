import { supabase } from "../config/supabase";
import type { Order, MenuItem, MenuCategory } from "../config/supabase";

/**
 * Restaurant API Service
 * All restaurant dashboard operations with real-time support
 */

// Subscribe to restaurant's orders with real-time updates
export const subscribeToOrders = (
  restaurantId: string,
  callback: (orders: Order[]) => void
) => {
  const fetchOrders = async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      callback(data);
    }
  };

  fetchOrders();

  const subscription = supabase
    .channel(`restaurant-orders-${restaurantId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `restaurant_id=eq.${restaurantId}`,
      },
      () => {
        fetchOrders();
      }
    )
    .subscribe();

  return subscription;
};

// Update order status
export const updateOrderStatus = async (
  orderId: string,
  status: string,
  paymentData?: {
    paymentMethod?: string;
    transactionId?: string;
  }
) => {
  const updateData: any = { status };

  if (paymentData) {
    updateData.payment_method = paymentData.paymentMethod;
    updateData.payment_transaction_id = paymentData.transactionId;
  }

  const { error } = await supabase
    .from("orders")
    .update(updateData)
    .eq("id", orderId);

  return !error;
};

// Subscribe to menu items with real-time updates
export const subscribeToMenuItems = (
  restaurantId: string,
  callback: (items: MenuItem[]) => void
) => {
  const fetchItems = async () => {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      callback(data);
    }
  };

  fetchItems();

  const subscription = supabase
    .channel(`restaurant-menu-${restaurantId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "menu_items",
        filter: `restaurant_id=eq.${restaurantId}`,
      },
      () => {
        fetchItems();
      }
    )
    .subscribe();

  return subscription;
};

// Create menu item
export const createMenuItem = async (item: Partial<MenuItem>) => {
  const { error } = await supabase
    .from("menu_items")
    .insert([item])
    .select()
    .single();

  return !error;
};

// Update menu item
export const updateMenuItem = async (
  itemId: string,
  updates: Partial<MenuItem>
) => {
  const { error } = await supabase
    .from("menu_items")
    .update(updates)
    .eq("id", itemId);

  return !error;
};

// Toggle menu item availability (triggers real-time update for customers)
export const toggleMenuItemAvailability = async (
  itemId: string,
  isAvailable: boolean
) => {
  const { error } = await supabase
    .from("menu_items")
    .update({ is_available: isAvailable })
    .eq("id", itemId);

  return !error;
};

// Delete menu item
export const deleteMenuItem = async (itemId: string) => {
  const { error } = await supabase.from("menu_items").delete().eq("id", itemId);

  return !error;
};

// =====================================================
// Menu Categories
// =====================================================

// Fetch categories for a restaurant
export const getMenuCategories = async (
  restaurantId: string
): Promise<MenuCategory[]> => {
  const { data, error } = await supabase
    .from("menu_categories")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (error) {
    console.error("Error fetching categories:", error);
    return [];
  }
  return data || [];
};

// Create a new category
export const createMenuCategory = async (
  restaurantId: string,
  name: string,
  translations?: Record<string, { name?: string }>
): Promise<MenuCategory | null> => {
  const { data, error } = await supabase
    .from("menu_categories")
    .insert([{ restaurant_id: restaurantId, name: name.trim(), translations: translations || {} }])
    .select()
    .single();

  if (error) {
    console.error("Error creating category:", error);
    return null;
  }
  return data;
};

// Delete (deactivate) a menu category
export const deleteMenuCategory = async (categoryId: string) => {
  const { error } = await supabase
    .from("menu_categories")
    .update({ is_active: false })
    .eq("id", categoryId);

  return !error;
};

// Update restaurant settings
export const updateRestaurantSettings = async (
  restaurantId: string,
  settings: Record<string, unknown>
) => {
  const { data, error } = await supabase
    .from("restaurants")
    .update({ ...settings, updated_at: new Date().toISOString() })
    .eq("id", restaurantId)
    .select()
    .single();

  if (error) {
    console.error("Error updating restaurant settings:", error);
    return null;
  }
  return data;
};

// Fetch restaurant preferences (including last_discount_pref)
export const getRestaurantPreferences = async (restaurantId: string) => {
  try {
    const { data, error } = await supabase
      .from('restaurants')
      .select('last_discount_pref')
      .eq('id', restaurantId)
      .single();

    if (error || !data) return null;
    return data.last_discount_pref || null;
  } catch (e) {
    console.error('getRestaurantPreferences error', e);
    return null;
  }
};

// Create order (manual or from customer)
export const createOrder = async (order: Partial<Order>) => {
  const { data, error } = await supabase
    .rpc("public_create_order", { p_order: order });

  return { data, error };
};

// Validate a coupon for a restaurant. Returns { valid: boolean, coupon?: {...} }
export const validateCoupon = async (
  restaurantId: string,
  code: string,
  subtotal = 0 // subtotal in dollars
) => {
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .ilike('code', code)
      .limit(1)
      .single();

    if (error || !data) return { valid: false };

    const coupon: any = data;

    // check active
    if (!coupon.is_active) return { valid: false };

    // check expiry
    if (coupon.expires_at && new Date(coupon.expires_at) <= new Date()) return { valid: false };

    // check min_amount (stored in cents) against subtotal (dollars)
    if (coupon.min_amount && Number(coupon.min_amount) > Math.round(subtotal * 100)) return { valid: false };

    // normalize amount values for client: convert cents -> dollars for 'amount' type
    const normalized = { ...coupon };
    if (normalized.type === 'amount') {
      normalized.value = Number(normalized.value) / 100;
      normalized.min_amount = Number(normalized.min_amount) / 100;
    } else {
      normalized.value = Number(normalized.value);
      normalized.min_amount = Number(normalized.min_amount) / 100;
    }

    return { valid: true, coupon: normalized };
  } catch (e) {
    console.error('validateCoupon error', e);
    return { valid: false };
  }
};

// Fetch active coupons for a restaurant
export const getActiveCoupons = async (restaurantId: string) => {
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('getActiveCoupons error', error);
      return [];
    }
    return data || [];
  } catch (e) {
    console.error('getActiveCoupons unexpected error', e);
    return [];
  }
};

// Get a single order by order_number
export const getOrderByNumber = async (
  restaurantId: string,
  orderNumber: string
): Promise<Order | null> => {
  try {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("order_number", orderNumber)
      .single();

    if (error) {
      console.debug("getOrderByNumber error:", error);
      return null;
    }
    return data as Order;
  } catch (e) {
    console.debug("getOrderByNumber unexpected error:", e);
    return null;
  }
};

// Subscribe to a single order by order_number for customer realtime updates
export const subscribeToOrder = (
  restaurantId: string,
  orderNumber: string,
  callback: (order: Order | null, source?: "initial" | "realtime") => void
) => {
  const fetchOrder = async () => {
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("order_number", orderNumber)
        .single();

      if (error) {
        console.debug("subscribeToOrder fetch error:", error);
      }

      if (data) {
        callback(data as Order, "initial");
      } else {
        callback(null, "initial");
      }
    } catch (e) {
      console.debug("subscribeToOrder unexpected error:", e);
      callback(null, "initial");
    }
  };

  // initial fetch
  fetchOrder();

  const channel = supabase
    .channel(`order-${restaurantId}-${orderNumber}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `restaurant_id=eq.${restaurantId},order_number=eq.${orderNumber}`,
      },
      async (payload) => {
        console.debug("subscribeToOrder received event:", payload?.eventType, payload?.new, payload?.old);
        // If Supabase provides the new row in payload, use it directly to avoid an extra fetch.
        if (payload && (payload as any).new) {
          try {
            callback((payload as any).new as Order, "realtime");
            return;
          } catch (e) {
            console.debug("subscribeToOrder callback error with payload.new:", e);
          }
        }
        // Fallback: fetch the latest row from the DB
        await fetchOrder();
      }
    )
    .subscribe();

  return channel;
};

// Get restaurant stats
export const getRestaurantStats = async (restaurantId: string) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      { data: todayOrders },
      { data: pendingOrders },
      { count: totalMenuItems },
    ] = await Promise.all([
      supabase
        .from("orders")
        .select("total, status")
        .eq("restaurant_id", restaurantId)
        .gte("created_at", today.toISOString()),
      supabase
        .from("orders")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("status", "pending"),
      supabase
        .from("menu_items")
        .select("*", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId),
    ]);

    const todayOrderCount = todayOrders?.length || 0;
    const todayRevenue =
      todayOrders
        ?.filter((o) => ["completed", "accepted", "preparing", "ready"].includes(o.status))
        .reduce((sum, o) => sum + (o.total || 0), 0) || 0;

    return {
      pendingOrders: pendingOrders?.length || 0,
      todayOrders: todayOrderCount,
      todayRevenue,
      totalMenuItems: totalMenuItems || 0,
    };
  } catch (error) {
    console.error("Error fetching restaurant stats:", error);
    return {
      pendingOrders: 0,
      todayOrders: 0,
      todayRevenue: 0,
      totalMenuItems: 0,
    };
  }
};
