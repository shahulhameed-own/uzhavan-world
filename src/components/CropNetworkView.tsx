import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Search,
  TrendingUp,
  Users,
  Volume2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AiPriceForecast,
  CropDistributionStat,
  FarmerProfile,
  FarmerSowingEntry,
  RegionalLanguage,
  UiLang,
} from '../types';
import { speakForFarmer } from '../utils/speech';

const SEASONAL_CROP_LIST = [
  'Rice (Samba / Ponni)',
  'Turmeric',
  'Banana (Poovan / Nendran)',
  'Black Gram (Urad)',
  'Groundnut',
  'Sugarcane',
  'Small Onion (Shallots)',
  'Cotton',
  'Maize',
  'Tomato',
];

const SEASONS = [
  'Samba / Rabi (Oct–Feb)',
  'Kuruvai / Kharif (Jun–Sep)',
  'Navarai / Summer (Mar–May)',
];

interface CropNetworkViewProps {
  uiLang: UiLang;
  profile: FarmerProfile;
  districts: Array<{ name: string; tamilName: string }>;
  sowingNetwork: FarmerSowingEntry[];
  onSubmitPledge: (payload: {
    crop: string;
    acres: number;
    bioNote: string;
    district: string;
    village: string;
    season: string;
    farmerName: string;
  }) => Promise<void>;
}

export const CropNetworkView: React.FC<CropNetworkViewProps> = ({
  uiLang,
  profile,
  districts,
  sowingNetwork,
  onSubmitPledge,
}) => {
  const [selectedCrop, setSelectedCrop] = useState(profile.cropType);
  const [acres, setAcres] = useState(profile.farmAreaAcres);
  const [season, setSeason] = useState(profile.season || SEASONS[0]);
  const [bioNote, setBioNote] = useState(profile.bioNote);
  const [savingBio, setSavingBio] = useState(false);
  const [bioSavedToast, setBioSavedToast] = useState<string | null>(null);

  const [forecastLang, setForecastLang] = useState<RegionalLanguage>(
    profile.preferredLanguage || 'Tamil'
  );
  const [forecast, setForecast] = useState<AiPriceForecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Compute Tamil Nadu regional sowing share distribution
  const distribution = useMemo<CropDistributionStat[]>(() => {
    const totalFarmers = Math.max(1, sowingNetwork.length);
    const map = new Map<string, { count: number; acres: number }>();
    for (const crop of SEASONAL_CROP_LIST) {
      map.set(crop, { count: 0, acres: 0 });
    }
    for (const entry of sowingNetwork) {
      const current = map.get(entry.crop) || { count: 0, acres: 0 };
      current.count += 1;
      current.acres += entry.acres;
      map.set(entry.crop, current);
    }

    return Array.from(map.entries())
      .map(([crop, info]) => {
        const sharePercent = Number(((info.count / totalFarmers) * 100).toFixed(1));
        const status: CropDistributionStat['status'] =
          sharePercent >= 22 ? 'Oversupplied' : sharePercent >= 13 ? 'Balanced' : 'Recommended';
        return {
          crop,
          farmerCount: info.count,
          totalAcres: Number(info.acres.toFixed(1)),
          sharePercent,
          status,
        };
      })
      .sort((a, b) => b.farmerCount - a.farmerCount);
  }, [sowingNetwork]);

  const selectedCropStat = useMemo(() => {
    return (
      distribution.find((d) => d.crop === selectedCrop) || {
        crop: selectedCrop,
        farmerCount: 0,
        totalAcres: 0,
        sharePercent: 0,
        status: 'Recommended' as const,
      }
    );
  }, [distribution, selectedCrop]);

  const underplantedAlternatives = useMemo(() => {
    return distribution
      .filter((d) => d.crop !== selectedCrop && d.status === 'Recommended')
      .sort((a, b) => a.farmerCount - b.farmerCount)
      .slice(0, 4);
  }, [distribution, selectedCrop]);

  const filteredDirectory = useMemo(() => {
    return sowingNetwork.filter((entry) => {
      const matchesDistrict = districtFilter === 'All' || entry.district === districtFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        entry.farmerName.toLowerCase().includes(q) ||
        entry.crop.toLowerCase().includes(q) ||
        entry.village.toLowerCase().includes(q) ||
        entry.bioNote.toLowerCase().includes(q);
      return matchesDistrict && matchesQuery;
    });
  }, [sowingNetwork, districtFilter, searchQuery]);

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBio(true);
    setBioSavedToast(null);
    try {
      await onSubmitPledge({
        crop: selectedCrop,
        acres,
        bioNote,
        district: profile.district,
        village: profile.village,
        season,
        farmerName: profile.name,
      });
      setBioSavedToast(
        uiLang === 'ta'
          ? `உங்கள் விதைப்பு விவரம் (${selectedCrop}) தமிழ்நாடு விவசாயிகள் வரைபடத்தில் புதுப்பிக்கப்பட்டது.`
          : `Your sowing bio (${selectedCrop} · ${acres} acres) is now live on the Tamil Nadu Farmer Chart.`
      );
    } finally {
      setSavingBio(false);
    }
  };

  const handleRunPriceForecast = async () => {
    setForecastLoading(true);
    setForecastError(null);
    try {
      const res = await fetch('/api/ai/price-forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop: selectedCrop,
          district: profile.district,
          season,
          sowingSharePercent: selectedCropStat.sharePercent,
          totalFarmersForCrop: selectedCropStat.farmerCount,
          totalRegionalFarmers: sowingNetwork.length,
          underplantedCrops: underplantedAlternatives.map((u) => u.crop),
          language: forecastLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI price forecast.');
      }
      setForecast(data as AiPriceForecast);
      if (data.verdictSummary) {
        speakForFarmer(data.verdictSummary, 'Tamil');
      }
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Unable to fetch AI forecast.');
    } finally {
      setForecastLoading(false);
    }
  };

  const barColorForStatus = (status: CropDistributionStat['status'], isSelected: boolean) => {
    if (status === 'Oversupplied') return isSelected ? '#B91C1C' : '#DC2626';
    if (status === 'Balanced') return isSelected ? '#B45309' : '#D97706';
    return isSelected ? '#14532D' : '#16A34A';
  };

  return (
    <div className="space-y-8">
      {/* Top 2-Column Split: Farmer Sowing Bio Pledge + Instant Oversupply Recommendation */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? 'உங்கள் பயிர் விதைப்பு விவரம் (Bio)'
                : 'Update Your Sowing Bio'}
            </h1>
            <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">
              {uiLang === 'ta'
                ? 'நீங்கள் விதைக்க திட்டமிடும் பயிரை பதிவிட்டால், தமிழ்நாடு முழுவதும் எத்தனை விவசாயிகள் அதே பயிரை தேர்ந்தெடுத்துள்ளனர் என்பதை உடனே காணலாம்.'
                : 'Declare which crop you plan to seed this season. Connected Tamil Nadu farmers see the live chart together to prevent market glut and price crashes.'}
            </p>

            <form onSubmit={handleSaveBio} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Crop You Plan to Seed
                </label>
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                >
                  {SEASONAL_CROP_LIST.map((crop) => (
                    <option key={crop} value={crop}>
                      {crop}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Season
                  </label>
                  <select
                    value={season}
                    onChange={(e) => setSeason(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                  >
                    {SEASONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Planned Area (Acres)
                  </label>
                  <input
                    type="number"
                    min="0.25"
                    step="0.25"
                    value={acres}
                    onChange={(e) => setAcres(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Farmer Sowing Bio Note (Visible to TN Farmers)
                </label>
                <textarea
                  rows={2}
                  value={bioNote}
                  onChange={(e) => setBioNote(e.target.value)}
                  placeholder="e.g., Seeding Ponni Rice across 4.5 acres in Kumbakonam using SRI method..."
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>

              <button
                type="submit"
                disabled={savingBio}
                className="w-full px-4 py-2.5 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {savingBio
                  ? 'Updating Network...'
                  : uiLang === 'ta'
                    ? 'விதைப்பு பயோவை பதிவேற்று'
                    : 'Publish Sowing Bio to TN Network'}
              </button>

              {bioSavedToast && (
                <p className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {bioSavedToast}
                </p>
              )}
            </form>
          </div>
        </div>

        {/* Smart Crop Saturation Verdict + Live Regional Sowing Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-stone-200/80">
              <div>
                <h2 className="font-display text-lg font-semibold text-stone-900">
                  {uiLang === 'ta'
                    ? 'தமிழ்நாடு விவசாயிகள் பயிர் தேர்வு வரைபடம்'
                    : 'Tamil Nadu Farmer Crop Selection Chart'}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Connected farmers: <span className="font-mono tabular-nums">{sowingNetwork.length}</span>{' '}
                  · Season: {season}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-stone-600">
                <span className="text-emerald-700 font-medium">Low (&lt;13% Good)</span>
                <span>·</span>
                <span className="text-amber-700 font-medium">Balanced</span>
                <span>·</span>
                <span className="text-red-700 font-medium">Oversupplied (≥22%)</span>
              </div>
            </div>

            {/* Instant Smart Verdict Strip for Selected Crop */}
            <div className="my-4 p-4 rounded-lg bg-[#F6F7F4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {selectedCropStat.status === 'Oversupplied' ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="text-red-700">
                        OVERSUPPLIED ({selectedCropStat.sharePercent}% of Tamil Nadu farmers chose{' '}
                        {selectedCrop})
                      </span>
                    </>
                  ) : selectedCropStat.status === 'Balanced' ? (
                    <>
                      <TrendingUp className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="text-amber-700">
                        MODERATE COMPETITION ({selectedCropStat.sharePercent}% share)
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="text-emerald-800">
                        YES — GOOD CHOICE! Only {selectedCropStat.sharePercent}% chose {selectedCrop}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  {selectedCropStat.status === 'Oversupplied'
                    ? uiLang === 'ta'
                      ? `இந்த பருவத்தில் அதிக விவசாயிகள் ${selectedCrop} விதைப்பதால் அறுவடை நேரத்தில் விலை குறைய வாய்ப்புள்ளது. குறைந்த போட்டி உள்ள மாற்று பயிரை தேர்ந்தெடுக்கவும்:`
                      : `Heavy planting of ${selectedCrop} risks a mandi price drop at harvest. Consider switching to under-planted seasonal crops below:`
                    : uiLang === 'ta'
                      ? `${selectedCrop} பயிரை குறைவான விவசாயிகளே தேர்வு செய்துள்ளதால் சந்தையில் நல்ல விலை கிடைக்க வாய்ப்பு அதிகம்.`
                      : `Low regional saturation for ${selectedCrop} indicates strong expected buyer demand and stable harvest prices.`}
                </p>
              </div>

              {selectedCropStat.status !== 'Recommended' && underplantedAlternatives.length > 0 && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  {underplantedAlternatives.slice(0, 2).map((alt) => (
                    <button
                      key={alt.crop}
                      type="button"
                      onClick={() => {
                        setSelectedCrop(alt.crop);
                        setBioNote(
                          `Switched to ${alt.crop} (${alt.sharePercent}% TN share) for better seasonal harvest price.`
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-stone-300 hover:border-emerald-800 text-stone-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      Try {alt.crop.split(' ')[0]} ({alt.sharePercent}%)
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Live Horizontal/Vertical Bar Chart of Tamil Nadu Farmers per Crop */}
            <div className="h-[245px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distribution}
                  margin={{ top: 8, right: 12, left: -18, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                  <XAxis
                    dataKey="crop"
                    tick={{ fontSize: 11, fill: '#57534E' }}
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={54}
                    tickFormatter={(v: string) => (v.length > 13 ? `${v.slice(0, 12)}…` : v)}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#78716C' }} allowDecimals={false} />
                  <Tooltip
                    formatter={(value: unknown, _name: unknown, props: { payload?: CropDistributionStat }) => [
                      `${value} farmers (${props.payload?.sharePercent ?? 0}% · ${props.payload?.totalAcres ?? 0} ac)`,
                      props.payload?.status ?? 'Count',
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#D6D3D1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="farmerCount" radius={[4, 4, 0, 0]}>
                    {distribution.map((entry) => (
                      <Cell
                        key={entry.crop}
                        fill={barColorForStatus(entry.status, entry.crop === selectedCrop)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* AI Market Price Forecasting Section */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-stone-200">
          <div>
            <h2 className="font-display text-xl font-semibold text-stone-900">
              {uiLang === 'ta'
                ? 'AI சந்தை விலை முன்னறிவிப்பு & மாற்று பயிர் ஆலோசனை'
                : 'AI-Based Market Price Forecasting'}
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Forecasts 4-month harvest mandi vs direct-sale price for{' '}
              <span className="font-medium text-stone-900">{selectedCrop}</span> in{' '}
              {profile.district} using live farmer sowing density.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              value={forecastLang}
              onChange={(e) => setForecastLang(e.target.value as RegionalLanguage)}
              aria-label="Price forecast language"
              className="px-3 py-2 text-sm bg-stone-50 border border-stone-300 rounded-lg text-stone-800 focus:outline-none focus:border-emerald-800"
            >
              <option value="Tamil">தமிழ் (Tamil)</option>
              <option value="English">English</option>
              <option value="Hindi">हिन्दी (Hindi)</option>
              <option value="Telugu">తెలుగు (Telugu)</option>
            </select>

            <button
              type="button"
              onClick={handleRunPriceForecast}
              disabled={forecastLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {forecastLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <TrendingUp className="w-4 h-4" />
              )}
              {forecastLoading ? 'Forecasting Prices...' : 'Run AI Price Forecast'}
            </button>
          </div>
        </div>

        {forecastError && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            {forecastError}
          </div>
        )}

        {!forecast && !forecastLoading && !forecastError && (
          <div className="py-10 text-center max-w-xl mx-auto">
            <p className="text-sm text-stone-600">
              Click <span className="font-semibold text-stone-900">Run AI Price Forecast</span> to
              project harvest prices per quintal for{' '}
              <span className="font-semibold text-stone-900">{selectedCrop}</span> and compare
              higher-margin alternative seasonal crops.
            </p>
          </div>
        )}

        {forecastLoading && (
          <div className="py-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 bg-stone-100 rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {forecast && !forecastLoading && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-6 border-b border-stone-200/80">
              <div>
                <p className="text-xs text-stone-500">Current Mandi Price</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
                  ₹{forecast.currentMandiPricePerQuintal.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-sans font-normal text-stone-500">/ quintal</span>
                </p>
              </div>

              <div>
                <p className="text-xs text-stone-500">Projected Harvest Mandi Price</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-stone-900 mt-1">
                  ₹{forecast.projectedHarvestPricePerQuintal.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-sans font-normal text-stone-500">/ quintal</span>
                </p>
              </div>

              <div>
                <p className="text-xs text-stone-500">Direct Farm-to-Customer Potential</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-800 mt-1">
                  ₹{forecast.directSalePricePerQuintal.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-sans font-normal text-stone-500">/ quintal</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-stone-500">
                    Verdict: <span className="text-stone-900">{forecast.verdict}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => speakForFarmer(forecast.verdictSummary, 'Tamil')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-900 hover:bg-emerald-800 text-white rounded-md transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {uiLang === 'ta' ? 'தமிழில் கேள் (Speak Tamil)' : 'Speak in Tamil (தமிழில் கேள்)'}
                  </button>
                </div>
                <p className="text-sm text-stone-800 leading-relaxed mb-5">
                  {forecast.verdictSummary}
                </p>

                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={forecast.monthlyProjection}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#57534E' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#78716C' }} />
                      <Tooltip
                        formatter={(val: unknown) => [`₹${Number(val).toLocaleString('en-IN')}/qtl`]}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#D6D3D1',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="forecastPrice"
                        name="AI Forecast (₹/qtl)"
                        stroke="#166534"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="historicalAvg"
                        name="5-Yr Avg (₹/qtl)"
                        stroke="#A8A29E"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-stone-900 mb-3">
                    Recommended Alternative Seasonal Crops
                  </h3>
                  <div className="divide-y divide-stone-200/80">
                    {forecast.alternativeCrops.map((alt, i) => (
                      <div key={i} className="py-3 first:pt-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-900">{alt.crop}</span>
                          <span className="text-xs font-mono tabular-nums text-emerald-800 font-medium">
                            {alt.expectedMarginPerAcre}
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 mt-1 leading-relaxed">{alt.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-200/80">
                  <h3 className="text-xs font-semibold text-stone-500 mb-2">
                    Price Protection Strategy
                  </h3>
                  <ul className="space-y-1.5">
                    {forecast.advisoryNotes.map((note, idx) => (
                      <li key={idx} className="text-xs text-stone-700 leading-relaxed">
                        <span className="font-mono text-emerald-800 mr-1.5">0{idx + 1}.</span>
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Connected Tamil Nadu Farmers Bio Directory */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-stone-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-800" />
              {uiLang === 'ta'
                ? 'இணைக்கப்பட்ட தமிழ்நாடு விவசாயிகள் பட்டியல்'
                : 'Connected Tamil Nadu Farmers Sowing Feed'}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live regional crop bios helping farmers coordinate planting across districts
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search crop, village, farmer..."
                className="pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="Filter by Tamil Nadu district"
              className="px-3 py-1.5 text-xs bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
            >
              <option value="All">All Districts ({sowingNetwork.length})</option>
              {districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 text-xs text-stone-500">
                <th className="py-3 pr-4 font-medium">Farmer</th>
                <th className="py-3 px-4 font-medium">District · Village</th>
                <th className="py-3 px-4 font-medium">Crop Seeding</th>
                <th className="py-3 px-4 font-medium text-right">Area</th>
                <th className="py-3 pl-4 font-medium">Sowing Bio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {filteredDirectory.map((entry) => (
                <tr
                  key={entry.id}
                  className={
                    entry.isCurrentUser
                      ? 'bg-emerald-50/50 hover:bg-emerald-50'
                      : 'hover:bg-stone-50/80'
                  }
                >
                  <td className="py-3 pr-4 font-medium text-stone-900 whitespace-nowrap">
                    {entry.farmerName}
                    {entry.isCurrentUser && (
                      <span className="ml-2 text-xs text-emerald-800 font-normal">(You)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-stone-600 whitespace-nowrap">
                    {entry.district} · {entry.village}
                  </td>
                  <td className="py-3 px-4 font-medium text-stone-900 whitespace-nowrap">
                    {entry.crop}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-stone-700 whitespace-nowrap">
                    {entry.acres} ac
                  </td>
                  <td className="py-3 pl-4 text-xs text-stone-600 max-w-md">{entry.bioNote}</td>
                </tr>
              ))}
              {filteredDirectory.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-stone-500">
                    No farmers match your filter. Try selecting All Districts.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
