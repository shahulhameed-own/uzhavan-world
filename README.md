# Uzhavan World (உழவன் உலகம்)

A farmer-friendly, full-stack agricultural platform built for Tamil Nadu farmers with Tamil & English voice read-aloud, live weather + field hardware sensor fusion, real-time SMS & WhatsApp alerts, and direct farm-to-customer commerce.

## Key Features
- **Tamil Voice Read-Aloud (`POST /api/ai/tts`)**: Speaks weather alerts, field sensor telemetry, and AI farming guidance aloud in natural Tamil for low-literacy farmers.
- **Live Weather & Field Sensor Fusion**: Combines live Open-Meteo hourly/7-day forecasts with 14 on-farm hardware sensor metrics (soil moisture, rain gauge, barometric pressure, ultrasonic flood water level, wind speed, leaf wetness, soil pH/EC/NPK).
- **Real-Time SMS, WhatsApp & App Alerts (`POST /api/alerts/dispatch`)**: Instant WebSocket broadcast, Cloud Firestore persistence, native mobile `sms:` / `wa.me` deep links, and optional Fast2SMS / Twilio gateway integration.
- **Farmer Google Authentication & Cloud Sync**: Saves farmer profiles (`/farmers/{farmerId}`) and alert logs (`/farmer_alerts/{alertId}`) in Cloud Firestore.
- **Tamil Nadu Crop Network & AI Market Price Forecast**: Prevents regional crop oversupply by showing live sowing shares across Tamil Nadu districts.
- **Direct Marketplace, Shared Equipment Rentals & Smart Irrigation**: Zero-middleman crop sales, peer-to-peer tractor/drone rentals, and automated rain-locked irrigation valve control.

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

The server runs on `http://localhost:3000`.
