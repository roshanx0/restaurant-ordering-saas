import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ShoppingCart,
  Plus,
  Minus,
  X,
  Search,
  CheckCircle,
  Package,
  Globe,
  MapPin,
  Phone,
  Clock,
  CreditCard,
  Banknote,
  Wallet,
  ArrowLeft,
  Lock,
} from "lucide-react";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import {
  Card,
  Button,
  Input,
  Modal,
  Loading,
  Alert,
} from "../../components/ui";
import {
  subscribeToMenuItems,
  createOrder,
  validateCoupon,
  getMenuCategories,
} from "../../services/restaurantService";
import OrderTracker from "./OrderTracker";
import { createPaymentIntent } from "../../services/paymentService";
import { stripePromise } from "../../config/stripe";
import type { MenuItem, MenuCategory } from "../../config/supabase";
import { formatCurrency, isValidPhone, getTranslatedField } from "../../utils/helpers";
import { supabase } from "../../config/supabase";
import { getThemeCSS } from "../../config/theme";

// Compute discount percent from stored fields or from base/sale prices.
const computeDiscountPercent = (item: MenuItem): string | null => {
  try {
    if ((item as any).discount_mode === 'percent' && (item as any).discount_percent !== undefined && (item as any).discount_percent !== null) {
      const p = typeof (item as any).discount_percent === 'string' ? parseFloat((item as any).discount_percent) : (item as any).discount_percent;
      if (!isNaN(p)) return `${p}%`;
    }
    const base = typeof item.base_price === 'string' ? parseFloat(item.base_price) : item.base_price;
    const sale = typeof (item as any).sale_price === 'string' ? parseFloat((item as any).sale_price) : (item as any).sale_price;
    if (base && sale && base > 0 && sale < base) {
      const pct = Math.round((1 - sale / base) * 1000) / 10; // one decimal
      return `${pct}%`;
    }
  } catch (e) {
    // ignore
  }
  return null;
};

interface CartItem extends MenuItem {
  quantity: number;
  selectedSize?: { name: string; price: number };
  selectedAddons: { name: string; price: number }[];
  itemTotal: number;
}

const CustomerMenu: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { t, i18n } = useTranslation();
  const [restaurant, setRestaurant] = useState<any>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [showItemModal, setShowItemModal] = useState(false);
  const [lastOrder, setLastOrder] = useState<any | null>(null);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
  // Callback to update lastOrder instantly from CheckoutModal
  const handleOrderPlaced = useCallback((orderObj: any) => {
    setLastOrder(orderObj);
    localStorage.setItem('lastOrder', JSON.stringify(orderObj));
  }, []);

  // Load last order from localStorage on mount
  useEffect(() => {
    const storedOrder = localStorage.getItem('lastOrder');
    if (storedOrder) {
      try {
        setLastOrder(JSON.parse(storedOrder));
      } catch {
        setLastOrder(null);
      }
    }
  }, []);

  // Load restaurant and menu
  useEffect(() => {
    loadRestaurant();
  }, [slug]);

  useEffect(() => {
    if (restaurant?.id) {
      getMenuCategories(restaurant.id).then(setMenuCategories);

      // load active coupons and subscribe to changes so promotion banner updates immediately
      (async () => {
        try {
          const coupons = await (await import("../../services/restaurantService")).getActiveCoupons(restaurant.id);
          setActiveCoupons(coupons || []);
        } catch (e) {
          console.error('failed to load coupons', e);
        }
      })();

      // realtime subscription for coupons table changes for this restaurant
      const couponChannel = (supabase as any)
        .channel(`restaurant-coupons-${restaurant.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'coupons', filter: `restaurant_id=eq.${restaurant.id}` },
          async () => {
            try {
              const coupons = await (await import("../../services/restaurantService")).getActiveCoupons(restaurant.id);
              setActiveCoupons(coupons || []);
            } catch (e) {
              console.error('failed to refresh coupons', e);
            }
          }
        )
        .subscribe();

      // Subscribe to restaurant row updates so UI (promo toggle, theme, etc.) refreshes in realtime
      const restaurantChannel = (supabase as any)
        .channel(`restaurant-${restaurant.id}`)
        .on(
          'postgres_changes',
          { event: 'update', schema: 'public', table: 'restaurants', filter: `id=eq.${restaurant.id}` },
          (payload: any) => {
            try {
              if (payload && payload.new) {
                setRestaurant(payload.new);
              } else {
                // fallback: re-fetch restaurant
                loadRestaurant();
              }
            } catch (err) {
              console.error('failed to handle restaurant realtime update', err);
            }
          }
        )
        .subscribe();

      const subscription = subscribeToMenuItems(restaurant.id, (data) => {
        setMenuItems(data);
        setLoading(false);
      });

      return () => {
        subscription.unsubscribe();
        try { couponChannel.unsubscribe(); } catch (e) { }
        try { restaurantChannel.unsubscribe(); } catch (e) { }
      };
    }
  }, [restaurant]);

  const loadRestaurant = async () => {
    if (!slug) {
      console.warn('[CustomerMenu] No slug found in params');
      return;
    }

    console.log('[CustomerMenu] Loading restaurant for slug:', slug);
    const { data, error } = await supabase
      .from("restaurants")
      .select("*")
      .eq("slug", slug)
      .eq("is_active", true)
      .single();

    if (error || !data) {
      console.error("Restaurant not found", { error, slug });
      setLoading(false);
      return;
    }

    console.log('[CustomerMenu] Restaurant loaded:', data);
    setRestaurant(data);
  };

  const copyCode = async (code: string) => {
    try {
      if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
        setCopiedCoupon(code);
        setTimeout(() => setCopiedCoupon(null), 2000);
      }
    } catch (err) {
      console.error('Failed to copy code', err);
    }
  };

  const getCategoryName = (item: MenuItem): string | undefined => {
    if (item.category_id) {
      const cat = menuCategories.find((c) => c.id === item.category_id);
      return cat?.name;
    }
    return item.category;
  };

  const getTranslatedCategoryName = (categoryName: string): string => {
    const cat = menuCategories.find((c) => c.name === categoryName);
    if (cat?.translations?.[i18n.language]?.name) {
      return cat.translations[i18n.language].name!;
    }
    return categoryName;
  };

  const hasFeatured = menuItems.some((item) => item.is_featured && item.is_available);

  const categories = [
    "all",
    ...(hasFeatured ? ["popular"] : []),
    ...menuCategories.map((c) => c.name),
  ];

  const filteredItems = menuItems.filter((item) => {
    const translatedName = getTranslatedField(item, 'name', i18n.language) || '';
    const matchesSearch = translatedName
      .toLowerCase()
      .includes(searchTerm.toLowerCase()) || item.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    const itemCategoryName = getCategoryName(item);
    const matchesCategory =
      categoryFilter === "all" ||
      (categoryFilter === "popular" && item.is_featured) ||
      itemCategoryName === categoryFilter;
    return matchesSearch && matchesCategory && item.is_available;
  });

  const addToCart = (
    item: MenuItem,
    selectedSize?: any,
    selectedAddons: any[] = []
  ) => {
    // Use sale price if available
    const effectiveBase = item.on_sale && item.sale_price ? item.sale_price : item.base_price;
    const basePrice = selectedSize ? (selectedSize.sale_price ?? selectedSize.price) : effectiveBase;
    const addonsTotal = selectedAddons.reduce(
      (sum, addon) => sum + addon.price,
      0
    );
    const itemTotal = basePrice + addonsTotal;

    const cartItem: CartItem = {
      ...item,
      // ensure stored base_price reflects effective price used for this cart entry
      base_price: basePrice,
      quantity: 1,
      selectedSize,
      selectedAddons,
      itemTotal,
    };

    const existingIndex = cart.findIndex(
      (ci) =>
        ci.id === item.id &&
        ci.selectedSize?.name === selectedSize?.name &&
        JSON.stringify(ci.selectedAddons) === JSON.stringify(selectedAddons)
    );

    if (existingIndex >= 0) {
      const newCart = [...cart];
      newCart[existingIndex].quantity += 1;
      setCart(newCart);
    } else {
      setCart([...cart, cartItem]);
    }

    setShowItemModal(false);
  };

  const updateQuantity = (index: number, delta: number) => {
    const newCart = [...cart];
    newCart[index].quantity += delta;
    if (newCart[index].quantity <= 0) {
      newCart.splice(index, 1);
    }
    setCart(newCart);
  };

  const removeFromCart = (index: number) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.itemTotal * item.quantity, 0);

  const handleItemClick = (item: MenuItem) => {
    setSelectedItem(item);
    setShowItemModal(true);
  }

  if (loading) {
    return <Loading text={t('menu.loadingMenu')} />;
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-bg-subtle flex items-center justify-center">
        <Card className="text-center p-8">
          <Package className="w-16 h-16 text-text-secondary mx-auto mb-4 opacity-50" />
          <h2 className="text-2xl font-bold text-text mb-2">
            {t('menu.restaurantNotFound')}
          </h2>
          <p className="text-text-secondary">
            {t('menu.restaurantNotFoundDesc')}
          </p>
        </Card>
      </div>
    );
  }

  const getItemQuantity = (itemId: string) => {
    return cart.reduce((sum, cartItem) => {
      if (cartItem.id === itemId) {
        return sum + cartItem.quantity;
      }
      return sum;
    }, 0);
  };



  const handleAddSimple = (item: MenuItem) => {
    addToCart(item);
  };

  const handleRemoveItem = (itemId: string) => {
    const index = cart.findIndex((ci) => ci.id === itemId);
    if (index >= 0) {
      updateQuantity(index, -1);
    }
  };

  const themeStyle = getThemeCSS(restaurant.theme?.preset) as React.CSSProperties;

  return (
    <div className="min-h-screen bg-gray-50 pb-20" style={themeStyle}>
      {/* Header */}
      <div className="bg-white shadow-sm sticky top-0 z-40">
        <div className="max-w-screen-lg mx-auto px-4 py-3">
          {/* Top row: logo, name, cart, language */}
          <div className="flex items-center justify-between">
            {/* Left spacer for centering */}
            <div className="w-20"></div>
            {/* Center: logo + name */}
            <div className="flex flex-col items-center gap-1.5">
              {restaurant.logo_url ? (
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="w-14 h-14 rounded-xl object-cover border border-gray-100 shadow-sm"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-accent/10 flex items-center justify-center text-accent font-bold text-xl">
                  {restaurant.name.charAt(0)}
                </div>
              )}
              <div className="text-center">
                <h1 className="font-bold text-lg text-gray-800 truncate">
                  {restaurant.name}
                </h1>
                {restaurant.restaurant_type && (
                  <span className="inline-block text-[11px] px-2 py-0.5 bg-accent/10 text-accent rounded-full font-medium mt-0.5">
                    {restaurant.restaurant_type}
                  </span>
                )}
              </div>
            </div>
            {/* Right: cart + language */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowCart(true)}
                className="relative p-2 rounded-full hover:bg-gray-100 transition-colors"
                aria-label={t('cart.title')}
              >
                <ShoppingCart className="w-6 h-6 text-gray-700" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-accent text-white text-xs font-bold min-w-[20px] h-5 rounded-full flex items-center justify-center px-1">
                    {cartCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => {
                  const newLang = i18n.language === 'en' ? 'zh' : 'en';
                  i18n.changeLanguage(newLang);
                  localStorage.setItem('language', newLang);
                }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-full hover:bg-gray-100 transition-colors text-gray-600 text-xs font-medium"
                aria-label="Switch language"
              >
                <Globe className="w-4 h-4" />
                {i18n.language === 'en' ? '中文' : 'EN'}
              </button>
            </div>
          </div>

          {/* Info row: address, phone, welcome message */}
          {(restaurant.address || restaurant.phone || restaurant.welcome_message || restaurant.working_hours) && (
            <div className="mt-2 pt-2 border-t border-gray-100">
              {restaurant.welcome_message && (
                <p className="text-sm text-gray-600 italic mb-1.5 text-center">
                  {restaurant.welcome_message}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-gray-500">
                {restaurant.address && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      restaurant.address + (restaurant.city ? `, ${restaurant.city}` : "")
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 hover:text-accent transition-colors"
                  >
                    <MapPin className="w-3 h-3" />
                    {restaurant.address}{restaurant.city ? `, ${restaurant.city}` : ''}
                  </a>
                )}
                {restaurant.phone && (
                  <a
                    href={`tel:${restaurant.phone}`}
                    aria-label={`Call ${restaurant.phone}`}
                    title={`Call ${restaurant.phone}`}
                    className="flex items-center gap-1 hover:text-accent transition-colors"
                  >
                    <Phone className="w-3 h-3" />
                    {restaurant.phone}
                  </a>
                )}
                {(() => {
                  const wh = restaurant.working_hours;
                  if (!wh || Object.keys(wh).length === 0) return null;
                  const dayKey = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];
                  const today = wh[dayKey];
                  if (!today) return null;
                  return today.closed ? (
                    <span className="flex items-center gap-1 text-error font-medium">
                      <Clock className="w-3 h-3" />
                      {t('menu.closedToday')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {today.open} – {today.close}
                    </span>
                  );
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Promotion banner: show if restaurant provides promotion info */}
        {(() => {
          // Respect restaurant-level toggle for showing promo banner
          const showPromoBanner = restaurant?.payment_info?.show_promo_banner !== false;
          if (!showPromoBanner) return null;
          // Show all active, non-expired coupons (newest first)
          const validCoupons = (activeCoupons || [])
            .filter((c) => c && c.is_active && (!c.expires_at || new Date(c.expires_at) > new Date()))
            .sort((a, b) => {
              const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
              const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
              return tb - ta;
            });

          if (validCoupons.length > 0) {
            return (
              <div className="max-w-screen-lg mx-auto px-4 mt-3">
                <div className="flex items-center justify-center gap-3 flex-wrap px-4 py-2 rounded-lg border border-accent/20 bg-gradient-to-r from-accent/10 via-accent/5 to-accent/10 w-full text-center">
                  {validCoupons.map((c: any) => {
                    if (!c) return null;
                    if (c.type === 'percent') {
                      const percent = Number(c.value) || 0;
                      const threshold = c.min_amount ? Number(c.min_amount) / 100 : 0;
                      const remaining = Math.max(0, threshold - cartSubtotal);
                      return (
                        <div key={c.id} className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded">
                          <span className="text-sm text-text inline-block w-full">
                            <strong className="text-accent">{percent}% OFF</strong>
                            {threshold > 0 && ` ${t('menu.promoMessage', { threshold: formatCurrency(threshold), percent })}`}
                            {threshold > 0 && remaining > 0 ? (
                              <span className="text-text-secondary"> · {t('menu.promoNeedMore', { amount: formatCurrency(remaining) })}</span>
                            ) : threshold > 0 ? (
                              <span className="text-success"> · {t('menu.promoUnlocked', 'You have unlocked the discount!')}</span>
                            ) : null}
                            <span className="text-xs text-text-secondary"> · Use <strong className="uppercase">{c.code}</strong> at checkout.</span>
                          </span>
                        </div>
                      );
                    }

                    // amount
                    const amount = Number(c.value) / 100 || 0;
                    const threshold = c.min_amount ? Number(c.min_amount) / 100 : 0;
                    const remaining = Math.max(0, threshold - cartSubtotal);
                    return (
                      <div key={c.id} className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded">
                        <span className="text-sm text-text inline-block w-full">
                          <strong className="text-accent">{formatCurrency(amount)} OFF</strong>
                          {threshold > 0 && ` ${t('menu.promoMessage', { threshold: formatCurrency(threshold), percent: '' })}`}
                          {threshold > 0 && remaining > 0 ? (
                            <span className="text-text-secondary"> · {t('menu.promoNeedMore', { amount: formatCurrency(remaining) })}</span>
                          ) : threshold > 0 ? (
                            <span className="text-success"> · {t('menu.promoUnlocked', 'You have unlocked the discount!')}</span>
                          ) : null}
                          <span className="text-xs text-text-secondary"> · Use {copiedCoupon === c.code ? (
                            <span className="inline-block font-bold text-red-600 ml-1">{t('menu.copied', 'Copied')}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => copyCode(c.code)}
                              className="inline-block font-bold text-red-600 uppercase ml-1"
                              aria-label={`Copy coupon code ${c.code}`}
                            >
                              {c.code}
                            </button>
                          )} at checkout.</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          // Fallback to existing restaurant-level promo
          const promo = restaurant?.payment_info?.promotion || restaurant?.promotion;
          if (!promo || !promo.threshold || !promo.percent) return null;
          const threshold = Number(promo.threshold);
          const percent = Number(promo.percent);
          const remaining = Math.max(0, threshold - cartSubtotal);
          return (
            <div className="max-w-screen-lg mx-auto px-4 mt-3">
              <div className="flex items-center justify-center gap-3 flex-wrap px-4 py-2 rounded-lg border border-accent/20 bg-gradient-to-r from-accent/10 via-accent/5 to-accent/10 w-full text-center">
                <span className="text-sm text-text inline-block">
                  <strong className="text-accent">{percent}% OFF Offer: </strong> {t('menu.promoMessage', { threshold: formatCurrency(threshold), percent })}
                </span>
                <span className="text-sm font-medium">
                  {remaining > 0 ? (
                    <span className="text-text-secondary">{t('menu.promoNeedMore', { amount: formatCurrency(remaining) })}</span>
                  ) : (
                    <span className="text-success">{t('menu.promoUnlocked', 'You have unlocked the discount!')}</span>
                  )}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Search + Category Tabs */}
        <div >
          <div className="max-w-screen-lg mx-auto px-4">
            <div className="flex items-center gap-2 py-2 overflow-x-auto scrollbar-hide">
              <div className="relative flex-shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('menu.searchPlaceholder')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-40 sm:w-48 lg:w-56 focus:w-52 sm:focus:w-60 lg:focus:w-64 transition-all pl-8 pr-3 py-1.5 border border-gray-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setCategoryFilter(category || "all")}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap ${categoryFilter === category
                    ? "bg-accent text-white"
                    : "bg-gray-100 text-gray-600"
                    }`}
                >
                  {category === "all" ? t('menu.allCategories') : category === "popular" ? t('menu.popular') : getTranslatedCategoryName(category)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Last Order Banner */}
      {lastOrder && (
        <div className="bg-accent/10 border border-accent/30 rounded-lg p-4 max-w-xl mx-auto mt-4 flex flex-col items-center">
          <div className="w-full text-left text-text font-medium mb-2">
            {t('orderSuccess.lastOrderBanner', 'You recently placed order')} <span className="font-bold text-accent">#{lastOrder.order_number}</span>
          </div>
          <div className="w-full text-left text-sm text-text-secondary mb-2">
            {lastOrder.created_at && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.placedAt', 'Placed at')}</span>: {new Date(lastOrder.created_at).toLocaleString()}
              </div>
            )}
            {lastOrder.customer_name && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.customerName', 'Name')}</span>: {lastOrder.customer_name}
              </div>
            )}
            {lastOrder.customer_phone && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.customerPhone', 'Phone')}</span>: {lastOrder.customer_phone}
              </div>
            )}
            {lastOrder.delivery_address && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.deliveryAddress', 'Delivery Address')}</span>: {lastOrder.delivery_address}
              </div>
            )}
            <div className="mb-1">
              <span className="font-semibold">{t('checkout.totalLabel', 'Total')}</span>: <span className="font-bold">{lastOrder.total}</span>
            </div>
            {lastOrder.items && Array.isArray(lastOrder.items) && lastOrder.items.length > 0 && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.itemsLabel', 'Items')}</span>:
                <ul className="list-disc list-inside ml-2">
                  {lastOrder.items.map((item: any, idx: number) => (
                    <li key={idx}>
                      {item.quantity} x {item.name}
                      {item.selected_size ? ` (${item.selected_size.name})` : ''}
                      {item.selected_addons && item.selected_addons.length > 0 ? ` + ${item.selected_addons.map((a: any) => a.name).join(', ')}` : ''}
                      {item.item_total ? ` - ${t('checkout.itemTotal', 'Item Total')}: ${item.item_total}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {lastOrder.customer_notes && (
              <div className="mb-1">
                <span className="font-semibold">{t('checkout.customerNotes', 'Notes')}</span>: {lastOrder.customer_notes}
              </div>
            )}
          </div>
          {/* Live order tracker */}
          {restaurant?.id && lastOrder?.order_number && (
            <OrderTracker restaurantId={restaurant.id} orderNumber={lastOrder.order_number} onUpdate={handleOrderPlaced} />
          )}
          <Button
            variant="secondary"
            onClick={() => {
              localStorage.removeItem("lastOrder");
              setLastOrder(null);
            }}
          >
            {t('orderSuccess.close', 'Close')}
          </Button>
        </div>
      )}

      {/* Menu Grid */}
      <div className="max-w-screen-lg mx-auto px-4 py-4">
        {filteredItems.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-400 text-sm">{t('menu.noItems')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredItems.map((item) => {
              const quantity = getItemQuantity(item.id);
              const hasVariations =
                (item.sizes && item.sizes.length > 0) ||
                (item.addons && item.addons.length > 0);

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-xl overflow-hidden shadow-sm"
                >
                  {/* Make image area clickable for all items */}
                  <div
                    className="relative h-36 cursor-pointer group"
                    onClick={() => handleItemClick(item)}
                    tabIndex={0}
                    role="button"
                    aria-label={getTranslatedField(item, 'name', i18n.language) || ''}
                  >
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={getTranslatedField(item, 'name', i18n.language)}
                        className="w-full h-full object-cover group-hover:opacity-90 transition-opacity"
                      />
                    ) : (
                      <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                        <Package className="w-10 h-10 text-gray-300" />
                      </div>
                    )}
                    {!item.is_available && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <span className="bg-black/80 text-white text-xs px-2 py-1 rounded">
                          {t('menu.notAvailable')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-3">
                    {/* Make name clickable for accessibility, but image is primary click target */}

                    <div style={{ minHeight: 44 }} className="mb-1 flex flex-col justify-start">
                      <h3
                        className="font-semibold text-sm text-gray-800 mb-0.5 line-clamp-2 cursor-pointer"
                        onClick={() => handleItemClick(item)}
                        tabIndex={0}
                        role="button"
                        aria-label={getTranslatedField(item, 'name', i18n.language) || ''}
                      >
                        {getTranslatedField(item, 'name', i18n.language)}
                      </h3>
                      {getTranslatedField(item, 'description', i18n.language) && (
                        <div className="text-xs text-gray-500 line-clamp-2">
                          {getTranslatedField(item, 'description', i18n.language)}
                        </div>
                      )}
                    </div>
                    {/* Show base price and sizes summary if available */}
                    {/* Removed duplicated price display to avoid redundancy */}

                    <div className="flex items-center justify-between mt-2">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 min-w-0">
                          {item.on_sale && item.sale_price ? (
                            <>
                              <span className="line-through text-text-secondary mr-2 text-sm truncate">{formatCurrency(item.base_price)}</span>
                              <span className="text-accent font-bold truncate">{formatCurrency(item.sale_price)}</span>
                            </>
                          ) : (
                            <span className="truncate">{formatCurrency(item.base_price)}</span>
                          )}
                        </div>
                      </div>
                      {item.is_available && (
                        <div className="flex-shrink-0 ml-2">
                          {quantity === 0 ? (
                            <button
                              onClick={() =>
                                hasVariations
                                  ? handleItemClick(item)
                                  : handleAddSimple(item)
                              }
                              className="px-3 py-1 border-2 border-accent text-accent font-semibold text-xs rounded-md hover:shadow-md transition-shadow flex items-center justify-center"
                              aria-label={t('menu.add')}
                            >
                              <ShoppingCart className="w-3 h-3" />
                            </button>
                          ) : (
                            <div className="flex items-center bg-accent text-white rounded-md">
                              <button
                                onClick={() => handleRemoveItem(item.id)}
                                className="px-2 py-1 hover:bg-accent-hover rounded-l-md"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 font-bold text-sm">
                                {quantity}
                              </span>
                              <button
                                onClick={() =>
                                  hasVariations
                                    ? handleItemClick(item)
                                    : handleAddSimple(item)
                                }
                                className="px-2 py-1 hover:bg-accent-hover rounded-r-md"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cart Modal */}
      <CartModal
        isOpen={showCart}
        cart={cart}
        onClose={() => setShowCart(false)}
        onUpdateQuantity={updateQuantity}
        onRemove={removeFromCart}
        onCheckout={() => {
          setShowCart(false);
          setShowCheckout(true);
        }}
      />

      {/* Item Customization Modal */}
      <ItemCustomizationModal
        isOpen={showItemModal}
        item={selectedItem}
        onClose={() => setShowItemModal(false)}
        onAdd={addToCart}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={showCheckout}
        cart={cart}
        restaurantId={restaurant.id}
        restaurant={restaurant}
        onClose={() => setShowCheckout(false)}
        onSuccess={() => {
          setCart([]);
          setShowCheckout(false);
        }}
        onOrderPlaced={handleOrderPlaced}
      />


    </div>
  );
};

// Cart Modal Component
interface CartModalProps {
  isOpen: boolean;
  cart: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
  onCheckout: () => void;
}

const CartModal: React.FC<CartModalProps> = ({
  isOpen,
  cart,
  onClose,
  onUpdateQuantity,
  onRemove,
  onCheckout,
}) => {
  const { t, i18n } = useTranslation();
  const total = cart.reduce(
    (sum, item) => sum + item.itemTotal * item.quantity,
    0
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('cart.title')} size="lg">
      <div className="space-y-6">
        {cart.length === 0 ? (
          <div className="text-center py-8">
            <ShoppingCart className="w-16 h-16 text-text-secondary mx-auto mb-4 opacity-50" />
            <p className="text-text-secondary">{t('cart.empty')}</p>
          </div>
        ) : (
          <>
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {cart.map((item, index) => (
                <div
                  key={index}
                  className="flex items-start space-x-4 p-4 bg-bg-subtle rounded-lg"
                >
                  <div className="flex-1">
                    <h4 className="font-semibold text-text">{getTranslatedField(item, 'name', i18n.language)}</h4>
                    {item.selectedSize && (
                      <p className="text-sm text-text-secondary">
                        {t('cart.size')}: {item.selectedSize.name}
                      </p>
                    )}
                    {item.selectedAddons.length > 0 && (
                      <p className="text-sm text-text-secondary">
                        {t('cart.addons')}:{" "}
                        {item.selectedAddons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    <p className="text-accent font-semibold mt-1">
                      {formatCurrency(item.itemTotal)}
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => onUpdateQuantity(index, -1)}
                      className="p-1 rounded-full bg-border hover:bg-text-secondary/20"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => onUpdateQuantity(index, 1)}
                      className="p-1 rounded-full bg-border hover:bg-text-secondary/20"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => onRemove(index)}
                    className="p-1 text-error hover:bg-error/10 rounded"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-4">
              <div className="flex justify-between text-xl font-bold text-text mb-4">
                <span>{t('cart.total')}</span>
                <span>{formatCurrency(total)}</span>
              </div>
              <Button onClick={onCheckout} fullWidth size="lg">
                {t('cart.proceedToCheckout')}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

// Minimal error boundary to capture render errors inside modals
class ModalErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error?: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, info: any) {
    // eslint-disable-next-line no-console
    console.error('[ModalErrorBoundary] error', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4">
          <p className="text-error">An unexpected error occurred while showing this item.</p>
        </div>
      );
    }
    return this.props.children as React.ReactElement;
  }
}

// Item Customization Modal Component
interface ItemCustomizationModalProps {
  isOpen: boolean;
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (item: MenuItem, selectedSize?: any, selectedAddons?: any[]) => void;
}

const ItemCustomizationModal: React.FC<ItemCustomizationModalProps> = ({
  isOpen,
  item,
  onClose,
  onAdd,
}) => {
  // Debug log to help track rendering issues
  // eslint-disable-next-line no-console
  console.debug('[ItemCustomizationModal] render', { item });
  const { t, i18n } = useTranslation();
  const [selectedSize, setSelectedSize] = useState<any>(null);
  const [selectedAddons, setSelectedAddons] = useState<any[]>([]);

  useEffect(() => {
    // Reset selections whenever a new item is opened.
    if (item?.sizes && item.sizes.length > 0) {
      setSelectedSize(item.sizes[0]);
    } else {
      setSelectedSize(null);
    }
    setSelectedAddons([]);
  }, [item]);

  if (!item) return null;

  const toggleAddon = (addon: any) => {
    if (selectedAddons.find((a) => a.name === addon.name)) {
      setSelectedAddons(selectedAddons.filter((a) => a.name !== addon.name));
    } else {
      setSelectedAddons([...selectedAddons, addon]);
    }
  };

  const calculateTotal = () => {
    const effectiveBase = item.on_sale && item.sale_price ? item.sale_price : item.base_price;
    const basePrice = selectedSize ? (selectedSize.sale_price ?? selectedSize.price) : effectiveBase;
    const addonsTotal = selectedAddons.reduce(
      (sum, addon) => sum + addon.price,
      0
    );
    return basePrice + addonsTotal;
  };

  return (
    <ModalErrorBoundary>
      <Modal isOpen={isOpen} onClose={onClose} title={getTranslatedField(item, 'name', i18n.language)} size="md">
        <div className="space-y-6">
          {item.image_url && (
            <img
              src={item.image_url}
              alt={getTranslatedField(item, 'name', i18n.language)}
              className="w-full h-48 object-cover rounded-lg"
            />
          )}

          {item.description && (
            <p className="text-text-secondary">{getTranslatedField(item, 'description', i18n.language)}</p>
          )}

          {/* Price for items without sizes: show original, sale and percent */}
          {(!item.sizes || item.sizes.length === 0) && (
            <div className="mb-3">
              {item.on_sale && item.sale_price ? (
                <div className="flex items-baseline gap-2">
                  <span className="line-through text-text-secondary">{formatCurrency(item.base_price)}</span>
                  <span className="text-accent font-bold">{formatCurrency(item.sale_price)}</span>
                  {(() => {
                    const pct = computeDiscountPercent(item);
                    return pct ? <span className="text-text-secondary text-xs ml-2">({pct} OFF)</span> : null;
                  })()}
                </div>
              ) : (
                <div className="text-lg font-bold">{formatCurrency(item.base_price)}</div>
              )}
            </div>
          )}

          {/* Sizes */}
          {item.sizes && item.sizes.length > 0 && (
            <div>
              <h4 className="font-semibold text-text mb-3">{t('customization.selectSize')}</h4>
              <div className="space-y-2">
                {item.sizes.map((size) => (
                  <button
                    key={size.name}
                    onClick={() => setSelectedSize(size)}
                    className={`w-full flex items-center justify-between p-3 rounded-lg border-2 transition-colors ${selectedSize?.name === size.name
                      ? "border-accent bg-accent/5"
                      : "border-border hover:border-accent/50"
                      }`}
                  >
                    <span className="font-medium text-text">{size.name}</span>
                    <span className="text-accent font-semibold">
                      {(() => {
                        const priceNum = typeof size.price === 'string' ? parseFloat(size.price) : size.price;
                        const saleNum = typeof size.sale_price === 'string' ? parseFloat(size.sale_price) : size.sale_price;
                        if (saleNum !== undefined && saleNum !== null && !isNaN(saleNum) && saleNum < priceNum) {
                          const pct = priceNum && saleNum ? Math.round((1 - saleNum / priceNum) * 1000) / 10 : null;
                          return (
                            <>
                              <span className="line-through text-text-secondary mr-2">{formatCurrency(priceNum)}</span>
                              <span className="text-accent font-bold"><span className="mr-1 text-xs font-semibold">Sale</span>{formatCurrency(saleNum)}</span>
                              {pct ? <span className="text-text-secondary text-xs ml-2 hidden sm:inline">({pct}% OFF)</span> : null}
                            </>
                          );
                        }
                        return formatCurrency(priceNum);
                      })()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Addons */}
          {item.addons && item.addons.length > 0 && (
            <div>
              <h4 className="font-semibold text-text mb-3">{t('customization.addonsOptional')}</h4>
              <div className="space-y-2">
                {item.addons.map((addon) => (
                  <button
                    key={addon.name}
                    onClick={() => toggleAddon(addon)}
                    className={`w-full flex items-center justify-between p-3 rounded-lg border-2 transition-colors ${selectedAddons.find((a) => a.name === addon.name)
                      ? "border-accent bg-accent/5"
                      : "border-border hover:border-accent/50"
                      }`}
                  >
                    <span className="font-medium text-text">{addon.name}</span>
                    <span className="text-accent font-semibold">
                      +{formatCurrency(addon.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-border pt-4">
            <div className="flex justify-between text-xl font-bold text-text mb-4">
              <span>{t('customization.total')}</span>
              <span>{formatCurrency(calculateTotal())}</span>
            </div>
            <Button
              onClick={() => onAdd(item, selectedSize, selectedAddons)}
              fullWidth
              size="lg"
              aria-label={t('customization.addToCart')}
            >
              {t('customization.addToCart')}
              <ShoppingCart className="w-5 h-5 ml-2" />
            </Button>
          </div>
        </div>
      </Modal>
    </ModalErrorBoundary>
  );
};

// Checkout Modal Component
interface CheckoutModalProps {
  isOpen: boolean;
  cart: CartItem[];
  restaurantId: string;
  restaurant: any;
  onClose: () => void;
  onSuccess: (orderNum?: string) => void;
  onOrderPlaced?: (orderObj: any) => void;
}

const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  cart,
  restaurantId,
  restaurant,
  onClose,
  onSuccess,
  onOrderPlaced,
}) => {
  const { t, i18n } = useTranslation();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderType, setOrderType] = useState<"table" | "takeaway" | "pickup" | "delivery">("table");
  const [tableNumber, setTableNumber] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [selectedTierIndex, setSelectedTierIndex] = useState<number>(0);
  const [estimatedPickupTime, setEstimatedPickupTime] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [step, setStep] = useState<"details" | "payment" | "card" | "payinfo">("details");
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [clientSecret, setClientSecret] = useState<string>("");
  const [orderNumber, setOrderNumber] = useState<string>("");
  const [tipPercent, setTipPercent] = useState<number | null>(null);
  const [customTip, setCustomTip] = useState<string>("");
  const [couponCode, setCouponCode] = useState<string>("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [couponData, setCouponData] = useState<any | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  useEffect(() => {
    // When opening checkout modal for a new order, clear coupon/tip state
    if (isOpen) {
      setCouponCode("");
      setCouponApplied(false);
      setCouponData(null);
      setDiscountAmount(0);
      setTipPercent(null);
      setCustomTip("");
    }
  }, [isOpen]);

  // previous auto-apply logic removed to avoid auto-applying coupons

  const deliveryEnabled = restaurant?.delivery_enabled ?? false;
  const deliveryTiers: { label: string; max_km: number; fee: number }[] = restaurant?.delivery_tiers ?? [];
  const freeDeliveryAbove = Number(restaurant?.free_delivery_above ?? 0);
  const minDeliveryOrder = Number(restaurant?.min_delivery_order ?? 0);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.itemTotal * item.quantity,
    0
  );
  const selectedTier = deliveryTiers[selectedTierIndex];
  const tierFee = selectedTier?.fee ?? 0;
  const deliveryFee = orderType === "delivery"
    ? (freeDeliveryAbove > 0 && subtotal >= freeDeliveryAbove ? 0 : tierFee)
    : 0;
  const tax = subtotal * 0.13; // 13% tax in Ontario

  // Compute tip amount from selected tipPercent or customTip
  const parsedCustomTip = Number(customTip) || 0;
  const tipAmount = tipPercent ? Math.round((subtotal * (tipPercent / 100)) * 100) / 100 : parsedCustomTip;
  const total = Math.round(((subtotal + tax + deliveryFee + tipAmount - discountAmount) * 100)) / 100;

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!customerName.trim()) {
      setError(t('validation.enterName'));
      return;
    }

    // Phone is required for delivery and pickup orders; optional for dine-in/takeaway
    if ((orderType === "delivery" || orderType === "pickup") && !isValidPhone(customerPhone)) {
      setError(t('validation.validPhone'));
      return;
    }

    if (orderType === "table" && !tableNumber.trim()) {
      setError(t('validation.enterTable'));
      return;
    }

    if (orderType === "delivery" && !deliveryAddress.trim()) {
      setError(t('validation.enterAddress'));
      return;
    }

    if (orderType === "delivery" && minDeliveryOrder > 0 && subtotal < minDeliveryOrder) {
      setError(t('validation.minDelivery', { amount: formatCurrency(minDeliveryOrder) }));
      return;
    }

    setStep("payment");
  };

  const handleSubmit = async () => {
    setError("");

    if (!paymentMethod) {
      setError(t('checkout.selectPayment'));
      return;
    }

    // For card payment, go to Stripe card form step
    if (paymentMethod === "card") {
      setLoading(true);
      try {
        const { clientSecret: secret } = await createPaymentIntent({
          amount: total,
          currency: "cad",
          restaurant_id: restaurantId,
          customer_name: customerName,
          customer_phone: customerPhone,
          subtotal,
          tax,
          delivery_fee: deliveryFee,
          tip_amount: tipAmount,
          coupon_code: couponApplied && couponData ? couponData.code : undefined,
        });
        setClientSecret(secret);
        setStep("card");
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : t('validation.orderFailed');
        setError(message);
      } finally {
        setLoading(false);
      }
      return;
    }

    // For e-transfer/wechatpay, create order first to get order number, then show payment info
    if (paymentMethod === "etransfer" || paymentMethod === "wechatpay") {
      setLoading(true);
      const orderNum = await submitOrder("pending", "", true);
      setLoading(false);
      if (orderNum) {
        setOrderNumber(orderNum);
        setStep("payinfo");
      }
      return;
    }

    // For cash, create order and show order number for user to check with restaurant
    if (paymentMethod === "cash") {
      setLoading(true);
      const orderNum = await submitOrder("pending", "", true);
      setLoading(false);
      if (orderNum) {
        setOrderNumber(orderNum);
        setStep("payinfo");
      }
      return;
    }

    // For other methods, create order directly, then refresh page
    await submitOrder("pending", "");
  };

  const submitOrder = async (paymentStatus: string, transactionId: string, returnOrderNumber?: boolean): Promise<string | void> => {
    setLoading(true);

    const orderTypeMap: Record<string, string> = {
      table: "qr",
      takeaway: "counter",
      pickup: "pickup",
      delivery: "delivery",
    };

    const orderData = {
      restaurant_id: restaurantId,
      order_type: orderTypeMap[orderType] as "qr" | "counter" | "pickup" | "delivery",
      table_number: orderType === "table" ? tableNumber : undefined,
      delivery_address: orderType === "delivery" ? deliveryAddress : undefined,
      delivery_fee: deliveryFee,
      estimated_pickup_time: orderType === "pickup" && estimatedPickupTime ? estimatedPickupTime : undefined,
      customer_name: customerName,
      customer_phone: customerPhone,
      items: cart.map((item) => ({
        menu_item_id: item.id,
        name: item.name,
        quantity: item.quantity,
        base_price: item.base_price,
        selected_size: item.selectedSize,
        selected_addons: item.selectedAddons,
        item_total: item.itemTotal,
        special_instructions: undefined,
      })),
      subtotal,
      tax,
      total,
      tip_amount: tipAmount,
      discount_amount: discountAmount,
      coupon_code: couponApplied && couponData ? couponData.code : undefined,
      customer_notes: notes,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_transaction_id: transactionId || undefined,
    };

    const { data: orderResult, error: orderError } = await createOrder(orderData);
    setLoading(false);

    if (!orderError) {
      if (returnOrderNumber) {
        if (orderResult?.order_number) {
          localStorage.setItem('lastOrder', JSON.stringify(orderResult));
          if (onOrderPlaced) onOrderPlaced(orderResult);
        }
        return orderResult?.order_number || "";
      }
      if (orderResult?.order_number) {
        setOrderNumber(orderResult.order_number);
        localStorage.setItem('lastOrder', JSON.stringify(orderResult));
        if (onOrderPlaced) onOrderPlaced(orderResult);
      }
      setSuccess(true);
      // Do NOT auto-close modal or reset form here. Let user click Close/Done or View My Order.
    } else {
      setError(orderError?.message || t('validation.orderFailed'));
    }
  };

  const handleCardPaymentSuccess = async (paymentIntentId: string) => {
    const orderNum = await submitOrder("paid", paymentIntentId, true);
    if (orderNum) {
      onSuccess(orderNum as string);
    } else {
      onSuccess();
    }
  };

  const resetForm = () => {
    setCustomerName("");
    setCustomerPhone("");
    setTableNumber("");
    setDeliveryAddress("");
    setSelectedTierIndex(0);
    setEstimatedPickupTime("");
    setNotes("");
    setOrderType("table");
    setSuccess(false);
    setStep("details");
    setPaymentMethod("");
    setClientSecret("");
    setOrderNumber("");
    setCouponCode("");
    setCouponApplied(false);
    setCouponData(null);
    setDiscountAmount(0);
    setTipPercent(null);
    setCustomTip("");
  };

  if (success) {
    return (
      <Modal isOpen={isOpen} onClose={() => { resetForm(); onClose(); }} title={t('orderSuccess.title')} size="md">
        <div className="text-center py-8">
          <CheckCircle className="w-16 h-16 text-success mx-auto mb-4" />
          <h3 className="text-2xl font-bold text-text mb-2">
            {t('orderSuccess.heading')}
          </h3>
          <p className="text-text-secondary mb-6">
            {t('orderSuccess.message')}
          </p>
          {orderNumber && (
            <div className="bg-accent/10 border border-accent/30 rounded-lg p-4 text-center mb-4">
              <p className="text-sm text-text-secondary mb-1">{t('checkout.orderNumberLabel')}</p>
              <p className="text-2xl font-bold text-accent tracking-wider">{orderNumber}</p>
              <p className="text-xs text-text-secondary mt-1">{t('checkout.orderNumberHint')}</p>
            </div>
          )}
          <Button
            className="mb-3"
            onClick={() => {
              if (orderNumber) {
                setOrderNumber("");
                resetForm();
                onClose();
                onSuccess(orderNumber);
                globalThis.location.href = `/customer/order/${orderNumber}`;
              }
            }}
            fullWidth
            variant="secondary"
          >
            {t('orderSuccess.viewOrder', 'View My Order')}
          </Button>
          <Button onClick={() => { resetForm(); onClose(); }} fullWidth>
            {t('orderSuccess.close')}
          </Button>
        </div>
      </Modal>
    );
  }

  const modalTitle = step === "details"
    ? t('checkout.title')
    : step === "payment"
      ? t('checkout.paymentMethod')
      : step === "payinfo"
        ? t('checkout.paymentInstructions')
        : t('checkout.cardPayment');

  return (
    <Modal isOpen={isOpen} onClose={() => { setStep("details"); setClientSecret(""); onClose(); }} title={modalTitle} size="lg">
      {step === "details" ? (
        <form onSubmit={handleProceedToPayment} className="space-y-6">
          {error && <Alert type="error" message={error} />}

          {/* Order Type */}
          <div>
            <label className="label mb-3">{t('checkout.orderType')}</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setOrderType("table")}
                className={`p-4 rounded-lg border-2 font-semibold transition-colors ${orderType === "table"
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border hover:border-accent/50"
                  }`}
              >
                🍽️ {t('checkout.dineIn').replace('🍽️ ', '')}
              </button>
              <button
                type="button"
                onClick={() => setOrderType("takeaway")}
                className={`p-4 rounded-lg border-2 font-semibold transition-colors ${orderType === "takeaway"
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border hover:border-accent/50"
                  }`}
              >
                🥡 {t('checkout.takeaway').replace('🥡 ', '')}
              </button>
              <button
                type="button"
                onClick={() => setOrderType("pickup")}
                className={`p-4 rounded-lg border-2 font-semibold transition-colors ${orderType === "pickup"
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border hover:border-accent/50"
                  }`}
              >
                🏪 {t('checkout.pickup').replace('🏪 ', '')}
              </button>
              {deliveryEnabled && (
                <button
                  type="button"
                  onClick={() => setOrderType("delivery")}
                  className={`p-4 rounded-lg border-2 font-semibold transition-colors ${orderType === "delivery"
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border hover:border-accent/50"
                    }`}
                >
                  🚗 {t('checkout.delivery').replace('🚗 ', '')}
                </button>
              )}
            </div>
          </div>

          {/* Table Number (only for dine-in) */}
          {orderType === "table" && (
            <Input
              label={t('checkout.tableNumber')}
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder={t('checkout.tableNumberPlaceholder')}
              required
            />
          )}

          {/* Estimated Pickup Time (only for pickup) */}
          {orderType === "pickup" && (
            <div>
              <label className="label mb-2">{t('checkout.pickupTime')}</label>
              <input
                type="time"
                value={estimatedPickupTime}
                onChange={(e) => setEstimatedPickupTime(e.target.value)}
                className="input-field"
              />
              <p className="text-sm text-text-secondary mt-1">{t('checkout.pickupTimeHint')}</p>
            </div>
          )}

          {/* Delivery Address & Zone (only for delivery) */}
          {orderType === "delivery" && (
            <div className="space-y-3">
              {/* Distance Zone Selector */}
              {deliveryTiers.length > 0 && (
                <div>
                  <label className="label mb-2">{t('checkout.howFar')}</label>
                  <div className="space-y-2">
                    {deliveryTiers.map((tier, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setSelectedTierIndex(index)}
                        className={`w-full flex items-center justify-between p-3 rounded-lg border-2 transition-colors ${selectedTierIndex === index
                          ? "border-accent bg-accent/10"
                          : "border-border hover:border-accent/50"
                          }`}
                      >
                        <span className={`font-medium ${selectedTierIndex === index ? "text-accent" : "text-text"}`}>
                          {tier.label}
                        </span>
                        <span className={`font-semibold ${selectedTierIndex === index ? "text-accent" : "text-text-secondary"}`}>
                          {freeDeliveryAbove > 0 && subtotal >= freeDeliveryAbove
                            ? t('checkout.free')
                            : formatCurrency(tier.fee)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Input
                label={t('checkout.deliveryAddress')}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder={t('checkout.deliveryAddressPlaceholder')}
                required
              />

              <div className="text-sm space-y-1">
                {freeDeliveryAbove > 0 && deliveryFee > 0 && (
                  <p className="text-text-secondary">
                    {t('checkout.freeDeliveryAbove', { amount: formatCurrency(freeDeliveryAbove) })}
                    {' '}{t('checkout.needMore', { amount: formatCurrency(freeDeliveryAbove - subtotal) })}
                  </p>
                )}
                {freeDeliveryAbove > 0 && deliveryFee === 0 && orderType === "delivery" && (
                  <p className="text-success font-medium">{t('checkout.freeDelivery')}</p>
                )}
                {minDeliveryOrder > 0 && subtotal < minDeliveryOrder && (
                  <p className="text-error">
                    {t('checkout.minDeliveryOrder', { amount: formatCurrency(minDeliveryOrder) })}
                    {' '}{t('checkout.needMore', { amount: formatCurrency(minDeliveryOrder - subtotal) })}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Customer Details */}
          <Input
            label={t('checkout.yourName')}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={t('checkout.yourNamePlaceholder')}
            required
          />

          <Input
            label={t('checkout.phoneNumber')}
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder={t('checkout.phonePlaceholder')}
            required={orderType === "delivery" || orderType === "pickup"}
            helperText={t('checkout.phoneHelper')}
          />

          {/* Special Instructions */}
          <div>
            <label className="label mb-2">{t('checkout.specialInstructions')}</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('checkout.specialInstructionsPlaceholder')}
              rows={3}
              className="input-field"
            />
          </div>

          {/* Order Summary */}
          {/* Tip selector */}
          <div className="bg-bg-subtle rounded-lg p-4 space-y-3">
            <h4 className="font-semibold text-text mb-2">{t('checkout.tip', 'Tip')}</h4>
            <div className="flex items-center gap-2 flex-wrap">
              {[0, 10, 15, 20].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => { setTipPercent(p === 0 ? null : p); setCustomTip(''); }}
                  className={`px-3 py-1 rounded-lg border-2 ${tipPercent === p || (p === 0 && tipPercent === null) ? 'border-accent bg-accent/10' : 'border-border'}`}
                >
                  {p === 0 ? t('checkout.noTip', 'No tip') : `${p}%`}
                </button>
              ))}
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={customTip}
                  onChange={(e) => { setCustomTip(e.target.value); setTipPercent(null); }}
                  placeholder={t('checkout.customTipPlaceholder', 'Custom amount')}
                  className="input-field w-32"
                />
                <span className="text-sm text-text-secondary">{t('checkout.currency', 'CAD')}</span>
              </div>
            </div>
          </div>

          {/* Coupon input */}
          <div className="bg-bg-subtle rounded-lg p-4 space-y-2">
            <h4 className="font-semibold text-text mb-2">{t('checkout.coupon', 'Coupon')}</h4>
            <div className="flex gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder={t('checkout.couponPlaceholder', 'Enter code')}
                className="input-field flex-1"
              />
              <Button
                type="button"
                onClick={async () => {
                  if (!couponCode.trim()) return;
                  const res = await validateCoupon(restaurantId, couponCode.trim(), subtotal);
                  if (res && res.valid && res.coupon) {
                    setCouponApplied(true);
                    setCouponData(res.coupon);
                    // calculate discount immediately: percent or amount
                    if (res.coupon.type === 'percent') {
                      const discount = Math.round((subtotal * (res.coupon.value / 100)) * 100) / 100;
                      setDiscountAmount(discount);
                    } else {
                      const discount = Number(res.coupon.value) || 0;
                      setDiscountAmount(discount);
                    }
                  } else {
                    setCouponApplied(false);
                    setCouponData(null);
                    setDiscountAmount(0);
                    setError(t('checkout.invalidCoupon', 'Invalid or expired coupon'));
                    setTimeout(() => setError(''), 3000);
                  }
                }}
              >
                {t('Apply')}
              </Button>
            </div>
            {couponApplied && couponData && (
              <div className="text-sm text-success">{t('Coupon Applied', { code: couponData.code })}</div>
            )}
          </div>

          <div className="bg-bg-subtle rounded-lg p-4 space-y-2">
            <h4 className="font-semibold text-text mb-3">{t('checkout.orderSummary')}</h4>
            {cart.map((item, index) => (
              <div key={index} className="flex justify-between text-sm">
                <span className="text-text-secondary">
                  {item.quantity}x {getTranslatedField(item, 'name', i18n.language)}
                  {item.selectedSize && ` (${item.selectedSize.name})`}
                </span>
                <span className="text-text">
                  {formatCurrency(item.itemTotal * item.quantity)}
                </span>
              </div>
            ))}
            <div className="border-t border-border pt-2 mt-2 space-y-1">
              <div className="flex justify-between text-text-secondary">
                <span>{t('checkout.subtotal')}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>{t('checkout.tax')}</span>
                <span>{formatCurrency(tax)}</span>
              </div>
              {deliveryFee > 0 && (
                <div className="flex justify-between text-text-secondary">
                  <span>{t('checkout.deliveryFee')}</span>
                  <span>{formatCurrency(deliveryFee)}</span>
                </div>
              )}
              {tipAmount > 0 && (
                <div className="flex justify-between text-text-secondary">
                  <span>{t('checkout.tip')}</span>
                  <span>{formatCurrency(tipAmount)}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-text-secondary">
                  <span>{t('Discount')}</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xl font-bold text-text pt-2 border-t border-border">
                <span>{t('checkout.total')}</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={onClose} fullWidth>
              {t('checkout.cancel')}
            </Button>
            <Button type="submit" fullWidth>
              {t('checkout.placeOrder')}
            </Button>
          </div>
        </form>
      ) : step === "payment" ? (
        <div className="space-y-6">
          {error && <Alert type="error" message={error} />}

          {/* Payment Methods */}
          <div className="space-y-3">
            {[
              { id: "cash", icon: Banknote, label: t('checkout.cash'), desc: t('checkout.cashDesc') },
              { id: "card", icon: CreditCard, label: t('checkout.card'), desc: t('checkout.cardDesc') },
              { id: "etransfer", icon: Wallet, label: t('checkout.etransfer'), desc: t('checkout.etransferDesc') },
              { id: "wechatpay", icon: Wallet, label: t('checkout.wechatpay'), desc: t('checkout.wechatpayDesc') },
            ].filter((method) => {
              const enabled = restaurant?.payment_info?.enabled_methods;
              const allowCash = orderType === "table" || orderType === "takeaway";
              if (!allowCash && method.id === "cash") return false;
              if (!enabled || enabled.length === 0) return method.id === "cash" || method.id === "card";
              return enabled.includes(method.id);
            }).map((method) => (
              <button
                key={method.id}
                type="button"
                onClick={() => setPaymentMethod(method.id)}
                className={`w-full flex items-center gap-4 p-4 rounded-lg border-2 transition-colors text-left ${paymentMethod === method.id
                  ? "border-accent bg-accent/10"
                  : "border-border hover:border-accent/50"
                  }`}
              >
                <method.icon className={`w-6 h-6 flex-shrink-0 ${paymentMethod === method.id ? "text-accent" : "text-text-secondary"}`} />
                <div>
                  <p className={`font-semibold ${paymentMethod === method.id ? "text-accent" : "text-text"}`}>
                    {method.label}
                  </p>
                  <p className="text-xs text-text-secondary">{method.desc}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Payment Summary */}
          <div className="bg-bg-subtle rounded-lg p-4 space-y-2">
            <h4 className="font-semibold text-text mb-2">{t('checkout.paymentSummary')}</h4>
            <div className="flex justify-between text-text-secondary text-sm">
              <span>{t('checkout.subtotal')}</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-text-secondary text-sm">
              <span>{t('checkout.tax')}</span>
              <span>{formatCurrency(tax)}</span>
            </div>
            {deliveryFee > 0 && (
              <div className="flex justify-between text-text-secondary text-sm">
                <span>{t('checkout.deliveryFee')}</span>
                <span>{formatCurrency(deliveryFee)}</span>
              </div>
            )}
            {tipAmount > 0 && (
              <div className="flex justify-between text-text-secondary text-sm">
                <span>{t('checkout.tip')}</span>
                <span>{formatCurrency(tipAmount)}</span>
              </div>
            )}
            {discountAmount > 0 && (
              <div className="flex justify-between text-text-secondary text-sm">
                <span>{t('Discount')}</span>
                <span>-{formatCurrency(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-xl font-bold text-text pt-2 border-t border-border">
              <span>{t('checkout.total')}</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => { setStep("details"); setError(""); }} fullWidth>
              <ArrowLeft className="w-4 h-4 mr-1" />
              {t('checkout.backToOrder')}
            </Button>
            <Button onClick={handleSubmit} loading={loading} fullWidth>
              {t('checkout.payNow')}
            </Button>
          </div>
        </div>
      ) : step === "payinfo" ? (
        /* E-Transfer / WeChat Pay Info Step */
        <div className="space-y-6">
          {error && <Alert type="error" message={error} />}

          {/* Order Number */}
          {orderNumber && (
            <div className="bg-accent/10 border border-accent/30 rounded-lg p-4 text-center mb-4">
              <p className="text-sm text-text-secondary mb-1">{t('checkout.orderNumberLabel')}</p>
              <p className="text-2xl font-bold text-accent tracking-wider">{orderNumber}</p>
              <p className="text-xs text-text-secondary mt-1">{t('checkout.orderNumberHint')}</p>
            </div>
          )}

          {/* Order Details Summary */}
          <div className="bg-bg-subtle rounded-lg p-4 space-y-2">
            <h4 className="font-semibold text-text mb-3">{t('checkout.orderSummary')}</h4>
            {cart.map((item, index) => (
              <div key={index} className="flex justify-between text-sm">
                <span className="text-text-secondary">
                  {item.quantity}x {getTranslatedField(item, 'name', i18n.language)}
                  {item.selectedSize && ` (${item.selectedSize.name})`}
                </span>
                <span className="text-text">
                  {formatCurrency(item.itemTotal * item.quantity)}
                </span>
              </div>
            ))}
            <div className="border-t border-border pt-2 mt-2 space-y-1">
              <div className="flex justify-between text-text-secondary">
                <span>{t('checkout.subtotal')}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>{t('checkout.tax')}</span>
                <span>{formatCurrency(tax)}</span>
              </div>
              {deliveryFee > 0 && (
                <div className="flex justify-between text-text-secondary">
                  <span>{t('checkout.deliveryFee')}</span>
                  <span>{formatCurrency(deliveryFee)}</span>
                </div>
              )}
              {tipAmount > 0 && (
                <div className="flex justify-between text-text-secondary">
                  <span>{t('checkout.tip')}</span>
                  <span>{formatCurrency(tipAmount)}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-text-secondary text-sm">
                  <span>{t('Discount')}</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xl font-bold text-text pt-2 border-t border-border">
                <span>{t('checkout.total')}</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>
          </div>

          {/* Show cash instructions if cash */}
          {paymentMethod === "cash" && (
            <div className="bg-bg-subtle rounded-lg p-5 space-y-3">
              <h4 className="font-semibold text-text text-lg">{t('checkout.cashInstructions', 'Show this order number to the restaurant to pay in cash.')}</h4>
              <div className="bg-white rounded-lg p-4 border border-border">
                <p className="text-sm text-text-secondary mb-1">{t('checkout.amount')}</p>
                <p className="text-lg font-bold text-text">{formatCurrency(total)}</p>
              </div>
            </div>
          )}

          {paymentMethod === "etransfer" && (
            <div className="bg-bg-subtle rounded-lg p-5 space-y-3">
              <h4 className="font-semibold text-text text-lg">{t('checkout.etransferInstructions')}</h4>
              {restaurant?.payment_info?.etransfer_email ? (
                <>
                  <div className="bg-white rounded-lg p-4 border border-border">
                    <p className="text-sm text-text-secondary mb-1">{t('checkout.sendTo')}</p>
                    <p className="text-lg font-bold text-accent break-all">
                      {restaurant.payment_info.etransfer_email}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-border">
                    <p className="text-sm text-text-secondary mb-1">{t('checkout.amount')}</p>
                    <p className="text-lg font-bold text-text">{formatCurrency(total)}</p>
                  </div>
                  {restaurant.payment_info.etransfer_note && (
                    <div className="bg-accent/5 border border-accent/20 rounded-lg p-3">
                      <p className="text-sm text-text">{restaurant.payment_info.etransfer_note}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-text-secondary text-sm">{t('checkout.etransferNotConfigured')}</p>
              )}
            </div>
          )}

          {paymentMethod === "wechatpay" && (
            <div className="bg-bg-subtle rounded-lg p-5 space-y-3">
              <h4 className="font-semibold text-text text-lg">{t('checkout.wechatInstructions')}</h4>
              {restaurant?.payment_info?.wechat_qr_url ? (
                <>
                  <div className="flex justify-center">
                    <img
                      src={restaurant.payment_info.wechat_qr_url}
                      alt="WeChat Pay QR"
                      className="w-48 h-48 object-contain rounded-lg border border-border bg-white p-2"
                    />
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-border text-center">
                    <p className="text-sm text-text-secondary mb-1">{t('checkout.amount')}</p>
                    <p className="text-lg font-bold text-text">{formatCurrency(total)}</p>
                  </div>
                  {restaurant.payment_info.wechat_note && (
                    <div className="bg-accent/5 border border-accent/20 rounded-lg p-3">
                      <p className="text-sm text-text">{restaurant.payment_info.wechat_note}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-text-secondary text-sm">{t('checkout.wechatNotConfigured')}</p>
              )}
            </div>
          )}

          <Button onClick={() => { onSuccess(); resetForm(); }} fullWidth>
            <CheckCircle className="w-4 h-4 mr-1" />
            {t('checkout.done')}
          </Button>
        </div>
      ) : (
        /* Card Payment Step */
        <div className="space-y-6">
          {clientSecret && stripePromise ? (
            <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: "stripe" } }}>
              <StripeCardForm
                total={total}
                onSuccess={handleCardPaymentSuccess}
                onBack={() => { setStep("payment"); setClientSecret(""); }}
              />
            </Elements>
          ) : (
            <Loading text={t('checkout.preparingPayment')} />
          )}
        </div>
      )}
    </Modal>
  );
};

// Stripe Card Payment Form Component
interface StripeCardFormProps {
  total: number;
  onSuccess: (paymentIntentId: string) => void;
  onBack: () => void;
}

const StripeCardForm: React.FC<StripeCardFormProps> = ({ total, onSuccess, onBack }) => {
  const { t } = useTranslation();
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitted) return;

    setLoading(true);
    setSubmitted(true);
    setError("");

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message || t('checkout.paymentFailed'));
      setLoading(false);
      setSubmitted(false);
      return;
    }

    const { error: confirmError, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
    });

    setLoading(false);

    if (confirmError) {
      // If payment already succeeded (e.g. double-confirm), treat as success
      const alreadySucceeded = (confirmError as any).payment_intent?.status === "succeeded";
      if (alreadySucceeded) {
        onSuccess((confirmError as any).payment_intent.id);
      } else {
        setError(confirmError.message || t('checkout.paymentFailed'));
        setSubmitted(false);
      }
    } else if (paymentIntent && paymentIntent.status === "succeeded") {
      onSuccess(paymentIntent.id);
    } else {
      setError(t('checkout.paymentFailed'));
      setSubmitted(false);
    }
  };

  return (
    <form onSubmit={handlePayment} className="space-y-6">
      {error && <Alert type="error" message={error} />}

      <div className="bg-bg-subtle rounded-lg p-4">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-4 h-4 text-text-secondary" />
          <span className="text-sm text-text-secondary">{t('checkout.securePayment')}</span>
        </div>
        <PaymentElement />
      </div>

      <div className="bg-bg-subtle rounded-lg p-4">
        <div className="flex justify-between text-xl font-bold text-text">
          <span>{t('checkout.total')}</span>
          <span>{formatCurrency(total)}</span>
        </div>
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack} fullWidth>
          <ArrowLeft className="w-4 h-4 mr-1" />
          {t('checkout.backToOrder')}
        </Button>
        <Button type="submit" loading={loading} disabled={!stripe || submitted} fullWidth>
          <Lock className="w-4 h-4 mr-1" />
          {t('checkout.payAmount', { amount: formatCurrency(total) })}
        </Button>
      </div>
    </form>
  );
};

export default CustomerMenu;
