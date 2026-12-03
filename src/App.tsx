/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  LogIn,
  Menu,
  MessageSquare,
  Phone,
  Volume2,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Sidebar } from './components/Sidebar';
import { DisasterAlertBanner } from './components/DisasterAlertBanner';
import { WeatherRiskView } from './components/WeatherRiskView';
import { HardwareHubView } from './components/HardwareHubView';
import { CropNetworkView } from './components/CropNetworkView';
import { MarketplaceView } from './components/MarketplaceView';
import { EquipmentView } from './components/EquipmentView';
import { FinanceView } from './components/FinanceView';
import { IrrigationAiView } from './components/IrrigationAiView';
import { useRealtimeSensors } from './hooks/useRealtimeSensors';
import {
  auth,
  loadFarmerProfileFromFirestore,
  saveFarmerAlertToFirestore,
  saveFarmerProfileToFirestore,
  signInFarmerWithGoogle,
  signOutFarmer,
  subscribeToFarmerAlerts,
} from './lib/firebase';
import {
  speakForFarmer,
  stopSpeaking,
  subscribeSpeechState,
  type SpeechStatus,
} from './utils/speech';
import { UI_COPY } from './i18n';
import type {
  AiRiskAnalysis,
  AlertLog,
  EquipmentListing,
  FarmerProfile,
  FarmerSowingEntry,
  FusedDisasterPrediction,
  HardwareDevice,
  HardwareSensorReading,
  IrrigationZone,
  MarketplaceListing,
  NavTab,
  RealtimeWsEvent,
  RegionalLanguage,
  UiLang,
  WeatherData,
} from './types';

interface DistrictOption {
  name: string;
  tamilName: string;
  majorSoil: string;
}

const DEFAULT_PROFILE: FarmerProfile = {
  id: 'farmer-self',
  name: 'Selvamurugan K.',
  district: 'Thanjavur',
  village: 'Kumbakonam',
  phone: '+91 98421 44120',
  cropType: 'Rice (Samba / Ponni)',
  soilType: 'Alluvial Delta Clay',
  sowingDate: '2026-09-18',
  growthStage: 'Active Tillering (Day 62)',
  farmAreaAcres: 4.5,
  season: 'Samba / Rabi (Oct–Feb)',
  bioNote: 'Seeding ADT-45 & Ponni Rice in 4.5 acres using SRI spacing and drip bund water sensors.',
  preferredLanguage: 'Tamil',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('weather');
  const [uiLang, setUiLang] = useState<UiLang>('ta');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [alarmAudioEnabled, setAlarmAudioEnabled] = useState(false);

  // Firebase Auth & Cloud Firestore state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Real-time incoming SMS / WhatsApp popup toast
  const [liveIncomingAlert, setLiveIncomingAlert] = useState<AlertLog | null>(null);
  const [speechStatus, setSpeechStatus] = useState<SpeechStatus>('idle');

  useEffect(() => {
    return subscribeSpeechState((status) => {
      setSpeechStatus(status);
    });
  }, []);

  const [profile, setProfile] = useState<FarmerProfile>(DEFAULT_PROFILE);
  const profileRef = useRef<FarmerProfile>(DEFAULT_PROFILE);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const [districts, setDistricts] = useState<DistrictOption[]>([
    { name: 'Thanjavur', tamilName: 'தஞ்சாவூர்', majorSoil: 'Alluvial Delta Clay' },
  ]);
  const [sowingNetwork, setSowingNetwork] = useState<FarmerSowingEntry[]>([]);
  const [marketplace, setMarketplace] = useState<MarketplaceListing[]>([]);
  const [equipment, setEquipment] = useState<EquipmentListing[]>([]);
  const [irrigationZones, setIrrigationZones] = useState<IrrigationZone[]>([]);
  const [alertLogs, setAlertLogs] = useState<AlertLog[]>([]);

  // Real-time Hardware & Open-Meteo Fused State
  const [hardwareDevices, setHardwareDevices] = useState<HardwareDevice[]>([]);
  const [sensorReadings, setSensorReadings] = useState<HardwareSensorReading[]>([]);
  const [fusedPrediction, setFusedPrediction] = useState<FusedDisasterPrediction | null>(null);

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [riskAnalysis, setRiskAnalysis] = useState<AiRiskAnalysis | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  const [showNewListingModal, setShowNewListingModal] = useState(false);
  const [showShareEquipModal, setShowShareEquipModal] = useState(false);

  // Idempotent real-time WebSocket event handler
  const handleWsEvent = useCallback((event: RealtimeWsEvent) => {
    if (event.type === 'init') {
      setHardwareDevices(event.payload.hardwareDevices);
      setSensorReadings(event.payload.sensorReadings);
      setFusedPrediction(event.payload.fusedPrediction);
      setIrrigationZones(event.payload.irrigationZones);
      setAlertLogs(event.payload.alertLogs);
      if (event.payload.weather) setWeather(event.payload.weather);
      return;
    }

    if (event.type === 'sensor:reading') {
      setSensorReadings((prev) => {
        if (prev.some((r) => r.id === event.payload.reading.id)) return prev;
        return [...prev.slice(-59), event.payload.reading];
      });
      setHardwareDevices((prev) => {
        const exists = prev.some((d) => d.id === event.payload.device.id);
        return exists
          ? prev.map((d) => (d.id === event.payload.device.id ? event.payload.device : d))
          : [...prev, event.payload.device];
      });
      setFusedPrediction(event.payload.fusedPrediction);
      setIrrigationZones(event.payload.irrigationZones);
      if (event.payload.alertLogs) {
        setAlertLogs(event.payload.alertLogs);
      }
      return;
    }

    if (event.type === 'prediction:updated') {
      setFusedPrediction(event.payload.fusedPrediction);
      if (event.payload.weather) setWeather(event.payload.weather);
      return;
    }

    if (event.type === 'device:updated') {
      setHardwareDevices(event.payload.hardwareDevices);
      return;
    }

    if (event.type === 'irrigation:updated') {
      setIrrigationZones(event.payload.irrigationZones);
      return;
    }

    if (event.type === 'alerts:updated') {
      setAlertLogs(event.payload.alertLogs);
      if (event.payload.latestAlert) {
        setLiveIncomingAlert(event.payload.latestAlert);
      }
    }
  }, []);

  const { connectionState: wsState, lastEventAt: lastWsEventAt } =
    useRealtimeSensors(handleWsEvent);

  const fetchWeather = useCallback(async (districtName: string, forceRefresh = false) => {
    setWeatherLoading(true);
    try {
      const res = await fetch(
        `/api/weather?district=${encodeURIComponent(districtName)}${forceRefresh ? '&refresh=1' : ''}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.weather) {
          setWeather(data.weather as WeatherData);
          if (data.fusedPrediction) setFusedPrediction(data.fusedPrediction);
        } else {
          setWeather(data as WeatherData);
        }
      }
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        if (data.profile) setProfile(data.profile);
        if (Array.isArray(data.districts)) setDistricts(data.districts);
        if (Array.isArray(data.sowingNetwork)) setSowingNetwork(data.sowingNetwork);
        if (Array.isArray(data.marketplace)) setMarketplace(data.marketplace);
        if (Array.isArray(data.equipment)) setEquipment(data.equipment);
        if (Array.isArray(data.irrigationZones)) setIrrigationZones(data.irrigationZones);
        if (Array.isArray(data.alertLogs)) setAlertLogs(data.alertLogs);
        if (Array.isArray(data.hardwareDevices)) setHardwareDevices(data.hardwareDevices);
        if (Array.isArray(data.sensorReadings)) setSensorReadings(data.sensorReadings);
        if (data.fusedPrediction) setFusedPrediction(data.fusedPrediction);
        if (data.weather) {
          setWeather(data.weather as WeatherData);
        } else {
          fetchWeather(data.profile?.district || 'Thanjavur');
        }
      } catch {
        fetchWeather('Thanjavur');
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchWeather]);

  // Listen to Firebase Auth state & sync Farmer Profile + Real-Time Alerts from Firestore
  useEffect(() => {
    let unsubscribeAlerts: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (unsubscribeAlerts) {
        unsubscribeAlerts();
        unsubscribeAlerts = null;
      }

      if (!user) return;

      try {
        const cloudProfile = await loadFarmerProfileFromFirestore(user.uid);
        if (cloudProfile) {
          setProfile(cloudProfile);
          await fetch('/api/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cloudProfile),
          });
          fetchWeather(cloudProfile.district);
        } else {
          const seededProfile: FarmerProfile = {
            ...profileRef.current,
            id: user.uid,
            name: user.displayName || profileRef.current.name,
          };
          setProfile(seededProfile);
          await saveFarmerProfileToFirestore(user.uid, seededProfile);
        }

        unsubscribeAlerts = subscribeToFarmerAlerts(user.uid, (cloudAlerts) => {
          if (cloudAlerts.length > 0) {
            setAlertLogs((prev) => {
              const merged = [...cloudAlerts];
              for (const item of prev) {
                if (!merged.some((m) => m.id === item.id)) {
                  merged.push(item);
                }
              }
              return merged.slice(0, 25);
            });
          }
        });
      } catch {
        // Non-fatal if user email is unverified or rules reject initial sync
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeAlerts) unsubscribeAlerts();
    };
  }, [fetchWeather]);

  const handleSignInGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInFarmerWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In could not be completed.'
      );
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutFarmer();
  }, []);

  const handleSaveProfile = useCallback(
    async (updated: Partial<FarmerProfile>) => {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setSowingNetwork(data.sowingNetwork);
        if (authUser) {
          try {
            await saveFarmerProfileToFirestore(authUser.uid, data.profile);
          } catch {
            // Keep local profile updated even if cloud sync fails
          }
        }
      }
    },
    [authUser]
  );

  const handleSubmitPledge = useCallback(
    async (payload: {
      crop: string;
      acres: number;
      bioNote: string;
      district: string;
      village: string;
      season: string;
      farmerName: string;
    }) => {
      const res = await fetch('/api/network/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setSowingNetwork(data.sowingNetwork);
        if (authUser) {
          try {
            await saveFarmerProfileToFirestore(authUser.uid, data.profile);
          } catch {
            // Ignore
          }
        }
      }
    },
    [authUser]
  );

  const handleRunRiskAnalysis = useCallback(
    async (language: RegionalLanguage) => {
      if (!weather) return;
      setRiskLoading(true);
      setRiskError(null);
      try {
        const res = await fetch('/api/ai/risk-analysis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ weather, profile, language }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to generate AI weather risk analysis.');
        }
        setRiskAnalysis(data as AiRiskAnalysis);
        if (data.summary) {
          speakForFarmer(data.summary, 'Tamil');
        }
      } catch (err) {
        setRiskError(
          err instanceof Error ? err.message : 'Unable to reach AI risk analyzer.'
        );
      } finally {
        setRiskLoading(false);
      }
    },
    [weather, profile]
  );

  const handleAcknowledgeDisaster = useCallback(async () => {
    const res = await fetch('/api/hardware/acknowledge', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (data.fusedPrediction) setFusedPrediction(data.fusedPrediction);
    }
  }, []);

  const handleTriggerEmergencyAi = useCallback(() => {
    setActiveTab('weather');
    handleRunRiskAnalysis(profile.preferredLanguage || (uiLang === 'ta' ? 'Tamil' : 'English'));
  }, [handleRunRiskAnalysis, profile.preferredLanguage, uiLang]);

  const handleDispatchAlert = useCallback(
    async (payload: {
      channel: 'WhatsApp' | 'SMS' | 'Mobile App';
      recipient: string;
      language: RegionalLanguage;
      message: string;
    }) => {
      const res = await fetch('/api/alerts/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setAlertLogs(data.alertLogs);
        if (data.log) {
          setLiveIncomingAlert(data.log);
          if (authUser) {
            try {
              await saveFarmerProfileToFirestore(authUser.uid, profileRef.current);
              await saveFarmerAlertToFirestore(authUser.uid, data.log);
            } catch {
              // Ignore cloud alert log error if offline
            }
          }
        }
        return { waLink: data.waLink, smsLink: data.smsLink };
      }
    },
    [authUser]
  );

  const handleCreateListing = useCallback(async (payload: Partial<MarketplaceListing>) => {
    const res = await fetch('/api/marketplace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setMarketplace(data.marketplace);
    }
  }, []);

  const handlePlaceDirectOrder = useCallback(async (id: string, qtyKg: number) => {
    const res = await fetch(`/api/marketplace/${id}/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qtyKg }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Order failed');
    }
    setMarketplace(data.marketplace);
    return data.orderSummary;
  }, []);

  const handleAddEquipment = useCallback(async (payload: Partial<EquipmentListing>) => {
    const res = await fetch('/api/equipment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setEquipment(data.equipment);
    }
  }, []);

  const handleBookEquipment = useCallback(
    async (id: string, hours: number, bookingDate: string) => {
      const res = await fetch(`/api/equipment/${id}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hours, bookingDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Booking failed');
      }
      setEquipment(data.equipment);
      return data.booking;
    },
    []
  );

  const handleUpdateZone = useCallback(
    async (payload: {
      zoneId: string;
      moisturePct?: number;
      minThresholdPct?: number;
      targetMoisturePct?: number;
      autoMode?: boolean;
      valveOpen?: boolean;
      forecastRainMm?: number;
    }) => {
      const res = await fetch('/api/irrigation/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setIrrigationZones(data.irrigationZones);
      }
    },
    []
  );

  const copy = UI_COPY[uiLang];
  const latestSensor = sensorReadings[sensorReadings.length - 1] || null;

  const handleTopAction = () => {
    if (activeTab === 'weather') {
      handleRunRiskAnalysis(profile.preferredLanguage || 'Tamil');
    } else if (activeTab === 'hardware') {
      fetchWeather(profile.district, true);
    } else if (activeTab === 'network') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (activeTab === 'marketplace') {
      setShowNewListingModal(true);
    } else if (activeTab === 'equipment') {
      setShowShareEquipModal(true);
    } else if (activeTab === 'finance') {
      setActiveTab('irrigation');
    } else {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    }
  };

  const topActionLabel =
    activeTab === 'weather'
      ? copy.actions.runRiskScan
      : activeTab === 'hardware'
        ? copy.actions.connectHardware
        : activeTab === 'network'
          ? copy.actions.updateBio
          : activeTab === 'marketplace'
            ? copy.actions.listHarvest
            : activeTab === 'equipment'
              ? copy.actions.shareEquipment
              : copy.actions.askAssistant;

  return (
    <div className="min-h-screen bg-[#F6F7F4] text-stone-900 flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        uiLang={uiLang}
        onChangeUiLang={setUiLang}
        profile={profile}
        authUser={authUser}
        authLoading={authLoading}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar with Mobile Menu, Active Section, and Quick Action */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-stone-700 hover:text-stone-950 rounded-md"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-stone-500 hidden sm:inline whitespace-nowrap">
                {copy.brand}
              </span>
              <span className="text-stone-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-bold text-stone-900 truncate">
                {copy.nav[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {speechStatus !== 'idle' && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 animate-pulse text-amber-800" />
                {speechStatus === 'loading'
                  ? uiLang === 'ta'
                    ? 'தமிழ் குரல் தயாராகிறது...'
                    : 'Preparing Tamil Voice...'
                  : uiLang === 'ta'
                    ? 'தமிழில் பேசுகிறது · நிறுத்து'
                    : 'Speaking Tamil · Stop'}
              </button>
            )}

            {!authUser && (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleSignInGoogle}
                className="min-h-[40px] hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-800" />
                {uiLang === 'ta' ? 'கூகுள் உள்நுழைவு' : 'Farmer Login'}
              </button>
            )}

            <button
              type="button"
              onClick={handleTopAction}
              disabled={
                (activeTab === 'weather' && (riskLoading || !weather)) ||
                (activeTab === 'hardware' && weatherLoading)
              }
              className="min-h-[40px] px-4 py-2 text-xs font-bold bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {topActionLabel}
            </button>
          </div>
        </header>

        {authError && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-amber-800 font-semibold"
            >
              OK
            </button>
          </div>
        )}

        {/* Real-Time Incoming SMS / WhatsApp / App Alert Banner */}
        {liveIncomingAlert && (
          <div className="bg-emerald-950 text-white border-b border-emerald-900 px-4 sm:px-8 py-3">
            <div className="max-w-[1220px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-300">
                    {uiLang === 'ta'
                      ? `நேரடி ${liveIncomingAlert.channel} செய்தி (${liveIncomingAlert.recipient}) · ${liveIncomingAlert.status}`
                      : `Real-Time ${liveIncomingAlert.channel} Dispatched (${liveIncomingAlert.recipient}) · ${liveIncomingAlert.status}`}
                  </p>
                  <p className="text-sm font-medium text-white mt-0.5 leading-snug">
                    {liveIncomingAlert.message}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    speakForFarmer(
                      liveIncomingAlert.message,
                      liveIncomingAlert.language === 'Tamil' ? 'Tamil' : 'English'
                    )
                  }
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white text-emerald-950 hover:bg-emerald-50 rounded-md"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  {uiLang === 'ta' ? 'குரலில் கேள்' : 'Listen'}
                </button>

                {liveIncomingAlert.waLink && (
                  <a
                    href={liveIncomingAlert.waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-800 hover:bg-emerald-700 text-white rounded-md"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                {liveIncomingAlert.smsLink && (
                  <a
                    href={liveIncomingAlert.smsLink}
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-white rounded-md"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    SMS
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setLiveIncomingAlert(null)}
                  aria-label="Dismiss notification"
                  className="p-1.5 text-emerald-200 hover:text-white rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Global Real-Time Fused Disaster & Rain Alert Banner */}
        <DisasterAlertBanner
          uiLang={uiLang}
          prediction={fusedPrediction}
          audioEnabled={alarmAudioEnabled}
          onToggleAudio={() => setAlarmAudioEnabled((v) => !v)}
          onAcknowledge={handleAcknowledgeDisaster}
          onTriggerEmergencyAi={handleTriggerEmergencyAi}
        />

        <main className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-8 py-8">
          {activeTab === 'weather' && (
            <WeatherRiskView
              uiLang={uiLang}
              profile={profile}
              districts={districts}
              weather={weather}
              weatherLoading={weatherLoading}
              latestSensor={latestSensor}
              fusedPrediction={fusedPrediction}
              wsState={wsState}
              riskAnalysis={riskAnalysis}
              riskLoading={riskLoading}
              riskError={riskError}
              alertLogs={alertLogs}
              onRefreshWeather={(dist) => fetchWeather(dist, true)}
              onSaveProfile={handleSaveProfile}
              onRunRiskAnalysis={handleRunRiskAnalysis}
              onOpenHardwareHub={() => setActiveTab('hardware')}
              onDispatchAlert={handleDispatchAlert}
            />
          )}

          {activeTab === 'hardware' && (
            <HardwareHubView
              uiLang={uiLang}
              wsState={wsState}
              lastWsEventAt={lastWsEventAt}
              devices={hardwareDevices}
              readings={sensorReadings}
              weather={weather}
              fusedPrediction={fusedPrediction}
              irrigationZones={irrigationZones}
              onRefreshDevices={setHardwareDevices}
              onRunEmergencyAi={handleTriggerEmergencyAi}
            />
          )}

          {activeTab === 'network' && (
            <CropNetworkView
              uiLang={uiLang}
              profile={profile}
              districts={districts}
              sowingNetwork={sowingNetwork}
              onSubmitPledge={handleSubmitPledge}
            />
          )}

          {activeTab === 'marketplace' && (
            <MarketplaceView
              uiLang={uiLang}
              profile={profile}
              listings={marketplace}
              showNewListingModal={showNewListingModal}
              onToggleNewListingModal={setShowNewListingModal}
              onCreateListing={handleCreateListing}
              onPlaceDirectOrder={handlePlaceDirectOrder}
            />
          )}

          {activeTab === 'equipment' && (
            <EquipmentView
              uiLang={uiLang}
              profile={profile}
              equipment={equipment}
              showShareModal={showShareEquipModal}
              onToggleShareModal={setShowShareEquipModal}
              onAddEquipment={handleAddEquipment}
              onBookEquipment={handleBookEquipment}
            />
          )}

          {activeTab === 'finance' && <FinanceView uiLang={uiLang} />}

          {activeTab === 'irrigation' && (
            <IrrigationAiView
              uiLang={uiLang}
              profile={profile}
              weather={weather}
              zones={irrigationZones}
              onUpdateZone={handleUpdateZone}
            />
          )}
        </main>
      </div>
    </div>
  );
}
