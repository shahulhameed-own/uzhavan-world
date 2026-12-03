import type {
  DisasterLevel,
  FusedDisasterPrediction,
  FusedHazardScore,
  HardwareSensorReading,
  HardwareTransport,
  RiskSeverity,
  WeatherData,
} from '../src/types.ts';

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function readNum(source: Record<string, unknown>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const raw = source[k];
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) {
      return Number(raw);
    }
  }
  return fallback;
}

/**
 * Normalizes raw payloads from ESP32 HTTP REST, USB Web Serial, WebSocket,
 * or LoRaWAN / MQTT gateway webhooks (TTN v3 / ChirpStack uplink_message.decoded_payload).
 */
export function normalizeHardwarePayload(
  rawBody: Record<string, unknown>,
  previous: HardwareSensorReading | undefined,
  defaultDeviceId: string,
  transport: HardwareTransport
): HardwareSensorReading {
  // Unwrap LoRaWAN TTN / ChirpStack envelopes if present
  const uplink =
    rawBody.uplink_message && typeof rawBody.uplink_message === 'object'
      ? (rawBody.uplink_message as Record<string, unknown>)
      : null;

  const decoded =
    uplink?.decoded_payload && typeof uplink.decoded_payload === 'object'
      ? (uplink.decoded_payload as Record<string, unknown>)
      : rawBody.object && typeof rawBody.object === 'object'
        ? (rawBody.object as Record<string, unknown>)
        : rawBody.sensors && typeof rawBody.sensors === 'object'
          ? (rawBody.sensors as Record<string, unknown>)
          : rawBody;

  const endDeviceIds =
    rawBody.end_device_ids && typeof rawBody.end_device_ids === 'object'
      ? (rawBody.end_device_ids as Record<string, unknown>)
      : null;

  const deviceId = String(
    rawBody.deviceId ||
      rawBody.device_id ||
      endDeviceIds?.device_id ||
      rawBody.devEUI ||
      defaultDeviceId
  );

  const now = new Date();

  const soilMoisturePct = clamp(
    readNum(
      decoded,
      ['soilMoisturePct', 'soil_moisture', 'moisture', 'soilMoisture', 'sm'],
      previous?.soilMoisturePct ?? 48
    ),
    0,
    100
  );
  const soilTempC = clamp(
    readNum(decoded, ['soilTempC', 'soil_temp', 'soilTemp', 'st'], previous?.soilTempC ?? 27.0),
    5,
    60
  );
  const airTempC = clamp(
    readNum(
      decoded,
      ['airTempC', 'temperature', 'temp', 'air_temp', 'tempC', 't'],
      previous?.airTempC ?? 30.2
    ),
    5,
    55
  );
  const airHumidityPct = clamp(
    readNum(
      decoded,
      ['airHumidityPct', 'humidity', 'hum', 'air_humidity', 'rh', 'h'],
      previous?.airHumidityPct ?? 76
    ),
    5,
    100
  );
  const pressureHpa = clamp(
    readNum(
      decoded,
      ['pressureHpa', 'pressure', 'baro', 'barometric_pressure', 'hpa', 'p'],
      previous?.pressureHpa ?? 1010.2
    ),
    930,
    1050
  );
  const rainRateMmHr = clamp(
    readNum(
      decoded,
      ['rainRateMmHr', 'rain_rate', 'rainMmHr', 'rain', 'rainfall', 'r'],
      previous?.rainRateMmHr ?? 0
    ),
    0,
    250
  );
  const leafWetnessPct = clamp(
    readNum(
      decoded,
      ['leafWetnessPct', 'leaf_wetness', 'leafWetness', 'lw'],
      previous?.leafWetnessPct ?? Math.round(airHumidityPct * 0.72)
    ),
    0,
    100
  );
  const waterLevelCm = clamp(
    readNum(
      decoded,
      ['waterLevelCm', 'water_level', 'floodLevelCm', 'waterLevel', 'wl'],
      previous?.waterLevelCm ?? 4.5
    ),
    0,
    300
  );
  const windSpeedKmh = clamp(
    readNum(
      decoded,
      ['windSpeedKmh', 'wind_speed', 'wind', 'anemometer', 'ws'],
      previous?.windSpeedKmh ?? 12.0
    ),
    0,
    220
  );
  const soilPh = clamp(
    readNum(decoded, ['soilPh', 'soil_ph', 'ph'], previous?.soilPh ?? 6.7),
    3.5,
    10.0
  );
  const ecDsM = clamp(
    readNum(decoded, ['ecDsM', 'ec', 'soil_ec', 'conductivity'], previous?.ecDsM ?? 1.35),
    0,
    12
  );
  const nitrogenMgKg = clamp(
    readNum(decoded, ['nitrogenMgKg', 'nitrogen', 'soil_n', 'N'], previous?.nitrogenMgKg ?? 240),
    0,
    999
  );
  const phosphorusMgKg = clamp(
    readNum(
      decoded,
      ['phosphorusMgKg', 'phosphorus', 'soil_p', 'P'],
      previous?.phosphorusMgKg ?? 23
    ),
    0,
    500
  );
  const potassiumMgKg = clamp(
    readNum(decoded, ['potassiumMgKg', 'potassium', 'soil_k', 'K'], previous?.potassiumMgKg ?? 208),
    0,
    999
  );
  const batteryPct = clamp(
    readNum(decoded, ['batteryPct', 'battery', 'batt'], previous?.batteryPct ?? 90),
    0,
    100
  );
  const rssiDbm = clamp(
    readNum(decoded, ['rssiDbm', 'rssi', 'signal'], previous?.rssiDbm ?? -66),
    -130,
    -20
  );

  return {
    id: `sr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    deviceId,
    transport,
    recordedAt: now.toISOString(),
    timeLabel: now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
    soilMoisturePct: Number(soilMoisturePct.toFixed(1)),
    soilTempC: Number(soilTempC.toFixed(1)),
    airTempC: Number(airTempC.toFixed(1)),
    airHumidityPct: Math.round(airHumidityPct),
    pressureHpa: Number(pressureHpa.toFixed(1)),
    rainRateMmHr: Number(rainRateMmHr.toFixed(1)),
    leafWetnessPct: Math.round(leafWetnessPct),
    waterLevelCm: Number(waterLevelCm.toFixed(1)),
    windSpeedKmh: Number(windSpeedKmh.toFixed(1)),
    soilPh: Number(soilPh.toFixed(2)),
    ecDsM: Number(ecDsM.toFixed(2)),
    nitrogenMgKg: Math.round(nitrogenMgKg),
    phosphorusMgKg: Math.round(phosphorusMgKg),
    potassiumMgKg: Math.round(potassiumMgKg),
    batteryPct: Math.round(batteryPct),
    rssiDbm: Math.round(rssiDbm),
  };
}

function scoreToSeverity(score: number): RiskSeverity {
  if (score >= 78) return 'Critical';
  if (score >= 55) return 'High';
  if (score >= 32) return 'Moderate';
  return 'Low';
}

/**
 * Fuses real-time hardware microclimate readings with Open-Meteo hourly + 7-day
 * forecast data to produce instant, physics-grounded rain & disaster predictions.
 */
export function computeFusedDisasterPrediction(
  readings: HardwareSensorReading[],
  weather: WeatherData | null,
  district: string,
  previousAcknowledged = false
): FusedDisasterPrediction {
  const latest = readings[readings.length - 1];
  const nowIso = new Date().toISOString();

  if (!latest) {
    return {
      computedAt: nowIso,
      deviceId: 'UNLINKED',
      district,
      overallLevel: 'Nominal',
      acknowledged: false,
      headline: 'Waiting for first hardware sensor packet',
      tamilHeadline: 'வயல் சென்சார் தரவுக்காக காத்திருக்கிறது',
      rainProbabilityNext3Hours: weather?.totals.next6HoursMaxRainProb ?? 15,
      estimatedRainOnsetWindow: 'No ground telemetry yet',
      pressureDelta3hHpa: 0,
      autoValveProtectionEngaged: false,
      autoActionsTaken: [],
      hazards: [],
    };
  }

  // Compute 3-hour barometric pressure trend (comparing oldest reading within ~4h window to latest)
  const baselineIndex = Math.max(0, readings.length - 5);
  const baselineReading = readings[baselineIndex] || latest;
  const pressureDelta3hHpa = Number((latest.pressureHpa - baselineReading.pressureHpa).toFixed(1));

  // Open-Meteo short-term (next 6 hours) & 7-day extracts
  const next3Hours = (weather?.hourly || []).slice(0, 3);
  const next6Hours = (weather?.hourly || []).slice(0, 6);
  const omRainProb3h =
    next3Hours.length > 0
      ? Math.max(...next3Hours.map((h) => h.rainProb))
      : weather?.totals.next6HoursMaxRainProb ?? 25;
  const omRainMm6h =
    next6Hours.length > 0
      ? Number(next6Hours.reduce((s, h) => s + h.precipitationMm, 0).toFixed(1))
      : weather?.totals.next6HoursRainMm ?? 0;
  const omMaxGust6h =
    next6Hours.length > 0
      ? Math.max(...next6Hours.map((h) => h.windGustKmh))
      : weather?.current.windSpeed ?? 15;
  const omSevenDayRain = weather?.totals.sevenDayRainMm ?? 0;
  const omMaxTemp7d = weather?.totals.maxTempNext7Days ?? latest.airTempC;

  // 1. Rain & Cloudburst Imminence (Ground pressure drop + humidity + rain gauge + Open-Meteo 3h prob)
  let rainScore = omRainProb3h * 0.45;
  if (pressureDelta3hHpa <= -5.0) rainScore += 38;
  else if (pressureDelta3hHpa <= -3.0) rainScore += 24;
  else if (pressureDelta3hHpa <= -1.5) rainScore += 12;

  if (latest.pressureHpa <= 1002) rainScore += 16;
  if (latest.airHumidityPct >= 86) rainScore += 14;
  else if (latest.airHumidityPct >= 78) rainScore += 7;

  if (latest.rainRateMmHr >= 20) rainScore = Math.max(rainScore, 92);
  else if (latest.rainRateMmHr >= 6) rainScore = Math.max(rainScore, 74);
  else if (latest.rainRateMmHr >= 1) rainScore = Math.max(rainScore, 58);

  if (omRainMm6h >= 25) rainScore += 18;
  const rainProbFused = Math.round(clamp(rainScore, 5, 99));

  let estimatedRainOnsetWindow = 'Low rain chance in next 6 hrs';
  if (latest.rainRateMmHr >= 1) {
    estimatedRainOnsetWindow = `Raining now (${latest.rainRateMmHr} mm/hr at field)`;
  } else if (rainProbFused >= 78) {
    estimatedRainOnsetWindow = 'Imminent within 30–90 minutes';
  } else if (rainProbFused >= 55) {
    estimatedRainOnsetWindow = 'Likely within 1–3 hours';
  } else if (rainProbFused >= 35) {
    estimatedRainOnsetWindow = 'Possible showers in 3–6 hours';
  }

  const rainHazard: FusedHazardScore = {
    id: 'rain',
    category: 'Rain & Cloudburst',
    severity: scoreToSeverity(rainProbFused),
    score: rainProbFused,
    groundEvidence: `Pressure ${latest.pressureHpa} hPa (${pressureDelta3hHpa >= 0 ? '+' : ''}${pressureDelta3hHpa} hPa/3h) · Rain gauge ${latest.rainRateMmHr} mm/hr · RH ${latest.airHumidityPct}%`,
    openMeteoEvidence: `Next-3h rain prob ${omRainProb3h}% · Next-6h forecast ${omRainMm6h} mm`,
    summary:
      rainProbFused >= 75
        ? 'Rapid barometric drop and high humidity align with Open-Meteo rain cells — heavy rain or cloudburst imminent.'
        : rainProbFused >= 50
          ? 'Building rain convergence detected between on-field barometer and Open-Meteo hourly radar.'
          : 'Atmospheric pressure and forecast precipitation remain stable.',
    recommendedAction:
      rainProbFused >= 55
        ? 'Pause urea/pesticide spraying immediately, cover harvested grain stacks, and engage drip rain-delay.'
        : 'Safe window for scheduled field fertilizer or foliar operations.',
  };

  // 2. Flood & Waterlogging Risk (Ultrasonic water level + saturated soil + rain intensity + 7d rain)
  let floodScore = 0;
  if (latest.waterLevelCm >= 35) floodScore += 72;
  else if (latest.waterLevelCm >= 20) floodScore += 48;
  else if (latest.waterLevelCm >= 12) floodScore += 24;
  else floodScore += latest.waterLevelCm * 1.1;

  if (latest.soilMoisturePct >= 88) floodScore += 18;
  else if (latest.soilMoisturePct >= 78) floodScore += 10;

  if (latest.rainRateMmHr >= 25 || omRainMm6h >= 35) floodScore += 22;
  if (omSevenDayRain >= 90) floodScore += 14;
  floodScore = Math.round(clamp(floodScore, 4, 99));

  const floodHazard: FusedHazardScore = {
    id: 'flood',
    category: 'Flood & Waterlogging',
    severity: scoreToSeverity(floodScore),
    score: floodScore,
    groundEvidence: `Field water level ${latest.waterLevelCm} cm · Soil saturation ${latest.soilMoisturePct}%`,
    openMeteoEvidence: `6h rain ${omRainMm6h} mm · 7-day cumulative ${omSevenDayRain} mm`,
    summary:
      floodScore >= 75
        ? 'CRITICAL: Standing water approaching bund overflow threshold with heavy inflow forecast.'
        : floodScore >= 50
          ? 'Elevated waterlogging risk — soil near saturation and drainage bunds under load.'
          : 'Field drainage level is within safe operating margin.',
    recommendedAction:
      floodScore >= 55
        ? 'Open tail-end drainage outlets immediately, move submersible pumps above flood line, and halt irrigation.'
        : 'Keep bund outlets clear before next monsoon spell.',
  };

  // 3. Cyclone / High Wind Lodging Risk (Ground anemometer + pressure + Open-Meteo gusts)
  const peakWind = Math.max(latest.windSpeedKmh, omMaxGust6h);
  let windScore = 0;
  if (peakWind >= 62) windScore = 92;
  else if (peakWind >= 45) windScore = 72;
  else if (peakWind >= 30) windScore = 48;
  else windScore = Math.round(peakWind * 1.1);
  if (latest.pressureHpa <= 998) windScore = Math.min(99, windScore + 15);

  const windHazard: FusedHazardScore = {
    id: 'wind',
    category: 'Cyclone / High Wind',
    severity: scoreToSeverity(windScore),
    score: windScore,
    groundEvidence: `Anemometer ${latest.windSpeedKmh} km/h · Pressure ${latest.pressureHpa} hPa`,
    openMeteoEvidence: `Forecast wind gusts up to ${omMaxGust6h.toFixed(1)} km/h`,
    summary:
      windScore >= 75
        ? 'Severe squall/cyclonic wind gusts detected — high lodging danger for banana, sugarcane, and tall paddy.'
        : windScore >= 50
          ? 'Gusty winds may disrupt drone spraying and damage young banana stems.'
          : 'Wind speed is calm and safe for spraying operations.',
    recommendedAction:
      windScore >= 55
        ? 'Prop banana plants with bamboo poles, suspend drone/boom spraying, and secure polyhouse nets.'
        : 'Normal wind conditions for standard field tasks.',
  };

  // 4. Heatwave Stress (Ground air & soil temp + Open-Meteo max temp)
  const peakTemp = Math.max(latest.airTempC, omMaxTemp7d);
  let heatScore = 0;
  if (peakTemp >= 41) heatScore = 90;
  else if (peakTemp >= 38) heatScore = 68;
  else if (peakTemp >= 35.5) heatScore = 44;
  else heatScore = Math.round(clamp((peakTemp - 24) * 2.4, 5, 30));
  if (latest.soilTempC >= 34) heatScore = Math.min(99, heatScore + 12);

  const heatHazard: FusedHazardScore = {
    id: 'heat',
    category: 'Heatwave Stress',
    severity: scoreToSeverity(heatScore),
    score: heatScore,
    groundEvidence: `Field air ${latest.airTempC}°C · Soil temp ${latest.soilTempC}°C`,
    openMeteoEvidence: `7-day regional peak forecast ${omMaxTemp7d}°C`,
    summary:
      heatScore >= 65
        ? 'High canopy heat stress risk — accelerated evapotranspiration and flower drop possible.'
        : 'Canopy and root-zone temperatures remain within crop comfort range.',
    recommendedAction:
      heatScore >= 55
        ? 'Shift irrigation strictly to 05:30–08:00 AM, apply straw mulch, and avoid midday foliar sprays.'
        : 'Standard morning irrigation timing is sufficient.',
  };

  // 5. Drought & Moisture Deficit (Low ground soil moisture + low Open-Meteo rainfall)
  let droughtScore = 0;
  if (latest.soilMoisturePct <= 22) droughtScore += 68;
  else if (latest.soilMoisturePct <= 34) droughtScore += 44;
  else if (latest.soilMoisturePct <= 42) droughtScore += 20;

  if (omSevenDayRain < 5 && latest.rainRateMmHr === 0) droughtScore += 24;
  else if (omSevenDayRain < 15 && latest.rainRateMmHr === 0) droughtScore += 10;
  droughtScore = Math.round(clamp(droughtScore, 4, 99));

  const droughtHazard: FusedHazardScore = {
    id: 'drought',
    category: 'Drought & Moisture Deficit',
    severity: scoreToSeverity(droughtScore),
    score: droughtScore,
    groundEvidence: `Root-zone soil moisture ${latest.soilMoisturePct}% · EC ${latest.ecDsM} dS/m`,
    openMeteoEvidence: `7-day rainfall forecast ${omSevenDayRain} mm`,
    summary:
      droughtScore >= 60
        ? 'Root-zone moisture depleted with minimal incoming rainfall — crop wilting risk rising.'
        : 'Soil moisture reserves are adequate relative to incoming rain.',
    recommendedAction:
      droughtScore >= 55
        ? 'Engage automated drip pulse irrigation and inspect emitter lines for clogging.'
        : 'No drought intervention required right now.',
  };

  // 6. Fungal & Pest Outbreak Risk (High leaf wetness + high humidity + moderate warm temp)
  let pestScore = 0;
  if (latest.leafWetnessPct >= 80 && latest.airHumidityPct >= 82) pestScore = 82;
  else if (latest.leafWetnessPct >= 65 && latest.airHumidityPct >= 78) pestScore = 62;
  else if (latest.airHumidityPct >= 75) pestScore = 38;
  else pestScore = 18;
  if (latest.airTempC >= 24 && latest.airTempC <= 31 && latest.leafWetnessPct >= 60) {
    pestScore = Math.min(96, pestScore + 10);
  }

  const pestHazard: FusedHazardScore = {
    id: 'pest',
    category: 'Fungal & Pest Outbreak',
    severity: scoreToSeverity(pestScore),
    score: pestScore,
    groundEvidence: `Leaf wetness ${latest.leafWetnessPct}% · Humidity ${latest.airHumidityPct}% · Temp ${latest.airTempC}°C`,
    openMeteoEvidence: `7-day avg humidity ${weather?.totals.avgHumidity ?? latest.airHumidityPct}%`,
    summary:
      pestScore >= 60
        ? 'Prolonged leaf wetness and warm humidity create ideal microclimate for Rice Blast, Blight, and Leaf Folder.'
        : 'Microclimate conditions currently limit rapid fungal spore germination.',
    recommendedAction:
      pestScore >= 55
        ? 'Inspect lower leaf sheaths tomorrow morning; prepare Pseudomonas fluorescens or neem oil bio-spray after rain clears.'
        : 'Continue routine yellow sticky trap and pheromone trap scouting.',
  };

  const hazards = [rainHazard, floodHazard, windHazard, heatHazard, droughtHazard, pestHazard];
  const maxScore = Math.max(...hazards.map((h) => h.score));
  const topHazard = hazards.reduce((best, cur) => (cur.score > best.score ? cur : best), hazards[0]);

  let overallLevel: DisasterLevel = 'Nominal';
  if (maxScore >= 78) overallLevel = 'Emergency';
  else if (maxScore >= 58) overallLevel = 'Warning';
  else if (maxScore >= 38) overallLevel = 'Watch';

  const autoValveProtectionEngaged =
    rainProbFused >= 65 || floodScore >= 55 || latest.rainRateMmHr >= 2.0 || latest.waterLevelCm >= 18;

  const autoActionsTaken: string[] = [];
  if (autoValveProtectionEngaged) {
    autoActionsTaken.push(
      `Auto-locked irrigation solenoid valve (${latest.rainRateMmHr > 0 ? `${latest.rainRateMmHr} mm/hr rain detected` : `${rainProbFused}% fused rain / flood risk`})`
    );
  } else if (droughtScore >= 58) {
    autoActionsTaken.push(
      `Auto-opened drip irrigation valve (moisture ${latest.soilMoisturePct}% with dry Open-Meteo outlook)`
    );
  }

  const headline =
    overallLevel === 'Emergency'
      ? `DISASTER EMERGENCY: ${topHazard.category} (${topHazard.score}/100) — ${estimatedRainOnsetWindow}`
      : overallLevel === 'Warning'
        ? `WEATHER & SENSOR WARNING: ${topHazard.category} (${topHazard.score}/100) — ${estimatedRainOnsetWindow}`
        : overallLevel === 'Watch'
          ? `Field Weather Watch: ${topHazard.category} elevated (${topHazard.score}/100)`
          : `All field sensors and Open-Meteo forecasts within nominal farm range`;

  const tamilHeadline =
    overallLevel === 'Emergency'
      ? `அவசர பேரிடர் எச்சரிக்கை: ${topHazard.category} — உடனடி வயல் பாதுகாப்பு நடவடிக்கை எடுக்கவும்`
      : overallLevel === 'Warning'
        ? `வானிலை & சென்சார் எச்சரிக்கை: ${topHazard.category} — மழை மற்றும் பயிர் பாதுகாப்பை உறுதிசெய்க`
        : overallLevel === 'Watch'
          ? `வயல் கண்காணிப்பு நிலை: ${topHazard.category} அதிகரித்து வருகிறது`
          : `வயல் சென்சார் மற்றும் Open-Meteo வானிலை பாதுகாப்பான நிலையில் உள்ளது`;

  return {
    computedAt: nowIso,
    deviceId: latest.deviceId,
    district,
    overallLevel,
    acknowledged: overallLevel === 'Nominal' || overallLevel === 'Watch' ? false : previousAcknowledged,
    headline,
    tamilHeadline,
    rainProbabilityNext3Hours: rainProbFused,
    estimatedRainOnsetWindow,
    pressureDelta3hHpa,
    autoValveProtectionEngaged,
    autoActionsTaken,
    hazards,
  };
}
