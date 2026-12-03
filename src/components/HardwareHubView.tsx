import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Droplets,
  Gauge,
  Plus,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Usb,
  Volume2,
  Waves,
  Wifi,
  Wind,
  Wrench,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  FusedDisasterPrediction,
  HardwareDevice,
  HardwareSensorReading,
  HardwareTransport,
  IrrigationZone,
  RiskSeverity,
  UiLang,
  WeatherData,
} from '../types';
import type { WsConnectionState } from '../hooks/useRealtimeSensors';
import { speakForFarmer } from '../utils/speech';

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
}

interface HardwareHubViewProps {
  uiLang: UiLang;
  wsState: WsConnectionState;
  lastWsEventAt: string | null;
  devices: HardwareDevice[];
  readings: HardwareSensorReading[];
  weather: WeatherData | null;
  fusedPrediction: FusedDisasterPrediction | null;
  irrigationZones: IrrigationZone[];
  onRefreshDevices: (devices: HardwareDevice[]) => void;
  onRunEmergencyAi: () => void;
}

type ConnectTab = 'wifi' | 'serial' | 'lorawan' | 'tester';

function severityTextClass(severity: RiskSeverity): string {
  if (severity === 'Critical') return 'text-red-700 font-semibold';
  if (severity === 'High') return 'text-amber-700 font-semibold';
  if (severity === 'Moderate') return 'text-amber-600 font-medium';
  return 'text-emerald-700 font-medium';
}

function parseSerialLine(line: string): Record<string, number> | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed)) {
        const num = Number(v);
        if (Number.isFinite(num)) out[k] = num;
      }
      return Object.keys(out).length > 0 ? out : null;
    } catch {
      return null;
    }
  }
  const pairs = trimmed.split(/[,;|\s]+/);
  const out: Record<string, number> = {};
  for (const pair of pairs) {
    const [k, v] = pair.split(/[=:]/);
    if (k && v && Number.isFinite(Number(v))) {
      out[k.trim()] = Number(v);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

export const HardwareHubView: React.FC<HardwareHubViewProps> = ({
  uiLang,
  wsState,
  lastWsEventAt,
  devices,
  readings,
  weather,
  fusedPrediction,
  irrigationZones,
  onRefreshDevices,
  onRunEmergencyAi,
}) => {
  const [activeDeviceId, setActiveDeviceId] = useState<string>(devices[0]?.id || 'UZH-NODE-01');
  const [showTechnicianPanel, setShowTechnicianPanel] = useState<boolean>(false);
  const [connectTab, setConnectTab] = useState<ConnectTab>('tester');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showAddDevice, setShowAddDevice] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceZone, setNewDeviceZone] = useState(irrigationZones[0]?.id || 'zone-1');
  const [newDeviceTransport, setNewDeviceTransport] = useState<HardwareTransport>('HTTP REST');
  const [deviceBusy, setDeviceBusy] = useState(false);

  const [baudRate, setBaudRate] = useState<number>(115200);
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialError, setSerialError] = useState<string | null>(null);
  const [serialLogs, setSerialLogs] = useState<string[]>([]);
  const serialPortRef = useRef<SerialPortLike | null>(null);
  const serialReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);

  const latest = readings[readings.length - 1];
  const [testPayload, setTestPayload] = useState({
    soilMoisturePct: latest?.soilMoisturePct ?? 55,
    soilTempC: latest?.soilTempC ?? 26.8,
    airTempC: latest?.airTempC ?? 29.4,
    airHumidityPct: latest?.airHumidityPct ?? 86,
    pressureHpa: latest?.pressureHpa ?? 1008.7,
    rainRateMmHr: latest?.rainRateMmHr ?? 2.6,
    leafWetnessPct: latest?.leafWetnessPct ?? 71,
    waterLevelCm: latest?.waterLevelCm ?? 5.8,
    windSpeedKmh: latest?.windSpeedKmh ?? 18.4,
    soilPh: latest?.soilPh ?? 6.6,
    ecDsM: latest?.ecDsM ?? 1.35,
    nitrogenMgKg: latest?.nitrogenMgKg ?? 242,
    phosphorusMgKg: latest?.phosphorusMgKg ?? 23,
    potassiumMgKg: latest?.potassiumMgKg ?? 208,
  });
  const [transmitting, setTransmitting] = useState(false);
  const [transmitNotice, setTransmitNotice] = useState<string | null>(null);

  const selectedDevice = useMemo(() => {
    return devices.find((d) => d.id === activeDeviceId) || devices[0];
  }, [devices, activeDeviceId]);

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://uzhavan-world.app';
  const httpIngestUrl = `${originUrl}/api/hardware/ingest`;
  const loraWebhookUrl = `${originUrl}/api/hardware/webhook/lorawan?token=${selectedDevice?.apiToken || 'YOUR_TOKEN'}`;

  const esp32FirmwareCode = `// Uzhavan World ESP32 / Arduino Wi-Fi Field Node
#include <WiFi.h>
#include <HTTPClient.h>

const char* SERVER_URL = "${httpIngestUrl}";
const char* DEVICE_ID  = "${selectedDevice?.id || 'UZH-NODE-01'}";
const char* API_TOKEN  = "${selectedDevice?.apiToken || 'YOUR_TOKEN'}";

void sendFieldTelemetry(float moisture, float soilT, float airT, float hum,
                        float baroHpa, float rainMmHr, float waterCm, float windKmh) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-token", API_TOKEN);

  String payload = "{";
  payload += "\\"deviceId\\":\\"" + String(DEVICE_ID) + "\\",";
  payload += "\\"soilMoisturePct\\":" + String(moisture, 1) + ",";
  payload += "\\"soilTempC\\":" + String(soilT, 1) + ",";
  payload += "\\"airTempC\\":" + String(airT, 1) + ",";
  payload += "\\"airHumidityPct\\":" + String(hum, 0) + ",";
  payload += "\\"pressureHpa\\":" + String(baroHpa, 1) + ",";
  payload += "\\"rainRateMmHr\\":" + String(rainMmHr, 1) + ",";
  payload += "\\"waterLevelCm\\":" + String(waterCm, 1) + ",";
  payload += "\\"windSpeedKmh\\":" + String(windKmh, 1);
  payload += "}";

  http.POST(payload);
  http.end();
}`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRotateToken = async () => {
    if (!selectedDevice) return;
    setDeviceBusy(true);
    try {
      const res = await fetch('/api/hardware/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rotate-token', deviceId: selectedDevice.id }),
      });
      if (res.ok) {
        const data = await res.json();
        onRefreshDevices(data.hardwareDevices);
      }
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim()) return;
    setDeviceBusy(true);
    try {
      const res = await fetch('/api/hardware/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          name: newDeviceName,
          zoneId: newDeviceZone,
          transport: newDeviceTransport,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onRefreshDevices(data.hardwareDevices);
        setActiveDeviceId(data.device.id);
        setNewDeviceName('');
        setShowAddDevice(false);
      }
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleConnectUsbSerial = async () => {
    setSerialError(null);
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      setSerialError(
        'Web Serial API is not supported in this browser. Use Chrome or Edge on desktop.'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate });
      serialPortRef.current = port;
      setSerialConnected(true);
      setSerialLogs((prev) => [
        `[${new Date().toLocaleTimeString('en-IN')}] USB Serial port opened at ${baudRate} baud.`,
        ...prev.slice(0, 14),
      ]);

      if (!port.readable) return;
      const reader = port.readable.getReader();
      serialReaderRef.current = reader;
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const clean = rawLine.trim();
          if (!clean) continue;
          setSerialLogs((prev) => [clean, ...prev.slice(0, 14)]);
          const parsed = parseSerialLine(clean);
          if (parsed && selectedDevice) {
            await fetch('/api/hardware/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-device-token': selectedDevice.apiToken,
              },
              body: JSON.stringify({
                deviceId: selectedDevice.id,
                transport: 'USB Serial',
                ...parsed,
              }),
            });
          }
        }
      }
    } catch (err) {
      setSerialError(
        err instanceof Error ? err.message : 'Unable to open USB Serial connection.'
      );
      setSerialConnected(false);
    }
  };

  const handleDisconnectUsbSerial = async () => {
    try {
      if (serialReaderRef.current) {
        await serialReaderRef.current.cancel();
        serialReaderRef.current = null;
      }
      if (serialPortRef.current) {
        await serialPortRef.current.close();
        serialPortRef.current = null;
      }
    } catch {
      // Ignore
    } finally {
      setSerialConnected(false);
    }
  };

  const transmitLivePacket = async (
    overridePayload?: typeof testPayload,
    label?: string
  ) => {
    if (!selectedDevice) return;
    const payloadToSend = overridePayload || testPayload;
    if (overridePayload) setTestPayload(overridePayload);
    setTransmitting(true);
    setTransmitNotice(null);
    try {
      const res = await fetch('/api/hardware/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-device-token': selectedDevice.apiToken,
        },
        body: JSON.stringify({
          deviceId: selectedDevice.id,
          transport: selectedDevice.transport,
          ...payloadToSend,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to ingest hardware packet.');
      }
      setTransmitNotice(
        uiLang === 'ta'
          ? `${label || 'வயல் சென்சார்'} தரவு புதுப்பிக்கப்பட்டது → பாதுகாப்பு நிலை: ${data.fusedPrediction?.overallLevel} (அடுத்த 3 மணி நேர மழை வாய்ப்பு: ${data.fusedPrediction?.rainProbabilityNext3Hours}%)`
          : `${label || 'Field sensor'} updated → Status: ${data.fusedPrediction?.overallLevel} (${data.fusedPrediction?.rainProbabilityNext3Hours}% 3h rain chance).`
      );
    } catch (err) {
      setTransmitNotice(err instanceof Error ? err.message : 'Transmission error.');
    } finally {
      setTransmitting(false);
    }
  };

  const handleSpeakSensorStatus = () => {
    if (!latest) return;
    if (uiLang === 'ta') {
      const text = `வயல் சென்சார் நேரடி தகவல். மண் ஈரப்பதம் ${latest.soilMoisturePct} சதவீதம். காற்று வெப்பநிலை ${latest.airTempC} டிகிரி. மழை அளவு மணிக்கு ${latest.rainRateMmHr} மில்லிமீட்டர். வயல் நீர்மட்டம் ${latest.waterLevelCm} சென்டிமீட்டர். ${fusedPrediction?.tamilHeadline || ''}`;
      speakForFarmer(text, 'Tamil');
    } else {
      const text = `Live field sensor reading. Soil moisture is ${latest.soilMoisturePct} percent. Air temperature is ${latest.airTempC} degrees. Rain gauge is ${latest.rainRateMmHr} millimeters per hour. Field water level is ${latest.waterLevelCm} centimeters. ${fusedPrediction?.headline || ''}`;
      speakForFarmer(text, 'English');
    }
  };

  const sensorTrendData = useMemo(() => {
    return readings.slice(-16).map((r) => ({
      time: r.timeLabel,
      pressureHpa: r.pressureHpa,
      rainRateMmHr: r.rainRateMmHr,
      soilMoisturePct: r.soilMoisturePct,
      waterLevelCm: r.waterLevelCm,
    }));
  }, [readings]);

  const openMeteoHourly = useMemo(() => {
    return (weather?.hourly || []).slice(0, 12);
  }, [weather]);

  return (
    <div className="space-y-8">
      {/* Simple Farmer Sensor Header with Voice Read-Aloud */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-stone-200/80">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 mb-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    wsState === 'connected'
                      ? 'bg-emerald-600 animate-pulse'
                      : 'bg-amber-500'
                  }`}
                />
                {wsState === 'connected'
                  ? uiLang === 'ta'
                    ? 'நேரடி வயல் சென்சார் இணைந்துள்ளது'
                    : 'Field Sensor Connected Live'
                  : uiLang === 'ta'
                    ? 'இணைக்கிறது...'
                    : 'Reconnecting...'}
              </span>
              {lastWsEventAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{lastWsEventAt}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? 'எளிய வயல் சென்சார் & மழை/வெள்ள கணிப்பு'
                : 'Simple Field Sensor & Rain / Flood Monitor'}
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-2xl">
              {uiLang === 'ta'
                ? 'உங்கள் வயலில் உள்ள மண் ஈரப்பதம், மழை, நீர்மட்டம் மற்றும் காற்றின் நிலையை எளிய வடிவில் பார்த்து குரலில் கேட்கலாம்.'
                : 'See your land moisture, rain gauge, flood water level, and soil health in simple cards or listen in voice.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSpeakSensorStatus}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              {uiLang === 'ta' ? 'சென்சார் தகவலை குரலில் கேள்' : 'Listen to Sensor Status'}
            </button>

            <button
              type="button"
              onClick={onRunEmergencyAi}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-4 h-4" />
              {uiLang === 'ta' ? 'AI பாதுகாப்பு ஆலோசனை' : 'Get Safety Advice'}
            </button>
          </div>
        </div>

        {/* One-Tap Field Condition Test Buttons for Farmers */}
        <div className="pt-4 space-y-3">
          <p className="text-xs font-semibold text-stone-700">
            {uiLang === 'ta'
              ? 'வயல் சென்சார் சோதனை (ஒரே அழுத்தத்தில் சோதிக்கவும்):'
              : 'One-Tap Field Sensor Check (Simulate or Test Live Sensor):'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              disabled={transmitting}
              onClick={() =>
                transmitLivePacket(
                  {
                    ...testPayload,
                    soilMoisturePct: 58,
                    soilTempC: 26.6,
                    airTempC: 29.8,
                    airHumidityPct: 72,
                    pressureHpa: 1012.4,
                    rainRateMmHr: 0,
                    leafWetnessPct: 28,
                    waterLevelCm: 4.0,
                    windSpeedKmh: 10.5,
                  },
                  uiLang === 'ta' ? 'சாதாரண நல்ல வானிலை' : 'Normal Good Field'
                )
              }
              className="min-h-[46px] px-3.5 py-2.5 text-xs font-bold bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 rounded-lg transition-colors text-left"
            >
              {uiLang === 'ta' ? '1. சாதாரண நல்ல நிலை (Normal)' : '1. Normal Healthy Field'}
            </button>

            <button
              type="button"
              disabled={transmitting}
              onClick={() =>
                transmitLivePacket(
                  {
                    ...testPayload,
                    soilMoisturePct: 84,
                    airTempC: 26.2,
                    airHumidityPct: 95,
                    pressureHpa: 997.8,
                    rainRateMmHr: 32.5,
                    leafWetnessPct: 96,
                    waterLevelCm: 29.5,
                    windSpeedKmh: 58.0,
                  },
                  uiLang === 'ta' ? 'கனமழை & புயல் எச்சரிக்கை' : 'Heavy Rain & Storm Alert'
                )
              }
              className="min-h-[46px] px-3.5 py-2.5 text-xs font-bold bg-red-50 border border-red-200 hover:bg-red-100 text-red-800 rounded-lg transition-colors text-left"
            >
              {uiLang === 'ta' ? '2. கனமழை & புயல் சோதனை' : '2. Test Heavy Rain & Storm'}
            </button>

            <button
              type="button"
              disabled={transmitting}
              onClick={() =>
                transmitLivePacket(
                  {
                    ...testPayload,
                    soilMoisturePct: 92,
                    rainRateMmHr: 19.0,
                    pressureHpa: 1002.4,
                    waterLevelCm: 42.0,
                    windSpeedKmh: 28.0,
                  },
                  uiLang === 'ta' ? 'வாய்க்கால் வெள்ள அபாயம்' : 'Field Flood Water Rise'
                )
              }
              className="min-h-[46px] px-3.5 py-2.5 text-xs font-bold bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-900 rounded-lg transition-colors text-left"
            >
              {uiLang === 'ta' ? '3. வெள்ள நீர்மட்டம் சோதனை' : '3. Test Flood Water Level'}
            </button>

            <button
              type="button"
              disabled={transmitting}
              onClick={() =>
                transmitLivePacket(
                  {
                    ...testPayload,
                    soilMoisturePct: 21,
                    soilTempC: 35.2,
                    airTempC: 41.4,
                    airHumidityPct: 38,
                    pressureHpa: 1012.2,
                    rainRateMmHr: 0,
                    leafWetnessPct: 12,
                    waterLevelCm: 1.5,
                    windSpeedKmh: 11.0,
                  },
                  uiLang === 'ta' ? 'மண் வறட்சி — நீர் தேவை' : 'Dry Soil — Needs Water'
                )
              }
              className="min-h-[46px] px-3.5 py-2.5 text-xs font-bold bg-stone-100 border border-stone-300 hover:bg-stone-200 text-stone-800 rounded-lg transition-colors text-left"
            >
              {uiLang === 'ta' ? '4. மண் வறட்சி சோதனை (Dry)' : '4. Test Dry Soil (Auto-Water)'}
            </button>
          </div>

          {transmitNotice && (
            <p className="text-xs text-emerald-900 font-semibold flex items-center gap-1.5 pt-1">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              {transmitNotice}
            </p>
          )}
        </div>
      </section>

      {/* 5 Big Clear Sensor Cards for Low-Educated Farmers */}
      {latest && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-stone-900 pb-4 border-b border-stone-200/80">
            {uiLang === 'ta'
              ? 'இப்போதைய வயல் சென்சார் அளவுகள்'
              : 'Current Field Sensor Readings'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 pt-5">
            <div>
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-emerald-800" />
                {uiLang === 'ta' ? 'மண் ஈரப்பதம் (Soil Water)' : 'Land Soil Moisture'}
              </p>
              <p className="font-mono tabular-nums text-3xl font-bold text-stone-900 mt-1">
                {latest.soilMoisturePct}%
              </p>
              <p className="text-xs font-medium text-emerald-800 mt-1">
                {latest.soilMoisturePct < 35
                  ? uiLang === 'ta'
                    ? 'நீர் பாய்ச்ச வேண்டும்'
                    : 'Needs Water Now'
                  : uiLang === 'ta'
                    ? 'போதுமான ஈரம் உள்ளது'
                    : 'Enough Moisture'}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
                <Waves className="w-4 h-4 text-blue-700" />
                {uiLang === 'ta' ? 'மழை & வெள்ள நீர்மட்டம்' : 'Rain & Flood Water'}
              </p>
              <p className="font-mono tabular-nums text-3xl font-bold text-stone-900 mt-1">
                {latest.waterLevelCm} <span className="text-sm font-normal">cm</span>
              </p>
              <p
                className={`text-xs font-semibold mt-1 ${
                  latest.waterLevelCm >= 20 ? 'text-red-700' : 'text-stone-600'
                }`}
              >
                {uiLang === 'ta' ? 'மழை வேகம்:' : 'Rain:'} {latest.rainRateMmHr} mm/hr
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-amber-600" />
                {uiLang === 'ta' ? 'வயல் வெப்பம் & ஈரம்' : 'Field Heat & Humidity'}
              </p>
              <p className="font-mono tabular-nums text-3xl font-bold text-stone-900 mt-1">
                {latest.airTempC}°C
              </p>
              <p className="text-xs text-stone-600 mt-1">
                {uiLang === 'ta' ? 'காற்று ஈரம்:' : 'Humidity:'} {latest.airHumidityPct}%
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
                <Wind className="w-4 h-4 text-stone-700" />
                {uiLang === 'ta' ? 'காற்று வேகம்' : 'Wind Speed'}
              </p>
              <p className="font-mono tabular-nums text-3xl font-bold text-stone-900 mt-1">
                {latest.windSpeedKmh} <span className="text-sm font-normal">km/h</span>
              </p>
              <p className="text-xs text-stone-600 mt-1">
                {uiLang === 'ta' ? 'இலை ஈரம்:' : 'Leaf Wetness:'} {latest.leafWetnessPct}%
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-stone-700" />
                {uiLang === 'ta' ? 'மண் சத்து (pH & NPK)' : 'Soil Health (pH & NPK)'}
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-stone-900 mt-1">
                pH {latest.soilPh}
              </p>
              <p className="text-xs font-mono tabular-nums text-stone-600 mt-1">
                N:{latest.nitrogenMgKg} P:{latest.phosphorusMgKg} K:{latest.potassiumMgKg}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Fused Disaster Prediction Summary */}
      {fusedPrediction && (
        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-stone-200">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                {uiLang === 'ta'
                  ? 'வயல் பாதுகாப்பு எச்சரிக்கை விவரம்'
                  : 'Farm Hazard & Safety Checklist'}
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                {uiLang === 'ta' ? fusedPrediction.tamilHeadline : fusedPrediction.headline}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                speakForFarmer(
                  fusedPrediction.hazards
                    .map((h) => `${h.category}: ${h.recommendedAction}`)
                    .join('. '),
                  uiLang === 'ta' ? 'Tamil' : 'English'
                )
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-lg transition-colors w-fit"
            >
              <Volume2 className="w-4 h-4 text-emerald-800" />
              {uiLang === 'ta' ? 'பாதுகாப்பு குறிப்புகளை கேள்' : 'Listen to Safety Actions'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-5">
            {fusedPrediction.hazards.map((hz) => (
              <div
                key={hz.id}
                className="pt-4 border-t border-stone-200 flex flex-col justify-between space-y-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-stone-900">
                      {hz.category}
                    </h3>
                    <span className={`text-xs font-mono tabular-nums ${severityTextClass(hz.severity)}`}>
                      {hz.severity}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">{hz.summary}</p>
                </div>
                <p className="text-xs text-emerald-900 font-semibold pt-2 border-t border-stone-100">
                  {hz.recommendedAction}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Collapsible Technician / Hardware Setup Section (Hidden by default so farmers see zero code clutter) */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-stone-600" />
            <div>
              <h2 className="font-display text-base font-bold text-stone-900">
                {uiLang === 'ta'
                  ? 'தொழில்நுட்ப அமைப்பு (ESP32 · USB · LoRaWAN இணைப்பு)'
                  : 'Technician & Hardware Setup (ESP32 · USB · LoRaWAN)'}
              </h2>
              <p className="text-xs text-stone-500">
                {uiLang === 'ta'
                  ? 'புதிய சென்சார் கருவி இணைக்க அல்லது நிரல் (Code) பார்க்க இதைத் திறக்கவும்.'
                  : 'Optional technical setup for connecting new physical sensor boxes and viewing graphs.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTechnicianPanel((v) => !v)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 rounded-lg transition-colors whitespace-nowrap"
          >
            {showTechnicianPanel ? (
              <>
                <ChevronUp className="w-4 h-4" />
                {uiLang === 'ta' ? 'மறை (Hide)' : 'Hide Setup'}
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                {uiLang === 'ta' ? 'திற (Open)' : 'Open Setup'}
              </>
            )}
          </button>
        </div>

        {showTechnicianPanel && (
          <div className="mt-6 pt-6 border-t border-stone-200 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setConnectTab('tester')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                    connectTab === 'tester'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Manual Sliders
                </button>
                <button
                  type="button"
                  onClick={() => setConnectTab('wifi')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                    connectTab === 'wifi'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  ESP32 Wi-Fi Code
                </button>
                <button
                  type="button"
                  onClick={() => setConnectTab('serial')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                    connectTab === 'serial'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <Usb className="w-3.5 h-3.5" />
                  USB Serial
                </button>
                <button
                  type="button"
                  onClick={() => setConnectTab('lorawan')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                    connectTab === 'lorawan'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  LoRaWAN Webhook
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAddDevice((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Register New Sensor Box
              </button>
            </div>

            {showAddDevice && (
              <form
                onSubmit={handleRegisterDevice}
                className="p-4 bg-[#F6F7F4] rounded-lg grid grid-cols-1 md:grid-cols-4 gap-4"
              >
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Sensor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newDeviceName}
                    onChange={(e) => setNewDeviceName(e.target.value)}
                    placeholder="e.g., North Field Sensor"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Irrigation Zone
                  </label>
                  <select
                    value={newDeviceZone}
                    onChange={(e) => setNewDeviceZone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                  >
                    {irrigationZones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Connection Type
                  </label>
                  <select
                    value={newDeviceTransport}
                    onChange={(e) => setNewDeviceTransport(e.target.value as HardwareTransport)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                  >
                    <option value="HTTP REST">HTTP REST (Wi-Fi)</option>
                    <option value="USB Serial">USB Serial</option>
                    <option value="LoRaWAN / MQTT">LoRaWAN</option>
                  </select>
                </div>
                <div className="md:col-span-4 flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={deviceBusy}
                    className="px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg"
                  >
                    Save Device
                  </button>
                </div>
              </form>
            )}

            {connectTab === 'tester' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs text-stone-600 mb-1">
                      Soil Moisture ({testPayload.soilMoisturePct}%)
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={98}
                      value={testPayload.soilMoisturePct}
                      onChange={(e) =>
                        setTestPayload({ ...testPayload, soilMoisturePct: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-stone-600 mb-1">
                      Rain Gauge ({testPayload.rainRateMmHr} mm/hr)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={0.5}
                      value={testPayload.rainRateMmHr}
                      onChange={(e) =>
                        setTestPayload({ ...testPayload, rainRateMmHr: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-stone-600 mb-1">
                      Water Level ({testPayload.waterLevelCm} cm)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={testPayload.waterLevelCm}
                      onChange={(e) =>
                        setTestPayload({ ...testPayload, waterLevelCm: Number(e.target.value) })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-stone-600 mb-1">
                      Air Temp ({testPayload.airTempC}°C)
                    </label>
                    <input
                      type="range"
                      min={18}
                      max={45}
                      step={0.5}
                      value={testPayload.airTempC}
                      onChange={(e) =>
                        setTestPayload({ ...testPayload, airTempC: Number(e.target.value) })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={transmitting}
                  onClick={() => transmitLivePacket(undefined, 'Custom Packet')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Custom Sensor Reading
                </button>
              </div>
            )}

            {connectTab === 'wifi' && selectedDevice && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 bg-[#F6F7F4] rounded-lg text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold">HTTP Endpoint</span>
                      <button
                        type="button"
                        onClick={() => copyText('url', httpIngestUrl)}
                        className="text-emerald-800 font-semibold inline-flex items-center gap-1"
                      >
                        {copiedKey === 'url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        Copy
                      </button>
                    </div>
                    <p className="font-mono break-all">{httpIngestUrl}</p>
                  </div>
                  <div className="p-3 bg-[#F6F7F4] rounded-lg text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold">Device Token</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => copyText('token', selectedDevice.apiToken)}
                          className="text-emerald-800 font-semibold"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={handleRotateToken}
                          className="text-stone-600 inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Rotate
                        </button>
                      </div>
                    </div>
                    <p className="font-mono break-all">{selectedDevice.apiToken}</p>
                  </div>
                </div>
                <pre className="p-4 bg-stone-950 text-stone-100 rounded-lg text-xs font-mono overflow-x-auto">
                  {esp32FirmwareCode}
                </pre>
              </div>
            )}

            {connectTab === 'serial' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-[#F6F7F4] rounded-lg">
                  <span className="text-xs font-semibold">USB Web Serial (Arduino / ESP32)</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={baudRate}
                      onChange={(e) => setBaudRate(Number(e.target.value))}
                      className="px-2 py-1 text-xs bg-white border border-stone-300 rounded"
                    >
                      <option value={9600}>9600 baud</option>
                      <option value={115200}>115200 baud</option>
                    </select>
                    {!serialConnected ? (
                      <button
                        type="button"
                        onClick={handleConnectUsbSerial}
                        className="px-3 py-1.5 text-xs font-semibold bg-emerald-900 text-white rounded"
                      >
                        Connect USB
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDisconnectUsbSerial}
                        className="px-3 py-1.5 text-xs font-semibold bg-red-700 text-white rounded"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
                {serialError && (
                  <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded">
                    {serialError}
                  </p>
                )}
                {serialLogs.length > 0 && (
                  <div className="p-3 bg-stone-950 text-emerald-200 rounded font-mono text-xs max-h-32 overflow-y-auto">
                    {serialLogs.map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {connectTab === 'lorawan' && (
              <div className="p-3 bg-[#F6F7F4] rounded-lg text-xs space-y-1">
                <span className="font-semibold block">LoRaWAN / MQTT Webhook URL:</span>
                <p className="font-mono break-all">{loraWebhookUrl}</p>
              </div>
            )}

            {/* Sensor & Open-Meteo Trend Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-stone-200">
              <div className="h-[200px]">
                <p className="text-xs font-semibold text-stone-700 mb-2">
                  Sensor Pressure & Rain Trend
                </p>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={sensorTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" domain={['dataMin - 2', 'dataMax + 2']} tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      yAxisId="right"
                      type="monotone"
                      dataKey="rainRateMmHr"
                      fill="#DCFCE7"
                      stroke="#166534"
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="pressureHpa"
                      stroke="#DC2626"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="h-[200px]">
                <p className="text-xs font-semibold text-stone-700 mb-2">
                  Next 12 Hours Rain Chance (%)
                </p>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={openMeteoHourly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="hourLabel" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="rainProb"
                      fill="#E0F2FE"
                      stroke="#0369A1"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
