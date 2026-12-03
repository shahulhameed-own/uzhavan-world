import 'dotenv/config';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import {
  generateDeviceToken,
  getStore,
  saveStore,
  TAMIL_NADU_DISTRICTS,
} from './server/data.ts';
import {
  computeFusedDisasterPrediction,
  normalizeHardwarePayload,
} from './server/fusionEngine.ts';
import type {
  AlertLog,
  EquipmentListing,
  FarmerProfile,
  HardwareDevice,
  HardwareSensorReading,
  HardwareTransport,
  HourlyForecast,
  MarketplaceListing,
  RealtimeWsEvent,
  RegionalLanguage,
  RiskSeverity,
  WeatherData,
} from './src/types.ts';

const PORT = 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// In-memory Open-Meteo weather cache per district (refreshed every 10 min or on demand)
const weatherCache = new Map<string, { data: WeatherData; cachedAtMs: number }>();
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;

let wsServer: WebSocketServer | null = null;

function broadcastWs(event: RealtimeWsEvent): void {
  if (!wsServer) return;
  const serialized = JSON.stringify(event);
  for (const client of wsServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

let sharedAiClient: GoogleGenAI | null = null;
let sharedTtsAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedAiClient;
}

function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  if (!sharedTtsAiClient) {
    sharedTtsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedTtsAiClient;
}

function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Morning Mist / Fog';
  if (code <= 57) return 'Light Drizzle';
  if (code <= 65) return 'Moderate to Heavy Rain';
  if (code <= 82) return 'Monsoon Rain Showers';
  if (code >= 95) return 'Thunderstorm Warning';
  return 'Variable Clouds';
}

function buildAutomatedWarnings(
  sevenDayRainMm: number,
  maxTemp: number,
  avgHumidity: number,
  soilMoisturePct: number
): WeatherData['warnings'] {
  const warnings: WeatherData['warnings'] = [];
  if (sevenDayRainMm >= 65) {
    warnings.push({
      type: 'Flood & Waterlogging Risk',
      severity: sevenDayRainMm >= 110 ? 'Critical' : 'High',
      detail: `${sevenDayRainMm.toFixed(1)} mm rainfall forecast over 7 days. Clear field drainage channels immediately.`,
    });
  } else if (sevenDayRainMm < 8) {
    warnings.push({
      type: 'Dry Spell & Drought Watch',
      severity: soilMoisturePct < 35 ? 'High' : 'Moderate',
      detail: `Only ${sevenDayRainMm.toFixed(1)} mm rain expected in 7 days. Prioritize mulching and drip irrigation.`,
    });
  }

  if (maxTemp >= 37) {
    warnings.push({
      type: 'Extreme Heat Stress Alert',
      severity: maxTemp >= 40 ? 'Critical' : 'High',
      detail: `Peak temperature reaching ${maxTemp.toFixed(1)}°C. Avoid afternoon spraying and irrigate at dawn.`,
    });
  }

  if (avgHumidity >= 78) {
    warnings.push({
      type: 'Pest & Fungal Blight Risk',
      severity: avgHumidity >= 86 ? 'High' : 'Moderate',
      detail: `Sustained ${Math.round(avgHumidity)}% humidity elevates Rice Blast, Leaf Folder, and Fungal Rot probability.`,
    });
  }

  if (soilMoisturePct < 35) {
    warnings.push({
      type: 'Low Soil Moisture',
      severity: 'High',
      detail: `Top-layer soil moisture at ${Math.round(soilMoisturePct)}%. Smart irrigation trigger advised.`,
    });
  }

  if (warnings.length === 0) {
    warnings.push({
      type: 'Favorable Field Window',
      severity: 'Low',
      detail: 'Weather parameters remain within stable thresholds for standard field operations.',
    });
  }

  return warnings;
}

async function fetchLiveDistrictWeather(districtName: string): Promise<WeatherData> {
  const district =
    TAMIL_NADU_DISTRICTS.find(
      (d) => d.name.toLowerCase() === districtName.toLowerCase()
    ) || TAMIL_NADU_DISTRICTS[0];

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${district.lat}&longitude=${district.lon}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,surface_pressure,weather_code` +
    `&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,surface_pressure,wind_gusts_10m,soil_moisture_0_to_7cm` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean` +
    `&timezone=Asia%2FKolkata&forecast_days=7`;

  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) {
    throw new Error(`Open-Meteo returned HTTP ${response.status}`);
  }
  const raw = (await response.json()) as {
    current: {
      time?: string;
      temperature_2m: number;
      relative_humidity_2m: number;
      precipitation: number;
      wind_speed_10m: number;
      surface_pressure?: number;
      weather_code: number;
    };
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      relative_humidity_2m?: number[];
      precipitation?: number[];
      precipitation_probability?: number[];
      surface_pressure?: number[];
      wind_gusts_10m?: number[];
      soil_moisture_0_to_7cm?: Array<number | null>;
    };
    daily: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      precipitation_probability_max: number[];
      wind_speed_10m_max: number[];
      relative_humidity_2m_mean?: number[];
    };
  };

  // Pick next 24 hourly slices starting from current hour
  const hourlyTimes = raw.hourly?.time || [];
  const currentIsoHour = (raw.current.time || new Date().toISOString()).slice(0, 13);
  let startIdx = hourlyTimes.findIndex((t) => t.startsWith(currentIsoHour));
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyForecast[] = [];
  for (let i = startIdx; i < Math.min(hourlyTimes.length, startIdx + 24); i++) {
    const timeStr = hourlyTimes[i];
    const rawSoil = raw.hourly?.soil_moisture_0_to_7cm?.[i];
    const soilPct =
      typeof rawSoil === 'number'
        ? Math.min(95, Math.max(15, Math.round((rawSoil / 0.45) * 100)))
        : 48;

    hourly.push({
      time: timeStr,
      hourLabel: timeStr.slice(11, 16),
      temperature: Number((raw.hourly?.temperature_2m?.[i] ?? raw.current.temperature_2m).toFixed(1)),
      humidity: Math.round(raw.hourly?.relative_humidity_2m?.[i] ?? raw.current.relative_humidity_2m),
      precipitationMm: Number((raw.hourly?.precipitation?.[i] ?? 0).toFixed(1)),
      rainProb: Math.round(raw.hourly?.precipitation_probability?.[i] ?? 20),
      surfacePressureHpa: Number(
        (raw.hourly?.surface_pressure?.[i] ?? raw.current.surface_pressure ?? 1010.5).toFixed(1)
      ),
      windGustKmh: Number(
        (raw.hourly?.wind_gusts_10m?.[i] ?? raw.current.wind_speed_10m * 1.3).toFixed(1)
      ),
      soilMoisturePct: soilPct,
    });
  }

  const soilMoisturePct = hourly[0]?.soilMoisturePct ?? 48;
  const next6Hours = hourly.slice(0, 6);
  const next6HoursRainMm = Number(
    next6Hours.reduce((s, h) => s + h.precipitationMm, 0).toFixed(1)
  );
  const next6HoursMaxRainProb =
    next6Hours.length > 0 ? Math.max(...next6Hours.map((h) => h.rainProb)) : 20;

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daily = raw.daily.time.map((dateStr, idx) => {
    const dt = new Date(`${dateStr}T00:00:00+05:30`);
    return {
      date: dateStr,
      dayLabel: idx === 0 ? 'Today' : dayNames[dt.getDay()],
      tempMax: Number((raw.daily.temperature_2m_max[idx] ?? 32).toFixed(1)),
      tempMin: Number((raw.daily.temperature_2m_min[idx] ?? 24).toFixed(1)),
      rainMm: Number((raw.daily.precipitation_sum[idx] ?? 0).toFixed(1)),
      rainProb: Math.round(raw.daily.precipitation_probability_max[idx] ?? 20),
      windKmh: Number((raw.daily.wind_speed_10m_max[idx] ?? 12).toFixed(1)),
      humidity: Math.round(
        raw.daily.relative_humidity_2m_mean?.[idx] ?? raw.current.relative_humidity_2m
      ),
    };
  });

  const sevenDayRainMm = Number(daily.reduce((sum, d) => sum + d.rainMm, 0).toFixed(1));
  const maxTempNext7Days = Math.max(...daily.map((d) => d.tempMax));
  const minTempNext7Days = Math.min(...daily.map((d) => d.tempMin));
  const avgHumidity = Math.round(
    daily.reduce((sum, d) => sum + d.humidity, 0) / Math.max(1, daily.length)
  );

  return {
    district: district.name,
    latitude: district.lat,
    longitude: district.lon,
    source: 'Open-Meteo Meteorological Forecast (Hourly + 7-Day ECMWF / IMD Grid)',
    fetchedAt: new Date().toISOString(),
    current: {
      temperature: Number(raw.current.temperature_2m.toFixed(1)),
      humidity: Math.round(raw.current.relative_humidity_2m),
      windSpeed: Number(raw.current.wind_speed_10m.toFixed(1)),
      precipitation: Number(raw.current.precipitation.toFixed(1)),
      soilMoisturePct,
      surfacePressureHpa: Number((raw.current.surface_pressure ?? 1010.2).toFixed(1)),
      weatherCode: raw.current.weather_code,
      conditionLabel: weatherCodeToLabel(raw.current.weather_code),
    },
    totals: {
      sevenDayRainMm,
      next6HoursRainMm,
      next6HoursMaxRainProb,
      maxTempNext7Days,
      minTempNext7Days,
      avgHumidity,
    },
    warnings: buildAutomatedWarnings(
      sevenDayRainMm,
      maxTempNext7Days,
      avgHumidity,
      soilMoisturePct
    ),
    hourly,
    daily,
  };
}

function buildBaselineRegionalWeather(districtName: string): WeatherData {
  const district =
    TAMIL_NADU_DISTRICTS.find(
      (d) => d.name.toLowerCase() === districtName.toLowerCase()
    ) || TAMIL_NADU_DISTRICTS[0];

  const isCoastal = ['Thanjavur', 'Nagapattinam', 'Cuddalore', 'Thoothukudi'].includes(
    district.name
  );
  const baseTemp = isCoastal ? 30.6 : 33.4;
  const baseHumidity = isCoastal ? 82 : 68;
  const baseRain = isCoastal
    ? [18.4, 24.0, 9.2, 4.1, 12.6, 21.5, 6.0]
    : [2.4, 0.0, 1.2, 6.5, 3.0, 0.0, 1.5];
  const dayLabels = ['Today', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
  const today = new Date();

  const hourly: HourlyForecast[] = Array.from({ length: 24 }, (_, idx) => {
    const dt = new Date(today.getTime() + idx * 3600_000);
    const rainProb = isCoastal ? Math.min(92, 45 + (idx % 6) * 8) : 18 + (idx % 5) * 4;
    const precip = isCoastal && idx < 6 ? Number((1.2 + (idx % 3) * 1.4).toFixed(1)) : 0.2;
    return {
      time: dt.toISOString(),
      hourLabel: dt.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
      temperature: Number((baseTemp - Math.abs(idx - 6) * 0.25).toFixed(1)),
      humidity: Math.min(94, baseHumidity + (idx % 4) * 2),
      precipitationMm: precip,
      rainProb,
      surfacePressureHpa: Number((1009.4 - (idx % 6) * 0.35).toFixed(1)),
      windGustKmh: Number((18.5 + (idx % 5) * 2.4).toFixed(1)),
      soilMoisturePct: isCoastal ? 55 : 34,
    };
  });

  const daily = baseRain.map((rainMm, i) => {
    const dt = new Date(today.getTime() + i * 86400000);
    return {
      date: dt.toISOString().slice(0, 10),
      dayLabel: dayLabels[i],
      tempMax: Number((baseTemp + (i % 3) * 0.7).toFixed(1)),
      tempMin: Number((baseTemp - 7.4 + (i % 2) * 0.5).toFixed(1)),
      rainMm,
      rainProb: rainMm > 10 ? 78 : rainMm > 2 ? 42 : 18,
      windKmh: Number((13.5 + (i % 4) * 2.2).toFixed(1)),
      humidity: Math.min(92, baseHumidity + (rainMm > 10 ? 6 : -3)),
    };
  });

  const sevenDayRainMm = Number(daily.reduce((s, d) => s + d.rainMm, 0).toFixed(1));
  const next6HoursRainMm = Number(
    hourly.slice(0, 6).reduce((s, h) => s + h.precipitationMm, 0).toFixed(1)
  );
  const next6HoursMaxRainProb = Math.max(...hourly.slice(0, 6).map((h) => h.rainProb));
  const maxTempNext7Days = Math.max(...daily.map((d) => d.tempMax));
  const minTempNext7Days = Math.min(...daily.map((d) => d.tempMin));
  const avgHumidity = Math.round(daily.reduce((s, d) => s + d.humidity, 0) / daily.length);
  const soilMoisturePct = isCoastal ? 54 : 32;

  return {
    district: district.name,
    latitude: district.lat,
    longitude: district.lon,
    source: 'Tamil Nadu Monsoon Climatology Baseline (Open-Meteo Fallback)',
    fetchedAt: new Date().toISOString(),
    current: {
      temperature: baseTemp,
      humidity: baseHumidity,
      windSpeed: 14.8,
      precipitation: daily[0].rainMm > 5 ? 2.4 : 0,
      soilMoisturePct,
      surfacePressureHpa: 1009.2,
      weatherCode: isCoastal ? 61 : 2,
      conditionLabel: isCoastal ? 'Monsoon Rain Showers' : 'Partly Cloudy',
    },
    totals: {
      sevenDayRainMm,
      next6HoursRainMm,
      next6HoursMaxRainProb,
      maxTempNext7Days,
      minTempNext7Days,
      avgHumidity,
    },
    warnings: buildAutomatedWarnings(
      sevenDayRainMm,
      maxTempNext7Days,
      avgHumidity,
      soilMoisturePct
    ),
    hourly,
    daily,
  };
}

async function getWeatherForDistrict(
  districtName: string,
  forceRefresh = false
): Promise<WeatherData> {
  const key = districtName.toLowerCase();
  const cached = weatherCache.get(key);
  if (!forceRefresh && cached && Date.now() - cached.cachedAtMs < WEATHER_CACHE_TTL_MS) {
    return cached.data;
  }
  try {
    const live = await fetchLiveDistrictWeather(districtName);
    weatherCache.set(key, { data: live, cachedAtMs: Date.now() });
    return live;
  } catch {
    const fallback = buildBaselineRegionalWeather(districtName);
    weatherCache.set(key, { data: fallback, cachedAtMs: Date.now() });
    return fallback;
  }
}

/**
 * Shared ingestion pipeline for HTTP REST, WebSocket frames, USB Web Serial,
 * and LoRaWAN / MQTT gateway webhooks.
 */
async function processHardwarePacket(
  rawBody: Record<string, unknown>,
  transport: HardwareTransport,
  providedToken?: string,
  skipTokenCheck = false
): Promise<{
  status: number;
  error?: string;
  reading?: HardwareSensorReading;
  device?: HardwareDevice;
}> {
  const store = getStore();
  const defaultDevice = store.hardwareDevices[0];
  const latestPrevious = store.sensorReadings[store.sensorReadings.length - 1];

  const normalized = normalizeHardwarePayload(
    rawBody,
    latestPrevious,
    defaultDevice?.id || 'UZH-NODE-01',
    transport
  );

  // Locate or auto-bind device
  let device = store.hardwareDevices.find(
    (d) => d.id.toLowerCase() === normalized.deviceId.toLowerCase()
  );

  if (device && !skipTokenCheck && providedToken) {
    if (device.apiToken !== providedToken) {
      return { status: 401, error: 'Invalid hardware device token.' };
    }
  } else if (device && !skipTokenCheck && !providedToken) {
    return {
      status: 401,
      error: 'Missing x-device-token header or Authorization Bearer token.',
    };
  }

  if (!device) {
    device = {
      id: normalized.deviceId,
      name: `Field Sensor Node (${normalized.deviceId})`,
      zoneId: store.irrigationZones[0]?.id || 'zone-1',
      district: store.profile.district,
      transport,
      apiToken: providedToken || generateDeviceToken(),
      batteryPct: normalized.batteryPct ?? 90,
      rssiDbm: normalized.rssiDbm ?? -68,
      lastSeenAt: normalized.recordedAt,
      firmwareVersion: 'v2.4.1',
      packetCount: 0,
    };
    store.hardwareDevices.push(device);
  }

  // Update device heartbeat metadata
  device.transport = transport;
  device.lastSeenAt = normalized.recordedAt;
  device.packetCount += 1;
  if (typeof normalized.batteryPct === 'number') device.batteryPct = normalized.batteryPct;
  if (typeof normalized.rssiDbm === 'number') device.rssiDbm = normalized.rssiDbm;

  // Append reading to rolling 60-point ring buffer
  store.sensorReadings.push(normalized);
  if (store.sensorReadings.length > 60) {
    store.sensorReadings = store.sensorReadings.slice(-60);
  }

  // Fetch cached/live Open-Meteo data and run Fused Prediction Engine
  const weather = await getWeatherForDistrict(device.district || store.profile.district);
  const prevLevel = store.fusedPrediction?.overallLevel;
  const fusedPrediction = computeFusedDisasterPrediction(
    store.sensorReadings,
    weather,
    device.district || store.profile.district,
    false
  );
  store.fusedPrediction = fusedPrediction;

  // Automatically synchronize mapped Smart Irrigation Zone with real hardware sensor & prediction
  const mappedZone =
    store.irrigationZones.find((z) => z.id === device!.zoneId) || store.irrigationZones[0];

  if (mappedZone) {
    mappedZone.moisturePct = Math.round(normalized.soilMoisturePct);
    mappedZone.soilTempC = normalized.soilTempC;
    mappedZone.ecLevel = normalized.ecDsM;

    if (mappedZone.autoMode) {
      if (fusedPrediction.autoValveProtectionEngaged) {
        mappedZone.valveOpen = false;
        mappedZone.rainDelayActive = true;
        mappedZone.flowRateLpm = 0;
        mappedZone.lastActionNote = `Auto-Locked by ${device.id}: ${
          normalized.rainRateMmHr >= 1
            ? `Live rain ${normalized.rainRateMmHr} mm/hr`
            : `${fusedPrediction.rainProbabilityNext3Hours}% fused rain/flood risk`
        }.`;
      } else if (mappedZone.moisturePct < mappedZone.minThresholdPct) {
        mappedZone.valveOpen = true;
        mappedZone.rainDelayActive = false;
        mappedZone.flowRateLpm = 116;
        mappedZone.todayLitersUsed += 95;
        mappedZone.lastActionNote = `Auto-Opened by ${device.id}: Moisture ${mappedZone.moisturePct}% < ${mappedZone.minThresholdPct}% (Low Open-Meteo rain risk).`;
      } else if (mappedZone.moisturePct >= mappedZone.targetMoisturePct) {
        mappedZone.valveOpen = false;
        mappedZone.rainDelayActive = false;
        mappedZone.flowRateLpm = 0;
        mappedZone.lastActionNote = `Auto-Closed by ${device.id}: Target moisture ${mappedZone.targetMoisturePct}% achieved.`;
      } else {
        mappedZone.rainDelayActive = false;
        mappedZone.lastActionNote = `Synced with ${device.id}: Moisture ${mappedZone.moisturePct}% · Pressure ${normalized.pressureHpa} hPa.`;
      }
    }

    mappedZone.history = [
      ...mappedZone.history.slice(-7),
      { time: normalized.timeLabel, moisture: mappedZone.moisturePct },
    ];
  }

  // Automatically log high-priority disaster alerts when transitioning into Warning/Emergency
  let alertAdded = false;
  if (
    (fusedPrediction.overallLevel === 'Emergency' ||
      fusedPrediction.overallLevel === 'Warning') &&
    prevLevel !== fusedPrediction.overallLevel
  ) {
    const autoAlert: AlertLog = {
      id: `alert-auto-${Date.now()}`,
      channel: 'Mobile App',
      recipient: store.profile.phone,
      language: store.profile.preferredLanguage || 'Tamil',
      message: `${fusedPrediction.headline} | ${fusedPrediction.tamilHeadline}`,
      sentAt: new Date().toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'Auto-Triggered (Sensor + Open-Meteo)',
    };
    store.alertLogs.unshift(autoAlert);
    store.alertLogs = store.alertLogs.slice(0, 25);
    alertAdded = true;
  }

  saveStore(store);

  broadcastWs({
    type: 'sensor:reading',
    payload: {
      reading: normalized,
      device,
      fusedPrediction,
      irrigationZones: store.irrigationZones,
      ...(alertAdded ? { alertLogs: store.alertLogs } : {}),
    },
  });

  return { status: 200, reading: normalized, device };
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const errMsg = error instanceof Error ? error.message : String(error);
  if (
    errMsg.includes('GEMINI_API_KEY') ||
    errMsg.includes('API_KEY_INVALID') ||
    errMsg.includes('403')
  ) {
    return {
      status: 400,
      message:
        'AI key issue detected. Please verify your Gemini API key in the Settings > Secrets panel.',
    };
  }
  if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
    return {
      status: 429,
      message:
        'AI request rate limit reached. Please wait a moment and try again, or check quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `AI analysis request failed: ${errMsg}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const server = http.createServer(app);
  wsServer = new WebSocketServer({ server, path: '/ws' });

  wsServer.on('connection', async (socket) => {
    const store = getStore();
    const weather = await getWeatherForDistrict(store.profile.district);
    if (!store.fusedPrediction) {
      store.fusedPrediction = computeFusedDisasterPrediction(
        store.sensorReadings,
        weather,
        store.profile.district,
        false
      );
      saveStore(store);
    }

    const initMsg: RealtimeWsEvent = {
      type: 'init',
      payload: {
        hardwareDevices: store.hardwareDevices,
        sensorReadings: store.sensorReadings,
        fusedPrediction: store.fusedPrediction,
        irrigationZones: store.irrigationZones,
        alertLogs: store.alertLogs,
        weather,
      },
    };
    socket.send(JSON.stringify(initMsg));

    // Allow hardware nodes to stream telemetry directly over WebSocket as well
    socket.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          token?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'hardware:ingest' && msg.payload) {
          await processHardwarePacket(
            msg.payload,
            'WebSocket',
            msg.token,
            false
          );
        }
      } catch {
        // Ignore malformed socket frames
      }
    });
  });

  // 1. State endpoint (bootstraps complete workspace + fused prediction)
  app.get('/api/state', async (_req, res) => {
    const store = getStore();
    const weather = await getWeatherForDistrict(store.profile.district);
    store.fusedPrediction = computeFusedDisasterPrediction(
      store.sensorReadings,
      weather,
      store.profile.district,
      store.fusedPrediction?.acknowledged ?? false
    );
    saveStore(store);
    res.json({ ...store, districts: TAMIL_NADU_DISTRICTS, weather });
  });

  // 2. Live Official Open-Meteo Weather endpoint (also refreshes fused prediction)
  app.get('/api/weather', async (req, res) => {
    const store = getStore();
    const district = String(req.query.district || store.profile.district || 'Thanjavur');
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const weather = await getWeatherForDistrict(district, force);
    store.fusedPrediction = computeFusedDisasterPrediction(
      store.sensorReadings,
      weather,
      district,
      store.fusedPrediction?.acknowledged ?? false
    );
    saveStore(store);
    broadcastWs({
      type: 'prediction:updated',
      payload: { fusedPrediction: store.fusedPrediction, weather },
    });
    res.json({ weather, fusedPrediction: store.fusedPrediction });
  });

  // 3. Hardware Sensor Ingestion (ESP32 / Raspberry Pi HTTP REST + USB Web Serial forwarder)
  app.post('/api/hardware/ingest', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(req.headers['x-device-token'] || bearer || body.token || '');

    const rawTransport = String(body.transport || 'HTTP REST');
    const transport: HardwareTransport =
      rawTransport === 'USB Serial' ||
      rawTransport === 'WebSocket' ||
      rawTransport === 'LoRaWAN / MQTT'
        ? rawTransport
        : 'HTTP REST';

    // Internal browser-authenticated USB Serial or Field Simulator sends the active device token
    const result = await processHardwarePacket(body, transport, headerToken, false);
    if (result.error) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const store = getStore();
    res.json({
      ok: true,
      reading: result.reading,
      device: result.device,
      fusedPrediction: store.fusedPrediction,
      irrigationZones: store.irrigationZones,
    });
  });

  // 4. LoRaWAN / MQTT Gateway Webhook (TTN v3, ChirpStack, EMQX HTTP bridge)
  app.post('/api/hardware/webhook/lorawan', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(
      req.headers['x-device-token'] || req.query.token || bearer || body.token || ''
    );

    const result = await processHardwarePacket(
      body,
      'LoRaWAN / MQTT',
      headerToken,
      false
    );
    if (result.error) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const store = getStore();
    res.json({
      ok: true,
      reading: result.reading,
      device: result.device,
      fusedPrediction: store.fusedPrediction,
    });
  });

  // 5. Hardware Device Management (Register new sensor node or rotate token)
  app.post('/api/hardware/devices', (req, res) => {
    const store = getStore();
    const { action, deviceId, name, zoneId, transport } = req.body as {
      action?: 'register' | 'rotate-token';
      deviceId?: string;
      name?: string;
      zoneId?: string;
      transport?: HardwareTransport;
    };

    if (action === 'rotate-token' && deviceId) {
      const target = store.hardwareDevices.find((d) => d.id === deviceId);
      if (!target) {
        res.status(404).json({ error: 'Hardware device not found.' });
        return;
      }
      target.apiToken = generateDeviceToken();
      saveStore(store);
      broadcastWs({
        type: 'device:updated',
        payload: { hardwareDevices: store.hardwareDevices },
      });
      res.json({ device: target, hardwareDevices: store.hardwareDevices });
      return;
    }

    const cleanId = (deviceId || `UZH-NODE-${String(store.hardwareDevices.length + 1).padStart(2, '0')}`)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (store.hardwareDevices.some((d) => d.id === cleanId)) {
      res.status(409).json({ error: `Device ID ${cleanId} is already registered.` });
      return;
    }

    const newDevice: HardwareDevice = {
      id: cleanId,
      name: (name || `Field Sensor Node ${cleanId}`).trim(),
      zoneId: zoneId || store.irrigationZones[0]?.id || 'zone-1',
      district: store.profile.district,
      transport: transport || 'HTTP REST',
      apiToken: generateDeviceToken(),
      batteryPct: 100,
      rssiDbm: -62,
      lastSeenAt: new Date().toISOString(),
      firmwareVersion: 'v2.4.1',
      packetCount: 0,
    };

    store.hardwareDevices.push(newDevice);
    saveStore(store);
    broadcastWs({
      type: 'device:updated',
      payload: { hardwareDevices: store.hardwareDevices },
    });
    res.json({ device: newDevice, hardwareDevices: store.hardwareDevices });
  });

  // 6. Acknowledge Active Disaster Alert Banner
  app.post('/api/hardware/acknowledge', (_req, res) => {
    const store = getStore();
    if (store.fusedPrediction) {
      store.fusedPrediction.acknowledged = true;
      saveStore(store);
      broadcastWs({
        type: 'prediction:updated',
        payload: { fusedPrediction: store.fusedPrediction },
      });
    }
    res.json({ fusedPrediction: store.fusedPrediction });
  });

  // 7. Farmer Profile + Live Tamil Nadu Sowing Bio update
  app.post('/api/profile', (req, res) => {
    const store = getStore();
    const incoming = req.body as Partial<FarmerProfile>;
    const updatedProfile: FarmerProfile = {
      ...store.profile,
      ...incoming,
      farmAreaAcres: Math.max(0.25, Number(incoming.farmAreaAcres ?? store.profile.farmAreaAcres)),
    };
    store.profile = updatedProfile;

    // Keep default device district synced with farmer's active farm
    if (store.hardwareDevices[0]) {
      store.hardwareDevices[0].district = updatedProfile.district;
    }

    const existingIdx = store.sowingNetwork.findIndex(
      (e) => e.id === updatedProfile.id || e.isCurrentUser
    );
    const updatedEntry = {
      id: updatedProfile.id,
      farmerName: updatedProfile.name,
      district: updatedProfile.district,
      village: updatedProfile.village,
      crop: updatedProfile.cropType,
      season: updatedProfile.season,
      acres: updatedProfile.farmAreaAcres,
      sowingDate: updatedProfile.sowingDate,
      bioNote: updatedProfile.bioNote,
      isCurrentUser: true,
    };

    if (existingIdx >= 0) {
      store.sowingNetwork[existingIdx] = updatedEntry;
    } else {
      store.sowingNetwork.unshift(updatedEntry);
    }

    saveStore(store);
    res.json({ profile: store.profile, sowingNetwork: store.sowingNetwork });
  });

  // 8. Add/update regional farmer sowing pledge
  app.post('/api/network/pledge', (req, res) => {
    const store = getStore();
    const { crop, acres, bioNote, district, village, season, farmerName } = req.body as {
      crop?: string;
      acres?: number;
      bioNote?: string;
      district?: string;
      village?: string;
      season?: string;
      farmerName?: string;
    };

    if (!crop) {
      res.status(400).json({ error: 'Crop selection is required.' });
      return;
    }

    store.profile.cropType = crop;
    if (acres) store.profile.farmAreaAcres = Math.max(0.25, Number(acres));
    if (bioNote !== undefined) store.profile.bioNote = bioNote;
    if (district) store.profile.district = district;
    if (village) store.profile.village = village;
    if (season) store.profile.season = season;
    if (farmerName) store.profile.name = farmerName;

    const existingIdx = store.sowingNetwork.findIndex(
      (e) => e.isCurrentUser || e.id === store.profile.id
    );
    const updatedEntry = {
      id: store.profile.id,
      farmerName: store.profile.name,
      district: store.profile.district,
      village: store.profile.village,
      crop: store.profile.cropType,
      season: store.profile.season,
      acres: store.profile.farmAreaAcres,
      sowingDate: new Date().toISOString().slice(0, 10),
      bioNote:
        store.profile.bioNote ||
        `Seeding ${store.profile.cropType} in ${store.profile.farmAreaAcres} acres in ${store.profile.district}.`,
      isCurrentUser: true,
    };

    if (existingIdx >= 0) {
      store.sowingNetwork[existingIdx] = updatedEntry;
    } else {
      store.sowingNetwork.unshift(updatedEntry);
    }

    saveStore(store);
    res.json({ profile: store.profile, sowingNetwork: store.sowingNetwork });
  });

  // 9. Fused AI Weather + Hardware Sensor Disaster Analysis (Gemini)
  app.post('/api/ai/risk-analysis', async (req, res) => {
    try {
      const store = getStore();
      const { weather, profile, language } = req.body as {
        weather: WeatherData;
        profile: FarmerProfile;
        language: RegionalLanguage;
      };

      const ai = getGeminiClient();
      const targetLang = language || profile.preferredLanguage || 'Tamil';
      const latestSensor = store.sensorReadings[store.sensorReadings.length - 1];
      const fused = store.fusedPrediction;

      const hardwareSection = latestSensor
        ? `LIVE ON-FARM HARDWARE SENSOR TELEMETRY (${latestSensor.deviceId} via ${latestSensor.transport}):
- Ground Soil Moisture: ${latestSensor.soilMoisturePct}% | Soil Temp: ${latestSensor.soilTempC}°C
- Field Air Temp: ${latestSensor.airTempC}°C | Air Humidity: ${latestSensor.airHumidityPct}%
- Barometric Pressure: ${latestSensor.pressureHpa} hPa (3-hr change: ${fused ? `${fused.pressureDelta3hHpa >= 0 ? '+' : ''}${fused.pressureDelta3hHpa} hPa` : '0 hPa'})
- Field Tipping Rain Gauge: ${latestSensor.rainRateMmHr} mm/hr | Leaf Wetness: ${latestSensor.leafWetnessPct}%
- Flood Ultrasonic Water Level: ${latestSensor.waterLevelCm} cm | Anemometer Wind: ${latestSensor.windSpeedKmh} km/h
- Soil Chemistry: pH ${latestSensor.soilPh}, EC ${latestSensor.ecDsM} dS/m, N=${latestSensor.nitrogenMgKg} / P=${latestSensor.phosphorusMgKg} / K=${latestSensor.potassiumMgKg} mg/kg
- Fused Engine Alert Level: ${fused?.overallLevel || 'Nominal'} (Next-3h Fused Rain Prob: ${fused?.rainProbabilityNext3Hours ?? 0}% · ${fused?.estimatedRainOnsetWindow || 'N/A'})`
        : 'No hardware sensor packets received yet.';

      const prompt = `You are Uzhavan World's senior Tamil Nadu agrometeorologist and disaster-response agronomist.
Fuse the LIVE ON-FARM HARDWARE SENSOR DATA with the LIVE OPEN-METEO FORECAST and farmer crop profile to generate urgent, practical rain & disaster protection instructions in ${targetLang}.

FARMER PROFILE:
- District & Village: ${profile.district}, ${profile.village} (Tamil Nadu, India)
- Crop: ${profile.cropType}
- Soil Type: ${profile.soilType}
- Sowing Date: ${profile.sowingDate}
- Current Growth Stage: ${profile.growthStage}
- Farm Area: ${profile.farmAreaAcres} acres

${hardwareSection}

OPEN-METEO OFFICIAL FORECAST:
- Current Temp: ${weather.current.temperature}°C | 7-Day Max: ${weather.totals.maxTempNext7Days}°C | Min: ${weather.totals.minTempNext7Days}°C
- Current Humidity: ${weather.current.humidity}% | 7-Day Avg Humidity: ${weather.totals.avgHumidity}%
- Next-6h Rain Forecast: ${weather.totals.next6HoursRainMm} mm (Max Prob ${weather.totals.next6HoursMaxRainProb}%) | 7-Day Total: ${weather.totals.sevenDayRainMm} mm
- Surface Pressure: ${weather.current.surfacePressureHpa} hPa | Wind Speed: ${weather.current.windSpeed} km/h
- 7-Day Daily Breakdown: ${weather.daily.map((d) => `${d.dayLabel}: ${d.tempMax}°C, rain ${d.rainMm}mm (${d.rainProb}%)`).join('; ')}

REQUIREMENTS:
1. Evaluate ALL FIVE risk categories strictly, explicitly referencing the hardware sensor numbers (pressure drop, water level, soil moisture, leaf wetness, NPK/pH) alongside Open-Meteo:
   - "Rainfall Prediction & Flood Preparation"
   - "Drought & Irrigation Management"
   - "Extreme Temperature Alerts"
   - "Weather-Based Pest & Disease Risk"
   - "Soil Moisture & Crop Health Monitoring"
2. Write headline, explanation, actionSteps, summary, smsAlertText, and whatsappAlertText naturally and clearly in ${targetLang}.
3. Keep each category's actionSteps to 2–3 concrete, immediate farm actions tailored specifically to ${profile.cropType} at ${profile.growthStage}.
4. Keep smsAlertText under 160 characters and whatsappAlertText well-formatted for farmer WhatsApp broadcast.`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallStatus: {
                type: Type.STRING,
                description: 'One of: Low, Moderate, High, Critical',
              },
              summary: { type: Type.STRING },
              risks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    actionSteps: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
              },
              smsAlertText: { type: Type.STRING },
              whatsappAlertText: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const normalizeSeverity = (val?: string): RiskSeverity => {
        if (val === 'Critical' || val === 'High' || val === 'Moderate' || val === 'Low') {
          return val;
        }
        return 'Moderate';
      };

      res.json({
        language: targetLang,
        generatedAt: new Date().toISOString(),
        overallStatus: normalizeSeverity(parsed.overallStatus),
        summary: parsed.summary || '',
        risks: Array.isArray(parsed.risks)
          ? parsed.risks.map((r: Record<string, unknown>) => ({
              category: String(r.category || 'Field Risk'),
              severity: normalizeSeverity(String(r.severity || 'Moderate')),
              headline: String(r.headline || ''),
              explanation: String(r.explanation || ''),
              actionSteps: Array.isArray(r.actionSteps) ? r.actionSteps.map(String) : [],
            }))
          : [],
        smsAlertText: parsed.smsAlertText || '',
        whatsappAlertText: parsed.whatsappAlertText || '',
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 10. AI Market Price Forecasting + Oversupply Crop Recommendation
  app.post('/api/ai/price-forecast', async (req, res) => {
    try {
      const {
        crop,
        district,
        season,
        sowingSharePercent,
        totalFarmersForCrop,
        totalRegionalFarmers,
        underplantedCrops,
        language,
      } = req.body as {
        crop: string;
        district: string;
        season: string;
        sowingSharePercent: number;
        totalFarmersForCrop: number;
        totalRegionalFarmers: number;
        underplantedCrops: string[];
        language: RegionalLanguage;
      };

      const ai = getGeminiClient();
      const targetLang = language || 'English';

      const prompt = `You are Uzhavan World's Tamil Nadu agricultural economist & market price forecaster.
A farmer in ${district}, Tamil Nadu is planning to plant "${crop}" for the "${season}" season.

LIVE TAMIL NADU FARMER NETWORK SOWING DATA:
- Farmers choosing "${crop}": ${totalFarmersForCrop} out of ${totalRegionalFarmers} connected farmers (${sowingSharePercent.toFixed(1)}% regional share).
- Threshold rule: If regional share >= 22%, there is high oversupply risk at harvest (mandi crash risk). If share is 13%–21%, caution / moderate competition. If share < 13%, low saturation (good profit opportunity!).
- Currently under-planted seasonal crops in the network: ${underplantedCrops.join(', ')}.

TASK:
1. Give an honest, realistic Tamil Nadu mandi price forecast in INR per quintal (100 kg) for the next 4 months (Month 1 to Month 4), along with realistic historical average prices.
2. Calculate direct farm-to-customer price per quintal (typically 25%–40% above middleman mandi price).
3. Decide verdict: "Recommended" (if low share), "Caution" (if balanced/moderate), or "Oversupplied — Switch Crop" (if high share >= 22%).
4. Recommend 3 profitable alternative seasonal crops suited for ${district}, Tamil Nadu (especially from the under-planted crops list) with expected net margin per acre in INR.
5. Write verdictSummary, alternative crop reasons, and 3 practical advisoryNotes in ${targetLang}.`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING },
              verdictSummary: { type: Type.STRING },
              currentMandiPricePerQuintal: { type: Type.NUMBER },
              projectedHarvestPricePerQuintal: { type: Type.NUMBER },
              directSalePricePerQuintal: { type: Type.NUMBER },
              monthlyProjection: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    month: { type: Type.STRING },
                    forecastPrice: { type: Type.NUMBER },
                    historicalAvg: { type: Type.NUMBER },
                  },
                },
              },
              alternativeCrops: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    crop: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    expectedMarginPerAcre: { type: Type.STRING },
                  },
                },
              },
              advisoryNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        crop,
        district,
        season,
        language: targetLang,
        ...parsed,
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 11. AI Farming Assistant (Aware of Live Hardware Soil NPK/pH/Moisture + Open-Meteo)
  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const store = getStore();
      const { message, history, profile, weather, language } = req.body as {
        message: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        profile: FarmerProfile;
        weather?: WeatherData | null;
        language: RegionalLanguage;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Please enter a question for the AI Farming Assistant.' });
        return;
      }

      const ai = getGeminiClient();
      const targetLang = language || profile.preferredLanguage || 'Tamil';
      const latestSensor = store.sensorReadings[store.sensorReadings.length - 1];

      const weatherSummary = weather
        ? `Open-Meteo: ${weather.current.temperature}°C, humidity ${weather.current.humidity}%, next-6h rain ${weather.totals.next6HoursRainMm}mm, 7-day rain ${weather.totals.sevenDayRainMm}mm.`
        : 'Weather loading.';

      const sensorSummary = latestSensor
        ? `Live Field Sensor (${latestSensor.deviceId}): Soil moisture ${latestSensor.soilMoisturePct}%, Soil temp ${latestSensor.soilTempC}°C, Air ${latestSensor.airTempC}°C, Humidity ${latestSensor.airHumidityPct}%, Pressure ${latestSensor.pressureHpa} hPa, Rain gauge ${latestSensor.rainRateMmHr} mm/hr, Water level ${latestSensor.waterLevelCm} cm, pH ${latestSensor.soilPh}, EC ${latestSensor.ecDsM} dS/m, NPK ${latestSensor.nitrogenMgKg}-${latestSensor.phosphorusMgKg}-${latestSensor.potassiumMgKg} mg/kg.`
        : 'No hardware sensor linked yet.';

      const systemInstruction = `You are Uzhavan AI, the trusted Tamil Nadu agricultural advisor inside Uzhavan World.
You help farmers with:
1. Crop selection & seasonal rotation (Kuruvai, Samba, Thaladi, Navarai, Rabi, Kharif)
2. Balanced organic + chemical fertilizer dosages per acre using live soil NPK/pH/EC sensor values
3. Soil health management (pH correction, gypsum/lime, green manuring)
4. Integrated Pest & Disease Management (IPM — pheromone traps, neem oil, safe bio-controls)
5. Rain/flood disaster protection & water-saving smart irrigation

CURRENT FARM CONTEXT:
- Farmer: ${profile.name} from ${profile.village}, ${profile.district}
- Crop: ${profile.cropType} (${profile.growthStage}), ${profile.farmAreaAcres} acres, Soil: ${profile.soilType}
- ${weatherSummary}
- ${sensorSummary}

INSTRUCTIONS:
- Reply clearly in ${targetLang} (authentic script, friendly respectful tone suited for farmers).
- Reference the actual live sensor numbers when relevant.
- Keep responses practical, concise bullet points under 220 words unless asked for a detailed schedule.`;

      const recentTurns = (history || [])
        .slice(-6)
        .map((h) => `${h.role === 'user' ? 'Farmer' : 'Uzhavan AI'}: ${h.text}`)
        .join('\n');

      const fullPrompt = recentTurns
        ? `Previous conversation:\n${recentTurns}\n\nFarmer's new question: ${message}`
        : message;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: fullPrompt,
        config: {
          systemInstruction,
        },
      });

      res.json({
        reply: response.text || 'Unable to generate advice at the moment.',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 11b. Gemini Tamil Text-to-Speech (gemini-3.8-flash-lite-tts) for Low-Educated Farmers
  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text } = req.body as {
        text?: string;
        language?: string;
      };

      const rawText = (text || '').replace(/[*#_`~]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!rawText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const ai = getGeminiClient();
      const ttsAi = getTtsGeminiClient();

      // Always speak in clear, everyday Tamil for the farmer.
      // If the input text doesn't already contain Tamil script, translate it into simple spoken Tamil first.
      let tamilSpeechScript = rawText.slice(0, 750);
      const hasTamilChars = /[\u0B80-\u0BFF]/.test(tamilSpeechScript);

      if (!hasTamilChars) {
        const translationResp = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Convert the following agricultural message into simple, warm, everyday spoken Tamil (தமிழ்) suitable for reading aloud to a Tamil Nadu farmer. Keep numbers clear and natural, under 80 words, with no markdown or bullet symbols:\n\n${tamilSpeechScript}`,
        });
        if (translationResp.text && translationResp.text.trim()) {
          tamilSpeechScript = translationResp.text
            .replace(/[*#_`~]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        }
      }

      const ttsResponse = await ttsAi.models.generateContent({
        model: GEMINI_TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: tamilSpeechScript,
                speechMetadata: {
                  style:
                    'Warm, clear, respectful Tamil agricultural advisor speaking slowly and clearly in Tamil to a farmer',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const inlineData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        throw new Error('No audio data returned from Gemini TTS model.');
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
        spokenText: tamilSpeechScript,
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 12. Real-Time Alert Dispatcher (WhatsApp, SMS, Mobile App + Gateway & WebSocket Push)
  app.post('/api/alerts/dispatch', async (req, res) => {
    const store = getStore();
    const { channel, recipient, language, message } = req.body as {
      channel: 'WhatsApp' | 'SMS' | 'Mobile App';
      recipient: string;
      language: RegionalLanguage;
      message: string;
    };

    if (!message || !channel) {
      res.status(400).json({ error: 'Channel and message are required.' });
      return;
    }

    const targetPhone = (recipient || store.profile.phone || '+919842144120').trim();
    const digitsOnly = targetPhone.replace(/[^0-9]/g, '');
    const tenDigitIndian = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;
    const e164Phone = digitsOnly.startsWith('91') ? `+${digitsOnly}` : `+91${tenDigitIndian}`;

    const waLink = `https://wa.me/${digitsOnly.startsWith('91') ? digitsOnly : `91${tenDigitIndian}`}?text=${encodeURIComponent(message)}`;
    const smsLink = `sms:${e164Phone}?body=${encodeURIComponent(message)}`;

    let deliveryStatus =
      channel === 'WhatsApp'
        ? 'Live Broadcast + WhatsApp Ready'
        : channel === 'SMS'
          ? 'Live Broadcast + SMS Ready'
          : 'Delivered Live to App';

    // 1. Optional Fast2SMS Gateway (India SMS)
    const fast2SmsKey = process.env.FAST2SMS_API_KEY;
    if (channel === 'SMS' && fast2SmsKey && tenDigitIndian.length === 10) {
      try {
        const smsRes = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            authorization: fast2SmsKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            route: 'q',
            message,
            language: language === 'English' ? 'english' : 'unicode',
            numbers: tenDigitIndian,
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (smsRes.ok) {
          deliveryStatus = 'Sent via Fast2SMS Gateway';
        }
      } catch {
        // Fallback to real-time WebSocket + native SMS link
      }
    }

    // 2. Optional Twilio SMS / WhatsApp Gateway
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom =
      channel === 'WhatsApp'
        ? process.env.TWILIO_WHATSAPP_NUMBER
        : process.env.TWILIO_PHONE_NUMBER;

    if (
      (channel === 'SMS' || channel === 'WhatsApp') &&
      twilioSid &&
      twilioToken &&
      twilioFrom
    ) {
      try {
        const toAddr = channel === 'WhatsApp' ? `whatsapp:${e164Phone}` : e164Phone;
        const fromAddr =
          channel === 'WhatsApp' && !twilioFrom.startsWith('whatsapp:')
            ? `whatsapp:${twilioFrom}`
            : twilioFrom;
        const form = new URLSearchParams({
          To: toAddr,
          From: fromAddr,
          Body: message,
        });
        const twRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (twRes.ok) {
          deliveryStatus = `Sent via Twilio ${channel}`;
        }
      } catch {
        // Fallback to real-time WebSocket + direct deep link
      }
    }

    // 3. Optional Custom SMS/WhatsApp Webhook Bridge
    const webhookUrl = process.env.ALERT_WEBHOOK_URL;
    if (webhookUrl) {
      try {
        const whRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel,
            recipient: e164Phone,
            language: language || store.profile.preferredLanguage,
            message,
            timestamp: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (whRes.ok) {
          deliveryStatus = `Sent via Webhook (${channel})`;
        }
      } catch {
        // Ignore webhook failure and continue real-time WebSocket push
      }
    }

    const log: AlertLog = {
      id: `alert-${Date.now()}`,
      channel,
      recipient: targetPhone,
      language: language || store.profile.preferredLanguage,
      message,
      sentAt: new Date().toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: deliveryStatus,
      waLink,
      smsLink,
    };

    store.alertLogs.unshift(log);
    store.alertLogs = store.alertLogs.slice(0, 25);
    saveStore(store);

    broadcastWs({
      type: 'alerts:updated',
      payload: { alertLogs: store.alertLogs, latestAlert: log },
    });

    res.json({ log, alertLogs: store.alertLogs, waLink, smsLink });
  });

  // 13. Direct Marketplace endpoints
  app.post('/api/marketplace', (req, res) => {
    const store = getStore();
    const body = req.body as Partial<MarketplaceListing>;
    if (!body.cropName || !body.directPricePerKg || !body.availableKg) {
      res.status(400).json({ error: 'Crop name, direct price, and quantity are required.' });
      return;
    }

    const directPrice = Number(body.directPricePerKg);
    const listing: MarketplaceListing = {
      id: `mkt-${Date.now()}`,
      cropName: body.cropName,
      variety: body.variety || 'Fresh Farm Grade A',
      category: body.category || 'Grains',
      farmerName: body.farmerName || store.profile.name,
      district: body.district || store.profile.district,
      village: body.village || store.profile.village,
      directPricePerKg: directPrice,
      middlemanMandiPricePerKg:
        Number(body.middlemanMandiPricePerKg) || Math.round(directPrice * 0.68),
      retailMarketPricePerKg:
        Number(body.retailMarketPricePerKg) || Math.round(directPrice * 1.28),
      availableKg: Number(body.availableKg),
      harvestDate: body.harvestDate || new Date().toISOString().slice(0, 10),
      organicCertified: Boolean(body.organicCertified),
      ordersPlaced: 0,
    };

    store.marketplace.unshift(listing);
    saveStore(store);
    res.json({ listing, marketplace: store.marketplace });
  });

  app.post('/api/marketplace/:id/order', (req, res) => {
    const store = getStore();
    const qtyKg = Math.max(1, Number(req.body.qtyKg || 10));
    const item = store.marketplace.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (item.availableKg < qtyKg) {
      res.status(400).json({ error: `Only ${item.availableKg} kg remaining.` });
      return;
    }

    item.availableKg -= qtyKg;
    item.ordersPlaced += 1;
    saveStore(store);

    const farmerTotal = qtyKg * item.directPricePerKg;
    const extraVsMiddleman = qtyKg * (item.directPricePerKg - item.middlemanMandiPricePerKg);
    const buyerSavings = qtyKg * (item.retailMarketPricePerKg - item.directPricePerKg);

    res.json({
      orderSummary: {
        cropName: item.cropName,
        qtyKg,
        farmerTotal,
        extraVsMiddleman,
        buyerSavings,
      },
      marketplace: store.marketplace,
    });
  });

  // 14. Shared Agricultural Equipment endpoints
  app.post('/api/equipment', (req, res) => {
    const store = getStore();
    const body = req.body as Partial<EquipmentListing>;
    if (!body.name || !body.ratePerHour) {
      res.status(400).json({ error: 'Equipment name and hourly rate are required.' });
      return;
    }

    const rateHour = Number(body.ratePerHour);
    const newItem: EquipmentListing = {
      id: `eq-${Date.now()}`,
      name: body.name,
      category: body.category || 'Tractor',
      ownerName: body.ownerName || store.profile.name,
      district: body.district || store.profile.district,
      village: body.village || store.profile.village,
      ratePerHour: rateHour,
      ratePerDay: Number(body.ratePerDay) || rateHour * 7,
      purchaseCostSavedLakhs: Number(body.purchaseCostSavedLakhs) || 8.5,
      hpOrSpec: body.hpOrSpec || 'Well-maintained farm implement',
      available: true,
      bookingsCount: 0,
      nextAvailableDate: new Date().toISOString().slice(0, 10),
    };

    store.equipment.unshift(newItem);
    saveStore(store);
    res.json({ equipment: store.equipment });
  });

  app.post('/api/equipment/:id/book', (req, res) => {
    const store = getStore();
    const { hours, bookingDate } = req.body as { hours?: number; bookingDate?: string };
    const item = store.equipment.find((e) => e.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Equipment not found.' });
      return;
    }

    const bookedHours = Math.max(1, Number(hours || 4));
    item.bookingsCount += 1;
    if (bookingDate) {
      item.nextAvailableDate = bookingDate;
    }
    saveStore(store);

    res.json({
      booking: {
        equipmentName: item.name,
        hours: bookedHours,
        totalCost: bookedHours * item.ratePerHour,
        bookingDate: bookingDate || item.nextAvailableDate,
      },
      equipment: store.equipment,
    });
  });

  // 15. Smart IoT Irrigation Zone Controller
  app.post('/api/irrigation/update', (req, res) => {
    const store = getStore();
    const {
      zoneId,
      moisturePct,
      minThresholdPct,
      targetMoisturePct,
      autoMode,
      valveOpen,
      forecastRainMm,
    } = req.body as {
      zoneId: string;
      moisturePct?: number;
      minThresholdPct?: number;
      targetMoisturePct?: number;
      autoMode?: boolean;
      valveOpen?: boolean;
      forecastRainMm?: number;
    };

    const zone = store.irrigationZones.find((z) => z.id === zoneId);
    if (!zone) {
      res.status(404).json({ error: 'Irrigation zone not found.' });
      return;
    }

    if (typeof moisturePct === 'number') {
      zone.moisturePct = Math.max(5, Math.min(98, Math.round(moisturePct)));
    }
    if (typeof minThresholdPct === 'number') {
      zone.minThresholdPct = Math.max(15, Math.min(75, Math.round(minThresholdPct)));
    }
    if (typeof targetMoisturePct === 'number') {
      zone.targetMoisturePct = Math.max(
        zone.minThresholdPct + 5,
        Math.min(90, Math.round(targetMoisturePct))
      );
    }
    if (typeof autoMode === 'boolean') {
      zone.autoMode = autoMode;
    }

    const rainLock =
      (typeof forecastRainMm === 'number' && forecastRainMm >= 15) ||
      Boolean(store.fusedPrediction?.autoValveProtectionEngaged);

    if (zone.autoMode) {
      if (rainLock && zone.moisturePct >= zone.minThresholdPct - 5) {
        zone.valveOpen = false;
        zone.rainDelayActive = true;
        zone.flowRateLpm = 0;
        zone.lastActionNote =
          'AI Rain/Flood Lock: Paused irrigation due to live sensor rain or Open-Meteo storm forecast.';
      } else if (zone.moisturePct < zone.minThresholdPct) {
        zone.valveOpen = true;
        zone.rainDelayActive = false;
        zone.flowRateLpm = 115;
        zone.todayLitersUsed += 120;
        zone.lastActionNote = `AI Auto-Flow ON: Soil moisture (${zone.moisturePct}%) below ${zone.minThresholdPct}% threshold.`;
      } else if (zone.moisturePct >= zone.targetMoisturePct) {
        zone.valveOpen = false;
        zone.rainDelayActive = false;
        zone.flowRateLpm = 0;
        zone.lastActionNote = `AI Auto-Shutoff: Target moisture (${zone.targetMoisturePct}%) reached.`;
      } else {
        zone.rainDelayActive = false;
        zone.flowRateLpm = zone.valveOpen ? 112 : 0;
        zone.lastActionNote = zone.valveOpen
          ? `Irrigating toward ${zone.targetMoisturePct}% target (${zone.moisturePct}% now).`
          : `Standby: Moisture ${zone.moisturePct}% within healthy range.`;
      }
    } else if (typeof valveOpen === 'boolean') {
      zone.valveOpen = valveOpen;
      zone.rainDelayActive = false;
      zone.flowRateLpm = valveOpen ? 120 : 0;
      if (valveOpen) zone.todayLitersUsed += 140;
      zone.lastActionNote = valveOpen
        ? 'Manual override: Water valve opened by farmer.'
        : 'Manual override: Water valve closed by farmer.';
    }

    const nowLabel = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    zone.history = [...zone.history.slice(-7), { time: nowLabel, moisture: zone.moisturePct }];

    saveStore(store);
    broadcastWs({
      type: 'irrigation:updated',
      payload: { irrigationZones: store.irrigationZones },
    });
    res.json({ zone, irrigationZones: store.irrigationZones });
  });

  // Mount Vite middleware in development or serve built dist/ in production
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Uzhavan World HTTP + WebSocket server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
