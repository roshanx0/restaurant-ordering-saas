import React, { useState, useEffect } from "react";
import { Download, QrCode as QrCodeIcon, ExternalLink, Truck, Plus, Minus, Trash2, Store, Save, Palette, CheckCircle, Clock, CreditCard, HelpCircle } from "lucide-react";
import { Card, Button, Loading, Alert } from "../../components/ui";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "../../config/supabase";
import type { Restaurant } from "../../config/supabase";
import { updateRestaurantSettings } from "../../services/restaurantService";
import { formatCurrency } from "../../utils/helpers";
import { THEME_PRESETS } from "../../config/theme";

const RestaurantSettings: React.FC = () => {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchRestaurant = async () => {
      try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        if (!user.restaurant_id) {
          setError("Restaurant ID not found");
          setLoading(false);
          return;
        }

        const { data, error: fetchError } = await supabase
          .from("restaurants")
          .select("*")
          .eq("id", user.restaurant_id)
          .single();

        if (fetchError) throw fetchError;
        setRestaurant(data);
      } catch (err) {
        setError("Failed to load restaurant details");
      } finally {
        setLoading(false);
      }
    };

    fetchRestaurant();
  }, []);

  const downloadQRCode = () => {
    if (!restaurant) return;

    const svg = document.getElementById("qr-code-svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx?.drawImage(img, 0, 0);
      const pngFile = canvas.toDataURL("image/png");

      const downloadLink = document.createElement("a");
      downloadLink.download = `${restaurant.slug}-qr-code.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
    };

    img.src = "data:image/svg+xml;base64," + btoa(svgData);
  };

  if (loading) {
    return <Loading text="Loading settings..." />;
  }

  if (error || !restaurant) {
    return <Alert type="error" message={error || "Restaurant not found"} />;
  }

  const menuUrl = `${window.location.origin}/menu/${restaurant.slug}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold text-text mb-2">Settings</h2>
        <p className="text-text-secondary">
          Manage your restaurant QR code, profile, and preferences
        </p>
      </div>

      {/* QR Code Section */}
      <Card>
        <div className="flex items-start space-x-2 mb-4">
          <QrCodeIcon className="w-6 h-6 text-accent" />
          <div>
            <h3 className="text-xl font-bold text-text">Menu QR Code</h3>
            <p className="text-text-secondary text-sm">
              Customers can scan this QR code to access your menu
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* QR Code Display */}
          <div className="flex flex-col items-center space-y-4">
            <div className="bg-white p-6 rounded-lg shadow-md">
              <QRCodeSVG
                id="qr-code-svg"
                value={menuUrl}
                size={256}
                level="H"
                includeMargin={true}
              />
            </div>

            <Button
              icon={<Download className="w-5 h-5" />}
              onClick={downloadQRCode}
              fullWidth
            >
              Download QR Code
            </Button>
          </div>

          {/* QR Code Info */}
          <div className="space-y-4">
            <div>
              <label className="label mb-2">Restaurant Name</label>
              <div className="p-3 bg-bg-subtle rounded-lg text-text font-medium">
                {restaurant.name}
              </div>
            </div>

            <div>
              <label className="label mb-2">Menu URL</label>
              <div className="p-3 bg-bg-subtle rounded-lg break-all text-text-secondary text-sm">
                {menuUrl}
              </div>
              <a
                href={menuUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1 text-accent hover:text-accent-secondary mt-2 text-sm"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open menu page</span>
              </a>
            </div>

            <div className="bg-accent/10 border border-accent/20 rounded-lg p-4">
              <h4 className="font-semibold text-text mb-2">How to use:</h4>
              <ol className="space-y-2 text-text-secondary text-sm">
                <li>1. Download the QR code image</li>
                <li>2. Print and place it on tables, counter, or entrance</li>
                <li>3. Customers scan with their phone camera</li>
                <li>4. They'll instantly access your live menu</li>
              </ol>
            </div>

            <div className="bg-success/10 border border-success/20 rounded-lg p-4">
              <p className="text-success text-sm">
                ✓ Menu updates automatically reflect in real-time
              </p>
              <p className="text-success text-sm">
                ✓ No app installation required for customers
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Restaurant Profile Settings */}
      <ProfileSettings restaurant={restaurant} onUpdate={setRestaurant} />

      {/* Theme Settings */}
      <ThemeSettings restaurant={restaurant} onUpdate={setRestaurant} />

      {/* Delivery Settings */}
      <DeliverySettings restaurant={restaurant} onUpdate={setRestaurant} />

      {/* Working Hours */}
      <WorkingHoursSettings restaurant={restaurant} onUpdate={setRestaurant} />

      {/* Payment Settings */}
      <PaymentSettings restaurant={restaurant} onUpdate={setRestaurant} />
      {/* Coupon Settings */}
      <CouponsSettings restaurant={restaurant} onUpdate={setRestaurant} />
    </div>
  );
};

// Theme Settings Component
interface ThemeSettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const ThemeSettings: React.FC<ThemeSettingsProps> = ({ restaurant, onUpdate }) => {
  const currentPreset = restaurant.theme?.preset || "default";
  const [selectedPreset, setSelectedPreset] = useState(currentPreset);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setSaveError("");

    const updated = await updateRestaurantSettings(restaurant.id, {
      theme: { preset: selectedPreset },
    });
    setSaving(false);

    if (updated) {
      onUpdate(updated as Restaurant);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } else {
      setSaveError("Failed to save theme settings");
    }
  };

  const presetList = Object.values(THEME_PRESETS);

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <Palette className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Menu Page Theme</h3>
          <p className="text-text-secondary text-sm">
            Choose an accent color for your customer-facing menu page
          </p>
        </div>
      </div>

      {saveSuccess && <Alert type="success" message="Theme saved!" />}
      {saveError && <Alert type="error" message={saveError} />}

      <div className="space-y-4 mt-4">
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-3">
          {presetList.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => setSelectedPreset(preset.name)}
              className={`group flex flex-col items-center gap-1.5`}
              title={preset.label}
            >
              <div
                className={`w-10 h-10 rounded-full border-[3px] transition-all ${selectedPreset === preset.name
                  ? "border-gray-800 scale-110 shadow-md"
                  : "border-transparent hover:scale-105"
                  }`}
                style={{ backgroundColor: preset.hex }}
              />
              <span className={`text-[10px] leading-tight text-center ${selectedPreset === preset.name ? "font-semibold text-text" : "text-text-secondary"
                }`}>
                {preset.label.split(" ")[0]}
              </span>
            </button>
          ))}
        </div>

        {/* Preview */}
        <div className="border rounded-lg p-4 bg-gray-50">
          <p className="font-semibold text-text text-sm mb-3">Preview:</p>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="px-4 py-1.5 rounded-full text-sm font-medium text-white"
              style={{ backgroundColor: THEME_PRESETS[selectedPreset].hex }}
            >
              Category Tab
            </span>
            <button
              className="px-5 py-1.5 border-2 font-bold text-xs rounded-md"
              style={{
                borderColor: THEME_PRESETS[selectedPreset].hex,
                color: THEME_PRESETS[selectedPreset].hex,
              }}
            >
              ADD 🛒
            </button>
            <div
              className="flex items-center text-white rounded-md px-2 py-1 text-sm"
              style={{ backgroundColor: THEME_PRESETS[selectedPreset].hex }}
            >
              <Minus className="w-3.5 h-3.5" />
              <span className="px-3 font-bold">2</span>
              <Plus className="w-3.5 h-3.5" />
            </div>
            <span
              className="inline-block text-[11px] px-2 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: THEME_PRESETS[selectedPreset].hex + "1a",
                color: THEME_PRESETS[selectedPreset].hex,
              }}
            >
              Restaurant Type
            </span>
          </div>
        </div>

        <div className="flex justify-center">
          {selectedPreset !== currentPreset && (
            <Button
              onClick={handleSave}
              loading={saving}
              icon={saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              className={saveSuccess ? "!bg-success hover:!bg-success" : ""}
            >
              {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Theme"}
            </Button>
          )}
          {saveError && <Alert type="error" message={saveError} />}
        </div>
      </div>
    </Card>
  );
};

// Restaurant Profile Settings Component
interface ProfileSettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const ProfileSettings: React.FC<ProfileSettingsProps> = ({ restaurant, onUpdate }) => {
  const [logoUrl, setLogoUrl] = useState(restaurant.logo_url ?? "");
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState("");
  const [phone, setPhone] = useState(restaurant.phone ?? "");
  const [address, setAddress] = useState(restaurant.address ?? "");
  const [city, setCity] = useState(restaurant.city ?? "");
  const [restaurantType, setRestaurantType] = useState(restaurant.restaurant_type ?? "");
  const [welcomeMessage, setWelcomeMessage] = useState(restaurant.welcome_message ?? "");
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setSaveError("");

    const settings = {
      logo_url: logoUrl.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim(),
      restaurant_type: restaurantType.trim(),
      welcome_message: welcomeMessage.trim(),
    };

    const updated = await updateRestaurantSettings(restaurant.id, settings);
    setSaving(false);

    if (updated) {
      onUpdate(updated as Restaurant);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } else {
      setSaveError("Failed to save profile settings");
    }
  };

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <Store className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Restaurant Profile</h3>
          <p className="text-text-secondary text-sm">
            Customize how your restaurant appears to customers
          </p>
        </div>
      </div>

      <div className="space-y-4 mt-4">
        {/* Logo URL (hidden, for advanced use) */}
        <div>
          <label className="label mb-2">Logo URL</label>
          <div className="flex gap-3 items-start">
            <div className="flex-1">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className="input-field"
                placeholder="https://example.com/logo.png"
                disabled={logoUploading}
                style={{ display: 'none' }}
                aria-hidden="true"
                tabIndex={-1}
              />
              <input
                type="file"
                accept="image/*"
                className="mt-2"
                disabled={logoUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setLogoUploading(true);
                  setLogoUploadError("");
                  try {
                    const user = JSON.parse(localStorage.getItem("user") || "{}");
                    const restaurantId = user.restaurant_id || restaurant.id;
                    const fileExt = file.name.split('.').pop();
                    const filePath = `${restaurantId}/logo.${fileExt}`;
                    const { error: uploadError } = await supabase.storage
                      .from("menu-images")
                      .upload(filePath, file, { upsert: true });
                    if (uploadError) {
                      setLogoUploadError("Logo upload failed: " + uploadError.message);
                      setLogoUploading(false);
                      return;
                    }
                    // Get public URL
                    const { data: urlData } = supabase.storage.from("menu-images").getPublicUrl(filePath);
                    if (urlData?.publicUrl) {
                      setLogoUrl(urlData.publicUrl);
                    } else {
                      setLogoUploadError("Failed to get logo URL after upload.");
                    }
                  } catch (err) {
                    setLogoUploadError("Unexpected error during upload.");
                  }
                  setLogoUploading(false);
                }}
              />
              {logoUploading && <p className="text-xs text-accent mt-1">Uploading...</p>}
              {logoUploadError && <Alert type="error" message={logoUploadError} />}
            </div>
            {logoUrl && (
              <img
                src={logoUrl}
                alt="Logo preview"
                className="w-14 h-14 rounded-xl object-cover border border-gray-200"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            )}
          </div>
        </div>

        {/* Restaurant Type */}
        <div>
          <label className="label mb-2">Cuisine / Restaurant Type</label>
          <input
            type="text"
            value={restaurantType}
            onChange={(e) => setRestaurantType(e.target.value)}
            className="input-field"
            placeholder="e.g., Chinese Restaurant, Indian Cuisine, Café"
          />
        </div>

        {/* Phone */}
        <div>
          <label className="label mb-2">Contact Number</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="input-field"
            placeholder="+91 98765 43210"
          />
          <p className="text-xs text-text-secondary mt-1">
            Shown on the menu page so customers can call you
          </p>
        </div>

        {/* Address */}
        <div>
          <label className="label mb-2">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="input-field"
            placeholder="123 Main Street, City"
          />
        </div>

        {/* City */}
        <div>
          <label className="label mb-2">City</label>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="input-field"
            placeholder="e.g., Mumbai"
          />
        </div>

        {/* Welcome Message */}
        <div>
          <label className="label mb-2">Welcome Message</label>
          <textarea
            value={welcomeMessage}
            onChange={(e) => setWelcomeMessage(e.target.value)}
            className="input-field min-h-[80px] resize-y"
            placeholder="e.g., Welcome! Explore our authentic flavors – order fresh from your table 🍽️"
            maxLength={200}
          />
          <p className="text-xs text-text-secondary mt-1">
            A short greeting shown to customers at the top of your menu page ({welcomeMessage.length}/200)
          </p>
        </div>

        {/* Preview */}
        <div className="bg-accent/5 border border-accent/20 rounded-lg p-4">
          <p className="font-semibold text-text text-sm mb-3">Header Preview:</p>
          <div className="bg-white rounded-lg p-3 shadow-sm border">
            <div className="flex items-center gap-3">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Preview"
                  className="w-12 h-12 rounded-xl object-cover border border-gray-100"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent font-bold text-lg">
                  {restaurant.name.charAt(0)}
                </div>
              )}
              <div>
                <p className="font-bold text-sm text-gray-800">{restaurant.name}</p>
                {restaurantType && (
                  <span className="inline-block text-[10px] px-1.5 py-0.5 bg-accent/10 text-accent rounded-full font-medium">
                    {restaurantType}
                  </span>
                )}
              </div>
            </div>
            {welcomeMessage && (
              <p className="text-xs text-gray-600 italic mt-2">{welcomeMessage}</p>
            )}
            <div className="flex flex-wrap gap-3 mt-1.5 text-[11px] text-gray-500">
              {address && <span>📍 {address}</span>}
              {phone && <span>📞 {phone}</span>}
            </div>
          </div>
        </div>

        <div className="flex justify-center gap-2 items-center">
          {saveError && <Alert type="error" message={saveError} />}
          <Button
            onClick={handleSave}
            loading={saving}
            icon={saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            className={saveSuccess ? "!bg-success hover:!bg-success" : ""}
          >
            {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Profile"}
          </Button>
        </div>
      </div>
    </Card>
  );
};

// Delivery Settings Component
interface DeliverySettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const DEFAULT_TIERS = [
  { label: "Nearby (0-2 km)", max_km: 2, fee: 5 },
  { label: "Medium (2-5 km)", max_km: 5, fee: 8 },
  { label: "Far (5-8 km)", max_km: 8, fee: 12 },
];

const DeliverySettings: React.FC<DeliverySettingsProps> = ({ restaurant, onUpdate }) => {
  const [deliveryEnabled, setDeliveryEnabled] = useState(restaurant.delivery_enabled ?? false);
  const [freeDeliveryAbove, setFreeDeliveryAbove] = useState(String(restaurant.free_delivery_above ?? 0));
  const [minDeliveryOrder, setMinDeliveryOrder] = useState(String(restaurant.min_delivery_order ?? 0));
  const [tiers, setTiers] = useState(restaurant.delivery_tiers ?? DEFAULT_TIERS);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const updateTier = (index: number, field: string, value: string) => {
    const updated = [...tiers];
    if (field === "label") {
      updated[index] = { ...updated[index], label: value };
    } else if (field === "max_km") {
      updated[index] = { ...updated[index], max_km: Number(value) || 0 };
    } else if (field === "fee") {
      updated[index] = { ...updated[index], fee: Number(value) || 0 };
    }
    setTiers(updated);
  };

  const addTier = () => {
    const lastKm = tiers.length > 0 ? tiers[tiers.length - 1].max_km : 0;
    setTiers([...tiers, { label: `${lastKm}-${lastKm + 3} km`, max_km: lastKm + 3, fee: 10 }]);
  };

  const removeTier = (index: number) => {
    setTiers(tiers.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setSaveError("");

    const settings = {
      delivery_enabled: deliveryEnabled,
      free_delivery_above: Number(freeDeliveryAbove) || 0,
      min_delivery_order: Number(minDeliveryOrder) || 0,
      delivery_tiers: tiers,
    };

    const updated = await updateRestaurantSettings(restaurant.id, settings);
    setSaving(false);

    if (updated) {
      onUpdate(updated as Restaurant);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } else {
      setSaveError("Failed to save delivery settings");
    }
  };

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <Truck className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Delivery Settings</h3>
          <p className="text-text-secondary text-sm">
            Configure delivery options for your customers
          </p>
        </div>
      </div>

      <div className="space-y-5 mt-4">
        {/* Enable Delivery Toggle */}
        <div className="flex items-center justify-between p-4 bg-bg-subtle rounded-lg">
          <div>
            <p className="font-medium text-text">Enable Delivery</p>
            <p className="text-sm text-text-secondary">
              Allow customers to order for delivery
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeliveryEnabled(!deliveryEnabled)}
            className={`relative w-12 h-6 rounded-full transition-colors ${deliveryEnabled ? "bg-accent" : "bg-border"
              }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${deliveryEnabled ? "translate-x-6" : "translate-x-0"
                }`}
            />
          </button>
        </div>

        {deliveryEnabled && (
          <div className="space-y-5 pl-1">
            {/* Delivery Tiers */}
            <div>
              <label className="label mb-3">Delivery Distance Tiers</label>
              <p className="text-sm text-text-secondary mb-3">
                Customers will choose their distance zone at checkout. Orders beyond the last tier are not available.
              </p>
              <div className="space-y-3">
                {tiers.map((tier, index) => {
                  const prevKm = index === 0 ? 0 : tiers[index - 1].max_km;
                  return (
                    <div key={index} className="flex items-center gap-3 p-3 bg-bg-subtle rounded-lg">
                      <div className="flex-1 grid grid-cols-3 gap-3">
                        {/* Label */}
                        <input
                          type="text"
                          value={tier.label}
                          onChange={(e) => updateTier(index, "label", e.target.value)}
                          className="input-field text-sm"
                          placeholder="Zone name"
                        />
                        {/* Distance */}
                        <div className="flex items-center gap-1">
                          <span className="text-sm text-text-secondary whitespace-nowrap">{prevKm} –</span>
                          <input
                            type="number"
                            min={prevKm}
                            step="1"
                            value={tier.max_km}
                            onChange={(e) => updateTier(index, "max_km", e.target.value)}
                            className="input-field text-sm w-20"
                          />
                          <span className="text-sm text-text-secondary">km</span>
                        </div>
                        {/* Fee */}
                        <div className="flex items-center gap-1">
                          <span className="text-sm text-text-secondary">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={tier.fee}
                            onChange={(e) => updateTier(index, "fee", e.target.value)}
                            className="input-field text-sm w-20"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeTier(index)}
                        className="p-1.5 text-error hover:bg-error/10 rounded"
                        title="Remove tier"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={addTier}
                className="mt-3 flex items-center gap-1.5 text-sm text-accent hover:text-accent-secondary font-medium"
              >
                <Plus className="w-4 h-4" />
                Add Distance Tier
              </button>

              {/* Beyond max note */}
              {tiers.length > 0 && (
                <p className="text-sm text-text-secondary mt-2 italic">
                  Beyond {tiers[tiers.length - 1].max_km} km — delivery not available
                </p>
              )}
            </div>

            {/* Free Delivery Above */}
            <div>
              <label className="label mb-2">Free Delivery Above</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary">₹</span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={freeDeliveryAbove}
                  onChange={(e) => setFreeDeliveryAbove(e.target.value)}
                  className="input-field pl-8"
                  placeholder="500"
                />
              </div>
              <p className="text-sm text-text-secondary mt-1">
                Waive delivery fee when order exceeds this amount. Set to 0 to never waive.
              </p>
            </div>

            {/* Minimum Order for Delivery */}
            <div>
              <label className="label mb-2">Minimum Order for Delivery</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary">₹</span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={minDeliveryOrder}
                  onChange={(e) => setMinDeliveryOrder(e.target.value)}
                  className="input-field pl-8"
                  placeholder="150"
                />
              </div>
              <p className="text-sm text-text-secondary mt-1">
                Customers must order at least this amount for delivery. Set to 0 for no minimum.
              </p>
            </div>

            {/* Preview */}
            <div className="bg-accent/5 border border-accent/20 rounded-lg p-4 text-sm">
              <p className="font-semibold text-text mb-2">Customer will see at checkout:</p>
              <div className="space-y-1">
                {tiers.map((tier, i) => (
                  <p key={i} className="text-text-secondary">
                    {tier.label}: <strong className="text-text">{formatCurrency(tier.fee)}</strong>
                  </p>
                ))}
                {tiers.length > 0 && (
                  <p className="text-error">
                    Beyond {tiers[tiers.length - 1].max_km} km: Not available
                  </p>
                )}
              </div>
              {Number(freeDeliveryAbove) > 0 && (
                <p className="text-success mt-2">
                  Free delivery on orders above {formatCurrency(Number(freeDeliveryAbove))}
                </p>
              )}
              {Number(minDeliveryOrder) > 0 && (
                <p className="text-text-secondary mt-1">
                  Minimum order: {formatCurrency(Number(minDeliveryOrder))}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-center gap-2 items-center">
          {saveError && <Alert type="error" message={saveError} />}
          <Button
            onClick={handleSave}
            loading={saving}
            icon={saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            className={saveSuccess ? "!bg-success hover:!bg-success" : ""}
          >
            {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Delivery Settings"}
          </Button>
        </div>
      </div>
    </Card>
  );
};

// Working Hours Settings Component
const DAYS = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

const DEFAULT_HOURS: Record<string, { open: string; close: string; closed: boolean }> = {
  monday: { open: "09:00", close: "22:00", closed: false },
  tuesday: { open: "09:00", close: "22:00", closed: false },
  wednesday: { open: "09:00", close: "22:00", closed: false },
  thursday: { open: "09:00", close: "22:00", closed: false },
  friday: { open: "09:00", close: "23:00", closed: false },
  saturday: { open: "10:00", close: "23:00", closed: false },
  sunday: { open: "10:00", close: "21:00", closed: false },
};

interface WorkingHoursSettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const WorkingHoursSettings: React.FC<WorkingHoursSettingsProps> = ({ restaurant, onUpdate }) => {
  const initial = restaurant.working_hours && Object.keys(restaurant.working_hours).length > 0
    ? restaurant.working_hours
    : DEFAULT_HOURS;
  const [hours, setHours] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const updateDay = (day: string, field: string, value: string | boolean) => {
    setHours({
      ...hours,
      [day]: { ...hours[day], [field]: value },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setSaveError("");

    const updated = await updateRestaurantSettings(restaurant.id, {
      working_hours: hours,
    });
    setSaving(false);

    if (updated) {
      onUpdate(updated as Restaurant);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } else {
      setSaveError("Failed to save working hours");
    }
  };

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <Clock className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Working Hours</h3>
          <p className="text-text-secondary text-sm">
            Set your opening and closing times for each day
          </p>
        </div>
      </div>

      <div className="space-y-3 mt-4">
        {DAYS.map(({ key, label }) => {
          const day = hours[key];
          return (
            <div key={key} className="flex items-center gap-3 p-3 bg-bg-subtle rounded-lg">
              <span className="w-24 font-medium text-text text-sm">{label}</span>
              <button
                type="button"
                onClick={() => updateDay(key, "closed", !day.closed)}
                className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 ${!day.closed ? "bg-success" : "bg-border"
                  }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${!day.closed ? "translate-x-5" : "translate-x-0"
                    }`}
                />
              </button>
              {day.closed ? (
                <span className="text-sm text-error font-medium">Closed</span>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={day.open}
                    onChange={(e) => updateDay(key, "open", e.target.value)}
                    className="input-field text-sm py-1 px-2 w-28"
                  />
                  <span className="text-text-secondary text-sm">to</span>
                  <input
                    type="time"
                    value={day.close}
                    onChange={(e) => updateDay(key, "close", e.target.value)}
                    className="input-field text-sm py-1 px-2 w-28"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-center mt-4">
        {saveError && <Alert type="error" message={saveError} />}
        <Button
          onClick={handleSave}
          loading={saving}
          icon={saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          className={saveSuccess ? "!bg-success hover:!bg-success" : ""}
        >
          {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Working Hours"}
        </Button>
      </div>
    </Card>
  );
};

// Payment Settings Component
interface PaymentSettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const PaymentSettings: React.FC<PaymentSettingsProps> = ({ restaurant, onUpdate }) => {
  const paymentInfo = restaurant.payment_info ?? {};
  const [etransferEmail, setEtransferEmail] = useState(paymentInfo.etransfer_email ?? "");
  const [etransferNote, setEtransferNote] = useState(paymentInfo.etransfer_note ?? "");
  const [wechatQrUrl, setWechatQrUrl] = useState(paymentInfo.wechat_qr_url ?? "");
  const [wechatNote, setWechatNote] = useState(paymentInfo.wechat_note ?? "");
  const [enabledMethods, setEnabledMethods] = useState<string[]>(
    paymentInfo.enabled_methods ?? ["cash", "card"]
  );
  // Promotion: threshold (dollars) and percent
  const promo = paymentInfo.promotion ?? (restaurant as any).promotion ?? null;
  const [promoThreshold, setPromoThreshold] = useState<string>(promo?.threshold ? String(promo.threshold) : "");
  const [promoPercent, setPromoPercent] = useState<string>(promo?.percent ? String(promo.percent) : "");
  const [promoEnabled, setPromoEnabled] = useState<boolean>(promo ? Boolean(promo.enabled ?? true) : false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const toggleMethod = (method: string) => {
    setEnabledMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setSaveError("");

    const settings = {
      payment_info: {
        etransfer_email: etransferEmail.trim(),
        etransfer_note: etransferNote.trim(),
        wechat_qr_url: wechatQrUrl.trim(),
        wechat_note: wechatNote.trim(),
        enabled_methods: enabledMethods,
        // include promotion if enabled and configured
        promotion: promoEnabled && (promoThreshold || promoPercent) ? {
          threshold: promoThreshold ? Number(promoThreshold) : null,
          percent: promoPercent ? Number(promoPercent) : null,
          enabled: true,
        } : null,
      },
    };

    const updated = await updateRestaurantSettings(restaurant.id, settings);
    setSaving(false);

    if (updated) {
      onUpdate(updated as Restaurant);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } else {
      setSaveError("Failed to save payment settings");
    }
  };

  const allMethods = [
    { id: "cash", label: "Cash" },
    { id: "card", label: "Credit / Debit Card (Stripe)" },
    { id: "etransfer", label: "Interac E-Transfer" },
    { id: "wechatpay", label: "WeChat Pay" },
  ];

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <CreditCard className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Payment Methods</h3>
          <p className="text-text-secondary text-sm">
            Configure which payment methods customers can use
          </p>
        </div>
      </div>

      <div className="space-y-6 mt-4">
        {/* Enabled Methods */}
        <div>
          <label className="label mb-3">Accepted Payment Methods</label>
          <div className="grid grid-cols-2 gap-3">
            {allMethods.map((method) => (
              <button
                key={method.id}
                type="button"
                onClick={() => toggleMethod(method.id)}
                className={`p-3 rounded-lg border-2 text-sm font-medium transition-colors text-left ${enabledMethods.includes(method.id)
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border text-text-secondary"
                  }`}
              >
                {enabledMethods.includes(method.id) ? "✓ " : ""}
                {method.label}
              </button>
            ))}
          </div>
        </div>

        {/* E-Transfer Settings */}
        {enabledMethods.includes("etransfer") && (
          <div className="border border-border rounded-lg p-4 space-y-3">
            <h4 className="font-semibold text-text">E-Transfer Settings</h4>
            <div>
              <label className="label mb-2">E-Transfer Email</label>
              <input
                type="email"
                value={etransferEmail}
                onChange={(e) => setEtransferEmail(e.target.value)}
                className="input-field"
                placeholder="your-email@example.com"
              />
              <p className="text-xs text-text-secondary mt-1">
                Customers will send Interac e-Transfer to this email
              </p>
            </div>
            <div>
              <label className="label mb-2">Instructions for Customer (Optional)</label>
              <textarea
                value={etransferNote}
                onChange={(e) => setEtransferNote(e.target.value)}
                className="input-field min-h-[60px] resize-y"
                placeholder="e.g., Please use your order number as the message"
                maxLength={200}
              />
            </div>
          </div>
        )}

        {/* WeChat Pay Settings */}
        {enabledMethods.includes("wechatpay") && (
          <div className="border border-border rounded-lg p-4 space-y-3">
            <h4 className="font-semibold text-text">WeChat Pay Settings</h4>
            <div>
              <label className="label mb-2">WeChat Pay QR Code Image URL</label>
              <div className="flex gap-3 items-start">
                <div className="flex-1">
                  <input
                    type="url"
                    value={wechatQrUrl}
                    onChange={(e) => setWechatQrUrl(e.target.value)}
                    className="input-field"
                    placeholder="https://example.com/wechat-qr.png"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    className="mt-2"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      // Optionally show loading state here
                      try {
                        const user = JSON.parse(localStorage.getItem("user") || "{}");
                        const restaurantId = user.restaurant_id || restaurant.id;
                        const fileExt = file.name.split('.').pop();
                        const filePath = `${restaurantId}/wechat-qr.${fileExt}`;
                        const { error: uploadError } = await supabase.storage
                          .from("menu-images")
                          .upload(filePath, file, { upsert: true });
                        if (uploadError) {
                          alert("WeChat QR upload failed: " + uploadError.message);
                          return;
                        }
                        // Get public URL
                        const { data: urlData } = supabase.storage.from("menu-images").getPublicUrl(filePath);
                        if (urlData?.publicUrl) {
                          setWechatQrUrl(urlData.publicUrl);
                        } else {
                          alert("Failed to get WeChat QR URL after upload.");
                        }
                      } catch (err) {
                        alert("Unexpected error during upload.");
                      }
                    }}
                  />
                  <p className="text-xs text-text-secondary mt-1">
                    Upload your WeChat Pay QR code image or paste the URL here
                  </p>
                </div>
                {wechatQrUrl && (
                  <img
                    src={wechatQrUrl}
                    alt="WeChat QR preview"
                    className="w-16 h-16 rounded-lg object-cover border border-gray-200"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                )}
              </div>
            </div>
            <div>
              <label className="label mb-2">Instructions for Customer (Optional)</label>
              <textarea
                value={wechatNote}
                onChange={(e) => setWechatNote(e.target.value)}
                className="input-field min-h-[60px] resize-y"
                placeholder="e.g., Scan QR code in WeChat to pay, include your order number in the note"
                maxLength={200}
              />
            </div>
          </div>
        )}

        {/* Promotion Settings */}
        <div className="border border-border rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-semibold text-text">Promotion (optional)</h4>
              <p className="text-text-secondary text-sm">Show a promotion banner on the customer menu page.</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm">Enable</label>
              <input
                type="checkbox"
                checked={promoEnabled}
                onChange={(e) => setPromoEnabled(e.target.checked)}
                className="h-4 w-4"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label mb-2">Threshold (dollars)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={promoThreshold}
                onChange={(e) => setPromoThreshold(e.target.value)}
                className={`input-field ${!promoEnabled ? 'opacity-50 pointer-events-none' : ''}`}
                disabled={!promoEnabled}
                placeholder="e.g., 30"
              />
              <p className="text-xs text-text-secondary mt-1">Order subtotal required to unlock promotion</p>
            </div>
            <div>
              <label className="label mb-2">Discount percent</label>
              <input
                type="number"
                min={0}
                max={100}
                step="1"
                value={promoPercent}
                onChange={(e) => setPromoPercent(e.target.value)}
                className={`input-field ${!promoEnabled ? 'opacity-50 pointer-events-none' : ''}`}
                disabled={!promoEnabled}
                placeholder="e.g., 10"
              />
              <p className="text-xs text-text-secondary mt-1">Percentage discount applied when threshold is met</p>
            </div>
          </div>
        </div>

        <div className="flex justify-center gap-2 items-center">
          {saveError && <Alert type="error" message={saveError} />}
          <Button
            onClick={handleSave}
            loading={saving}
            icon={saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            className={saveSuccess ? "!bg-success hover:!bg-success" : ""}
          >
            {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Payment Settings"}
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default RestaurantSettings;

// Coupons Settings Component
interface CouponsSettingsProps {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

const CouponsSettings: React.FC<CouponsSettingsProps> = ({ restaurant }) => {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [newCode, setNewCode] = useState("");
  const [newType, setNewType] = useState<'percent' | 'amount'>('percent');
  const [newValue, setNewValue] = useState<string>('0');
  const [newMinAmount, setNewMinAmount] = useState<string>('0.00');
  const [newExpiresAt, setNewExpiresAt] = useState<string>('');
  const [newActive, setNewActive] = useState(true);

  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setCoupons(data || []);
    } catch (e) {
      console.error('Failed to load coupons', e);
      setError('Failed to load coupons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, [restaurant.id]);

  const handleCreate = async () => {
    if (!newCode.trim()) return setError('Coupon code is required');
    setSaving(true);
    setError('');
    try {
      const payload: any = {
        restaurant_id: restaurant.id,
        code: newCode.trim(),
        type: newType,
        // store fixed amounts as cents when type is 'amount'
        value: newType === 'percent' ? Number(newValue) : Math.round((Number(newValue) || 0) * 100),
        // min_amount entered as dollars in the UI; store as cents
        min_amount: Math.round((Number(newMinAmount) || 0) * 100),
        is_active: newActive,
      };
      if (newExpiresAt) payload.expires_at = new Date(newExpiresAt).toISOString();

      const { data, error } = await supabase.from('coupons').insert([payload]).select().single();
      if (error) throw error;
      setCoupons((prev) => [data, ...prev]);
      // reset fields
      setNewCode('');
      setNewValue('0');
      setNewMinAmount('0');
      setNewExpiresAt('');
      setNewActive(true);
    } catch (e) {
      console.error('Create coupon error', e);
      setError('Failed to create coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (id: string, updates: Record<string, any>) => {
    setSaving(true);
    setError('');
    try {
      const { data, error } = await supabase.from('coupons').update(updates).eq('id', id).select().single();
      if (error) throw error;
      setCoupons((prev) => prev.map((c) => (c.id === id ? data : c)));
    } catch (e) {
      console.error('Update coupon error', e);
      setError('Failed to update coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this coupon?')) return;
    setSaving(true);
    setError('');
    try {
      const { error } = await supabase.from('coupons').delete().eq('id', id);
      if (error) throw error;
      setCoupons((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      console.error('Delete coupon error', e);
      setError('Failed to delete coupon');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-start space-x-2 mb-4">
        <Plus className="w-6 h-6 text-accent" />
        <div>
          <h3 className="text-xl font-bold text-text">Coupons</h3>
          <p className="text-text-secondary text-sm">Create and manage restaurant-specific coupon codes</p>
        </div>
      </div>

      {error && <Alert type="error" message={error} />}

      <div className="space-y-4 mt-4">
        <div className="grid md:grid-cols-5 gap-2 items-end">
          <div>
            <label className="label">Code</label>
            <input className="input-field" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="SUMMER10" />
          </div>
          <div>
            <label className="label">Type</label>
            <select className="input-field" value={newType} onChange={(e) => setNewType(e.target.value as any)}>
              <option value="percent">Percent (%)</option>
              <option value="amount">Fixed Amount (dollars)</option>
            </select>
          </div>
          <div>
            <label className="label">
              Value
              <span title={newType === 'percent' ? 'Enter percentage (e.g., 10 for 10%)' : 'Enter fixed amount in dollars (e.g., 5.00 = $5.00). Stored as cents.'}>
                <HelpCircle className="w-4 h-4 inline-block ml-2 text-text-secondary" />
              </span>
            </label>
            <input className="input-field" type="number" value={newValue} onChange={(e) => setNewValue(e.target.value)} />
          </div>
          <div>
            <label className="label">
              Min Subtotal
              <span title="Minimum subtotal required for coupon to apply; enter dollars (e.g., 5.00)">
                <HelpCircle className="w-4 h-4 inline-block ml-2 text-text-secondary" />
              </span>
            </label>
            <input className="input-field" type="number" step="0.01" value={newMinAmount} onChange={(e) => setNewMinAmount(e.target.value)} />
          </div>
          <div>
            <label className="label">Expires At</label>
            <input className="input-field" type="datetime-local" value={newExpiresAt} onChange={(e) => setNewExpiresAt(e.target.value)} />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />
            <span className="text-sm text-text-secondary">Active</span>
          </label>
          <div className="flex-1" />
          <Button onClick={handleCreate} loading={saving}>Create Coupon</Button>
        </div>

        <div>
          <h4 className="font-semibold text-text mb-2">Existing Coupons</h4>
          {loading ? (
            <Loading text="Loading coupons..." />
          ) : coupons.length === 0 ? (
            <p className="text-text-secondary">No coupons found for this restaurant.</p>
          ) : (
            <div className="space-y-2">
              {coupons.map((c) => (
                <div key={c.id} className="p-3 bg-bg-subtle rounded-lg flex items-center gap-3">
                  <div className="flex-1 grid grid-cols-6 gap-2 items-center">
                    <div className="col-span-1 font-medium">{c.code}</div>
                    <div className="col-span-1">
                      <select className="input-field" value={c.type} onChange={(e) => handleUpdate(c.id, { type: e.target.value })}>
                        <option value="percent">%</option>
                        <option value="amount">amt</option>
                      </select>
                    </div>
                    <div className="col-span-1">
                      <input
                        className="input-field"
                        type="number"
                        value={c.type === 'amount' ? (Number(c.value || 0) / 100).toFixed(2) : String(c.value)}
                        onChange={(e) => handleUpdate(c.id, { value: c.type === 'amount' ? Math.round((Number(e.target.value) || 0) * 100) : Number(e.target.value) })}
                      />
                      <span className="ml-2" title={c.type === 'percent' ? 'Percent — enter whole number like 10 for 10%' : 'Fixed amount in dollars — e.g., 5.00 = $5.00 (stored as cents)'}>
                        <HelpCircle className="w-4 h-4 text-text-secondary inline-block" />
                      </span>
                    </div>
                    <div className="col-span-1">
                      <input className="input-field" type="number" step="0.01" value={(Number(c.min_amount || 0) / 100).toFixed(2)} onChange={(e) => handleUpdate(c.id, { min_amount: Math.round((Number(e.target.value) || 0) * 100) })} />
                    </div>
                    <div className="col-span-1">
                      <input className="input-field" type="datetime-local" value={c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 16) : ''} onChange={(e) => handleUpdate(c.id, { expires_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                    </div>
                    <div className="col-span-1">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={c.is_active} onChange={(e) => handleUpdate(c.id, { is_active: e.target.checked })} />
                        <span className="text-sm">Active</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <button type="button" onClick={() => handleDelete(c.id)} className="p-2 text-error hover:bg-error/10 rounded">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
