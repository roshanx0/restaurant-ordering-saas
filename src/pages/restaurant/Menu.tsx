import React, { useEffect, useState } from "react";
import { Plus, Edit, Trash2, Eye, EyeOff, Search, Package, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Card,
  Button,
  Input,
  Badge,
  Modal,
  Loading,
  Alert,
  Textarea,
} from "../../components/ui";
import {
  subscribeToMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleMenuItemAvailability,
  getMenuCategories,
  createMenuCategory,
  deleteMenuCategory,
  updateRestaurantSettings,
  getRestaurantPreferences,
} from "../../services/restaurantService";
import type { MenuItem, MenuCategory } from "../../config/supabase";
import { formatCurrency } from "../../utils/helpers";
import { supabase } from "../../config/supabase";

const Menu: React.FC = () => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [actionError, setActionError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const loadCategories = async (restaurantId: string) => {
    const cats = await getMenuCategories(restaurantId);
    setCategories(cats);
  };

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.restaurant_id) return;

    loadCategories(user.restaurant_id);

    const subscription = subscribeToMenuItems(user.restaurant_id, (data) => {
      setMenuItems(data);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const getCategoryName = (item: MenuItem): string | undefined => {
    if (item.category_id) {
      const cat = categories.find((c) => c.id === item.category_id);
      return cat?.name;
    }
    return item.category;
  };

  const categoryFilterOptions = [
    "all",
    ...categories.map((c) => c.name),
  ];

  const filteredItems = menuItems.filter((item) => {
    const term = searchTerm.toLowerCase();
    const itemCategoryName = getCategoryName(item) || "";
    const matchesSearch =
      item.name.toLowerCase().includes(term) ||
      (item.description || "").toLowerCase().includes(term) ||
      itemCategoryName.toLowerCase().includes(term);
    const matchesCategory =
      categoryFilter === "all" || itemCategoryName === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = filteredItems.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleToggleAvailability = async (item: MenuItem) => {
    setActionError("");
    const success = await toggleMenuItemAvailability(item.id, !item.is_available);
    if (!success) {
      setActionError(`Failed to update availability for "${item.name}"`);
    }
  };

  const handleEdit = (item: MenuItem) => {
    setSelectedItem(item);
    setShowEditModal(true);
  };

  const handleDelete = (item: MenuItem) => {
    setSelectedItem(item);
    setShowDeleteModal(true);
  };

  if (loading) {
    return <Loading text="Loading menu..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text mb-2">Menu Management</h2>
          <p className="text-text-secondary">
            Manage your menu items and availability
          </p>
        </div>
        <Button
          icon={<Plus className="w-5 h-5" />}
          onClick={() => setShowAddModal(true)}
        >
          Add Item
        </Button>
      </div>

      {/* Real-time indicator */}
      <div className="flex items-center space-x-2 text-sm text-success">
        <div className="w-2 h-2 bg-success rounded-full animate-pulse" />
        <span>
          Live updates • Availability changes update customers in real-time
        </span>
      </div>

      {/* Error Alert */}
      {actionError && <Alert type="error" message={actionError} />}

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by name, category, or description..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            icon={<Search className="w-5 h-5" />}
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {categoryFilterOptions.map((category) => (
            <button
              key={category}
              onClick={() => {
                setCategoryFilter(category || "all");
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${categoryFilter === category
                ? "bg-accent text-white"
                : "bg-white border border-border text-text-secondary hover:bg-bg-subtle"
                }`}
            >
              {category === "all" ? "All Items" : category}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Items */}
      {filteredItems.length === 0 ? (
        <Card className="text-center py-12">
          <Package className="w-16 h-16 text-text-secondary mx-auto mb-4 opacity-50" />
          <h3 className="text-xl font-semibold text-text mb-2">
            No Menu Items Found
          </h3>
          <p className="text-text-secondary mb-4">
            {searchTerm || categoryFilter !== "all"
              ? "Try adjusting your filters"
              : "Start by adding your first menu item"}
          </p>
          <Button
            icon={<Plus className="w-5 h-5" />}
            onClick={() => setShowAddModal(true)}
          >
            Add First Item
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {paginatedItems.map((item) => (
            <Card
              key={item.id}
              className={`hover:shadow-lg transition-shadow ${!item.is_available ? "opacity-60" : ""
                }`}
            >
              <div className="flex flex-col lg:flex-row gap-4">
                {/* Image */}
                {item.image_url && (
                  <div className="flex-shrink-0 w-full h-48 sm:h-40 lg:w-40 lg:h-32 rounded-lg overflow-hidden">
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Details */}
                <div className="flex-1 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center space-x-2 mb-1">
                        <h3 className="text-lg font-bold text-text">
                          {item.name}
                        </h3>
                        <Badge
                          variant={item.is_available ? "success" : "neutral"}
                        >
                          {item.is_available ? "Available" : "Unavailable"}
                        </Badge>
                      </div>
                      {item.category && (
                        <Badge variant="neutral" className="text-xs">
                          {getCategoryName(item) || item.category}
                        </Badge>
                      )}
                      {!item.category && item.category_id && (
                        <Badge variant="neutral" className="text-xs">
                          {getCategoryName(item)}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-text-secondary text-sm">
                      {item.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div>
                      <span className="text-text-secondary">Base Price: </span>
                      <span className="text-accent font-semibold text-lg">
                        {item.on_sale && item.sale_price ? (
                          <>
                            <span className="line-through text-text-secondary mr-2">{formatCurrency(item.base_price)}</span>
                            <span className="text-accent font-bold">{formatCurrency(item.sale_price)}</span>
                          </>
                        ) : (
                          formatCurrency(item.base_price)
                        )}
                      </span>
                    </div>

                    {item.sizes && item.sizes.length > 0 && (
                      <div>
                        <span className="text-text-secondary">Sizes: </span>
                        <span className="text-text">
                          {item.sizes.map((s) => s.name).join(", ")}
                        </span>
                      </div>
                    )}

                    {item.addons && item.addons.length > 0 && (
                      <div>
                        <span className="text-text-secondary">Add-ons: </span>
                        <span className="text-text">
                          {item.addons.length} available
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex lg:flex-col gap-2 lg:min-w-[140px]">
                  <Button
                    size="sm"
                    variant={item.is_available ? "outline" : "secondary"}
                    icon={
                      item.is_available ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )
                    }
                    onClick={() => handleToggleAvailability(item)}
                    fullWidth
                  >
                    {item.is_available ? "Mark Unavailable" : "Mark Available"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Edit className="w-4 h-4" />}
                    onClick={() => handleEdit(item)}
                    fullWidth
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Trash2 className="w-4 h-4" />}
                    onClick={() => handleDelete(item)}
                    fullWidth
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {filteredItems.length > ITEMS_PER_PAGE && (
        <div className="flex items-center justify-center gap-4 bg-white rounded-lg border border-border px-4 py-3">
          <p className="text-sm text-text-secondary">
            {(safePage - 1) * ITEMS_PER_PAGE + 1}–{Math.min(safePage * ITEMS_PER_PAGE, filteredItems.length)} of {filteredItems.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="p-2 rounded-lg border border-border hover:bg-bg-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .reduce<(number | string)[]>((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push(`dots-${p}`);
                acc.push(p);
                return acc;
              }, [])
              .map((p) =>
                typeof p === "string" ? (
                  <span key={p} className="px-1 text-text-secondary">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`w-9 h-9 rounded-lg text-sm font-medium transition-colors ${safePage === p
                      ? "bg-accent text-white"
                      : "border border-border hover:bg-bg-subtle text-text-secondary"
                      }`}
                  >
                    {p}
                  </button>
                )
              )}
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="p-2 rounded-lg border border-border hover:bg-bg-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add/Edit Modals */}
      <MenuItemModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        mode="add"
        categories={categories}
        onCategoriesChange={loadCategories}
      />

      <MenuItemModal
        isOpen={showEditModal}
        item={selectedItem}
        onClose={() => {
          setShowEditModal(false);
          setSelectedItem(null);
        }}
        mode="edit"
        categories={categories}
        onCategoriesChange={loadCategories}
      />

      {/* Delete Modal */}
      <DeleteModal
        isOpen={showDeleteModal}
        item={selectedItem}
        onClose={() => {
          setShowDeleteModal(false);
          setSelectedItem(null);
        }}
      />
    </div>
  );
};

// Menu Item Modal (Add/Edit)
interface MenuItemModalProps {
  isOpen: boolean;
  item?: MenuItem | null;
  onClose: () => void;
  mode: "add" | "edit";
  categories: MenuCategory[];
  onCategoriesChange: (restaurantId: string) => Promise<void>;
}

const MenuItemModal: React.FC<MenuItemModalProps> = ({
  isOpen,
  item,
  onClose,
  mode,
  categories,
  onCategoriesChange,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryNameZh, setNewCategoryNameZh] = useState("");
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category_id: "",
    base_price: "",
    image_url: "",
    is_available: true,
    on_sale: false,
    sale_price: "",
    sizes: [] as { name: string; price: string; sale_price?: string }[],
    addons: [] as { name: string; price: number }[],
    translations: {} as Record<string, { name?: string; description?: string }>,
    discount_percent: "", // Added discount_percent to formData
    discount_amount: "", // Initialize discount_amount
    discount_mode: "", // 'percent' | 'amount' - selection for discount type
  });

  const [newSize, setNewSize] = useState({ name: "", price: "", sale_price: "" });
  const [newAddon, setNewAddon] = useState({ name: "", price: "" });

  useEffect(() => {
    if (mode === "edit" && item) {
      // Try to infer applied discount type (percent vs amount) from saved sale prices
      const inferred = { discount_mode: "", discount_percent: "", discount_amount: "" };
      try {
        if (item.on_sale && item.sale_price !== undefined && item.sale_price !== null) {
          const base = Number(item.base_price || 0);
          const itemSale = Number(item.sale_price);
          const basePercent = base > 0 ? Math.round((1 - itemSale / base) * 1000) / 10 : 0; // one decimal
          const baseAmount = Math.round((base - itemSale) * 100) / 100;

          const sizesArr = (item.sizes || []).filter((s: any) => s && s.price !== undefined && s.sale_price !== undefined);
          const approxEqual = (a: number, b: number, eps = 0.5) => Math.abs(a - b) <= eps;

          if (sizesArr.length > 0) {
            const percents = sizesArr.map((s: any) => {
              const sp = Number(s.sale_price);
              const p = Number(s.price) > 0 ? Math.round((1 - sp / Number(s.price)) * 1000) / 10 : basePercent;
              return p;
            });
            const amounts = sizesArr.map((s: any) => Math.round((Number(s.price) - Number(s.sale_price)) * 100) / 100);

            const percentRange = Math.max(...percents) - Math.min(...percents);
            const amountRange = Math.max(...amounts) - Math.min(...amounts);

            // Prefer the mode that yields more consistent values across sizes
            if (percentRange <= amountRange) {
              inferred.discount_mode = "percent";
              inferred.discount_percent = String(Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10);
            } else {
              inferred.discount_mode = "amount";
              inferred.discount_amount = String(Math.round((amounts.reduce((a, b) => a + b, 0) / amounts.length) * 100) / 100);
            }
          } else {
            // No sizes: prefer amount if the percent is not a near-whole percent
            if (baseAmount > 0) {
              const nearestWhole = Math.round(basePercent);
              if (Math.abs(basePercent - nearestWhole) > 0.5) {
                inferred.discount_mode = "amount";
                inferred.discount_amount = String(baseAmount);
              } else {
                inferred.discount_mode = "percent";
                inferred.discount_percent = String(basePercent);
              }
            }
          }
        }
      } catch (e) {
        // ignore inference errors and leave defaults
      }

      setFormData({
        name: item.name,
        description: item.description || "",
        category_id: item.category_id || "",
        base_price: item.base_price.toString(),
        on_sale: Boolean(item.on_sale ?? false),
        sale_price: item.sale_price ? String(item.sale_price) : "",
        image_url: item.image_url || "",
        is_available: item.is_available,
        discount_percent: inferred.discount_percent,
        discount_amount: inferred.discount_amount,
        discount_mode: inferred.discount_mode,
        sizes: (item.sizes || []).map((s: any) => ({
          name: s.name,
          price: s.price !== undefined && s.price !== null ? String(s.price) : "",
          sale_price: s.sale_price !== undefined && s.sale_price !== null ? String(s.sale_price) : undefined,
        })),
        addons: item.addons || [],
        translations: item.translations || {},
      });
      // Also fetch restaurant-level last_discount_pref and prefer it over inference when present
      (async () => {
        try {
          const user = JSON.parse(localStorage.getItem("user") || "{}");
          if (user.restaurant_id) {
            const pref = await getRestaurantPreferences(user.restaurant_id);
            if (pref && (pref.discount_mode === 'percent' || pref.discount_mode === 'amount')) {
              setFormData((prev) => ({
                ...prev,
                discount_mode: pref.discount_mode || prev.discount_mode,
                discount_percent: pref.discount_percent ?? prev.discount_percent,
                discount_amount: pref.discount_amount ?? prev.discount_amount,
              }));
              // Re-apply the discount to sizes/base so UI matches selected mode/value
              if (pref.discount_mode === 'percent' && pref.discount_percent) {
                applyDiscountToPrices(String(pref.discount_percent), prev?.base_price);
              }
              if (pref.discount_mode === 'amount' && pref.discount_amount) {
                applyAmountToPrices(String(pref.discount_amount), prev?.base_price);
              }
            }
          }
        } catch (e) {
          // ignore
        }
      })();
    } else {
      // For add mode, prefill discount fields from DB-stored restaurant preference
      (async () => {
        try {
          const user = JSON.parse(localStorage.getItem("user") || "{}");
          let lastPref: any = null;
          if (user.restaurant_id) {
            lastPref = await getRestaurantPreferences(user.restaurant_id);
          }
          setFormData({
            name: "",
            description: "",
            category_id: "",
            base_price: "",
            on_sale: false,
            sale_price: "",
            image_url: "",
            is_available: true,
            sizes: [],
            addons: [],
            translations: {},
            discount_percent: lastPref?.discount_percent || "",
            discount_amount: lastPref?.discount_amount || "",
            discount_mode: lastPref?.discount_mode || "",
          });
        } catch (e) {
          setFormData({
            name: "",
            description: "",
            category_id: "",
            base_price: "",
            on_sale: false,
            sale_price: "",
            image_url: "",
            is_available: true,
            sizes: [],
            addons: [],
            translations: {},
            discount_percent: "",
            discount_amount: "",
            discount_mode: "",
          });
        }
      })();
    }
    setShowNewCategory(false);
    setNewCategoryName("");
    setNewCategoryNameZh("");
  }, [mode, item, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!formData.name || !formData.base_price) {
      setError("Name and base price are required");
      return;
    }

    // Validation: if item-level on_sale is enabled, ensure sale prices are less than their regular prices
    const basePriceNum = parseFloat(formData.base_price);
    if (formData.on_sale) {
      if (formData.sale_price) {
        const sp = parseFloat(String(formData.sale_price));
        if (!isNaN(sp) && sp >= basePriceNum) {
          setError("Item sale price must be less than base price when On Sale is enabled");
          return;
        }
      }
      for (const s of formData.sizes) {
        if (s.sale_price !== undefined && s.sale_price !== null && s.sale_price !== "") {
          const sizePrice = s.price !== undefined && s.price !== "" ? parseFloat(String(s.price)) : basePriceNum;
          const sp = parseFloat(String(s.sale_price));
          if (!isNaN(sp) && sp >= sizePrice) {
            setError(`Sale price for size "${s.name}" must be less than its regular price`);
            return;
          }
        }
      }
    }

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.restaurant_id) {
      setError("Restaurant ID not found");
      return;
    }

    setLoading(true);

    const round2 = (n: number) => Math.round(n * 100) / 100;

    const menuItemData = {
      restaurant_id: user.restaurant_id,
      name: formData.name,
      description: formData.description || undefined,
      category_id: formData.category_id || undefined,
      base_price: parseFloat(formData.base_price),
      on_sale: Boolean(formData.on_sale),
      sale_price: formData.sale_price ? parseFloat(String(formData.sale_price)) : undefined,
      image_url: formData.image_url || undefined,
      is_available: formData.is_available,
      sizes: formData.sizes.length > 0 ? formData.sizes.map((s: any) => ({ name: s.name, price: parseFloat(String(s.price)) || 0, sale_price: s.sale_price ? parseFloat(String(s.sale_price)) : undefined })) : undefined,
      addons: formData.addons.length > 0 ? formData.addons : undefined,
      translations: Object.keys(formData.translations).length > 0 ? formData.translations : undefined,
    };

    let success = false;
    if (mode === "add") {
      success = await createMenuItem(menuItemData);
    } else if (item) {
      success = await updateMenuItem(item.id, menuItemData);
    }

    setLoading(false);

    if (success) {
      // Persist owner's last discount preference to DB so it's restored across devices
      try {
        if (formData.discount_mode) {
          const payload = {
            discount_mode: formData.discount_mode,
            discount_percent: formData.discount_percent || "",
            discount_amount: formData.discount_amount || "",
          };
          await updateRestaurantSettings(user.restaurant_id, { last_discount_pref: payload });
        }
      } catch (e) {
        // ignore preference save error
      }
      onClose();
    } else {
      setError(`Failed to ${mode} menu item`);
    }
  };

  const addSize = () => {
    if (newSize.name && newSize.price) {
      setFormData({
        ...formData,
        sizes: [
          ...formData.sizes,
          { name: newSize.name, price: newSize.price, sale_price: newSize.sale_price ? newSize.sale_price : undefined },
        ],
      });
      setNewSize({ name: "", price: "", sale_price: "" });
    }
  };

  const applyDiscountToPrices = (percentStr: string, baseOverride?: string) => {
    const p = parseFloat(percentStr);
    if (isNaN(p) || p <= 0 || p >= 100) return;
    const base = parseFloat((baseOverride !== undefined ? baseOverride : formData.base_price) || "0");
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const itemSale = round2(base * (1 - p / 100));
    const updatedSizes = formData.sizes.map((s) => {
      const sizePrice = s.price !== undefined && s.price !== "" ? parseFloat(String(s.price)) : base;
      const sp = round2(sizePrice * (1 - p / 100));
      return { ...s, sale_price: String(sp) };
    });
    setFormData({ ...formData, sale_price: String(itemSale), sizes: updatedSizes, discount_percent: percentStr, discount_mode: 'percent' });
  };

  const applyAmountToPrices = (amountStr: string, baseOverride?: string) => {
    const a = parseFloat(amountStr);
    if (isNaN(a) || a <= 0) return;
    const base = parseFloat((baseOverride !== undefined ? baseOverride : formData.base_price) || "0");
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const itemSale = round2(Math.max(0, base - a));
    const updatedSizes = formData.sizes.map((s) => {
      const sizePrice = s.price !== undefined && s.price !== "" ? parseFloat(String(s.price)) : base;
      const sp = round2(Math.max(0, sizePrice - a));
      return { ...s, sale_price: String(sp) };
    });
    setFormData({ ...formData, sale_price: String(itemSale), sizes: updatedSizes, discount_amount: amountStr, discount_mode: 'amount' });
  };

  const removeSize = (index: number) => {
    setFormData({
      ...formData,
      sizes: formData.sizes.filter((_, i) => i !== index),
    });
  };

  const addAddon = () => {
    if (newAddon.name && newAddon.price) {
      setFormData({
        ...formData,
        addons: [
          ...formData.addons,
          { name: newAddon.name, price: parseFloat(newAddon.price) },
        ],
      });
      setNewAddon({ name: "", price: "" });
    }
  };

  const removeAddon = (index: number) => {
    setFormData({
      ...formData,
      addons: formData.addons.filter((_, i) => i !== index),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === "add" ? "Add Menu Item" : "Edit Menu Item"}
      size="lg"
    >
      {/* Manage Categories Modal */}
      <Modal isOpen={showManageCategories} onClose={() => setShowManageCategories(false)} title="Manage Categories" size="md">
        <div className="space-y-3">
          <div className="text-sm text-text-secondary">Remove unused categories. This only deactivates them.</div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between p-2 rounded hover:bg-bg-subtle">
                <div>{cat.name}</div>
                <div className="flex items-center gap-2">
                  <div className="text-xs text-text-secondary mr-2">{cat.translations?.zh?.name || ''}</div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      const confirmDelete = globalThis.confirm(`Deactivate category "${cat.name}"?`);
                      if (!confirmDelete) return;
                      const success = await deleteMenuCategory(cat.id);
                      if (success) {
                        const user = JSON.parse(localStorage.getItem("user") || "{}");
                        await onCategoriesChange(user.restaurant_id);
                      } else {
                        alert("Failed to deactivate category");
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setShowManageCategories(false)} fullWidth variant="outline">Close</Button>
          </div>
        </div>
      </Modal>
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <Alert type="error" message={error} />}

        <Input
          label="Item Name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder="e.g., Margherita Pizza"
          required
        />

        <Textarea
          label="Description (Optional)"
          value={formData.description}
          onChange={(e) =>
            setFormData({ ...formData, description: e.target.value })
          }
          placeholder="Describe your item..."
          rows={2}
        />

        {/* Chinese Translation */}
        <div className="border border-border rounded-lg p-4 space-y-3">
          <label className="label text-sm flex items-center gap-2">
            🇨🇳 Chinese Translation (Optional)
          </label>
          <Input
            label="Item Name in Chinese"
            value={formData.translations.zh?.name || ""}
            onChange={(e) =>
              setFormData({
                ...formData,
                translations: {
                  ...formData.translations,
                  zh: { ...formData.translations.zh, name: e.target.value },
                },
              })
            }
            placeholder="e.g., 玛格丽特披萨"
          />
          <Textarea
            label="Description in Chinese"
            value={formData.translations.zh?.description || ""}
            onChange={(e) =>
              setFormData({
                ...formData,
                translations: {
                  ...formData.translations,
                  zh: { ...formData.translations.zh, description: e.target.value },
                },
              })
            }
            placeholder="中文描述..."
            rows={2}
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            {!showNewCategory ? (
              <div>
                <label className="label" htmlFor="category_id">Category</label>
                <div className="flex items-center gap-2">
                  <select
                    id="category_id"
                    value={formData.category_id}
                    onChange={(e) => {
                      if (e.target.value === "__new__") {
                        setShowNewCategory(true);
                      } else {
                        setFormData({ ...formData, category_id: e.target.value });
                      }
                    }}
                    className="input"
                  >
                    <option value="">No Category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                    <option value="__new__">+ Add New Category</option>
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowManageCategories(true)}
                  >
                    Manage
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <label className="label">New Category</label>
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="e.g., Pizza, Burgers"
                    />
                    <Input
                      value={newCategoryNameZh}
                      onChange={(e) => setNewCategoryNameZh(e.target.value)}
                      placeholder="Chinese name (optional)"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={async () => {
                        if (!newCategoryName.trim()) return;
                        const user = JSON.parse(localStorage.getItem("user") || "{}");
                        const translations = newCategoryNameZh.trim()
                          ? { zh: { name: newCategoryNameZh.trim() } }
                          : undefined;
                        const created = await createMenuCategory(user.restaurant_id, newCategoryName, translations);
                        if (created) {
                          await onCategoriesChange(user.restaurant_id);
                          setFormData({ ...formData, category_id: created.id });
                          setShowNewCategory(false);
                          setNewCategoryName("");
                          setNewCategoryNameZh("");
                        } else {
                          setError("Failed to create category");
                        }
                      }}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setShowNewCategory(false);
                        setNewCategoryName("");
                        setNewCategoryNameZh("");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <Input
            label="Base Price"
            type="number"
            step="0.01"
            value={formData.base_price}
            onChange={(e) => {
              const val = e.target.value;
              setFormData({ ...formData, base_price: val });
              if (formData.discount_mode === 'percent' && formData.discount_percent) {
                applyDiscountToPrices(formData.discount_percent, val);
              }
              if (formData.discount_mode === 'amount' && formData.discount_amount) {
                applyAmountToPrices(formData.discount_amount, val);
              }
            }}
            placeholder="0.00"
            required
          />
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(formData.on_sale)}
                  onChange={(e) => setFormData({ ...formData, on_sale: e.target.checked })}
                />
                <span className="text-sm">On Sale</span>
              </label>
            </div>



            <div>
              <div className="flex items-center gap-2 mb-2">
                <label className="label mr-2">Discount Type</label>
                <select
                  value={formData.discount_mode}
                  onChange={(e) => {
                    const mode = e.target.value as string;
                    setFormData({ ...formData, discount_mode: mode });
                    if (mode === 'percent' && formData.discount_percent) applyDiscountToPrices(formData.discount_percent);
                    if (mode === 'amount' && formData.discount_amount) applyAmountToPrices(formData.discount_amount);
                  }}
                  disabled={!formData.on_sale}
                  className="input w-40"
                >
                  <option value="">None</option>
                  <option value="percent">Percent</option>
                  <option value="amount">Amount</option>
                </select>
              </div>

              {formData.discount_mode === 'percent' && (
                <Input
                  label="Discount (%)"
                  type="number"
                  step="0.1"
                  value={formData.discount_percent}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData({ ...formData, discount_percent: val, discount_mode: 'percent' });
                    applyDiscountToPrices(val);
                  }}
                  placeholder="e.g., 20"
                  disabled={!formData.on_sale}
                />
              )}

              {formData.discount_mode === 'amount' && (
                <Input
                  label="Discount Amount"
                  type="number"
                  step="0.01"
                  value={formData.discount_amount}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData({ ...formData, discount_amount: val, discount_mode: 'amount' });
                    applyAmountToPrices(val);
                  }}
                  placeholder="e.g., 1.50"
                  disabled={!formData.on_sale}
                />
              )}
            </div>
          </div>
        </div>


        {/* Image URL input is hidden for normal users, but kept for advanced/manual use */}
        <div style={{ display: 'none' }} aria-hidden="true">
          <Input
            label="Image URL (Optional)"
            value={formData.image_url}
            onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
            placeholder="https://example.com/image.jpg"
          />
        </div>

        {/* Image Upload */}
        <div>
          <label className="label">Upload Image (Optional)</label>
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setLoading(true);
              setError("");
              const user = JSON.parse(localStorage.getItem("user") || "{}");
              const restaurantId = user.restaurant_id || "unknown";
              const fileExt = file.name.split('.').pop();
              const fileName = `${Date.now()}.${fileExt}`;
              const filePath = `${restaurantId}/${fileName}`;
              const { error: uploadError } = await supabase.storage
                .from("menu-images")
                .upload(filePath, file, { upsert: false });
              if (uploadError) {
                setError("Image upload failed: " + uploadError.message);
                setLoading(false);
                return;
              }
              // Get public URL
              const { data: urlData } = supabase.storage.from("menu-images").getPublicUrl(filePath);
              if (urlData?.publicUrl) {
                setFormData((prev) => ({ ...prev, image_url: urlData.publicUrl }));
              } else {
                setError("Failed to get image URL after upload.");
              }
              setLoading(false);
            }}
          />
          {formData.image_url && (
            <div className="mt-2">
              <img src={formData.image_url} alt="Preview" className="h-24 rounded border" />
            </div>
          )}
        </div>

        {/* Sizes */}
        <div>
          <label className="label mb-2">Sizes (Optional)</label>
          {/* Quick templates */}
          {formData.sizes.length === 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              <span className="text-xs text-text-secondary py-1">Quick add:</span>
              {[
                { label: "S / M / L", names: ["Small", "Medium", "Large"] },
                { label: "S / M / L / XL", names: ["Small", "Medium", "Large", "Family"] },
                { label: "Regular / Large", names: ["Regular", "Large"] },
                { label: "Half / Full", names: ["Half", "Full"] },
              ].map((template) => (
                <button
                  key={template.label}
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      sizes: template.names.map((name) => ({ name, price: "", sale_price: undefined })),
                    })
                  }
                  className="px-3 py-1 text-xs rounded-full border border-accent/30 text-accent hover:bg-accent/5 transition-colors"
                >
                  {template.label}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-2 mb-3">
            {formData.sizes.map((size, index) => (
              <div
                key={index}
                className="flex items-center gap-2 p-3 bg-bg-subtle rounded-lg"
              >
                <span className="text-text flex-1">{size.name}</span>
                <Input
                  label="Price"
                  aria-label={`Price for ${size.name}`}
                  type="number"
                  step="0.01"
                  value={size.price ?? ""}
                  onChange={(e) => {
                    const updated = [...formData.sizes];
                    updated[index] = { ...size, price: e.target.value };
                    setFormData({ ...formData, sizes: updated });
                  }}
                  placeholder="Price"
                  className="w-24"
                />
                <Input
                  label="Sale Price"
                  aria-label={`Sale price for ${size.name}`}
                  type="number"
                  step="0.01"
                  value={typeof size.sale_price !== 'undefined' ? String(size.sale_price) : ""}
                  onChange={(e) => {
                    const updated = [...formData.sizes];
                    const val = e.target.value;
                    updated[index] = { ...size, sale_price: val === "" ? undefined : val };
                    setFormData({ ...formData, sizes: updated });
                  }}
                  placeholder="Sale Price"
                  className="w-24"
                  disabled={!formData.on_sale}
                />
                <button
                  type="button"
                  onClick={() => removeSize(index)}
                  className="text-error hover:bg-error/10 p-1 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Custom size name"
              value={newSize.name}
              onChange={(e) => setNewSize({ ...newSize, name: e.target.value })}
            />
            <Input
              placeholder="Price"
              type="number"
              step="0.01"
              value={newSize.price}
              onChange={(e) =>
                setNewSize({ ...newSize, price: e.target.value })
              }
            />
            <Input
              placeholder="Sale (optional)"
              type="number"
              step="0.01"
              value={newSize.sale_price}
              onChange={(e) => setNewSize({ ...newSize, sale_price: e.target.value })}
              disabled={!formData.on_sale}
            />
            <Button type="button" onClick={addSize} variant="outline">
              Add
            </Button>
          </div>
        </div>

        {/* Add-ons */}
        <div>
          <label className="label mb-3">Add-ons (Optional)</label>
          <div className="space-y-2 mb-3">
            {formData.addons.map((addon, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 bg-bg-subtle rounded-lg"
              >
                <span className="text-text">
                  {addon.name} - +{formatCurrency(addon.price)}
                </span>
                <button
                  type="button"
                  onClick={() => removeAddon(index)}
                  className="text-error hover:bg-error/10 p-1 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add-on name"
              value={newAddon.name}
              onChange={(e) =>
                setNewAddon({ ...newAddon, name: e.target.value })
              }
            />
            <Input
              placeholder="Price"
              type="number"
              step="0.01"
              value={newAddon.price}
              onChange={(e) =>
                setNewAddon({ ...newAddon, price: e.target.value })
              }
            />
            <Button type="button" onClick={addAddon} variant="outline">
              Add
            </Button>
          </div>
        </div>

        {/* Availability */}
        <label className="flex items-center space-x-2 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.is_available}
            onChange={(e) =>
              setFormData({ ...formData, is_available: e.target.checked })
            }
            className="rounded border-border"
          />
          <span className="text-text">Available for ordering</span>
        </label>

        <div className="flex gap-3">
          <Button type="button" variant="outline" onClick={onClose} fullWidth>
            Cancel
          </Button>
          <Button type="submit" loading={loading} fullWidth>
            {mode === "add" ? "Add Item" : "Save Changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

// Delete Modal
interface DeleteModalProps {
  isOpen: boolean;
  item: MenuItem | null;
  onClose: () => void;
}

const DeleteModal: React.FC<DeleteModalProps> = ({ isOpen, item, onClose }) => {
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!item) return;

    setLoading(true);
    const success = await deleteMenuItem(item.id);
    setLoading(false);

    if (success) {
      onClose();
    }
  };

  if (!item) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Delete Menu Item" size="md">
      <div className="space-y-4">
        <Alert
          type="warning"
          message={`Are you sure you want to delete "${item.name}"? This action cannot be undone.`}
        />

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} fullWidth>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={handleDelete}
            loading={loading}
            fullWidth
          >
            Delete Item
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default Menu;
