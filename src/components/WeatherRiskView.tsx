import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Cpu,
  Droplets,
  ExternalLink,
  Flame,
  Loader2,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AiRiskAnalysis,
  AlertLog,
  FarmerProfile,
  FusedDisasterPrediction,
  HardwareSensorReading,
  RegionalLanguage,
  RiskSeverity,
  UiLang,
  WeatherData,
} from '../types';
import type { WsConnectionState } from '../hooks/useRealtimeSensors';
import { speakForFarmer } from '../utils/speech';

const HERO_IMAGE = '/src/assets/images/hero_paddy_field_1795193329572.jpg';

const REGIONAL_LANGUAGES: RegionalLanguage[] = [
  'Tamil',
  'English',
  'Hindi',
  'Telugu',
  'Kannada',
  'Malayalam',
];

const SOIL_TYPES = [
  'Alluvial Delta Clay',
  'Red Loamy Soil',
  'Black Cotton Soil (Karisal)',
  'Sandy Loam',
  'Coastal Alluvial',
  'Red Gravelly Loam',
];

const GROWTH_STAGES = [
  'Land Preparation & Sowing',
  'Germination & Seedling (Day 1–25)',
  'Active Tillering / Vegetative (Day 26–65)',
  'Panicle Initiation / Flowering (Day 66–95)',
  'Grain Filling & Ripening (Day 96–120)',
  'Harvest Ready',
];

const CROP_OPTIONS = [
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

interface WeatherRiskViewProps {
  uiLang: UiLang;
  profile: FarmerProfile;
  districts: Array<{ name: string; tamilName: string; majorSoil: string }>;
  weather: WeatherData | null;
  weatherLoading: boolean;
  latestSensor: HardwareSensorReading | null;
  fusedPrediction: FusedDisasterPrediction | null;
  wsState: WsConnectionState;
  riskAnalysis: AiRiskAnalysis | null;
  riskLoading: boolean;
  riskError: string | null;
  alertLogs: AlertLog[];
  onRefreshWeather: (district: string) => void;
  onSaveProfile: (updated: Partial<FarmerProfile>) => Promise<void>;
  onRunRiskAnalysis: (language: RegionalLanguage) => Promise<void>;
  onOpenHardwareHub: () => void;
  onDispatchAlert: (payload: {
    channel: 'WhatsApp' | 'SMS' | 'Mobile App';
    recipient: string;
    language: RegionalLanguage;
    message: string;
  }) => Promise<{ waLink?: string; smsLink?: string } | void>;
}

function severityTextClass(severity: RiskSeverity): string {
  if (severity === 'Critical') return 'text-red-700 font-semibold';
  if (severity === 'High') return 'text-amber-700 font-semibold';
  if (severity === 'Moderate') return 'text-amber-600 font-medium';
  return 'text-emerald-700 font-medium';
}

export const WeatherRiskView: React.FC<WeatherRiskViewProps> = ({
  uiLang,
  profile,
  districts,
  weather,
  weatherLoading,
  latestSensor,
  fusedPrediction,
  wsState,
  riskAnalysis,
  riskLoading,
  riskError,
  alertLogs,
  onRefreshWeather,
  onSaveProfile,
  onRunRiskAnalysis,
  onOpenHardwareHub,
  onDispatchAlert,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [selectedLang, setSelectedLang] = useState<RegionalLanguage>(
    profile.preferredLanguage || 'Tamil'
  );
  const [formState, setFormState] = useState<FarmerProfile>(profile);
  const [dispatchBusy, setDispatchBusy] = useState<string | null>(null);
  const [dispatchFeedback, setDispatchFeedback] = useState<string | null>(null);
  const [recipientPhone, setRecipientPhone] = useState<string>(profile.phone);
  const [customAlertMsg, setCustomAlertMsg] = useState<string>('');
  const [lastLinks, setLastLinks] = useState<{ waLink?: string; smsLink?: string }>({});

  useEffect(() => {
    setRecipientPhone(profile.phone);
  }, [profile.phone]);

  useEffect(() => {
    const defaultMsg =
      riskAnalysis?.whatsappAlertText ||
      (uiLang === 'ta'
        ? `உழவன் உலகம் எச்சரிக்கை (${profile.district} - ${profile.cropType}): அடுத்த 3 மணி நேர மழை வாய்ப்பு ${fusedPrediction?.rainProbabilityNext3Hours ?? 25}%. மண் ஈரப்பதம் ${latestSensor?.soilMoisturePct ?? weather?.current.soilMoisturePct ?? 50}%. ${weather?.warnings[0]?.detail || 'வயல் வடிகால் வாய்க்காலை சரிபார்க்கவும்.'}`
        : `Uzhavan World Alert (${profile.district} · ${profile.cropType}): Next 3h rain chance ${fusedPrediction?.rainProbabilityNext3Hours ?? 25}%. Soil moisture ${latestSensor?.soilMoisturePct ?? weather?.current.soilMoisturePct ?? 50}%. ${weather?.warnings[0]?.detail || 'Check field bunds and drainage.'}`);
    setCustomAlertMsg(defaultMsg);
  }, [
    riskAnalysis,
    uiLang,
    profile.district,
    profile.cropType,
    fusedPrediction?.rainProbabilityNext3Hours,
    latestSensor?.soilMoisturePct,
    weather,
  ]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile(formState);
      if (formState.district !== profile.district) {
        onRefreshWeather(formState.district);
      }
      setEditingProfile(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSpeakWeatherSummary = () => {
    if (!weather) return;
    if (uiLang === 'ta') {
      const text = `${weather.district} மாவட்ட வானிலை தகவல். தற்போதைய வெப்பநிலை ${weather.current.temperature} டிகிரி. மண் ஈரப்பதம் ${latestSensor?.soilMoisturePct ?? weather.current.soilMoisturePct} சதவீதம். அடுத்த 7 நாட்களில் மொத்த மழை ${weather.totals.sevenDayRainMm} மில்லிமீட்டர். ${fusedPrediction?.tamilHeadline || ''}`;
      speakForFarmer(text, 'Tamil');
    } else {
      const text = `Weather report for ${weather.district}. Current temperature is ${weather.current.temperature} degrees Celsius. Soil moisture is ${latestSensor?.soilMoisturePct ?? weather.current.soilMoisturePct} percent. Expected 7 day rainfall is ${weather.totals.sevenDayRainMm} millimeters. ${fusedPrediction?.headline || ''}`;
      speakForFarmer(text, 'English');
    }
  };

  const handleChannelSend = async (channel: 'WhatsApp' | 'SMS' | 'Mobile App') => {
    const messageToSend =
      customAlertMsg.trim() ||
      `Uzhavan World Alert (${profile.district}): ${weather?.warnings[0]?.detail ?? 'Check field weather.'}`;

    setDispatchBusy(channel);
    setDispatchFeedback(null);
    try {
      const result = await onDispatchAlert({
        channel,
        recipient: recipientPhone || profile.phone,
        language: riskAnalysis?.language || selectedLang,
        message: messageToSend,
      });
      if (result && (result.waLink || result.smsLink)) {
        setLastLinks(result);
      } else {
        const digits = (recipientPhone || profile.phone).replace(/[^0-9]/g, '');
        const ten = digits.length >= 10 ? digits.slice(-10) : digits;
        setLastLinks({
          waLink: `https://wa.me/91${ten}?text=${encodeURIComponent(messageToSend)}`,
          smsLink: `sms:+91${ten}?body=${encodeURIComponent(messageToSend)}`,
        });
      }
      setDispatchFeedback(
        uiLang === 'ta'
          ? `${channel} எச்சரிக்கை செய்தி ${recipientPhone || profile.phone} எண்ணிற்கு உடனடியாக அனுப்பப்பட்டது!`
          : `Real-time ${channel} alert sent to ${recipientPhone || profile.phone} and saved to cloud!`
      );
    } finally {
      setDispatchBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Farm Field Overview Hero Banner + Live Weather Telemetry */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-stone-200 bg-stone-900 min-h-[280px] flex flex-col justify-end">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE}
              alt={`Irrigated ${profile.cropType} fields in ${profile.district}, Tamil Nadu`}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-emerald-900 to-stone-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/50 to-stone-950/20" />

          <div className="relative z-10 p-6 text-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-stone-200 flex flex-wrap items-center gap-2">
                <span>
                  {profile.village}, {profile.district}
                </span>
                <span aria-hidden="true">·</span>
                <span>{profile.soilType}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{profile.farmAreaAcres} acres</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakWeatherSummary}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                  {uiLang === 'ta' ? 'வானிலை குரலில் கேள்' : 'Listen to Weather'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormState(profile);
                    setEditingProfile((v) => !v);
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg backdrop-blur-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {editingProfile
                    ? uiLang === 'ta'
                      ? 'மூடு'
                      : 'Close'
                    : uiLang === 'ta'
                      ? 'வயல் விவரம் மாற்று'
                      : 'Change Farm Info'}
                </button>
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white max-w-2xl">
              {profile.cropType} — {profile.growthStage}
            </h1>

            <p className="text-sm text-stone-200 max-w-xl leading-relaxed">
              {uiLang === 'ta'
                ? 'உங்கள் வயல் சென்சார் மற்றும் வானிலை தகவலை வைத்து மழை, வெள்ளம், வறட்சி மற்றும் பூச்சி தாக்குதலை எளிய தமிழில் உடனுக்குடன் தெரிந்து கொள்ளுங்கள்.'
                : 'Simple, real-time rain, flood, drought, and crop safety guidance for your farm with voice read-aloud and instant SMS / WhatsApp alerts.'}
            </p>
          </div>
        </div>

        {/* Live Official Weather Summary Panel */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-stone-200/80">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900">
                  {uiLang === 'ta' ? 'இன்றைய வானிலை நிலை' : 'Today’s Farm Weather'}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {weather?.district || profile.district} ·{' '}
                  {weather?.current.conditionLabel || 'Loading...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRefreshWeather(profile.district)}
                disabled={weatherLoading}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 hover:text-stone-950 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
                {uiLang === 'ta' ? 'புதுப்பி' : 'Refresh'}
              </button>
            </div>

            {weatherLoading && !weather ? (
              <div className="grid grid-cols-2 gap-4 py-6">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 bg-stone-100 rounded-md animate-pulse" />
                ))}
              </div>
            ) : weather ? (
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 py-5">
                <div>
                  <p className="text-xs font-medium text-stone-600">
                    {uiLang === 'ta' ? 'வெப்பம் (Heat)' : 'Temperature'}
                  </p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                    {weather.current.temperature}°C
                  </p>
                  <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                    {uiLang === 'ta' ? 'அதிகபட்சம்' : 'Max'} {weather.totals.maxTempNext7Days}°C
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-stone-600">
                    {uiLang === 'ta' ? '7 நாள் மழை (Rain)' : '7-Day Rain'}
                  </p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                    {weather.totals.sevenDayRainMm} mm
                  </p>
                  <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                    {uiLang === 'ta' ? 'இப்போது' : 'Now'} {weather.current.precipitation} mm/hr
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-stone-600">
                    {uiLang === 'ta' ? 'காற்று & ஈரப்பதம்' : 'Humidity & Wind'}
                  </p>
                  <p className="font-mono tabular-nums text-lg font-bold text-stone-900 mt-1">
                    {weather.current.humidity}%{' '}
                    <span className="text-stone-400 font-normal">/</span>{' '}
                    {weather.current.windSpeed} km/h
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-stone-600">
                    {uiLang === 'ta' ? 'மண் ஈரப்பதம் (Soil Water)' : 'Soil Moisture'}
                  </p>
                  <p className="font-mono tabular-nums text-lg font-bold text-stone-900 mt-1">
                    {latestSensor?.soilMoisturePct ?? weather.current.soilMoisturePct}%
                  </p>
                  <p className="text-xs font-medium text-emerald-800 mt-0.5">
                    {(latestSensor?.soilMoisturePct ?? weather.current.soilMoisturePct) < 35
                      ? uiLang === 'ta'
                        ? 'மண் வறட்சி — நீர் பாய்ச்சவும்'
                        : 'Dry Soil — Turn On Water'
                      : (latestSensor?.soilMoisturePct ?? weather.current.soilMoisturePct) > 75
                        ? uiLang === 'ta'
                          ? 'அதிக ஈரம் — வடிகால் பார்க்கவும்'
                          : 'Wet Soil — Check Drainage'
                        : uiLang === 'ta'
                          ? 'நல்ல ஈரப்பதம் உள்ளது'
                          : 'Good Soil Water'}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {weather && (
            <div className="pt-4 border-t border-stone-200/80 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-600">
                {uiLang === 'ta' ? 'மாவட்டம் மாற்று:' : 'Change District:'}
              </span>
              <select
                value={profile.district}
                onChange={(e) => {
                  const chosen = districts.find((d) => d.name === e.target.value);
                  onSaveProfile({
                    district: e.target.value,
                    soilType: chosen?.majorSoil || profile.soilType,
                  });
                  onRefreshWeather(e.target.value);
                }}
                aria-label="Switch district weather"
                className="min-h-[38px] text-xs font-semibold text-stone-900 bg-stone-100 px-3 py-1.5 rounded-lg border border-stone-300 focus:outline-none focus:border-emerald-800"
              >
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.tamilName})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Simple Farmer Field Sensor Strip */}
      {latestSensor && fusedPrediction && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-stone-200/80">
            <div>
              <div className="text-xs text-stone-600 flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      wsState === 'connected' ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  {uiLang === 'ta' ? 'நேரடி வயல் சென்சார் இயங்குகிறது' : 'Live Field Sensor Active'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {uiLang === 'ta' ? 'பாதுகாப்பு நிலை:' : 'Safety Status:'}{' '}
                  <strong
                    className={
                      fusedPrediction.overallLevel === 'Emergency'
                        ? 'text-red-700'
                        : fusedPrediction.overallLevel === 'Warning'
                          ? 'text-amber-700'
                          : 'text-emerald-800'
                    }
                  >
                    {fusedPrediction.overallLevel}
                  </strong>
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                {uiLang === 'ta' ? fusedPrediction.tamilHeadline : fusedPrediction.headline}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  speakForFarmer(
                    uiLang === 'ta'
                      ? `${fusedPrediction.tamilHeadline}. அடுத்த 3 மணி நேர மழை வாய்ப்பு ${fusedPrediction.rainProbabilityNext3Hours} சதவீதம். மண் ஈரப்பதம் ${latestSensor.soilMoisturePct} சதவீதம். வயல் நீர்மட்டம் ${latestSensor.waterLevelCm} சென்டிமீட்டர்.`
                      : `${fusedPrediction.headline}. Next 3 hours rain chance is ${fusedPrediction.rainProbabilityNext3Hours} percent. Soil moisture is ${latestSensor.soilMoisturePct} percent. Field water level is ${latestSensor.waterLevelCm} centimeters.`,
                    uiLang === 'ta' ? 'Tamil' : 'English'
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                {uiLang === 'ta' ? 'சென்சார் குரலில் கேள்' : 'Listen to Sensor'}
              </button>

              <button
                type="button"
                onClick={onOpenHardwareHub}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                <Cpu className="w-3.5 h-3.5" />
                {uiLang === 'ta' ? 'சென்சார் கருவி பக்கம்' : 'Field Sensor Page'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-5">
            <div>
              <p className="text-xs font-medium text-stone-600">
                {uiLang === 'ta' ? 'அடுத்த 3 மணி நேர மழை வாய்ப்பு' : 'Next 3h Rain Chance'}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                {fusedPrediction.rainProbabilityNext3Hours}%
              </p>
              <p className="text-xs text-stone-500 mt-0.5 truncate">
                {fusedPrediction.estimatedRainOnsetWindow}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-stone-600">
                {uiLang === 'ta' ? 'மண் ஈரப்பதம் (Soil Water)' : 'Land Soil Moisture'}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                {latestSensor.soilMoisturePct}%
              </p>
              <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                {uiLang === 'ta' ? 'மண் வெப்பம்' : 'Soil Temp'} {latestSensor.soilTempC}°C
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-stone-600">
                {uiLang === 'ta' ? 'வயல் மழை & நீர்மட்டம்' : 'Live Rain & Water Level'}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                {latestSensor.rainRateMmHr} mm/h
              </p>
              <p
                className={`text-xs font-mono tabular-nums mt-0.5 ${
                  latestSensor.waterLevelCm >= 20 ? 'text-red-700 font-bold' : 'text-stone-500'
                }`}
              >
                {uiLang === 'ta' ? 'நீர்மட்டம்' : 'Water Level'} {latestSensor.waterLevelCm} cm
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-stone-600">
                {uiLang === 'ta' ? 'காற்று வேகம் & மண் சத்து' : 'Wind & Soil Health'}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                {latestSensor.windSpeedKmh} km/h
              </p>
              <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                pH {latestSensor.soilPh} · NPK {latestSensor.nitrogenMgKg}/{latestSensor.phosphorusMgKg}/{latestSensor.potassiumMgKg}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Expandable Farmer Field Information Editor */}
      {editingProfile && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-stone-900 mb-1">
            {uiLang === 'ta'
              ? 'உங்கள் விவசாய நில விவரங்கள்'
              : 'Farmer & Crop Field Information'}
          </h2>
          <p className="text-sm text-stone-600 mb-5">
            {uiLang === 'ta'
              ? 'உங்கள் பெயர், போன் எண், மாவட்டம் மற்றும் பயிர் விவரங்களை இங்கே மாற்றலாம்.'
              : 'Update your phone number, district, and crop to receive personalized SMS & WhatsApp alerts.'}
          </p>

          <form onSubmit={handleProfileSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'விவசாயி பெயர்' : 'Farmer Name'}
              </label>
              <input
                type="text"
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'மாவட்டம்' : 'Tamil Nadu District'}
              </label>
              <select
                value={formState.district}
                onChange={(e) => {
                  const chosen = districts.find((d) => d.name === e.target.value);
                  setFormState({
                    ...formState,
                    district: e.target.value,
                    soilType: chosen?.majorSoil || formState.soilType,
                  });
                }}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.tamilName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'கிராமம் / ஊர்' : 'Village / Taluk'}
              </label>
              <input
                type="text"
                value={formState.village}
                onChange={(e) => setFormState({ ...formState, village: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'பயிர் வகை' : 'Crop Type'}
              </label>
              <select
                value={formState.cropType}
                onChange={(e) => setFormState({ ...formState, cropType: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {CROP_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'மண் வகை' : 'Soil Type'}
              </label>
              <select
                value={formState.soilType}
                onChange={(e) => setFormState({ ...formState, soilType: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'பயிர் வளர்ச்சி நிலை' : 'Current Crop Stage'}
              </label>
              <select
                value={formState.growthStage}
                onChange={(e) => setFormState({ ...formState, growthStage: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {GROWTH_STAGES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'விதைத்த தேதி' : 'Sowing Date'}
              </label>
              <input
                type="date"
                value={formState.sowingDate}
                onChange={(e) => setFormState({ ...formState, sowingDate: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'நில அளவு (ஏக்கர்)' : 'Farm Area (Acres)'}
              </label>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={formState.farmAreaAcres}
                onChange={(e) =>
                  setFormState({ ...formState, farmAreaAcres: Number(e.target.value) })
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {uiLang === 'ta' ? 'போன் எண் (SMS & WhatsApp)' : 'WhatsApp / SMS Phone'}
              </label>
              <input
                type="text"
                value={formState.phone}
                onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div className="md:col-span-3 flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-stone-700 hover:text-stone-950"
              >
                {uiLang === 'ta' ? 'ரத்து' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {savingProfile
                  ? uiLang === 'ta'
                    ? 'சேமிக்கிறது...'
                    : 'Saving...'
                  : uiLang === 'ta'
                    ? 'விவரங்களை சேமி'
                    : 'Save Farm Info'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Real-Time SMS & WhatsApp Farmer Alert Center (Prominent & Easy to Use) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                {uiLang === 'ta'
                  ? 'நேரடி SMS மற்றும் WhatsApp எச்சரிக்கை அனுப்பு'
                  : 'Real-Time SMS & WhatsApp Message Center'}
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                {uiLang === 'ta'
                  ? 'ஒரே அழுத்தத்தில் விவசாயி போனிற்கு நேரடி SMS, WhatsApp மற்றும் ஆப் எச்சரிக்கை அனுப்பலாம்.'
                  : 'Send real-time SMS, WhatsApp, and live app alerts immediately to any farmer phone number.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                speakForFarmer(
                  customAlertMsg,
                  (riskAnalysis?.language || selectedLang) === 'Tamil' ? 'Tamil' : 'English'
                )
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg transition-colors"
            >
              <Volume2 className="w-4 h-4 text-emerald-800" />
              {uiLang === 'ta' ? 'செய்தியை குரலில் கேள்' : 'Read Message Aloud'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                {uiLang === 'ta' ? 'விவசாயி மொபைல் எண்' : 'Farmer Mobile Number'}
              </label>
              <input
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="+91 98421 44120"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                {uiLang === 'ta' ? 'செய்தி மொழி' : 'Alert Language'}
              </label>
              <select
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value as RegionalLanguage)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-stone-50 border border-stone-300 rounded-lg text-stone-800 focus:outline-none focus:border-emerald-800"
              >
                {REGIONAL_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang === 'Tamil' ? 'தமிழ் (Tamil)' : lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              {uiLang === 'ta'
                ? 'அனுப்ப வேண்டிய எச்சரிக்கை செய்தி (மாற்றலாம்)'
                : 'Alert Message to Send (Editable)'}
            </label>
            <textarea
              rows={3}
              value={customAlertMsg}
              onChange={(e) => setCustomAlertMsg(e.target.value)}
              className="w-full p-3 text-sm bg-[#F6F7F4] border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-emerald-800 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleChannelSend('SMS')}
              disabled={dispatchBusy !== null}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white rounded-lg transition-colors"
            >
              <Phone className="w-4 h-4" />
              {dispatchBusy === 'SMS'
                ? uiLang === 'ta'
                  ? 'அனுப்புகிறது...'
                  : 'Sending SMS...'
                : uiLang === 'ta'
                  ? 'நேரடி SMS அனுப்பு'
                  : 'Send Real-Time SMS'}
            </button>

            <button
              type="button"
              onClick={() => handleChannelSend('WhatsApp')}
              disabled={dispatchBusy !== null}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              {dispatchBusy === 'WhatsApp'
                ? uiLang === 'ta'
                  ? 'அனுப்புகிறது...'
                  : 'Sending...'
                : uiLang === 'ta'
                  ? 'WhatsApp செய்தி அனுப்பு'
                  : 'Send WhatsApp Alert'}
            </button>

            <button
              type="button"
              onClick={() => handleChannelSend('Mobile App')}
              disabled={dispatchBusy !== null}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-50 text-stone-900 rounded-lg transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              {dispatchBusy === 'Mobile App'
                ? uiLang === 'ta'
                  ? 'அனுப்புகிறது...'
                  : 'Pushing...'
                : uiLang === 'ta'
                  ? 'ஆப் உடனடி செய்தி'
                  : 'Send Live App Msg'}
            </button>
          </div>

          {dispatchFeedback && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
              <p className="text-xs text-emerald-900 flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                {dispatchFeedback}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {lastLinks.waLink && (
                  <a
                    href={lastLinks.waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {uiLang === 'ta' ? 'போனில் WhatsApp திற' : 'Open directly in WhatsApp'}
                  </a>
                )}
                {lastLinks.smsLink && (
                  <a
                    href={lastLinks.smsLink}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-stone-800 hover:text-stone-950 underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {uiLang === 'ta' ? 'போன் SMS ஆப்பில் திற' : 'Open Phone SMS App'}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Real-Time Dispatched SMS / WhatsApp Log */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-200/80">
              <h2 className="font-display text-lg font-bold text-stone-900">
                {uiLang === 'ta' ? 'நேரடி செய்தி பதிவுகள்' : 'Live Sent Messages'}
              </h2>
              <span className="text-xs font-mono tabular-nums text-emerald-800 font-semibold">
                {alertLogs.length} {uiLang === 'ta' ? 'செய்திகள்' : 'messages'}
              </span>
            </div>

            <div className="divide-y divide-stone-200/80 max-h-[290px] overflow-y-auto mt-1">
              {alertLogs.map((log) => (
                <div key={log.id} className="py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-900">
                      {log.channel} → {log.recipient}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        speakForFarmer(
                          log.message,
                          log.language === 'Tamil' ? 'Tamil' : 'English'
                        )
                      }
                      className="inline-flex items-center gap-1 text-emerald-800 hover:text-emerald-950 font-semibold"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {uiLang === 'ta' ? 'கேள்' : 'Listen'}
                    </button>
                  </div>
                  <p className="text-xs text-stone-700 mt-1 leading-relaxed">{log.message}</p>
                  <p className="text-[11px] font-mono tabular-nums text-stone-400 mt-1">
                    {log.sentAt} · {log.status}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* AI Natural Risk Analysis in Tamil & Regional Languages with Voice Read-Aloud */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-stone-200">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? '5-அம்ச பயிர் பாதுகாப்பு ஆலோசனை (குரல் வசதியுடன்)'
                : '5-Point Crop Safety Advice (With Voice Read-Aloud)'}
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              {uiLang === 'ta'
                ? 'மழை/வெள்ளம், வறட்சி, வெப்பம், பூச்சி நோய் மற்றும் மண் ஈரப்பதம் குறித்த எளிய தமிழ் ஆலோசனை.'
                : 'One-tap crop protection steps in Tamil or your language, with voice read-aloud for every advice card.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onRunRiskAnalysis(selectedLang)}
              disabled={riskLoading || !weather}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {riskLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              {riskLoading
                ? uiLang === 'ta'
                  ? 'ஆய்வு செய்கிறது...'
                  : 'Checking Farm Risks...'
                : uiLang === 'ta'
                  ? 'பயிர் பாதுகாப்பு ஆலோசனை பெறு'
                  : 'Get Simple Crop Advice'}
            </button>
          </div>
        </div>

        {riskError && (
          <div className="mt-5 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{riskError}</span>
          </div>
        )}

        {!riskAnalysis && !riskLoading && !riskError && (
          <div className="py-8 text-center max-w-lg mx-auto">
            <p className="text-sm text-stone-700 font-medium">
              {uiLang === 'ta'
                ? 'உங்கள் பயிருக்கான மழை, வெள்ளம், வறட்சி மற்றும் பூச்சி தடுப்பு ஆலோசனையைப் பெற மேலே உள்ள பச்சை பொத்தானை அழுத்தவும்.'
                : 'Tap "Get Simple Crop Advice" above to get step-by-step instructions and listen in Tamil or English.'}
            </p>
          </div>
        )}

        {riskLoading && (
          <div className="py-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-36 bg-stone-100 rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {riskAnalysis && !riskLoading && (
          <div className="mt-6 space-y-6">
            <div className="pb-5 border-b border-stone-200/80 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="max-w-3xl">
                <div className="text-xs text-stone-500 flex items-center gap-2 mb-1.5">
                  <span>Language: {riskAnalysis.language}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Risk Level:{' '}
                    <span className={severityTextClass(riskAnalysis.overallStatus)}>
                      {riskAnalysis.overallStatus}
                    </span>
                  </span>
                </div>
                <p className="text-base text-stone-900 leading-relaxed font-semibold">
                  {riskAnalysis.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakForFarmer(riskAnalysis.summary, riskAnalysis.language)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                {uiLang === 'ta' ? 'முழு ஆலோசனையை கேள்' : 'Listen to Summary'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {riskAnalysis.risks.map((item, idx) => {
                const Icon =
                  idx === 0
                    ? CloudRain
                    : idx === 1
                      ? Droplets
                      : idx === 2
                        ? Flame
                        : idx === 3
                          ? AlertTriangle
                          : Wind;

                return (
                  <div
                    key={idx}
                    className="pt-4 border-t border-stone-200 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
                          <Icon className="w-3.5 h-3.5 text-stone-500" />
                          {item.category}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            speakForFarmer(
                              `${item.headline}. ${item.explanation}. ${item.actionSteps.join('. ')}`,
                              riskAnalysis.language
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          {uiLang === 'ta' ? 'கேள்' : 'Listen'}
                        </button>
                      </div>

                      <h3 className="font-display text-base font-bold text-stone-900 leading-snug">
                        {item.headline}
                      </h3>
                      <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">
                        {item.explanation}
                      </p>
                    </div>

                    <ul className="mt-3 pt-3 border-t border-stone-100 space-y-1.5">
                      {item.actionSteps.map((step, sIdx) => (
                        <li
                          key={sIdx}
                          className="text-xs text-stone-800 leading-relaxed flex items-start gap-2"
                        >
                          <span className="font-mono text-emerald-800 font-bold shrink-0">
                            0{sIdx + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 7-Day Weather Forecast Charts */}
      {weather && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-stone-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900">
                  {uiLang === 'ta'
                    ? 'அடுத்த 7 நாள் மழை மற்றும் வெப்பநிலை'
                    : '7-Day Rainfall & Temperature Forecast'}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {weather.district}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weather.daily} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 12, fill: '#57534E' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#78716C' }} unit="mm" />
                    <Tooltip />
                    <Bar dataKey="rainMm" name="Rain (mm)" fill="#166534" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weather.daily} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 12, fill: '#57534E' }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#78716C' }} unit="°" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="tempMax"
                      name="Max Temp (°C)"
                      stroke="#D97706"
                      fill="#FEF3C7"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-6">
            <h2 className="font-display text-lg font-bold text-stone-900 mb-3">
              {uiLang === 'ta' ? 'முக்கிய வானிலை குறிப்புகள்' : 'Important Weather Warnings'}
            </h2>
            <div className="divide-y divide-stone-200/80">
              {weather.warnings.map((w, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-stone-900">{w.type}</span>
                    <span className={`text-xs ${severityTextClass(w.severity)}`}>
                      {w.severity}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">{w.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
