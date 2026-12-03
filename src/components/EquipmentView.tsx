import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Plus, Tractor } from 'lucide-react';
import type { EquipmentListing, FarmerProfile, UiLang } from '../types';

const EQ_CATEGORIES: Array<'All' | EquipmentListing['category']> = [
  'All',
  'Tractor',
  'Harvester',
  'Tillage',
  'Drone & Spray',
  'Sowing',
];

interface EquipmentViewProps {
  uiLang: UiLang;
  profile: FarmerProfile;
  equipment: EquipmentListing[];
  showShareModal: boolean;
  onToggleShareModal: (open: boolean) => void;
  onAddEquipment: (payload: Partial<EquipmentListing>) => Promise<void>;
  onBookEquipment: (
    id: string,
    hours: number,
    bookingDate: string
  ) => Promise<{ equipmentName: string; hours: number; totalCost: number; bookingDate: string }>;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({
  uiLang,
  profile,
  equipment,
  showShareModal,
  onToggleShareModal,
  onAddEquipment,
  onBookEquipment,
}) => {
  const [category, setCategory] = useState<'All' | EquipmentListing['category']>('All');
  const [bookingItem, setBookingItem] = useState<EquipmentListing | null>(null);
  const [bookingHours, setBookingHours] = useState(4);
  const [bookingDate, setBookingDate] = useState('2026-11-23');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [confirmationBanner, setConfirmationBanner] = useState<string | null>(null);

  // Add equipment form state
  const [eqName, setEqName] = useState('');
  const [eqCat, setEqCat] = useState<EquipmentListing['category']>('Tractor');
  const [rateHour, setRateHour] = useState(800);
  const [hpSpec, setHpSpec] = useState('');
  const [adding, setAdding] = useState(false);

  const filtered = useMemo(() => {
    return equipment.filter((e) => category === 'All' || e.category === category);
  }, [equipment, category]);

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingItem) return;
    setBookingBusy(true);
    try {
      const result = await onBookEquipment(bookingItem.id, bookingHours, bookingDate);
      setConfirmationBanner(
        `Booking confirmed: ${result.equipmentName} for ${result.hours} hrs on ${result.bookingDate} — Total ₹${result.totalCost.toLocaleString('en-IN')}.`
      );
      setBookingItem(null);
    } finally {
      setBookingBusy(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqName.trim()) return;
    setAdding(true);
    try {
      await onAddEquipment({
        name: eqName,
        category: eqCat,
        ownerName: profile.name,
        district: profile.district,
        village: profile.village,
        ratePerHour: rateHour,
        ratePerDay: rateHour * 7,
        hpOrSpec: hpSpec || 'Maintained agricultural equipment',
      });
      setEqName('');
      setHpSpec('');
      onToggleShareModal(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-200/80">
          <div>
            <h1 className="font-display text-2xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? 'பகிர்வு வேளாண் இயந்திரங்கள் & கருவிகள்'
                : 'Shared Agricultural Equipment Platform'}
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-2xl">
              {uiLang === 'ta'
                ? 'லட்சக்கணக்கில் கடன் வாங்கி இயந்திரம் வாங்காமல், அருகிலுள்ள விவசாயிகள் மற்றும் FPO குழுக்களிடம் மணி நேர வாடகைக்கு டிராக்டர், அறுவடை இயந்திரம், ட்ரோன் பெறுங்கள்.'
                : 'Solve high capital investment: rent verified tractors, combine harvesters, transplanters, and spray drones by the hour from neighboring farmers and FPOs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggleShareModal(!showShareModal)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {showShareModal ? 'Close Form' : 'Share Your Equipment'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5">
          <div>
            <p className="text-xs text-stone-500">Machinery Ready Nearby</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
              {equipment.length} units
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">Capital Purchase Avoided per Farmer</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-800 mt-1">
              ₹6.8L – ₹24L
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">Shared Community Bookings</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
              {equipment.reduce((s, e) => s + e.bookingsCount, 0)} sessions
            </p>
          </div>
        </div>
      </section>

      {confirmationBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{confirmationBanner}</span>
        </div>
      )}

      {showShareModal && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-stone-900 mb-4">
            List Your Idle Farm Machinery for Community Rental
          </h2>
          <form onSubmit={handleAddSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Equipment Name & Model
              </label>
              <input
                type="text"
                required
                placeholder="e.g., John Deere 5050D + 5-Tyne Cultivator"
                value={eqName}
                onChange={(e) => setEqName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Category</label>
              <select
                value={eqCat}
                onChange={(e) => setEqCat(e.target.value as EquipmentListing['category'])}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {EQ_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Hourly Rate (₹ / hr)
              </label>
              <input
                type="number"
                min="100"
                value={rateHour}
                onChange={(e) => setRateHour(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Specifications & Attachments
              </label>
              <input
                type="text"
                placeholder="e.g., 50 HP · Includes operator & diesel · Wet/Dry soil ready"
                value={hpSpec}
                onChange={(e) => setHpSpec(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div className="flex items-end justify-end gap-2">
              <button
                type="submit"
                disabled={adding}
                className="w-full px-4 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {adding ? 'Listing...' : 'Publish Equipment'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Segmented Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
        {EQ_CATEGORIES.map((cat) => (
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

      {/* Equipment List Table / Structured Rows */}
      <section className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-200">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="space-y-1.5 max-w-2xl">
              <div className="text-xs text-stone-500 flex flex-wrap items-center gap-2">
                <span className="font-medium text-stone-800">{item.category}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {item.village}, {item.district}
                </span>
                <span aria-hidden="true">·</span>
                <span>Owner: {item.ownerName}</span>
              </div>

              <h3 className="font-display text-lg font-semibold text-stone-900 flex items-center gap-2">
                <Tractor className="w-4 h-4 text-emerald-800 shrink-0" />
                {item.name}
              </h3>

              <p className="text-xs text-stone-600">{item.hpOrSpec}</p>

              <p className="text-xs text-emerald-800 font-medium">
                Avoids ₹{item.purchaseCostSavedLakhs.toFixed(1)} Lakhs ownership purchase · Next
                slot: <span className="font-mono tabular-nums">{item.nextAvailableDate}</span> ·{' '}
                <span className="font-mono tabular-nums">{item.bookingsCount}</span> farmer bookings
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-6 shrink-0">
              <div className="text-left lg:text-right">
                <p className="font-mono tabular-nums text-xl font-bold text-stone-900">
                  ₹{item.ratePerHour.toLocaleString('en-IN')}
                  <span className="text-xs font-sans font-normal text-stone-500"> / hr</span>
                </p>
                <p className="font-mono tabular-nums text-xs text-stone-500 mt-0.5">
                  ₹{item.ratePerDay.toLocaleString('en-IN')} / full day
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setBookingItem(item);
                  setBookingHours(4);
                  setBookingDate(item.nextAvailableDate);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Calendar className="w-3.5 h-3.5" />
                Book Slot
              </button>
            </div>
          </div>
        ))}
      </section>

      {bookingItem && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div>
              <p className="text-xs text-stone-500">Shared Equipment Booking</p>
              <h3 className="font-display text-lg font-bold text-stone-900 mt-1">
                {bookingItem.name}
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                {bookingItem.ownerName} · {bookingItem.village}, {bookingItem.district}
              </p>
            </div>

            <form onSubmit={handleBookSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Field Date
                  </label>
                  <input
                    type="date"
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Hours Needed
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={bookingHours}
                    onChange={(e) => setBookingHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>
              </div>

              <div className="p-4 bg-[#F6F7F4] rounded-lg flex items-center justify-between text-sm">
                <span className="text-stone-600">Estimated Rental Cost</span>
                <span className="font-mono tabular-nums font-bold text-stone-900">
                  ₹{(bookingHours * bookingItem.ratePerHour).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setBookingItem(null)}
                  className="px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingBusy}
                  className="px-5 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  {bookingBusy ? 'Booking...' : 'Confirm Rental'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
