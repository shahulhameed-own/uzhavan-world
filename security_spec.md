# Uzhavan World — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII & Owner Isolation (`/farmers/{farmerId}`)**: Every farmer profile contains PII (`phone`, `village`, `name`). Only the authenticated owner (`request.auth.uid == farmerId` and `email_verified == true`) can read, create, or update their own document. Blanket `isSignedIn()` reads or lists are strictly forbidden.
2. **Relational Alert Ownership (`/farmer_alerts/{alertId}`)**: Every alert log document must carry an immutable `uid` matching `request.auth.uid`, valid ID format (`isValidId(alertId)`), bounded string lengths (`message.size() <= 1000`), and server-verified timestamp (`createdAt == request.time`). List queries must filter by `resource.data.uid == request.auth.uid`.
3. **Anti-Shadow & Anti-Poisoning Gate**: All writes enforce `keys().hasAll(...)` and `keys().hasOnly(...)` along with strict `.size()` bounds on every string field.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Profile Read**: `auth = null`, `get(/farmers/user_1)` -> `PERMISSION_DENIED`
2. **Cross-Farmer PII Read**: `auth.uid = 'attacker_2'`, `get(/farmers/user_1)` -> `PERMISSION_DENIED`
3. **Unverified Email Write**: `auth.uid = 'user_1'`, `email_verified = false`, `create(/farmers/user_1)` -> `PERMISSION_DENIED`
4. **UID Spoofing on Profile Create**: `auth.uid = 'user_1'`, `data.uid = 'user_2'` -> `PERMISSION_DENIED`
5. **Shadow Field Injection**: `create(/farmers/user_1)` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`
6. **String Overflow (Denial of Wallet)**: `bioNote` length 500 (> 280 max) -> `PERMISSION_DENIED`
7. **Forged Client Timestamp on Create**: `createdAt != request.time` -> `PERMISSION_DENIED`
8. **Immutable Field Mutation on Update**: Changing `uid` or `createdAt` during `update(/farmers/user_1)` -> `PERMISSION_DENIED`
9. **Invalid Channel Enum on Alert**: `channel = 'Telegram'` (not in `['WhatsApp', 'SMS', 'Mobile App']`) -> `PERMISSION_DENIED`
10. **Cross-User Alert List Scraping**: `list(/farmer_alerts)` without `where('uid', '==', request.auth.uid)` -> `PERMISSION_DENIED`
11. **Alert Update Mutation**: Attempting `update(/farmer_alerts/alert_1)` on immutable alert log -> `PERMISSION_DENIED`
12. **Path ID Poisoning**: Document ID exceeding 128 chars or containing special characters -> `PERMISSION_DENIED`
