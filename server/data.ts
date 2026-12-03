import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AlertLog,
  AppStatePayload,
  EquipmentListing,
  FarmerProfile,
  FarmerSowingEntry,
  HardwareDevice,
  HardwareSensorReading,
  IrrigationZone,
  MarketplaceListing,
} from '../src/types.ts';

export interface DistrictCoord {
  name: string;
  tamilName: string;
  lat: number;
  lon: number;
  majorSoil: string;
}

export const TAMIL_NADU_DISTRICTS: DistrictCoord[] = [
  { name: 'Thanjavur', tamilName: 'தஞ்சாவூர்', lat: 10.787, lon: 79.1378, majorSoil: 'Alluvial Delta Clay' },
  { name: 'Erode', tamilName: 'ஈரோடு', lat: 11.341, lon: 77.7172, majorSoil: 'Red Loamy Soil' },
  { name: 'Madurai', tamilName: 'மதுரை', lat: 9.9252, lon: 78.1198, majorSoil: 'Black Cotton & Red Loam' },
  { name: 'Coimbatore', tamilName: 'கோயம்புத்தூர்', lat: 11.0168, lon: 76.9558, majorSoil: 'Red Calcareous Loam' },
  { name: 'Tiruchirappalli', tamilName: 'திருச்சிராப்பள்ளி', lat: 10.7905, lon: 78.7047, majorSoil: 'Cauvery Alluvial Loam' },
  { name: 'Salem', tamilName: 'சேலம்', lat: 11.6643, lon: 78.146, majorSoil: 'Red Gravelly Loam' },
  { name: 'Tirunelveli', tamilName: 'திருநெல்வேலி', lat: 8.7139, lon: 77.7567, majorSoil: 'Thamirabarani Alluvial' },
  { name: 'Villupuram', tamilName: 'விழுப்புரம்', lat: 11.9401, lon: 79.4861, majorSoil: 'Sandy Loam' },
  { name: 'Cuddalore', tamilName: 'கடலூர்', lat: 11.748, lon: 79.7714, majorSoil: 'Coastal Alluvial' },
  { name: 'Nagapattinam', tamilName: 'நாகப்பட்டினம்', lat: 10.7672, lon: 79.8449, majorSoil: 'Delta Coastal Clay' },
  { name: 'Vellore', tamilName: 'வேலூர்', lat: 12.9165, lon: 79.1325, majorSoil: 'Red Sandy Loam' },
  { name: 'Thoothukudi', tamilName: 'தூத்துக்குடி', lat: 8.7642, lon: 78.1348, majorSoil: 'Deep Black Soil (Karisal)' },
];

export const SEASONAL_CROPS = [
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

export function generateDeviceToken(): string {
  return `uzh_${crypto.randomBytes(12).toString('hex')}`;
}

const INITIAL_PROFILE: FarmerProfile = {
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

const INITIAL_HARDWARE_DEVICES: HardwareDevice[] = [
  {
    id: 'UZH-NODE-01',
    name: 'North Delta Field Station (ESP32-S3 + BME280 + NPK)',
    zoneId: 'zone-1',
    district: 'Thanjavur',
    transport: 'HTTP REST',
    apiToken: 'uzh_delta_kumbakonam_9a4f2c1e8b',
    batteryPct: 92,
    rssiDbm: -64,
    lastSeenAt: new Date(Date.now() - 4 * 60_000).toISOString(),
    firmwareVersion: 'v2.4.1',
    packetCount: 148,
  },
  {
    id: 'UZH-LORA-02',
    name: 'East Bund Ultrasonic Flood & Rain Node (LoRaWAN)',
    zoneId: 'zone-2',
    district: 'Thanjavur',
    transport: 'LoRaWAN / MQTT',
    apiToken: 'uzh_lora_eastbund_7e3b1a0c5d',
    batteryPct: 86,
    rssiDbm: -78,
    lastSeenAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    firmwareVersion: 'v1.9.0',
    packetCount: 94,
  },
];

function createInitialSensorHistory(): HardwareSensorReading[] {
  const now = Date.now();
  const points = [
    { minsAgo: 180, soilMoisturePct: 52, soilTempC: 27.1, airTempC: 30.8, airHumidityPct: 76, pressureHpa: 1011.6, rainRateMmHr: 0.0, leafWetnessPct: 32, waterLevelCm: 4.0, windSpeedKmh: 11.2, soilPh: 6.7, ecDsM: 1.32, n: 245, p: 24, k: 210 },
    { minsAgo: 135, soilMoisturePct: 51, soilTempC: 27.3, airTempC: 31.1, airHumidityPct: 78, pressureHpa: 1011.1, rainRateMmHr: 0.0, leafWetnessPct: 38, waterLevelCm: 4.2, windSpeedKmh: 12.6, soilPh: 6.7, ecDsM: 1.33, n: 244, p: 24, k: 210 },
    { minsAgo: 90, soilMoisturePct: 50, soilTempC: 27.4, airTempC: 30.6, airHumidityPct: 81, pressureHpa: 1010.3, rainRateMmHr: 0.4, leafWetnessPct: 48, waterLevelCm: 4.5, windSpeedKmh: 14.5, soilPh: 6.6, ecDsM: 1.34, n: 243, p: 23, k: 209 },
    { minsAgo: 45, soilMoisturePct: 53, soilTempC: 27.0, airTempC: 29.9, airHumidityPct: 84, pressureHpa: 1009.4, rainRateMmHr: 1.8, leafWetnessPct: 62, waterLevelCm: 5.1, windSpeedKmh: 16.8, soilPh: 6.6, ecDsM: 1.35, n: 242, p: 23, k: 208 },
    { minsAgo: 4, soilMoisturePct: 55, soilTempC: 26.8, airTempC: 29.4, airHumidityPct: 86, pressureHpa: 1008.7, rainRateMmHr: 2.6, leafWetnessPct: 71, waterLevelCm: 5.8, windSpeedKmh: 18.4, soilPh: 6.6, ecDsM: 1.35, n: 242, p: 23, k: 208 },
  ];

  return points.map((p, idx) => {
    const dt = new Date(now - p.minsAgo * 60_000);
    return {
      id: `seed-sr-${idx + 1}`,
      deviceId: 'UZH-NODE-01',
      transport: 'HTTP REST',
      recordedAt: dt.toISOString(),
      timeLabel: dt.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
      soilMoisturePct: p.soilMoisturePct,
      soilTempC: p.soilTempC,
      airTempC: p.airTempC,
      airHumidityPct: p.airHumidityPct,
      pressureHpa: p.pressureHpa,
      rainRateMmHr: p.rainRateMmHr,
      leafWetnessPct: p.leafWetnessPct,
      waterLevelCm: p.waterLevelCm,
      windSpeedKmh: p.windSpeedKmh,
      soilPh: p.soilPh,
      ecDsM: p.ecDsM,
      nitrogenMgKg: p.n,
      phosphorusMgKg: p.p,
      potassiumMgKg: p.k,
      batteryPct: 92,
      rssiDbm: -64,
    };
  });
}

const INITIAL_SOWING_NETWORK: FarmerSowingEntry[] = [
  {
    id: 'farmer-self',
    farmerName: 'Selvamurugan K.',
    district: 'Thanjavur',
    village: 'Kumbakonam',
    crop: 'Rice (Samba / Ponni)',
    season: 'Samba / Rabi (Oct–Feb)',
    acres: 4.5,
    sowingDate: '2026-09-18',
    bioNote: 'Seeding ADT-45 & Ponni Rice in 4.5 acres using SRI spacing and drip bund water sensors.',
    isCurrentUser: true,
  },
  { id: 'tn-01', farmerName: 'Karthikeyan M.', district: 'Thanjavur', village: 'Pattukkottai', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 6.0, sowingDate: '2026-09-22', bioNote: 'Sowing Ponni paddy across 6 acres near Grand Anicut canal.' },
  { id: 'tn-02', farmerName: 'Meenakshi Sundaram', district: 'Nagapattinam', village: 'Mayiladuthurai', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 5.0, sowingDate: '2026-09-25', bioNote: 'Transplanting Samba paddy with green manure basal dose.' },
  { id: 'tn-03', farmerName: 'Ramasamy G.', district: 'Cuddalore', village: 'Chidambaram', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 3.5, sowingDate: '2026-10-01', bioNote: 'Planting CR-1009 flood-tolerant rice variety.' },
  { id: 'tn-04', farmerName: 'Valliappan P.', district: 'Tiruchirappalli', village: 'Lalgudi', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 4.0, sowingDate: '2026-09-29', bioNote: 'Seeding Samba rice with Cauvery channel supply.' },
  { id: 'tn-05', farmerName: 'Anbazhagan S.', district: 'Tirunelveli', village: 'Ambasamudram', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 3.0, sowingDate: '2026-10-05', bioNote: 'Pishanam paddy crop under Thamirabarani ayacut.' },
  { id: 'tn-06', farmerName: 'Subramanian R.', district: 'Thanjavur', village: 'Orathanadu', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 7.0, sowingDate: '2026-09-20', bioNote: 'Direct seeded Samba rice to reduce transplanting labor.' },
  { id: 'tn-07', farmerName: 'Palanisamy V.', district: 'Erode', village: 'Gobichettipalayam', crop: 'Turmeric', season: 'Samba / Rabi (Oct–Feb)', acres: 4.2, sowingDate: '2026-06-15', bioNote: 'Erode GI-tag Finger Turmeric under automated drip.' },
  { id: 'tn-08', farmerName: 'Kaveri Ammal', district: 'Erode', village: 'Bhavani', crop: 'Turmeric', season: 'Samba / Rabi (Oct–Feb)', acres: 2.5, sowingDate: '2026-06-28', bioNote: 'Organic turmeric raised beds with neem cake.' },
  { id: 'tn-09', farmerName: 'Senthil Nathan', district: 'Tiruchirappalli', village: 'Musiri', crop: 'Banana (Poovan / Nendran)', season: 'Samba / Rabi (Oct–Feb)', acres: 5.5, sowingDate: '2026-08-10', bioNote: 'Tissue culture Poovan & Karpooravalli banana.' },
  { id: 'tn-10', farmerName: 'Murugesan T.', district: 'Coimbatore', village: 'Pollachi', crop: 'Banana (Poovan / Nendran)', season: 'Samba / Rabi (Oct–Feb)', acres: 4.0, sowingDate: '2026-08-19', bioNote: 'Nendran banana intercropped with coconut.' },
  { id: 'tn-11', farmerName: 'Lakshmi Narayanan', district: 'Madurai', village: 'Melur', crop: 'Groundnut', season: 'Samba / Rabi (Oct–Feb)', acres: 3.8, sowingDate: '2026-10-12', bioNote: 'VRI-8 high-oil groundnut for direct cold-press buyers.' },
  { id: 'tn-12', farmerName: 'Dhanasekaran K.', district: 'Villupuram', village: 'Tindivanam', crop: 'Groundnut', season: 'Samba / Rabi (Oct–Feb)', acres: 4.5, sowingDate: '2026-10-08', bioNote: 'Irrigated Rabi groundnut in sandy loam soil.' },
  { id: 'tn-13', farmerName: 'Saravanan B.', district: 'Thoothukudi', village: 'Kovilpatti', crop: 'Black Gram (Urad)', season: 'Samba / Rabi (Oct–Feb)', acres: 5.0, sowingDate: '2026-10-18', bioNote: 'VBN-8 Black Gram in Karisal black soil — low water need.' },
  { id: 'tn-14', farmerName: 'Revathi D.', district: 'Salem', village: 'Attur', crop: 'Maize', season: 'Samba / Rabi (Oct–Feb)', acres: 3.5, sowingDate: '2026-10-14', bioNote: 'Hybrid yellow maize with pheromone traps for FAW.' },
  { id: 'tn-15', farmerName: 'Ganesan N.', district: 'Coimbatore', village: 'Palladam', crop: 'Small Onion (Shallots)', season: 'Samba / Rabi (Oct–Feb)', acres: 2.2, sowingDate: '2026-10-20', bioNote: 'CO-4 Shallots with raised-bed drip irrigation.' },
  { id: 'tn-16', farmerName: 'Velmurugan A.', district: 'Cuddalore', village: 'Panruti', crop: 'Sugarcane', season: 'Samba / Rabi (Oct–Feb)', acres: 6.0, sowingDate: '2026-07-11', bioNote: 'CO-86032 sugarcane under subsurface drip fertigation.' },
  { id: 'tn-17', farmerName: 'Jayanthi M.', district: 'Madurai', village: 'Usilampatti', crop: 'Cotton', season: 'Samba / Rabi (Oct–Feb)', acres: 4.0, sowingDate: '2026-09-10', bioNote: 'Winter irrigated cotton with sticky traps.' },
  { id: 'tn-18', farmerName: 'Arumugam C.', district: 'Salem', village: 'Omalur', crop: 'Tomato', season: 'Samba / Rabi (Oct–Feb)', acres: 1.8, sowingDate: '2026-10-24', bioNote: 'Staked hybrid tomato for direct city apartment boxes.' },
  { id: 'tn-19', farmerName: 'Periyasamy K.', district: 'Vellore', village: 'Gudiyatham', crop: 'Groundnut', season: 'Samba / Rabi (Oct–Feb)', acres: 3.0, sowingDate: '2026-10-15', bioNote: 'TMV-7 groundnut with gypsum application at pegging.' },
  { id: 'tn-20', farmerName: 'Sivakami R.', district: 'Nagapattinam', village: 'Sirkazhi', crop: 'Rice (Samba / Ponni)', season: 'Samba / Rabi (Oct–Feb)', acres: 4.0, sowingDate: '2026-09-27', bioNote: 'Traditional Mapillai Samba & Ponni paddy plots.' },
];

const INITIAL_MARKETPLACE: MarketplaceListing[] = [
  {
    id: 'mkt-01',
    cropName: 'Traditional Ponni Boiled Rice',
    variety: 'ADT-45 Cauvery Delta Grade A',
    category: 'Grains',
    farmerName: 'Selvamurugan K.',
    district: 'Thanjavur',
    village: 'Kumbakonam',
    directPricePerKg: 58,
    middlemanMandiPricePerKg: 39,
    retailMarketPricePerKg: 74,
    availableKg: 1450,
    harvestDate: '2026-11-12',
    organicCertified: true,
    imageUrl: '/src/assets/images/market_ponni_rice_1795193329578.jpg',
    ordersPlaced: 19,
  },
  {
    id: 'mkt-02',
    cropName: 'Erode GI Finger Turmeric',
    variety: 'High Curcumin Sun-Cured (4.8%)',
    category: 'Spices',
    farmerName: 'Palanisamy V.',
    district: 'Erode',
    village: 'Gobichettipalayam',
    directPricePerKg: 185,
    middlemanMandiPricePerKg: 128,
    retailMarketPricePerKg: 240,
    availableKg: 620,
    harvestDate: '2026-11-08',
    organicCertified: true,
    ordersPlaced: 31,
  },
  {
    id: 'mkt-03',
    cropName: 'Pollachi Nendran & Poovan Banana',
    variety: 'Farm-Ripened Natural Bunch',
    category: 'Fruits',
    farmerName: 'Murugesan T.',
    district: 'Coimbatore',
    village: 'Pollachi',
    directPricePerKg: 48,
    middlemanMandiPricePerKg: 30,
    retailMarketPricePerKg: 68,
    availableKg: 880,
    harvestDate: '2026-11-18',
    organicCertified: false,
    ordersPlaced: 14,
  },
  {
    id: 'mkt-04',
    cropName: 'Kovilpatti VBN-8 Black Gram',
    variety: 'Unpolished Whole Urad Dal',
    category: 'Pulses',
    farmerName: 'Saravanan B.',
    district: 'Thoothukudi',
    village: 'Kovilpatti',
    directPricePerKg: 132,
    middlemanMandiPricePerKg: 94,
    retailMarketPricePerKg: 168,
    availableKg: 540,
    harvestDate: '2026-11-10',
    organicCertified: true,
    ordersPlaced: 22,
  },
  {
    id: 'mkt-05',
    cropName: 'Palladam Small Onions (Shallots)',
    variety: 'CO-4 Dry Cured Farm Grade',
    category: 'Vegetables',
    farmerName: 'Ganesan N.',
    district: 'Coimbatore',
    village: 'Palladam',
    directPricePerKg: 62,
    middlemanMandiPricePerKg: 40,
    retailMarketPricePerKg: 88,
    availableKg: 920,
    harvestDate: '2026-11-17',
    organicCertified: false,
    ordersPlaced: 27,
  },
  {
    id: 'mkt-06',
    cropName: 'Tindivanam VRI-8 Groundnut Kernels',
    variety: 'Cold-Press Oil & Roasting Grade',
    category: 'Pulses',
    farmerName: 'Dhanasekaran K.',
    district: 'Villupuram',
    village: 'Tindivanam',
    directPricePerKg: 118,
    middlemanMandiPricePerKg: 82,
    retailMarketPricePerKg: 152,
    availableKg: 760,
    harvestDate: '2026-11-14',
    organicCertified: true,
    ordersPlaced: 16,
  },
];

const INITIAL_EQUIPMENT: EquipmentListing[] = [
  {
    id: 'eq-01',
    name: 'Mahindra Arjun Novo 605 + 7ft Rotavator',
    category: 'Tractor',
    ownerName: 'Cauvery Delta Farmer Producer Co. (FPO)',
    district: 'Thanjavur',
    village: 'Papanasam',
    ratePerHour: 780,
    ratePerDay: 5200,
    purchaseCostSavedLakhs: 10.5,
    hpOrSpec: '57 HP · 4WD · Wet Puddling Ready',
    available: true,
    bookingsCount: 42,
    nextAvailableDate: '2026-11-22',
  },
  {
    id: 'eq-02',
    name: 'Kubota DC-68G Track Paddy Combine Harvester',
    category: 'Harvester',
    ownerName: 'Senthilkumar Agri Rentals',
    district: 'Thanjavur',
    village: 'Kumbakonam',
    ratePerHour: 1850,
    ratePerDay: 13500,
    purchaseCostSavedLakhs: 24.0,
    hpOrSpec: '68 HP · Rubber Track · Low Grain Loss',
    available: true,
    bookingsCount: 28,
    nextAvailableDate: '2026-11-21',
  },
  {
    id: 'eq-03',
    name: 'DGCA-Approved 16L Agri-Spray Drone',
    category: 'Drone & Spray',
    ownerName: 'Kongu Smart Agro Hub',
    district: 'Erode',
    village: 'Perundurai',
    ratePerHour: 650,
    ratePerDay: 4200,
    purchaseCostSavedLakhs: 6.8,
    hpOrSpec: '16L Tank · Covers 4 Acres / Hour · Certified Pilot Included',
    available: true,
    bookingsCount: 37,
    nextAvailableDate: '2026-11-21',
  },
  {
    id: 'eq-04',
    name: '8-Row Automatic Paddy Transplanter',
    category: 'Sowing',
    ownerName: 'Mayiladuthurai Cooperative Society',
    district: 'Nagapattinam',
    village: 'Sirkazhi',
    ratePerHour: 900,
    ratePerDay: 6000,
    purchaseCostSavedLakhs: 12.2,
    hpOrSpec: 'Ride-On · Cuts Transplanting Labor by 70%',
    available: true,
    bookingsCount: 19,
    nextAvailableDate: '2026-11-23',
  },
  {
    id: 'eq-05',
    name: 'Laser Guided Land Leveller + 50HP Tractor',
    category: 'Tillage',
    ownerName: 'Vaigai Precision Farms',
    district: 'Madurai',
    village: 'Melur',
    ratePerHour: 950,
    ratePerDay: 6400,
    purchaseCostSavedLakhs: 11.4,
    hpOrSpec: 'Saves 25% Irrigation Water · ±1.5cm Accuracy',
    available: true,
    bookingsCount: 24,
    nextAvailableDate: '2026-11-22',
  },
];

const INITIAL_IRRIGATION_ZONES: IrrigationZone[] = [
  {
    id: 'zone-1',
    name: 'North Delta Paddy Plot (2.5 ac)',
    crop: 'Rice (Samba / Ponni)',
    soilType: 'Alluvial Delta Clay',
    moisturePct: 55,
    soilTempC: 26.8,
    ecLevel: 1.35,
    minThresholdPct: 45,
    targetMoisturePct: 72,
    autoMode: true,
    valveOpen: false,
    rainDelayActive: false,
    flowRateLpm: 0,
    todayLitersUsed: 3840,
    lastActionNote: 'Synced with UZH-NODE-01 sensor (55% moisture · 2.6 mm/hr drizzle detected).',
    history: [
      { time: '06:00', moisture: 52 },
      { time: '09:00', moisture: 51 },
      { time: '12:00', moisture: 50 },
      { time: '15:00', moisture: 53 },
      { time: 'Now', moisture: 55 },
    ],
  },
  {
    id: 'zone-2',
    name: 'East Drip Banana Block (1.2 ac)',
    crop: 'Banana (Poovan / Nendran)',
    soilType: 'Red Loamy Soil',
    moisturePct: 61,
    soilTempC: 26.8,
    ecLevel: 1.62,
    minThresholdPct: 50,
    targetMoisturePct: 70,
    autoMode: true,
    valveOpen: false,
    rainDelayActive: false,
    flowRateLpm: 0,
    todayLitersUsed: 1620,
    lastActionNote: 'Optimal root-zone moisture (61%). Valve held closed to conserve water.',
    history: [
      { time: '06:00', moisture: 52 },
      { time: '09:00', moisture: 68 },
      { time: '12:00', moisture: 65 },
      { time: '15:00', moisture: 63 },
      { time: 'Now', moisture: 61 },
    ],
  },
  {
    id: 'zone-3',
    name: 'South Intercrop Pulse Strip (0.8 ac)',
    crop: 'Black Gram (Urad)',
    soilType: 'Sandy Loam',
    moisturePct: 42,
    soilTempC: 28.9,
    ecLevel: 1.12,
    minThresholdPct: 38,
    targetMoisturePct: 60,
    autoMode: true,
    valveOpen: false,
    rainDelayActive: false,
    flowRateLpm: 0,
    todayLitersUsed: 740,
    lastActionNote: 'Standby: Moisture 42% above 38% minimum threshold.',
    history: [
      { time: '06:00', moisture: 49 },
      { time: '09:00', moisture: 47 },
      { time: '12:00', moisture: 45 },
      { time: '15:00', moisture: 43 },
      { time: 'Now', moisture: 42 },
    ],
  },
];

const INITIAL_ALERT_LOGS: AlertLog[] = [
  {
    id: 'alert-init-1',
    channel: 'WhatsApp',
    recipient: '+91 98421 44120',
    language: 'Tamil',
    message:
      'உழவன் உலகம் எச்சரிக்கை: தஞ்சாவூர் பகுதியில் அடுத்த 48 மணி நேரத்தில் மிதமான மழை வாய்ப்பு. நெல் வயலில் வடிகால் வாய்க்கால்களை சுத்தம் செய்து, யூரியா தெளிப்பை தள்ளி வைக்கவும்.',
    sentAt: '2026-11-20 07:15',
    status: 'Delivered',
  },
  {
    id: 'alert-init-2',
    channel: 'SMS',
    recipient: '+91 98421 44120',
    language: 'English',
    message:
      'Uzhavan World Hardware Sync: Node UZH-NODE-01 linked to North Delta Paddy Plot. Barometric pressure & Open-Meteo fusion active.',
    sentAt: '2026-11-20 08:05',
    status: 'Delivered',
  },
];

const STORE_PATH = path.resolve(process.cwd(), 'server', 'store.json');

let memoryState: AppStatePayload | null = null;

export function getStore(): AppStatePayload {
  if (memoryState) {
    return memoryState;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppStatePayload>;
      if (parsed && parsed.profile && Array.isArray(parsed.sowingNetwork)) {
        memoryState = {
          profile: parsed.profile,
          sowingNetwork: parsed.sowingNetwork,
          marketplace: parsed.marketplace || structuredClone(INITIAL_MARKETPLACE),
          equipment: parsed.equipment || structuredClone(INITIAL_EQUIPMENT),
          irrigationZones: parsed.irrigationZones || structuredClone(INITIAL_IRRIGATION_ZONES),
          alertLogs: parsed.alertLogs || structuredClone(INITIAL_ALERT_LOGS),
          hardwareDevices:
            Array.isArray(parsed.hardwareDevices) && parsed.hardwareDevices.length > 0
              ? parsed.hardwareDevices
              : structuredClone(INITIAL_HARDWARE_DEVICES),
          sensorReadings:
            Array.isArray(parsed.sensorReadings) && parsed.sensorReadings.length > 0
              ? parsed.sensorReadings
              : createInitialSensorHistory(),
          fusedPrediction: parsed.fusedPrediction ?? null,
        };
        return memoryState;
      }
    }
  } catch {
    // Fall back to fresh seeded state if store file is unreadable
  }

  memoryState = {
    profile: structuredClone(INITIAL_PROFILE),
    sowingNetwork: structuredClone(INITIAL_SOWING_NETWORK),
    marketplace: structuredClone(INITIAL_MARKETPLACE),
    equipment: structuredClone(INITIAL_EQUIPMENT),
    irrigationZones: structuredClone(INITIAL_IRRIGATION_ZONES),
    alertLogs: structuredClone(INITIAL_ALERT_LOGS),
    hardwareDevices: structuredClone(INITIAL_HARDWARE_DEVICES),
    sensorReadings: createInitialSensorHistory(),
    fusedPrediction: null,
  };
  saveStore(memoryState);
  return memoryState;
}

export function saveStore(nextState: AppStatePayload): void {
  memoryState = nextState;
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf-8');
  } catch {
    // Keep in-memory state if filesystem write is restricted
  }
}
