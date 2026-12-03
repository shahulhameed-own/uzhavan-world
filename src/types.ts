export type NavTab =
  | 'weather'
  | 'hardware'
  | 'network'
  | 'marketplace'
  | 'equipment'
  | 'finance'
  | 'irrigation';

export type UiLang = 'en' | 'ta';

export type RegionalLanguage =
  | 'Tamil'
  | 'English'
  | 'Hindi'
  | 'Telugu'
  | 'Kannada'
  | 'Malayalam';

export type RiskSeverity = 'Low' | 'Moderate' | 'High' | 'Critical';

export type DisasterLevel = 'Nominal' | 'Watch' | 'Warning' | 'Emergency';

export type HardwareTransport = 'HTTP REST' | 'WebSocket' | 'USB Serial' | 'LoRaWAN / MQTT';

export interface FarmerProfile {
  id: string;
  name: string;
  district: string;
  village: string;
  phone: string;
  cropType: string;
  soilType: string;
  sowingDate: string;
  growthStage: string;
  farmAreaAcres: number;
  season: string;
  bioNote: string;
  preferredLanguage: RegionalLanguage;
}

export interface DailyForecast {
  date: string;
  dayLabel: string;
  tempMax: number;
  tempMin: number;
  rainMm: number;
  rainProb: number;
  windKmh: number;
  humidity: number;
}

export interface HourlyForecast {
  time: string;
  hourLabel: string;
  temperature: number;
  humidity: number;
  precipitationMm: number;
  rainProb: number;
  surfacePressureHpa: number;
  windGustKmh: number;
  soilMoisturePct: number;
}

export interface WeatherData {
  district: string;
  latitude: number;
  longitude: number;
  source: string;
  fetchedAt: string;
  current: {
    temperature: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    soilMoisturePct: number;
    surfacePressureHpa: number;
    weatherCode: number;
    conditionLabel: string;
  };
  totals: {
    sevenDayRainMm: number;
    next6HoursRainMm: number;
    next6HoursMaxRainProb: number;
    maxTempNext7Days: number;
    minTempNext7Days: number;
    avgHumidity: number;
  };
  warnings: Array<{
    type: string;
    severity: RiskSeverity;
    detail: string;
  }>;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
}

export interface HardwareDevice {
  id: string;
  name: string;
  zoneId: string;
  district: string;
  transport: HardwareTransport;
  apiToken: string;
  batteryPct: number;
  rssiDbm: number;
  lastSeenAt: string;
  firmwareVersion: string;
  packetCount: number;
}

export interface HardwareSensorReading {
  id: string;
  deviceId: string;
  transport: HardwareTransport;
  recordedAt: string;
  timeLabel: string;
  soilMoisturePct: number;
  soilTempC: number;
  airTempC: number;
  airHumidityPct: number;
  pressureHpa: number;
  rainRateMmHr: number;
  leafWetnessPct: number;
  waterLevelCm: number;
  windSpeedKmh: number;
  soilPh: number;
  ecDsM: number;
  nitrogenMgKg: number;
  phosphorusMgKg: number;
  potassiumMgKg: number;
  batteryPct?: number;
  rssiDbm?: number;
}

export interface FusedHazardScore {
  id: string;
  category:
    | 'Rain & Cloudburst'
    | 'Flood & Waterlogging'
    | 'Cyclone / High Wind'
    | 'Heatwave Stress'
    | 'Drought & Moisture Deficit'
    | 'Fungal & Pest Outbreak';
  severity: RiskSeverity;
  score: number;
  groundEvidence: string;
  openMeteoEvidence: string;
  summary: string;
  recommendedAction: string;
}

export interface FusedDisasterPrediction {
  computedAt: string;
  deviceId: string;
  district: string;
  overallLevel: DisasterLevel;
  acknowledged: boolean;
  headline: string;
  tamilHeadline: string;
  rainProbabilityNext3Hours: number;
  estimatedRainOnsetWindow: string;
  pressureDelta3hHpa: number;
  autoValveProtectionEngaged: boolean;
  autoActionsTaken: string[];
  hazards: FusedHazardScore[];
}

export interface RiskItem {
  category: string;
  severity: RiskSeverity;
  headline: string;
  explanation: string;
  actionSteps: string[];
}

export interface AiRiskAnalysis {
  language: RegionalLanguage;
  generatedAt: string;
  overallStatus: RiskSeverity;
  summary: string;
  risks: RiskItem[];
  smsAlertText: string;
  whatsappAlertText: string;
}

export interface AlertLog {
  id: string;
  channel: 'WhatsApp' | 'SMS' | 'Mobile App';
  recipient: string;
  language: RegionalLanguage;
  message: string;
  sentAt: string;
  status: string;
  waLink?: string;
  smsLink?: string;
}

export interface FarmerSowingEntry {
  id: string;
  farmerName: string;
  district: string;
  village: string;
  crop: string;
  season: string;
  acres: number;
  sowingDate: string;
  bioNote: string;
  isCurrentUser?: boolean;
}

export interface CropDistributionStat {
  crop: string;
  farmerCount: number;
  totalAcres: number;
  sharePercent: number;
  status: 'Recommended' | 'Balanced' | 'Oversupplied';
}

export interface AiPriceForecast {
  crop: string;
  district: string;
  season: string;
  language: RegionalLanguage;
  verdict: 'Recommended' | 'Caution' | 'Oversupplied — Switch Crop';
  verdictSummary: string;
  currentMandiPricePerQuintal: number;
  projectedHarvestPricePerQuintal: number;
  directSalePricePerQuintal: number;
  monthlyProjection: Array<{
    month: string;
    forecastPrice: number;
    historicalAvg: number;
  }>;
  alternativeCrops: Array<{
    crop: string;
    reason: string;
    expectedMarginPerAcre: string;
  }>;
  advisoryNotes: string[];
}

export interface MarketplaceListing {
  id: string;
  cropName: string;
  variety: string;
  category: 'Grains' | 'Vegetables' | 'Spices' | 'Fruits' | 'Pulses';
  farmerName: string;
  district: string;
  village: string;
  directPricePerKg: number;
  middlemanMandiPricePerKg: number;
  retailMarketPricePerKg: number;
  availableKg: number;
  harvestDate: string;
  organicCertified: boolean;
  imageUrl?: string;
  ordersPlaced: number;
}

export interface EquipmentListing {
  id: string;
  name: string;
  category: 'Tractor' | 'Harvester' | 'Tillage' | 'Drone & Spray' | 'Sowing';
  ownerName: string;
  district: string;
  village: string;
  ratePerHour: number;
  ratePerDay: number;
  purchaseCostSavedLakhs: number;
  hpOrSpec: string;
  available: boolean;
  bookingsCount: number;
  nextAvailableDate: string;
}

export interface IrrigationZone {
  id: string;
  name: string;
  crop: string;
  soilType: string;
  moisturePct: number;
  soilTempC: number;
  ecLevel: number;
  minThresholdPct: number;
  targetMoisturePct: number;
  autoMode: boolean;
  valveOpen: boolean;
  rainDelayActive: boolean;
  flowRateLpm: number;
  todayLitersUsed: number;
  lastActionNote: string;
  history: Array<{
    time: string;
    moisture: number;
  }>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface AppStatePayload {
  profile: FarmerProfile;
  sowingNetwork: FarmerSowingEntry[];
  marketplace: MarketplaceListing[];
  equipment: EquipmentListing[];
  irrigationZones: IrrigationZone[];
  alertLogs: AlertLog[];
  hardwareDevices: HardwareDevice[];
  sensorReadings: HardwareSensorReading[];
  fusedPrediction: FusedDisasterPrediction | null;
}

export type RealtimeWsEvent =
  | {
      type: 'init';
      payload: {
        hardwareDevices: HardwareDevice[];
        sensorReadings: HardwareSensorReading[];
        fusedPrediction: FusedDisasterPrediction | null;
        irrigationZones: IrrigationZone[];
        alertLogs: AlertLog[];
        weather: WeatherData | null;
      };
    }
  | {
      type: 'sensor:reading';
      payload: {
        reading: HardwareSensorReading;
        device: HardwareDevice;
        fusedPrediction: FusedDisasterPrediction;
        irrigationZones: IrrigationZone[];
        alertLogs?: AlertLog[];
      };
    }
  | {
      type: 'prediction:updated';
      payload: {
        fusedPrediction: FusedDisasterPrediction;
        weather?: WeatherData;
      };
    }
  | {
      type: 'device:updated';
      payload: {
        hardwareDevices: HardwareDevice[];
      };
    }
  | {
      type: 'irrigation:updated';
      payload: {
        irrigationZones: IrrigationZone[];
      };
    }
  | {
      type: 'alerts:updated';
      payload: {
        alertLogs: AlertLog[];
        latestAlert?: AlertLog;
      };
    };
