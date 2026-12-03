import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CloudRain,
  Droplets,
  Loader2,
  Power,
  Send,
  Sliders,
  Thermometer,
  Volume2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ChatMessage,
  FarmerProfile,
  IrrigationZone,
  RegionalLanguage,
  UiLang,
  WeatherData,
} from '../types';
import { speakForFarmer } from '../utils/speech';

const DRIP_SENSOR_IMG = '/src/assets/images/smart_drip_sensor_1795193372531.jpg';

const QUICK_PROMPTS_EN = [
  'Best organic + NPK fertilizer schedule per acre for my crop?',
  'How to control rice leaf folder & stem borer naturally?',
  'My soil pH is slightly alkaline — how to restore soil health?',
  'Which drought-tolerant rotation crop suits next season?',
];

const QUICK_PROMPTS_TA = [
  'என் பயிருக்கு ஏக்கருக்கு சிறந்த உர அட்டவணை என்ன?',
  'நெல் இலை சுருட்டுப் புழு மற்றும் குருத்துப் பூச்சியை இயற்கையாக கட்டுப்படுத்துவது எப்படி?',
  'மண் வளத்தை அதிகரிக்க பசுந்தாள் உரம் & நுண்ணூட்டம் பரிந்துரைக்கவும்.',
  'அடுத்த பருவத்திற்கு குறைந்த நீரில் அதிக லாபம் தரும் பயிர் எது?',
];

interface IrrigationAiViewProps {
  uiLang: UiLang;
  profile: FarmerProfile;
  weather: WeatherData | null;
  zones: IrrigationZone[];
  onUpdateZone: (payload: {
    zoneId: string;
    moisturePct?: number;
    minThresholdPct?: number;
    targetMoisturePct?: number;
    autoMode?: boolean;
    valveOpen?: boolean;
    forecastRainMm?: number;
  }) => Promise<void>;
}

export const IrrigationAiView: React.FC<IrrigationAiViewProps> = ({
  uiLang,
  profile,
  weather,
  zones,
  onUpdateZone,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0]?.id || 'zone-1');
  const [updatingZoneId, setUpdatingZoneId] = useState<string | null>(null);

  const [assistantLang, setAssistantLang] = useState<RegionalLanguage>(
    profile.preferredLanguage || 'Tamil'
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      text:
        uiLang === 'ta'
          ? `வணக்கம் ${profile.name}! நான் உழவன் AI வேளாண் ஆலோசகர். உங்கள் ${profile.district} மாவட்ட ${profile.cropType} பயிருக்கான உரம், மண் வளம், பூச்சி கட்டுப்பாடு மற்றும் பயிர் தேர்வு குறித்து எதுவும் கேளுங்கள். கீழே உள்ள "குரலில் கேள்" பொத்தானை அழுத்தி என் பதிலைக் கேட்கலாம்.`
          : `Vanakkam ${profile.name}! I am Uzhavan AI, your farming assistant for ${profile.cropType} in ${profile.district}. Ask me anything about crop selection, balanced fertilizers, soil health, or pest control, and tap "Listen" to hear my reply spoken aloud.`,
      timestamp: 'Now',
    },
  ]);
  const [inputMsg, setInputMsg] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [autoSpeakTamil, setAutoSpeakTamil] = useState(true);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const activeZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const todayForecastRain = weather?.daily[0]?.rainMm ?? 0;

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const handleZoneAction = async (
    zoneId: string,
    patch: {
      moisturePct?: number;
      minThresholdPct?: number;
      targetMoisturePct?: number;
      autoMode?: boolean;
      valveOpen?: boolean;
    }
  ) => {
    setUpdatingZoneId(zoneId);
    try {
      await onUpdateZone({
        zoneId,
        ...patch,
        forecastRainMm: todayForecastRain,
      });
    } finally {
      setUpdatingZoneId(null);
    }
  };

  const sendAssistantMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputMsg('');
    setChatLoading(true);
    setChatError(null);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          profile,
          weather,
          language: assistantLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI Assistant could not answer right now.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);

      if (autoSpeakTamil && data.reply) {
        speakForFarmer(data.reply, 'Tamil');
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach Uzhavan AI.');
    } finally {
      setChatLoading(false);
    }
  };

  const activeFlowTotalLpm = zones.reduce((s, z) => s + (z.valveOpen ? z.flowRateLpm : 0), 0);
  const totalTodayLiters = zones.reduce((s, z) => s + z.todayLitersUsed, 0);

  return (
    <div className="space-y-8">
      {/* Top Split: IoT Sensor Hardware Banner + Live Field Telemetry */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-stone-200 bg-stone-900 min-h-[240px] flex flex-col justify-end">
          {!imgFailed ? (
            <img
              src={DRIP_SENSOR_IMG}
              alt="Solar-powered IoT soil moisture sensor and automated drip irrigation line"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-stone-900 to-stone-800" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/40 to-transparent" />

          <div className="relative z-10 p-6 text-white space-y-2">
            <h1 className="font-display text-2xl font-bold text-white">
              {uiLang === 'ta'
                ? 'தானியங்கி நீர் பாசனம் & AI ஆலோசகர்'
                : 'Simple Water Motor Control & AI Advisor'}
            </h1>
            <p className="text-sm text-stone-200 leading-relaxed max-w-lg">
              {uiLang === 'ta'
                ? 'மண் காய்ந்தால் தானாகவே நீரைத் திறக்கும். மழை வந்தால் தானாகவே மோட்டாரை நிறுத்தும்.'
                : 'Automatically turns water on when soil is dry and shuts off when rain arrives, or control valves manually with one tap.'}
            </p>
          </div>
        </div>

        {/* Live Telemetry Summary */}
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-stone-200/80">
              <h2 className="font-display text-lg font-bold text-stone-900">
                {uiLang === 'ta' ? 'இப்போதைய நீர் பாசன நிலை' : 'Live Water Flow Status'}
              </h2>
              <span className="text-xs font-semibold text-emerald-800 whitespace-nowrap">
                {activeFlowTotalLpm > 0
                  ? uiLang === 'ta'
                    ? 'நீர் பாய்கிறது (WATER ON)'
                    : 'WATER FLOWING'
                  : uiLang === 'ta'
                    ? 'மோட்டார் நிறுத்தம் (STANDBY)'
                    : 'STANDBY'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-5 py-5">
              <div>
                <p className="text-xs font-medium text-stone-600">
                  {uiLang === 'ta' ? 'நீர் வேகம்' : 'Water Speed'}
                </p>
                <p className="font-mono tabular-nums text-2xl font-bold text-emerald-800 mt-1">
                  {activeFlowTotalLpm} <span className="text-xs font-sans font-normal">L/min</span>
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-600">
                  {uiLang === 'ta' ? 'இன்று பாய்ந்த நீர்' : 'Water Used Today'}
                </p>
                <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                  {totalTodayLiters.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-sans font-normal">L</span>
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-600">
                  {uiLang === 'ta' ? 'இன்று மழை எதிர்பார்ப்பு' : 'Today Rain Forecast'}
                </p>
                <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                  {todayForecastRain.toFixed(1)}{' '}
                  <span className="text-xs font-sans font-normal">mm</span>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200/80 text-xs text-stone-600 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <CloudRain className="w-4 h-4 text-emerald-800 shrink-0" />
              {uiLang === 'ta'
                ? 'மழை எச்சரிக்கை வந்தால் பாசன வால்வு தானாக மூடப்படும்'
                : 'Water valves auto-close when heavy rain is detected'}
            </span>
          </div>
        </div>
      </section>

      {/* Sensor Zones Controller + Moisture Telemetry Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl divide-y divide-stone-200">
          {zones.map((zone) => {
            const isSelected = activeZone?.id === zone.id;
            const busy = updatingZoneId === zone.id;

            return (
              <div
                key={zone.id}
                onClick={() => setSelectedZoneId(zone.id)}
                className={`p-5 cursor-pointer transition-colors ${
                  isSelected ? 'bg-[#F6F7F4]/80' : 'hover:bg-stone-50/60'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-bold text-stone-900">
                        {zone.name}
                      </h3>
                      {zone.valveOpen && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
                          {uiLang === 'ta'
                            ? `நீர் பாய்கிறது (${zone.flowRateLpm} L/min)`
                            : `Flowing (${zone.flowRateLpm} L/min)`}
                        </span>
                      )}
                      {!zone.valveOpen && zone.rainDelayActive && (
                        <span className="text-xs font-bold text-amber-700">
                          {uiLang === 'ta' ? 'மழை பாதுகாப்பு நிறுத்தம்' : 'Rain-Delay Paused'}
                        </span>
                      )}
                      {!zone.valveOpen && !zone.rainDelayActive && (
                        <span className="text-xs text-stone-500">
                          {uiLang === 'ta' ? 'நிறுத்தப்பட்டுள்ளது' : 'Off / Standby'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-600 mt-0.5">{zone.crop}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleZoneAction(zone.id, { autoMode: !zone.autoMode });
                      }}
                      className={`min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                        zone.autoMode
                          ? 'bg-emerald-900 text-white'
                          : 'bg-stone-200 text-stone-800 hover:bg-stone-300'
                      }`}
                    >
                      {zone.autoMode
                        ? uiLang === 'ta'
                          ? 'தானியங்கி: ஆன்'
                          : 'Auto Mode: ON'
                        : uiLang === 'ta'
                          ? 'கைமுறை (Manual)'
                          : 'Manual Mode'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleZoneAction(zone.id, {
                          autoMode: false,
                          valveOpen: !zone.valveOpen,
                        });
                      }}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                        zone.valveOpen
                          ? 'bg-red-700 hover:bg-red-800 text-white'
                          : 'border border-stone-300 bg-white hover:bg-stone-100 text-stone-900'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      {zone.valveOpen
                        ? uiLang === 'ta'
                          ? 'நீர் நிறுத்து (STOP)'
                          : 'STOP WATER'
                        : uiLang === 'ta'
                          ? 'நீர் திற (START)'
                          : 'START WATER'}
                    </button>
                  </div>
                </div>

                {/* Soil Moisture Progress Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-stone-700 font-medium flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-emerald-800" />
                      {uiLang === 'ta' ? 'மண் ஈரப்பதம்' : 'Soil Moisture'}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-stone-900">
                      {zone.moisturePct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        zone.moisturePct < zone.minThresholdPct
                          ? 'bg-amber-600'
                          : 'bg-emerald-700'
                      }`}
                      style={{ width: `${zone.moisturePct}%` }}
                    />
                  </div>
                  <p className="text-xs text-stone-600 mt-2">{zone.lastActionNote}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Zone Calibration & Moisture History */}
        {activeZone && (
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center gap-2 pb-3 border-b border-stone-200/80">
                <Sliders className="w-4 h-4 text-emerald-800" />
                <h2 className="font-display text-base font-bold text-stone-900">
                  {uiLang === 'ta' ? `${activeZone.name} ஈரப்பதம் அமைப்பு` : `Adjust ${activeZone.name}`}
                </h2>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="text-stone-700 font-medium">
                      {uiLang === 'ta'
                        ? 'மண் ஈரப்பதம் சோதனை (Test Moisture)'
                        : 'Simulate Soil Moisture Reading'}
                    </label>
                    <span className="font-mono tabular-nums font-bold text-stone-900">
                      {activeZone.moisturePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={92}
                    value={activeZone.moisturePct}
                    onChange={(e) =>
                      handleZoneAction(activeZone.id, {
                        moisturePct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-800"
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs text-stone-500 mb-2 flex items-center justify-between">
                <span>{uiLang === 'ta' ? 'மண் ஈரப்பதம் வரலாறு (%)' : 'Soil Moisture Trend (%)'}</span>
                <span className="font-mono tabular-nums flex items-center gap-1">
                  <Thermometer className="w-3 h-3" /> {activeZone.soilTempC}°C
                </span>
              </p>
              <div className="h-[160px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={activeZone.history}
                    margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#78716C' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#78716C' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="moisture"
                      stroke="#166534"
                      fill="#DCFCE7"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated AI Farming Assistant with Voice Read-Aloud on Every Reply */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900 flex items-center gap-2">
              <Bot className="w-5 h-5 text-emerald-800" />
              {uiLang === 'ta'
                ? 'உழவன் AI வேளாண் ஆலோசகர் (குரல் வசதி)'
                : 'Uzhavan AI Farming Assistant (With Voice)'}
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              {uiLang === 'ta'
                ? 'உரம், பூச்சி மருந்து, மண் வளம் குறித்து கேள்வி கேட்டு பதிலை குரலில் கேளுங்கள்.'
                : 'Ask about fertilizers, pest control, or crops and tap "Listen" to hear the answer spoken aloud.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoSpeakTamil((v) => !v)}
              className={`min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                autoSpeakTamil
                  ? 'bg-emerald-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              {autoSpeakTamil
                ? uiLang === 'ta'
                  ? 'தானாக தமிழில் பேசு: ஆன்'
                  : 'Auto-Speak Tamil: ON'
                : uiLang === 'ta'
                  ? 'தானாக தமிழில் பேசு: ஆஃப்'
                  : 'Auto-Speak Tamil: OFF'}
            </button>

            <select
              value={assistantLang}
              onChange={(e) => setAssistantLang(e.target.value as RegionalLanguage)}
              aria-label="AI Assistant reply language"
              className="min-h-[42px] px-3 py-1.5 text-xs font-semibold bg-stone-50 border border-stone-300 rounded-lg text-stone-800 focus:outline-none focus:border-emerald-800 shrink-0"
            >
              <option value="Tamil">தமிழ் (Tamil)</option>
              <option value="English">English</option>
              <option value="Hindi">हिन्दी (Hindi)</option>
              <option value="Telugu">తెలుగు (Telugu)</option>
              <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
              <option value="Malayalam">മലയാളം (Malayalam)</option>
            </select>
          </div>
        </div>

        {/* Quick Topic Prompt Buttons */}
        <div className="flex flex-wrap gap-2 py-4 border-b border-stone-100">
          {(uiLang === 'ta' ? QUICK_PROMPTS_TA : QUICK_PROMPTS_EN).map((promptText, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendAssistantMessage(promptText)}
              disabled={chatLoading}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-stone-800 bg-[#F6F7F4] hover:bg-stone-200/80 rounded-lg transition-colors text-left"
            >
              {promptText}
            </button>
          ))}
        </div>

        {/* Chat Thread */}
        <div className="py-5 space-y-4 max-h-[380px] overflow-y-auto">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-emerald-900 text-white'
                    : 'bg-[#F6F7F4] text-stone-900'
                }`}
              >
                {msg.text}
                {msg.role === 'assistant' && (
                  <div className="mt-2.5 pt-2 border-t border-stone-200/80 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => speakForFarmer(msg.text, 'Tamil')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-900 hover:bg-emerald-800 text-white rounded-md transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {uiLang === 'ta' ? 'தமிழில் கேள் (Speak Tamil)' : 'Speak in Tamil (தமிழில் கேள்)'}
                    </button>
                  </div>
                )}
              </div>
              <span className="text-[11px] font-mono tabular-nums text-stone-400 mt-1 px-1">
                {msg.role === 'user' ? profile.name : 'Uzhavan AI'} · {msg.timestamp}
              </span>
            </div>
          ))}

          {chatLoading && (
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
              {uiLang === 'ta'
                ? 'AI பதில் தயாராகிறது...'
                : `Preparing farming advice in ${assistantLang}...`}
            </div>
          )}

          {chatError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {chatError}
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        {/* Chat Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendAssistantMessage(inputMsg);
          }}
          className="pt-4 border-t border-stone-200 flex items-center gap-3"
        >
          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            placeholder={
              uiLang === 'ta'
                ? 'உரம், பூச்சி நோய், மண் வளம் பற்றி இங்கே கேளுங்கள்...'
                : 'Type your farming question here...'
            }
            className="flex-1 min-h-[46px] px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
          />
          <button
            type="submit"
            disabled={chatLoading || !inputMsg.trim()}
            className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            {uiLang === 'ta' ? 'கேள்' : 'Ask AI'}
          </button>
        </form>
      </section>
    </div>
  );
};
