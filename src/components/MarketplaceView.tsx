import React, { useMemo, useState } from 'react';
import { CheckCircle2, PackagePlus, Search, ShoppingBag, Wheat } from 'lucide-react';
import type { FarmerProfile, MarketplaceListing, UiLang } from '../types';

const PONNI_RICE_IMG = '/src/assets/images/market_ponni_rice_1795193329578.jpg';

const CATEGORIES: Array<'All' | MarketplaceListing['category']> = [
  'All',
  'Grains',
  'Spices',
  'Fruits',
  'Vegetables',
  'Pulses',
];

interface MarketplaceViewProps {
  uiLang: UiLang;
  profile: FarmerProfile;
  listings: MarketplaceListing[];
  showNewListingModal: boolean;
  onToggleNewListingModal: (open: boolean) => void;
  onCreateListing: (payload: Partial<MarketplaceListing>) => Promise<void>;
  onPlaceDirectOrder: (
    id: string,
    qtyKg: number
  ) => Promise<{
    cropName: string;
    qtyKg: number;
    farmerTotal: number;
    extraVsMiddleman: number;
    buyerSavings: number;
  }>;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  uiLang,
  profile,
  listings,
  showNewListingModal,
  onToggleNewListingModal,
  onCreateListing,
  onPlaceDirectOrder,
}) => {
  const [category, setCategory] = useState<'All' | MarketplaceListing['category']>('All');
  const [search, setSearch] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [orderItem, setOrderItem] = useState<MarketplaceListing | null>(null);
  const [orderQty, setOrderQty] = useState<number>(25);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [lastOrderBanner, setLastOrderBanner] = useState<string | null>(null);

  // Add listing form state
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [newCategory, setNewCategory] = useState<MarketplaceListing['category']>('Grains');
  const [directPrice, setDirectPrice] = useState(65);
  const [mandiPrice, setMandiPrice] = useState(44);
  const [availableKg, setAvailableKg] = useState(500);
  const [organic, setOrganic] = useState(true);
  const [creating, setCreating] = useState(false);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const q = search.trim().toLowerCase();
      const queryOk =
        !q ||
        item.cropName.toLowerCase().includes(q) ||
        item.district.toLowerCase().includes(q) ||
        item.farmerName.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [listings, category, search]);

  const aggregateStats = useMemo(() => {
    const avgFarmerGainPct =
      listings.length > 0
        ? Math.round(
            listings.reduce(
              (acc, l) =>
                acc +
                ((l.directPricePerKg - l.middlemanMandiPricePerKg) /
                  Math.max(1, l.middlemanMandiPricePerKg)) *
                  100,
              0
            ) / listings.length
          )
        : 0;
    const totalKgAvailable = listings.reduce((s, l) => s + l.availableKg, 0);
    const totalOrders = listings.reduce((s, l) => s + l.ordersPlaced, 0);
    return { avgFarmerGainPct, totalKgAvailable, totalOrders };
  }, [listings]);

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderItem) return;
    setOrderSubmitting(true);
    try {
      const summary = await onPlaceDirectOrder(orderItem.id, orderQty);
      setLastOrderBanner(
        `Direct order confirmed: ${summary.qtyKg} kg of ${summary.cropName} (₹${summary.farmerTotal.toLocaleString('en-IN')} paid 100% to farmer · +₹${summary.extraVsMiddleman.toLocaleString('en-IN')} extra over middlemen · Customer saved ₹${summary.buyerSavings.toLocaleString('en-IN')}).`
      );
      setOrderItem(null);
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cropName.trim()) return;
    setCreating(true);
    try {
      await onCreateListing({
        cropName,
        variety: variety || 'Fresh Farm Harvest',
        category: newCategory,
        farmerName: profile.name,
        district: profile.district,
        village: profile.village,
        directPricePerKg: directPrice,
        middlemanMandiPricePerKg: mandiPrice,
        retailMarketPricePerKg: Math.round(directPrice * 1.28),
        availableKg,
        organicCertified: organic,
      });
      setCropName('');
      setVariety('');
      onToggleNewListingModal(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Summary Strip — Direct Selling Impact */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-200/80">
          <div>
            <h1 className="font-display text-2xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? 'நேரடி விவசாயி-நுகர்வோர் விற்பனை சந்தை'
                : 'Direct Farmer-to-Customer Marketplace'}
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-2xl">
              {uiLang === 'ta'
                ? 'இடைத்தரகர்கள் இன்றி நேரடியாக நுகர்வோருக்கும் கடைகளுக்கும் விற்பனை செய்து 30%–48% அதிக வருமானம் பெறுங்கள்.'
                : 'Eliminating middlemen commissions: farmers keep 100% of direct farm-gate revenue while buyers receive fresh harvest below retail prices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggleNewListingModal(!showNewListingModal)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <PackagePlus className="w-4 h-4" />
            {showNewListingModal ? 'Close Listing Form' : 'List Your Harvest'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5">
          <div>
            <p className="text-xs text-stone-500">Avg. Extra Farmer Income vs Middlemen</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-800 mt-1">
              +{aggregateStats.avgFarmerGainPct}%
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">Fresh Farm Stock Ready for Dispatch</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
              {aggregateStats.totalKgAvailable.toLocaleString('en-IN')} kg
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">Direct Farm Orders Fulfilled</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
              {aggregateStats.totalOrders} orders
            </p>
          </div>
        </div>
      </section>

      {lastOrderBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{lastOrderBanner}</span>
        </div>
      )}

      {/* List Your Harvest Form */}
      {showNewListingModal && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-stone-900 mb-4">
            Post Direct Harvest Listing (0% Middleman Fee)
          </h2>
          <form onSubmit={handleCreateSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Crop Name</label>
              <input
                type="text"
                required
                placeholder="e.g., Seeraga Samba Rice"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Variety & Grade
              </label>
              <input
                type="text"
                placeholder="e.g., Sun-dried Unpolished Grade A"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Category</label>
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as MarketplaceListing['category'])
                }
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Your Direct Selling Price (₹ / kg)
              </label>
              <input
                type="number"
                min="5"
                value={directPrice}
                onChange={(e) => setDirectPrice(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Typical Middleman Offer (₹ / kg)
              </label>
              <input
                type="number"
                min="5"
                value={mandiPrice}
                onChange={(e) => setMandiPrice(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Available Harvest Quantity (kg)
              </label>
              <input
                type="number"
                min="10"
                value={availableKg}
                onChange={(e) => setAvailableKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="inline-flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={organic}
                  onChange={(e) => setOrganic(e.target.checked)}
                  className="rounded border-stone-300 text-emerald-800 focus:ring-emerald-800"
                />
                Naturally grown / Organic farm harvest
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onToggleNewListingModal(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  {creating ? 'Publishing...' : 'Publish Direct Listing'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search produce, farmer, district..."
            className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
          />
        </div>
      </div>

      {/* Marketplace Catalog Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredListings.map((item) => {
          const farmerGainPct = Math.round(
            ((item.directPricePerKg - item.middlemanMandiPricePerKg) /
              Math.max(1, item.middlemanMandiPricePerKg)) *
              100
          );
          const buyerSavePct = Math.round(
            ((item.retailMarketPricePerKg - item.directPricePerKg) /
              Math.max(1, item.retailMarketPricePerKg)) *
              100
          );
          const showImg = item.imageUrl && !failedImages[item.id];

          return (
            <article
              key={item.id}
              className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden">
                  {showImg ? (
                    <img
                      src={item.imageUrl}
                      alt={`${item.cropName} direct from ${item.farmerName}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : item.category === 'Grains' && !failedImages[`fallback-${item.id}`] ? (
                    <img
                      src={PONNI_RICE_IMG}
                      alt={item.cropName}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [`fallback-${item.id}`]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-emerald-950/90 via-emerald-900 to-stone-800 p-6 flex flex-col justify-between text-white">
                      <div className="text-xs text-emerald-200">
                        {item.category} · {item.district}
                      </div>
                      <div>
                        <Wheat className="w-8 h-8 text-emerald-300/80 mb-3" />
                        <p className="font-display text-lg font-semibold leading-snug">
                          {item.cropName}
                        </p>
                        <p className="text-xs text-stone-300 mt-1">{item.variety}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  <div className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.village}, {item.district}
                    </span>
                    {item.organicCertified && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-800 font-medium">Organic</span>
                      </>
                    )}
                  </div>

                  <h3 className="font-display text-lg font-semibold text-stone-900 mt-1.5">
                    {item.cropName}
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">{item.variety}</p>

                  <div className="mt-4 pt-4 border-t border-stone-200/80 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-stone-500">Direct Farm Price</p>
                      <p className="font-mono tabular-nums text-xl font-bold text-stone-900 mt-0.5">
                        ₹{item.directPricePerKg}
                        <span className="text-xs font-sans font-normal text-stone-500">/kg</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-stone-500">Available Stock</p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-stone-800 mt-1">
                        {item.availableKg.toLocaleString('en-IN')} kg
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-stone-600 space-y-1">
                    <div className="flex justify-between">
                      <span>Middleman mandi offer:</span>
                      <span className="font-mono tabular-nums">
                        ₹{item.middlemanMandiPricePerKg}/kg{' '}
                        <span className="text-emerald-800 font-semibold">
                          (+{farmerGainPct}% for farmer)
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>City retail store price:</span>
                      <span className="font-mono tabular-nums">
                        ₹{item.retailMarketPricePerKg}/kg{' '}
                        <span className="text-stone-800 font-medium">
                          (Save {buyerSavePct}%)
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 border-t border-stone-200/80 flex items-center justify-between gap-3">
                <div className="text-xs text-stone-600 truncate">
                  <span className="font-medium text-stone-900">{item.farmerName}</span> ·{' '}
                  <span className="font-mono tabular-nums">{item.ordersPlaced}</span> orders
                </div>
                <button
                  type="button"
                  disabled={item.availableKg <= 0}
                  onClick={() => {
                    setOrderItem(item);
                    setOrderQty(Math.min(25, Math.max(1, item.availableKg)));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-900 hover:bg-emerald-800 disabled:bg-stone-300 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {item.availableKg > 0 ? 'Buy Direct' : 'Sold Out'}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Direct Purchase Order Modal */}
      {orderItem && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div>
              <p className="text-xs text-stone-500">
                Direct Farm-Gate Order · Zero Middlemen
              </p>
              <h3 className="font-display text-xl font-bold text-stone-900 mt-1">
                {orderItem.cropName}
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Farmer: {orderItem.farmerName} · {orderItem.village}, {orderItem.district}
              </p>
            </div>

            <form onSubmit={handleOrderSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Order Quantity (kg) — Max {orderItem.availableKg} kg
                </label>
                <input
                  type="number"
                  min={1}
                  max={orderItem.availableKg}
                  value={orderQty}
                  onChange={(e) => setOrderQty(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>

              <div className="p-4 bg-[#F6F7F4] rounded-lg space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-600">Total paid directly to farmer:</span>
                  <span className="font-mono tabular-nums font-bold text-stone-900">
                    ₹{(orderQty * orderItem.directPricePerKg).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Extra farmer earnings vs middleman:</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-800">
                    +₹
                    {(
                      orderQty *
                      (orderItem.directPricePerKg - orderItem.middlemanMandiPricePerKg)
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Customer savings vs retail:</span>
                  <span className="font-mono tabular-nums font-semibold text-stone-800">
                    ₹
                    {(
                      orderQty *
                      (orderItem.retailMarketPricePerKg - orderItem.directPricePerKg)
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOrderItem(null)}
                  className="px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="px-5 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  {orderSubmitting ? 'Confirming...' : 'Confirm Direct Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
