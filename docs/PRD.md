# PRD v2.0: Commuter-Centric Crowdsourced PUV Tracker (Android)

Oct 2, 2026 · @buseng

## 0. Build guide for the implementation agent

This section tells a coding agent (or a developer) what to build first, in what order, and how to know each step is done. If it conflicts with a later section, **this section wins for the prototype**. Sections 1 to 18 stay the full product requirements.

### 0.1 Rules for the agent

1. Read the whole document first, then write an implementation plan that follows the build order in 0.2. Do not plan Phase 2 or Phase 3 work.
2. **Scope is Android only and Route 4 (De Oro) only.** Never add iOS code or other routes. The code must still load route data from the database, so adding a route later is a data change.
3. **Every threshold is a config constant**, never a literal in the code. Put them in one shared config module using the names and defaults in 0.3.
4. **Placeholder data is allowed, invented official data is not.** Use the Route 4 placeholders in section 12.5, a mock polyline traced between the placeholder stops, and the v1.0 fare values (₱15.00 for the first 4 km, ₱2.00 per additional km, 20% discount). Mark each placeholder with a `TODO(placeholder)` comment and keep them in one seed file so they can be replaced by bumping `route_data_version`.
5. **Keep logic that can be tested without a phone in a shared TypeScript package** (fare, geometry, SMS parsing and signing, RSSI smoothing, beacon codes, session rules). Native and device code stays thin.
6. Write automated tests for every acceptance criterion in 0.2 that says "unit test". For criteria that need real phones, write a numbered manual test script in `docs/device-tests.md`.
7. Never commit secrets. Vehicle secrets, the device-hash pepper and SMS keys come from environment variables or the Supabase vault.
8. If a needed fact is missing (official fare, real polyline, carrier behavior), stop and list it as a question instead of guessing.
9. Before each step, state the files you will create or change. After each step, run the tests and report what passed.

### 0.2 Prototype build order and acceptance criteria

Build in this order. Each step must meet its acceptance criteria before the next begins.

| Step | Build | Acceptance criteria | Verified on |
| --- | --- | --- | --- |
| S0 | Monorepo, Expo dev client build with Kotlin native module support, Supabase project, lint and test scripts | App installs and opens on a physical Android 8.0+ phone; the test command passes | Phone |
| S1 | Shared core package: config, fare, Haversine and progress-along-line helpers, SMS parser and signer, RSSI smoothing, beacon code generator and validator | Unit tests below | Automated |
| S2 | Offline map with MapLibre tiles for the Butuan bounding box and the blue dot | In airplane mode the map renders and the dot follows the phone; no crash over a 10 minute session | Phone |
| S3 | Local SQLite schema (12.1) seeded with Route 4 placeholders; offline routing with direction check; fare screen with classification | Routing plus fare returns in 250 ms or less at p95 on a 3 GB phone; a destination behind the origin along the route direction is rejected; works in airplane mode; discount applies only when a discounted classification is set | Automated and phone |
| S4 | Supabase migrations for the tables needed here (profiles, vehicles, relay\_sessions, telemetry\_latest, node\_events, checkins, sms\_outbox), row-level security and an ingest Edge Function | A signed-in client can send telemetry; a direct insert into telemetry\_latest is denied by security rules; checkin counts exclude rows whose expires\_at has passed even before cleanup runs | Automated against Supabase |
| S5 | Live map: viewport-culled markers, occupancy halo, coverage states, stationary bubble | A simulated vehicle shows a marker; with no packet for 90 s it shows Stale; speed under 2 km/h across 45 s shows the stopped bubble; with no data the route shows "No data", never "no vehicles" | Phone and simulator script |
| S6 | Driver app: BLE advertiser as a Kotlin module in a foreground service, rotating signed code | A second phone running a BLE scanner app sees the service UUID, and the payload changes every 60 s | Two phones |
| S7 | Commuter boarding detection: armed scan with service UUID filter, smoothed RSSI, 3 s presence rule, boarding prompt, server-side code validation | A code from two or more slots ago is rejected by the server; a valid code is accepted; the boarding prompt appears within 10 s of entering range in a bench test | Two phones |
| S8 | Verification window and relay: activity recognition, 30 m route snap, 50 m displacement, mock-location rejection, 100 m or 30 s send rule, 60-point offline buffer, Primary and Secondary baton | A simulated ride passes verification; a stationary rider fails; a mock-location fix is discarded and flagged; the buffer flushes in order after reconnect; if the Primary sends nothing for 90 s the next Secondary is promoted | Automated simulation, then a real ride |
| S9 | Check-in, SMS worker, gateway app and driver heatmap | Check-in is refused outside the station radius or when accuracy is worse than 25 m; the worker emits a correctly signed message; the driver app drops messages with a bad signature, an old sequence number or a wrong sender; the heatmap greys out after 15 minutes without a valid message | Automated, then phones with SIMs |
| S10 | Hardening: battery, data usage, vendor background tests, field experiments E1 to E9 (section 17) | Targets in section 3.3 are measured and recorded, even if missed | Real rides |

**Unit tests required in S1**

- **Fare (regular):** 4.0 km gives ₱15.00; 4.1 km gives ₱17.00; 6.3 km gives ₱21.00; 10.0 km gives ₱27.00.
- **Fare (discounted):** 6.3 km gives ₱16.80 before rounding, and ₱16.75 with the assumed nearest ₱0.25 rounding.
- These S1 vectors test the formula with the v1.0 parameters (₱15.00 for 4 km). The app's default since 2026-10-22 is ₱14.00 (0.3); with it, 4.0 km gives ₱14.00, 4.1 km ₱16.00, 6.3 km ₱20.00, 10.0 km ₱26.00, and 6.3 km discounted ₱16.00.
- **RSSI smoothing:** with alpha 0.3, a first reading of -60 followed by -70 gives -63.0.
- **Distance:** the Haversine distance between placeholder stops RCA and JCA is about 61 m (within 2 m). A check-in made at JCA for the RCA station with a 60 m radius is therefore refused.
- **SMS parser:** the example message in section 12.3 returns all three stations (not only the last); a message with a changed character in the signature is rejected; a sequence number that is not newer is rejected; a timestamp more than 30 minutes off is rejected.
- **Beacon code:** a code is valid in its own time slot and one slot either side, and invalid two or more slots away.

### 0.3 Config constants

All values are starting hypotheses (section 17). The agent exposes them from one config module, and the server-side ones come from a config table.

| Constant | Default | Section |
| --- | --- | --- |
| RSSI presence threshold | -65 dBm | 10.1 |
| RSSI margin between two beacons | 8 dB | 10.1 |
| RSSI smoothing alpha | 0.3 | 12.4 |
| Beacon presence time | 3 s | 10.1 |
| Beacon time slot and tolerance | 60 s, plus or minus 1 slot | 8.2 |
| Armed scan duration | 15 minutes | 8.1 |
| Route snap distance | 30 m | 10.2 |
| Minimum displacement | 50 m | 10.2 |
| Speed fallback for motion check | 25 km/h for 20 s | 10.2 |
| GPS accuracy gate for relay | 30 m | 8.4 |
| GPS accuracy gate for check-in | 25 m | 7.5 |
| Check-in radius (default) | 60 m | 7.5 |
| Check-in lifetime | 15 minutes, reminder at 5 | 7.5 |
| Boarding prompt (CA1.1) | a Live multicab of a pinged route standing (under 2 km/h) within 60 m of the stop for 10 s | 7.5 |
| Check-in cost (CA1.1) | 0.3 Energy per route pinged | 11.1 |
| Welcome Energy (CA1.1) | 5 (the wallet), once per account | 11.1 |
| Relay Energy (RL2b, Emjay 2026-10-23) | live map +1.0, Crowdsource +0.5, every relay, no daily limit; the same multicab again within 3 hours is refused | 11.1 |
| Tracked multicab near, Map tab label (CA1.1) | 1 km | 7.3 |
| Position send rule | 100 m or 30 s | 8.4 |
| Stationary speed and duration | under 2 km/h for 45 s | 7.3 |
| Liveness timeout | 90 s | 8.4 |
| Offline buffer size | 60 points | 8.4 |
| Idle stop | 30 m radius for 20 minutes (30 inside a terminal: for now the route's first and last stop, 100 m) | 8.4 |
| High-traffic zones (RL1, Emjay 2026-10-22) | 150 m around 3 all-day intersections, and at rush hour (16:00 to 18:59 Asia/Manila) around 1 intersection and along the whole Magsaysay Bridge; inside an active zone the idle clock is held | 8.4 |
| Session hard cap | 3 hours, then "Still riding?"; no answer in 5 minutes ends it | 8.4 |
| Short detour (Phase 2, 2026-11-22) | Off the route beyond 60 m; allowed up to 300 m away and for 10 minutes, then a relay ends; the marker stays at its last on-route position and the ETA pauses | 7.3, 8.4 |
| ETA speed and stop allowance (Phase 2, 2026-11-22) | Mean of speeds of 2 km/h or more over the last 300 s (at least 2), plus 30 s per km | 7.4 |
| Arrival radius and countdown | 50 m, 60 s | 8.1 |
| Relay gate (RL2a, Emjay 2026-10-23): beacon wait, route check | no verified beacon after 15 s means none is near; the rider within 30 m of the multicab's line or 60 m of one of its stops | 8.1 |
| Relay post renewal (RL2a) | a "still riding" signal every 5 minutes; the post lapses 15 minutes after the last one, and one lapsed under 30 minutes ago comes back | 8.1 |
| Primary eligibility | battery 30% or more | 8.3 |
| Live view free in prototype | yes (pioneer period) | 11.1 |
| Night Mode window | 21:00 to 04:59 Asia/Manila | 10.4 |
| Vehicle capacity | 16 seats | 7.3 |
| Occupancy bands (seats taken) | 0 to 6, 7 to 12, 13 or more | 7.3 |
| Coverage states | Live under 90 s, Stale to 10 minutes, then No data | 7.3 |
| Estimated markers (CF1) | 90 s to 5 minutes of silence; median recent speed capped at 40 km/h; at most 2 km along the line; redrawn every 1 s | 7.3 |
| Alternative route nearby (CF1) | Shares a stop; Live vehicle within 2 km of the commuter | 7.3 |
| Fare | ₱14.00 for 4 km, ₱2.00 per km, multiplier 0.8 (the traditional jeepney rate, Emjay 2026-10-22; was ₱15.00) | 12.4 |
| Fare rounding | nearest ₱0.25 (assumed) | 7.2 |
| SMS maximum age and stale heatmap | 30 minutes, 15 minutes | 12.3 |
| SMS sequence wrap-around window | a number is newer if it is 1 to 5,000 ahead of the last one, modulo 10,000 | 12.3 |
| Driver registration (owner, 2026-10-27) | photos at most 1,600 px on the long side as JPEG (about 0.5 MB each, 1 MB at most); photos deleted at the decision; an approved setup can be collected for 7 days; no SMS checks the number (owner, 2026-10-28); at most 3 registrations started per number a day and 20 in total a day | 9.5, 15.1 |
| Telemetry timestamp limits | reject packets older than 120 s or more than 30 s in the future | 8.4 |
| Store-and-forward batch (T1) | at most 60 positions and 4 KB per request; positions up to 30 minutes old kept as history; retry after 5 s, doubling to 60 s | 8.4 |
| Relay seats sent (T1) | Seats available 3, Filling up 9, Full 14 | 8.4 |
| Map zoom buttons (CA1.1) | 1 zoom level a tap; Locate's second tap zooms out to the farthest zoom (11.5) | 7.3 |
| Relay details (CA1.1) | rider and destination count as on the route line within 100 m | 7.3 |
| Search results (CA1.1) | placeholder rows shimmer 350 ms after each change of the typed text (3 rows), then the results fade in | 7.2 |
| Assistant (CA1, CA1.1) | at most 3 places per name (the best and 2 "Did you mean"); 8 places looked at per name; questions up to 120 characters; trip ends under 50 m apart are the same place; typos: 2 letters off for a word of 6 or more letters, 1 for 4 or 5, none under 4; conversation: the newest 50 questions, none older than 1 hour | 19.5 |

### 0.4 Environment and device testing

- **Real phones are required.** BLE advertising, BLE scanning, SMS receiving and background behavior cannot be tested in an emulator. Plan for at least two Android phones (commuter and driver), a third for baton tests, and a SIM that can send and receive SMS for the driver and gateway phones.
- **Expo Go will not work.** Use an Expo dev client build with custom native modules in Kotlin.
- **Suggested libraries** from this document: React Native with Expo and TypeScript, MapLibre, `expo-location`, `react-native-ble-plx` (scan only), Turf.js, SQLite, Zustand, and the Supabase client.
- **Manual test scripts** go in `docs/device-tests.md`, one per step that is verified on phones.

### 0.5 Suggested repository layout

```text
apps/commuter        React Native app (Android)
apps/driver          Driver app: BLE advertiser, SMS receiver, heatmap
apps/gateway         Gateway app: pulls queue, sends SMS
services/sms-worker  Node.js worker: builds signed messages, queue, retries
supabase/            migrations, Edge Functions, seed data, config table
packages/shared      config, fare, geo, SMS protocol, beacon codes, session rules
docs/                PRD.md, device-tests.md
```

### 0.6 Out of scope for the prototype

These stay in the PRD but must not be built yet:

- Energy spending and earning, Trust Points, Merit shields, flags, strikes and appeals (live view is free in the prototype).
- ETA, the community feed, other routes and the multi-route transfer graph.
- The web admin console. The prototype uses the Supabase dashboard and seed scripts instead, which overrides the admin console line in section 5.1.
- Play Integrity checks, Play Store submission and Cebuano strings. Keep the code ready for them (string files, an integrity check hook), but do not implement them.
  - Exception (CA1, 2026-10-21): the assistant Ask Tunton understands common Bisaya (Cebuano) question words (19.5). Its replies, like every other string, stay in English.
- Night Mode static view. Build the server-side window setting, but the full static node view comes after S9.

### 0.7 Prototype v0: first build slice (verification deferred)

The first build uses placeholder data and delivers the basic features. Verification and anti-spoofing come later, once the real Route 4 data and field measurements are gathered. This subsection overrides the order in 0.2 for now.

**Build now**

| Step | What it delivers in v0 | Notes |
| --- | --- | --- |
| S0 | Repo, dev client build, Supabase project, test scripts | As in 0.2 |
| S1 | Shared package: config, fare, geometry helpers, SMS protocol parser and signer, RSSI smoothing | Beacon codes can wait for S6 |
| S2 | Offline map and blue dot | Use a small placeholder tile set if the full Butuan tiles are not ready |
| S3 | Offline routing and fare with the Route 4 placeholder polylines and stops (section 12.5) | Full acceptance criteria from 0.2 apply |
| S4 | Minimal backend: sign-in, `vehicles`, `telemetry_latest`, row-level security, ingest Edge Function | Other tables wait |
| S5 | Live map with markers, coverage states, occupancy halo and stopped bubble | Fed by a simulator and a dev broadcast screen, below |

**Two ways to get a marker without a real multicab**

- **Vehicle simulator:** a script that walks the placeholder polyline at a chosen speed and sends packets using the position send rule (100 m or 30 s). It must also be able to stop for 60 s and to go silent for 100 s, to test the stopped bubble and the Stale state.
- **Dev broadcast screen:** a screen hidden behind a development flag where a team member's phone broadcasts its real GPS as a test vehicle on Route 4 with a fake plate. This allows real-ride tests before the BLE beacon exists.

**Deferred until the data is gathered**

- BLE advertiser, boarding detection, and the BLE-based rider verification (S6 and S7).
- Verification window, route snap, mock-location rejection, Play Integrity, strikes, and the Primary and Secondary baton (S8).
- Check-in, SMS worker, gateway and driver heatmap (S9).

**Leave plug-in points so verification can be added without rewrites**

1. A single function `verifyReport(report)` that returns a status (`unverified` or `verified`) and a list of reasons. In v0 it always returns `unverified` with the reason `verification_disabled`.
2. A config flag `ENABLE_VERIFICATION`, default `false`, read in one place.
3. Columns `verified` (default false) and `verification_reasons` (JSON) on `telemetry_latest`.
4. Marker and UI badge showing **"Prototype data, unverified"** while the flag is off.
5. A `deviceIntegrity()` hook that returns a placeholder result.

**Safety rule for v0:** with verification off, anyone could publish a fake marker. Keep v0 private: only accounts on a team allowlist can write telemetry, and the build is not released to the public.

**Data needed before the verification phase starts**

- [ ] Real Route 4 outbound and return polylines
- [ ] Confirmed stop list with coordinates
- [ ] Field results for BLE signal strength inside a multicab (experiments E1 and E2 in section 17)
- [ ] At least two Android test phones and one multicab with the driver device mounted
- [ ] Official fare for Route 4

## 1. Document control and what changed

PRD v2.0 is the Android-only revision of the v1.0 draft. It keeps the passenger-relay idea and fixes the contradictions, unverifiable claims and missing scope found in review. All iOS content has been removed.

| Item | Value |
| --- | --- |
| Version | 2.0 (supersedes v1.0 Final Draft) |
| Status | Draft for panel defense |
| Target locale | Butuan City public transit, pilot on Route 4 (De Oro); other routes are added later as data |
| Platform | Android 8.0 (API 26) and newer, one commuter app and one driver app |
| Stack | React Native with Expo dev client (not Expo Go), TypeScript, Kotlin native modules for BLE advertising and SMS |
| Backend | Supabase: Postgres with PostGIS, Realtime, Edge Functions, pg\_cron, plus one small Node.js SMS worker |
| Design system | Dark-mode-first bento grid, 8 pt spatial grid, touch targets of 48 dp or larger |

### Change log from v1.0

| # | v1.0 problem | v2.0 decision | Section |
| --- | --- | --- | --- |
| 1 | Night Mode disabled GPS, which broke evening use and the energy loop | Night Mode now limits what is published, not what is collected. Window moves to 9:00 PM to 4:59 AM by default | 10.4 |
| 2 | 150 m AND 10 s polling gave updates about every 18 s and hid stopped vehicles | Send at 100 m OR 30 s, whichever comes first, with an explicit stationary flag | 8.4 |
| 3 | 30 s heartbeat would mark a PUV in traffic as dead | Server timeout of 90 s on any packet, with a separate 30 s keepalive | 8.4 |
| 4 | BLE beacon called "unfalsifiable" with a static payload | Rotating HMAC code checked by the server; described as cost-raising, not unbreakable | 8.2 |
| 5 | Driver SMS claimed to be silent, but Android shows default-app notifications | Data SMS to a port as primary path, signed payload, whitelisted sender | 9.3 |
| 6 | SMS regex returned only the last station | Validate with a regex, then parse with split | 12.3 |
| 7 | Firebase and Supabase both listed; TTL treated as exact | Supabase only; counts filter on expires\_at and cron does cleanup | 6.3 |
| 8 | Hardware ban "impossible to evade" | Keyed device hash plus Play Integrity; treated as a deterrent | 10.3 |
| 9 | 10-flag strike rule unreachable at small scale | Weighted flags, moderator confirmation, appeals | 11.3 |
| 10 | Classification stored in cloud with a 15-day cooldown | Classification stays on the device; cooldown removed | 7.1 |
| 11 | Public avatars and an undefined community feed vs privacy goals | Avatars are private; feed deferred to Phase 3 | 7.1 |
| 12 | Cold start and driver buy-in not addressed | Pilot scope, coverage states, seeding plan, driver value section | 5, 9.1 |
| 13 | No ETA | Freshness label in MVP, simple ETA in Phase 2 | 7.4 |
| 14 | Absolute claims such as 100% reliability | Measurable targets and a validation plan | 13, 17 |

## 2. Executive summary and problem statement

The product gives Butuan commuters live PUV positions, seat availability and offline routing and fare estimates, using only the phones of commuters who are already riding. Drivers pay nothing: no hardware, no data plan.

### 2.1 Problem

Butuan's public transit runs mostly on franchised multicabs along fixed corridors such as Bancasi, Libertad, Langihan and CSU Ampayon. Drivers commonly wait to fill the vehicle before leaving ("load-full" dispatch), so wait times are unpredictable and some corridors have too many empty vehicles while others have queues. Earlier hardware-based tracking attempts failed because cooperatives could not pay for the devices, their upkeep or monthly data.

### 2.2 Solution

A 100% passenger-relay model:

- **Location and seat data** come from commuters aboard a PUV. One passenger at a time is the Primary Broadcaster, so only one phone per vehicle uses GPS continuously.
- **Boarding is detected** by a Bluetooth Low Energy (BLE) beacon on a low-end Android phone mounted on the PUV dashboard.
- **Demand data reaches drivers** by SMS, which needs no mobile data. A gateway phone sends signed, compressed heatmap messages.
- **Routing and fares run offline** on the commuter's phone from a local database and offline map tiles.

### 2.3 Honest limits of the model

This design has two built-in limits, and the product must say so in its UI and in the defense.

1. **No rider aboard means no marker.** A PUV with no app user is invisible. The app therefore shows "No data" instead of "No vehicles" and reports route coverage (section 7.3).
2. **Value grows with adoption.** The map is only useful above a minimum density. The prototype is scoped to a single route with team-seeded rides before any wider launch (section 5).

### 2.4 Design principles

- **Offline first.** Routing, fares and self-tracking must work with no signal.
- **Verify, don't trust.** Every public marker passes BLE, motion and route-geometry checks.
- **Collect minimally, publish carefully.** Location is collected for a purpose and published only at a safe level of detail (section 10.4).
- **Measure, don't assert.** Every threshold in this document is a starting hypothesis with a test in section 17.

## 3. Goals, non-goals and success metrics

The pilot succeeds if commuters on the pilot route can see a trustworthy live marker most of the time it matters, and the app stays light enough on battery and data that people keep it on.

### 3.1 Goals

1. Show verified live PUV position and seat status on the pilot route(s).
2. Provide offline routing and fare estimates for the pilot route.
3. Give drivers a free, offline demand heatmap that arrives by SMS.
4. Keep commuter battery and data cost low enough for daily use.
5. Protect rider privacy, including at night.

### 3.2 Non-goals

- iOS support, in any phase.
- Fare collection, payment or ticketing.
- Driver tracking or monitoring of driver behavior. Only vehicle position is used.
- Replacing LTFRB or city franchise data; the app consumes the authorized route data.
- Predictive AI. ETAs use simple segment-speed averages.
- Guaranteed coverage. Visibility depends on riders aboard.

### 3.3 Success metrics (proposed targets)

All targets are hypotheses to confirm in the pilot. "Reference device" means a low-end Android phone with 3 GB RAM.

| Metric | Target | How measured |
| --- | --- | --- |
| Position accuracy | Median error of 50 m or less versus a reference GPS logger on the same vehicle | Side-by-side ride logs |
| Marker freshness while a PUV is broadcasting | 90th percentile age of 30 s or less | Server timestamps |
| Boarding detection recall | 90% or more of real boardings detected | Field test with observer log |
| Wrong-vehicle lock rate at crowded terminals | 2% or less | Terminal test at SM City and CSU |
| Primary Broadcaster battery use | 5% per hour or less on the reference device | Controlled 2 hour rides |
| Secondary node battery use | 2% per hour or less | Controlled 2 hour rides |
| Cellular data per hour while broadcasting | 150 KB or less | Android network stats |
| Route coverage on the pilot route | At least one live marker during 60% of operating hours | Server logs |
| Offline route plus fare computation | 250 ms or less at the 95th percentile | On-device benchmark |
| Commuter weekly retention | 30% or more of week-1 users active in week 4 | Analytics |
| Driver heatmap usefulness | Majority of pilot drivers say it changed at least one dispatch decision | Short driver survey |

## 4. Users, stakeholders and device assumptions

Four roles use the system, and each has a different device and permission set.

| Role | Who | Device and access | What they need |
| --- | --- | --- | --- |
| Commuter | Students, workers and seniors riding multicabs | Own Android 8.0+ phone, often low-end, intermittent data | Know where the next PUV is, how full it is, the route and the fare |
| Driver | Multicab driver on a pilot route | Cooperative-provided low-end Android with a SIM that can receive SMS, no data plan; internet twice at setup only (9.5) | Know where passengers are waiting so dispatch timing improves |
| Cooperative / transport office | Franchise holder, LTFRB or city transport office | Admin console in a browser | Consent to the pilot, accurate route data, aggregate reports |
| Admin (research team) | Project team | Admin console | Approve driver registrations; manage routes, vehicles, keys, moderation and SMS gateway health |

### 4.1 Device assumptions

- Commuter phones run Android 8.0 or newer, with as little as 3 GB RAM and aggressive vendor battery management.
- Driver devices run Android 8.0 or newer and are plugged into the vehicle charger. Drivers register in the driver app, and it works only after an admin approves them (section 9.5).
- The SMS gateway is one dedicated Android phone on mains power (section 6.4).

### 4.2 Commuter permissions

The app requests permissions in context, one at a time, with a plain explanation before each system prompt. The app must still work in a reduced mode if the user declines.

| Permission | Used for | If denied |
| --- | --- | --- |
| Fine location (while in use) | Blue dot, check-in, routing from current position | Manual origin pin; no check-in |
| Background location | Relay tracking while the screen is off | Relay only works with the app open; reduced reward |
| Nearby devices (Bluetooth scan) | Detecting the PUV beacon | Manual "I'm on Route X" confirmation |
| Physical activity | Confirming the user is in a vehicle | Relay cannot be verified; no energy reward |
| Notifications | Check-in reminders, boarding prompt, relay status | Prompts shown only in-app |

### 4.3 Driver value and cooperative buy-in

Drivers adopt the heatmap only if it helps them earn. The pilot therefore includes a written agreement with the cooperative, a short in-person onboarding, and a post-pilot survey. The driver app never shows a driver's identity on the public map, and the system tracks vehicles, not drivers.

## 5. MVP scope and phased roadmap

Phase 1 is a functional prototype and pilot on a single route, Android only. Rewards, ETA and community features wait until the core is proven. The bands are not to scale; only the pilot length (4 to 6 weeks) is fixed.

&#91;embedded content: roadmap · 4 phases, 3 gates\]

Each gate is a decision point: expand only if its criteria are met, otherwise tune and repeat the phase.

### 5.1 What is in the pilot

| Area | Phase 1 pilot | Phase 2 and later |
| --- | --- | --- |
| Commuter app | Offline map, routing and fare for the pilot route; live map on the pilot route; BLE boarding and relay; station check-in; free live view | Energy and Trust, flags with appeals, merit shields, ETA, remaining routes |
| Driver | BLE advertiser, signed SMS heatmap, self-registration with admin approval | A second gateway device or a licensed SMS provider if volume needs it |
| Cloud and admin | Supabase, SMS worker, admin console for driver approvals, routes, vehicles, keys and manual moderation | Automated strike workflow and analytics |
| Community | None | Pseudonymous community feed (Phase 3) |

Station check-in is in Phase 1 because the driver heatmap has no data without it. Energy charging is not, because live view is free during the pioneer period (section 11.1).

**Why one route is enough.** Every route runs the same code. Only its data differs: the polyline, alternative polylines, stations and the fare order. Proving one route end to end proves the engine, and adding a route later is a data task (section 12.1), not new development.

**Data to collect for the pilot route** (the only data gathering the prototype needs):

- [ ] Outbound and return polylines (R4's return path differs from its outbound path, see section 12.5)
- [ ] Any known alternative polyline, such as a bridge detour
- [ ] Stations and terminals with coordinates and their short codes
- [ ] Official fare from the LGU or LTFRB, with the fare order reference
- [ ] Participating vehicles: plates and driver contact numbers for SMS
- [ ] Vehicle seating capacity

### 5.2 Cold-start plan

A relay-only map is empty until riders join. The pilot handles this directly.

- Choose the pilot route with the cooperative, favoring a busy corridor.
- Team members ride at scheduled peak times so at least one broadcaster is aboard.
- Recruit riders at terminals, through the cooperative and in the university community.
- Show route coverage (Live, Stale, No data) so riders are never told "no vehicles" when the truth is "no data".
- Review coverage weekly and do not expand before Gate B.

## 6. System architecture

The system has six loosely coupled parts, so a failure in one leaves the offline features of the others working.

&#91;embedded content: architecture · 6 parts, 6 links\]

Riders send data up to Supabase; the SMS worker and gateway phone carry demand counts down to drivers, and the driver phone's BLE beacon is what lets a rider's phone recognize the vehicle.

### 6.1 Responsibilities

| Part | Runs on | Responsible for |
| --- | --- | --- |
| Commuter app | Android 8.0+ phone | Offline map, routing and fares; BLE scan; GPS and motion sensing; check-ins; live view |
| Driver device | Low-end Android with a SIM | BLE advertising; receiving SMS; offline heatmap |
| Supabase cloud | Hosted service | Auth, Postgres and PostGIS, Realtime, Edge Functions that enforce the rules, pg\_cron for cleanup |
| Node.js SMS worker | Small server | Turn demand counts into signed SMS, queue and retry, watch gateway health |
| Gateway phone | Android on mains power | Pull queued messages and send them by SMS |
| Admin console | Web browser | Driver registration review and approval, route and detour data, vehicles and keys, moderation queue, analytics |

### 6.2 Architecture rules

- **Offline first:** routing, fares, offline maps and the blue dot never depend on the cloud.
- **Server is the authority** for time (Night Mode), beacon code validation, Primary assignment, expiry of check-ins and strikes.
- **Liveness is separate from location:** a keepalive and a timeout rule tell the server whether a broadcaster is alive; the location filter does not (section 8.4).
- **One-way driver channel:** drivers receive SMS and advertise BLE. In daily use nothing from the driver device goes to the cloud, so there is no driver data cost. The only exception is setup: the registration and the one-time setup download go over the internet (section 9.5).

### 6.3 Backend choice

v1.0 listed both Firebase and Supabase. v2.0 uses **Supabase only**, because the product needs geographic queries (PostGIS), row-level security, scheduled jobs (pg\_cron) and live updates (Realtime) in one place.

Postgres has no built-in time-to-live. Every time-limited row, such as a check-in, has an `expires_at` column. Queries count only rows with `expires_at` in the future, so heatmap numbers stay accurate, and a cron job deletes expired rows every minute as cleanup. Edge Functions enforce rules. A small Node.js worker exists only for the SMS queue, because it needs a long-running process.

### 6.4 SMS path

Check-in counts are turned into a signed message by the worker, pulled by the gateway phone and sent over the carrier network to each driver device. Message format is in section 12.3, gateway details in section 9.6, and risks in section 16.

## 7. Commuter app functional specifications

The commuter app has five modules. Routing, fares and self-tracking work fully offline; live data and relay need a connection.

### 7.1 Onboarding, profile and fare classification

- **Sign-in:** Prototype v0 uses email and password through Supabase Auth, for team accounts created by the team in the Supabase dashboard. Google sign-in or email magic link replaces this after v0. No phone number is collected.
- **An account is needed (AU1, 2026-10-21):** there is no guest mode. The welcome step of the introduction offers only sign-in (or create an account), and after the introduction anyone signed out is sent to the sign-in page, which then has no way back. Tracking Energy, Trust Points, check-ins and relays are therefore always tied to an account, in Demo mode as well. Signing out, deleting the account or resetting the demo leads back to sign-in. When the server answers that a session is gone (signed out elsewhere, account removed), the app asks the user to sign in again.
- **Signed in offline:** the session saved on the phone counts as signed in without a network, including after the one-hour access token expires (the auth library cannot refresh it offline and reports no session, but keeps the saved one). Only signing out, or a refresh token the server refuses, ends it. So a signed-in commuter can always open the offline map, My Rides and Ask Tunton, and the relay buffer keeps queueing (8.4).
- **Builds without backend keys:** a development build carries on without sign-in; a release build shows "Backend not configured" instead of the app.
- **Classification:** the user picks Regular, Student, Senior Citizen or Person with Disability. It is stored **only on the device**. It is self-declared, used only to apply the statutory 20% discount to the fare estimate, and never sent to the cloud.
- **No edit cooldown.** The v1.0 cooldown is removed. Because the fare estimate is informational and the classification never leaves the phone, there is no benefit to gaming it.
- **Avatars:** 12 preset vector avatars, visible only in the user's own profile and wallet screens. Avatars are never shown on the live map. A public community feed is deferred to Phase 3 and would use pseudonymous handles.
- **Consent:** a privacy notice and explicit consent screen is shown before any location permission (section 15).
- **Device binding:** at registration the app sends a keyed hash of the Android ID plus a Play Integrity token (section 10.3).

### 7.2 Offline smart routing and fare engine

**Offline data.**

- Map tiles (MapLibre vector tiles, `.mbtiles`) for the Butuan bounding box are delivered with the Play install through a Play Asset Delivery install-time asset pack. Sideloaded builds use a resumable in-app download that prompts for Wi-Fi.
- A local SQLite database holds route polylines (primary and alternatives), stations and fare parameters, with a `route_data_version` number. The app checks for a newer version whenever it is online and applies deltas.

**Routing.** The engine runs in the JavaScript runtime using Turf.js and is designed for direction-aware results:

1. The user sets an origin (GPS or pin) and a destination.
2. A precomputed spatial grid prefilters routes within 500 m of each point.
3. `pointToLineDistance` finds candidate corridors; `nearestPointOnLine` gives the position along each route.
4. A route is valid only if the destination lies **ahead** of the origin in the route's direction of travel, including loop routes.
5. The prototype has one route, so itineraries are walk, ride, walk, with no transfers and at most 500 m of walking per leg. A small graph linking routes at transfer nodes (stops within 150 m of each other) is added when more routes join.
6. The best itinerary is ranked by ride distance, walking distance and a transfer penalty, then shown as steps such as *Walk 50 m, ride Route 2, walk 100 m*.

**Boarding and alighting.** Riders may board and alight anywhere along the line, not only at listed stops. The origin and the destination are each snapped to the nearest point on the route, and each must be within the walking limit (500 m per leg). The boarding and alighting nodes used for the fare are these two snapped points.

**Fare.** The fare uses the authorized route slice between boarding and alighting nodes, not the physical path, so a detour does not change the fare. Parameters (₱14.00 base for the first 4 km since 2026-10-22, the traditional jeepney rate under LTFRB guidelines, chosen by Emjay for multicabs; it was ₱15.00; ₱2.00 per additional km, 20% discount) come from the v1.0 draft and **must be confirmed against the current fare order** before launch. The formula is in section 12.4. Rounding is a configurable setting, assumed to be nearest ₱0.25 until confirmed. The screen labels the amount as an estimate.

**Display.** The selected route draws at full opacity in its route color; other routes fade to 8% opacity. The blue dot uses passive GPS and works with no data.

### 7.3 Live PUV tracker map

- **Viewport culling:** the client queries only markers inside the visible bounding box and renders those.
- **Marker content:** route color, a heading cone from GPS bearing, and an occupancy halo.
- **Occupancy states** are defined by **seats taken** out of a configurable vehicle capacity (default 16): **Green "Seats available"** 0 to 6 taken, **Amber "Filling up"** 7 to 12 taken, **Red "Full"** 13 or more taken.
- **Stationary bubble:** when the server reports speed under 2 km/h across packets spanning at least 45 s, the marker shows *Stopped: loading or traffic*. **Changed 2026-11-22 (Phase 2, owner):** the marker is the position only; Moving, *Stopped · 2 min* and *Off route · temporary* show in the Track view, and the vehicle card still names a relayed status (VS1).
- **Coverage states, per route:** *Live* (at least one broadcaster in the last 90 s), *Stale* (last marker 90 s to 10 min old, shown greyed with age), and *No data* (nothing in 10 min). The app never says "no vehicles"; it says "No data from riders right now".
- **Estimated markers (CF1, 2026-10-17):** for the first part of the Stale state, from 90 s to 5 minutes without a packet, the marker is not left at its last fix. It is moved along its own route line from that fix at its recent speed (dead reckoning: the median of its speeds over the 90 s before its last packet, capped at 40 km/h), at most 2 km and never past the line's end. A vehicle that was stopped is not moved. The marker is drawn fainter than a Stale one and labelled *Estimated*; it shows no ETA, and arrival and distance alerts keep to the last real fix. From 5 to 10 minutes the marker is greyed at its last fix as above. Demo vehicles follow the same rule.
- **Coverage nudge (CF1):** when the picked route has no Live vehicle, a banner says *No live data for R4. Riding this route? Share your seats to help others!* with a button that opens Relay. Not shown in Night Mode, or to accounts that cannot see live vehicles.
- **Alternative route (CF1):** under the nudge, a chip suggests one other route that shares a stop with the picked route, passes within the walking limit of the commuter, and has a Live vehicle within 2 km of them (without a position: within 2 km of a stop of the picked route); the nearest such vehicle wins. Tapping it shows that route.
- **Map controls (CA1.1, 2026-10-22):** a column of round buttons at the right, top to bottom: zoom in (+) and zoom out (-), one level a tap (besides pinching); Locate, which zooms in on the commuter (a simulated stop or a dropped pin directly) and, tapped again before the map is moved, zooms out as far as the map goes, still on the commuter; a GPS position outside the Butuan map shows the whole map with "You are outside the Butuan map"; Relay; Routes (the route list); and Tunie (19.5). There is no card at the bottom while no route is picked; the greeting and "Where are you heading today?" moved to My Rides (19.1).
- **All running multicabs (CA1.1):** while no route is picked (*All routes*), the Map shows the running multicabs (Live or Stale, not No data) of every route, and the Map always opens there; the route list picks one (Settings' Default route was removed, 2026-10-22). A tap on a multicab picks its route and opens its card. A picked route still shows only its own multicabs. The route list starts with *All routes* (the default, marked with a check), which goes back to every route. While one multicab's card is open, or one is tracked, the others fade so it stands out. Live data is for every signed-in account since Nov 13, 2026 (change 45; team accounts only before). The route last picked (or All routes) is kept on the phone, so the Map opens on it again after a restart. While a multicab is tracked, the Map tab's icon carries a red dot, seen from every tab, like Check-in's during a check-in (from the start since Nov 3, 2026; within 1 km its label says the multicab is near).
- **Relay details (CA1.1):** while a relay shares the rider's location, a tap on its bar on the Map opens the details: the distance left to the destination (by road along the route line when the rider and the destination are on it, else straight), a bar of how much of the ride is done since sharing started, about how many minutes are left at the current speed (hidden under 5 km/h, as the ETA), the route and stop, the multicab and the seats shared, and how long it has been shared and when it asks *Still riding?* (RL1: 3 hours; it also ends 60 s after reaching the stop, or after standing still, 8.4).
- **Energy:** opening live view costs 1 Energy per 30 minute viewing session. The pilot has a free-viewing period (section 11.1).
- **Night view:** after the night cutoff the map shows only static node updates and is free (section 10.4).

### 7.4 Freshness and ETA

- **MVP:** each marker shows its age and distance along the route, for example *Seen 40 s ago, 1.4 km from you*.
- **Phase 2:** a simple ETA is computed on the server from the vehicle's progress along the polyline and a rolling average of segment speeds by time of day. No machine learning. ETAs are hidden when fewer than 20 samples exist for a segment.
- **As built (D9, revised 2026-11-22 after the field test on a real multicab):** the phone divides the distance along the line by the mean of the moving speeds (2 km/h or more) of the last 300 s, and adds 30 s per km for unloading stops, lights and traffic (a starting value, tuned with the field test log's ETA error). A stop no longer hides or lowers the ETA: while the multicab stands, its ETA holds instead of counting down. During a short detour the Track view says *ETA paused*. No hand-mapped traffic zones are used for the ETA.

### 7.5 Station check-in (demand signal)

- **Flow:** at a recognized terminal, the user picks a route and taps Check-In.
- **Geofence:** distance to the station must be within the station's configured radius (default 60 m, adjustable per terminal), and GPS accuracy must be 25 m or better. The v1.0 value of 40 m is too tight for large terminals where GPS error is 10 to 20 m.
- **Check in at a stop or near the route (CA3, Emjay 2026-10-30; replaces CA2's fill stops):** multicabs pick people up anywhere on their route, so the Check-in card offers two choices. *At a stop:* within 300 m of the stop. *Near the route:* anywhere within 40 m of the line of a route they ping, counted as **near** the nearest stop of those routes. Only the original PUV stops exist; the fill stops of CA2 are gone. The phone decides; the server receives the stop code and the near flag, never coordinates (section 15). The point where the commuter stood stays on the phone, and the boarding prompt looks for a multicab there. **The check-in ends by itself** when the commuter leaves: a stop check-in once the phone is more than 300 m from the stop, a near check-in once it is more than 70 m from where it was made, each after 2 GPS readings in a row outside (one jumpy reading does not end it). This runs only while the app is open; with the app closed, the check-in runs out at its expiry. Drivers see those near a stop on a line under it (section 12.3, v4). Accepted risk: someone living beside a route can check in from home; Energy, one active check-in and the trust signals keep that to 1 at one stop for at most 15 minutes.
- **One check-in, no choice (Emjay, Nov 2, 2026; replaces CA3's two chips):** the phone works out where the commuter stands. Within 40 m of a stop of a route whose line passes within 40 m, the check-in counts at that stop for the routes that stop there. Elsewhere within 40 m of a route's line, it counts near the nearest stop of the routes pinged (as CA3's near check-in). Farther from every line, it is refused. The card says "Your location" and names the spot from the stops and the offline map's places, as My Rides does ("Baan Viaduct", "Near Flying V"); the name stays on the phone. A station tapped on the map shows its distance, walk time, waiting count and routes, and has a Check in button only when the commuter is at it. The ending rules of CA3 are unchanged.
- **Anti-fraud:** one active check-in per user; check-in is refused if activity recognition reports `IN_VEHICLE`.
- **Lifecycle:** each check-in has an `expires_at` of 15 minutes. A local reminder at 5 minutes asks *Have you boarded yet?*. **Boarding prompt (CA1.1, 2026-10-22):** the app asks *Did you board R4 · DEMO 01?* on any tab as soon as a Live multicab of a pinged route stands at the stop (0.3), each multicab once, and the 5-minute reminder asks the same; *Yes, I boarded* ends the check-in as boarded, *Not yet* keeps waiting. In-app only for now. Heatmap counts only include rows where `expires_at` is in the future, so counts are accurate even if cleanup is delayed. A cron job deletes expired rows every minute.
- **Auto-cancel:** when a verified boarding on the same route is detected, the check-in is cancelled immediately and the heatmap count drops.

## 8. Passenger relay engine

The relay engine turns a commuter's ride into a verified live marker with the least possible tapping and battery use. It is "zero-tap" only when the app is armed; otherwise it needs one tap.

### 8.1 Relay session lifecycle

1. **Arm.** The app arms detection when the user checks in at a station, opens the app, or taps *I'm about to ride*. Armed mode runs a low-power BLE scan for a limited time (default 15 minutes).
2. **Detect.** The scan matches the beacon's service UUID. The app reads the vehicle ID and rotating code from the beacon (section 8.2).
3. **Prompt.** A heads-up notification says *Boarded Route 4, plate ABC 123? Confirm*. One tap confirms. If the app is in the foreground, it shows the same prompt in-app.
4. **Hydrate.** If other riders already relay for this vehicle, the app shows the current seat state (for example Amber) and the rider confirms or changes it with one tap.
5. **Declare destination.** The rider picks a destination node on the route. It must lie ahead of the boarding point along the route.
6. **Verify.** The verification window runs (section 10.2). Until it passes, the report is private.
7. **Relay.** The server assigns Primary or Secondary status (section 8.3).
8. **Arrive.** Within 50 m of the destination, a 60 s arrival countdown starts. When it ends, location tracking stops, energy is awarded and the baton passes. Before that, once, when the rider first comes within 300 m of the destination (after a reading farther out), a toast and a vibration say "Get ready to get off" (Emjay, Nov 2, 2026).

The v1.0 claim of a constant background scan is replaced by armed scanning. On Android, scans registered with a `PendingIntent` can wake the app from the background at low power, which is how the boarding prompt can appear even if the app was swiped away. Vendor battery managers may still block this (section 8.5).

### 8.2 BLE beacon and anti-cloning

The driver phone advertises as a BLE peripheral using a native Kotlin module. `react-native-ble-plx` only scans, so it is used on the commuter side only.

- **Filtering:** the commuter app scans with a service UUID filter, so Android can match in the system Bluetooth stack with minimal CPU.
- **Payload:** version (1 byte), vehicle short ID (2 bytes), time slot (2 bytes) and a truncated HMAC (4 bytes), carried as service data. The HMAC is `HMAC-SHA256(vehicleSecret, vehicleId || timeSlot)` and the time slot rolls every 60 s. This fits the 31-byte legacy advertising limit when placed in the scan response.
- **Validation:** the commuter app forwards the payload with the boarding report. The server holds the vehicle secret and accepts the current slot plus or minus one. When offline, the report is buffered and validated on reconnect.
- **What this protects against:** copying a static beacon with a free BLE tool. A copied beacon expires within about two minutes and must be physically near the rider.
- **What it does not protect against:** a determined attacker who extracts a vehicle's secret. Secrets can be rotated by the admin console, and verification still needs motion and route checks.
- **Clock:** driver phones receive network time from the SIM's carrier. If the clock drifts more than 90 s, the driver app shows a warning.

### 8.3 Baton: Primary and Secondary nodes

Only one phone per vehicle uses continuous GPS.

- **Selection score:** the server ranks riders by distance remaining along the route to their declared destination, measured by progress along the polyline, not straight-line distance.
- **Eligibility:** battery at 30% or higher, location permission granted, and not in battery saver mode. Ineligible riders can still be Secondary.
- **Anti-gaming:** a destination change after boarding drops the rider to the back of the queue. The daily reward caps (section 11.1) limit any gain from over-declaring.
- **Secondary nodes:** GPS stays idle. They can update seat counts and keep a light keepalive.
- **Handoff:** when the Primary arrives or drops out, the server promotes the next rider. Because a sleeping phone cannot be reliably woken, all eligible Secondary nodes keep a **low-rate fused location listener** (about one fix per 60 s, balanced power accuracy). On promotion, the app raises its rate. Handoff is best-effort and can take up to 60 s.
- **Gap handling:** the marker shows as *Stale* during a gap rather than disappearing.

**Built (BT1, Nov 2, 2026).** Team riders relaying the same multicab on the live map heartbeat every 30 s (`relay_heartbeat`, migration `20261102000001`) with the distance left along the line, their eligibility (battery 30% or more, no battery saver, location on) and whether they changed drop-off since joining; the drop-off itself stays on the phone. The server keeps a live Primary; one silent for 90 s (`app_config.relay_liveness_s`) is replaced on the next heartbeat by the best live rider: eligible first, then unchanged drop-off, then the most distance left, then who joined first (also `src/shared/relay/baton.ts`). The ingest function moves the marker only from the Primary (`relay_primary`); a Secondary's positions are kept as history. A Secondary's phone sends no positions and its relay bar says "Another rider is sharing this multicab; you're backup."; the Primary's says "You're sharing for this multicab." No pg_cron job: promotion waits for any rider's heartbeat, so a handoff takes up to 90 s plus 30 s. A Secondary keeps the normal GPS rate (the low-rate listener waits for S10's battery figures).

### 8.4 Polling, heartbeat and data budget

The v1.0 "150 m AND 10 s" rule is replaced because it produced updates about every 18 s at 30 km/h and sent nothing for a stopped vehicle.

| Rule | Value | Reason |
| --- | --- | --- |
| Send a position when | 100 m moved **or** 30 s elapsed, whichever is first | Smooth motion in traffic; stopped vehicles still report |
| Stationary flag | Set when speed is under 2 km/h; sent once, then repeated every 30 s | Lets the server compute the 45 s stopped bubble |
| Server liveness timeout | 90 s with no packet from the Primary | Three missed packets; avoids false "phone died" in traffic |
| Packet size | Under 150 bytes (vehicle ID, lat, lon, speed, heading, seats, timestamp) | Keeps data under 150 KB per hour |
| Offline buffer | Ring buffer of 60 points in SQLite, oldest dropped first | Covers about 15 to 30 minutes of coverage loss; flushed in order on reconnect |
| Idle stop | Under 30 m radius movement for 20 minutes outside a terminal geofence, or 30 minutes inside one; held inside a high-traffic zone (0.3) | Avoids GPS-jitter false positives and does not kill sessions during terminal loading or at long traffic lights |
| Hard cap | 3 hours per session, with a prompt to continue | Prevents forgotten sessions |
| Short detour (Phase 2, 2026-11-22) | Off the route line beyond 60 m (a terminal counts as on the route) is allowed up to 300 m away and for 10 minutes; past either the relay ends with a message | A gas station or a blocked street does not end a ride; leaving the route for good does. A stop on the route never ends a relay before the idle limit; ending on Bluetooth beacon loss needs a scan for the whole ride, which is not built (SCOPE_AND_LIMITS) |

GPS fixes with accuracy worse than 30 m are discarded before the rules apply. The 150 m / 10 s and 10-minute rules from v1.0 are retired.

**Prototype relay broadcast (T1, 2026-10-21).** Until the Primary Broadcaster and the foreground service (8.5) are built, a team account's relay sent with GPS is the broadcaster:

- **Foreground only.** Positions are made only while the app is open; nothing is sent from the background.
- **Manual vehicle picker.** The rider picks the multicab in the Relay panel (unverified, D5). Without a picked multicab the location moves no marker.
- **Store and forward.** Every position that passes the send rule above goes into the offline buffer first and is sent from there. The whole buffer, oldest first, goes as one request: `{"v":"R4-TEST-01","p":[[ts,lat,lon,kmh,heading,seats],...]}`, about 60 bytes for one position and about 40 bytes for each further one (coordinates to 5 decimals). A request that gets no answer, or a passing error (401, 408, 429, 5xx), keeps the buffer and is tried again later. Any other refusal drops the batch.
- **On the server.** Every position up to 30 minutes old goes into the server's position history once (a batch sent again is not stored twice). The newest position moves the marker only if it is within the 120 s timestamp limit and newer than the marker. The single-packet form stays for the simulator.
- **Team accounts only.** Writers stay on the team allowlist (0.7). Seats are sent as the middle of the band the rider picked.

### 8.5 Android background reliability

Background reliability is the largest real-world risk, because low-end phones from several vendors end background work aggressively.

- **Foreground service** with a visible notification during relay, declared with the `location` foreground service type (required on Android 14 and newer).
- **Doze and battery optimization:** onboarding explains how to exempt the app, with vendor-specific steps for the most common brands in the pilot. Direct battery-optimization exemption requests are used only if Play policy allows.
- **Health check:** the app records when its service was last killed and shows the user a one-time fix guide.
- **Permissions fallback:** the app degrades step by step (section 4.2) instead of failing.
- **Testing:** a device matrix covering at least six vendor skins is part of the validation plan (section 17).

## 9. Driver app and SMS gateway specifications

The driver app runs on a low-end Android phone with no data plan. It advertises the BLE beacon, receives signed demand updates by SMS and draws a static offline heatmap.

### 9.1 Driver value and privacy

- **What drivers get:** a glanceable list of where commuters are waiting, by terminal, so they can time departures and avoid empty trips.
- **What drivers are not subjected to:** no individual driver tracking, scoring or reports. The public map shows vehicles by route and plate only.
- **Cooperative agreement:** pilot participation is voluntary and covered by an agreement signed with the cooperative before provisioning.

### 9.2 BLE advertiser

- Uses Android's `BluetoothLeAdvertiser` through a Kotlin native module, started by a foreground service so it survives screen-off.
- Advertises the service UUID and the rotating signed payload from section 8.2, at a balanced interval (for example 250 to 500 ms) that trades RSSI sampling against battery.
- Restarts automatically after a reboot or if Bluetooth is toggled.
- Battery use is a hypothesis to be measured. The device is on vehicle charge, so the main concern is heat and charger reliability.

### 9.3 SMS receiver (demand heatmap)

On Android, any app with SMS permission can read an incoming text, but only the default messaging app can stop other apps from showing it. The v1.0 claim that the driver "never sees a notification" is therefore replaced with two paths.

| Path | How it works | Trade-offs |
| --- | --- | --- |
| Primary: data SMS | The gateway app sends a binary message to a private port with `sendDataMessage`. The driver app receives it through the `DATA_SMS_RECEIVED` broadcast. These messages do not appear in the inbox. | Needs carrier support for port-addressed SMS; must be tested on the pilot network (tested 2026-10-18: Globe gateway to a TNT phone, all delivered) |
| Fallback: text SMS | Plain text signed message read through `SMS_RECEIVED`. | The default messaging app may still show a notification; the driver device should have notifications disabled for that app |

- **Distribution:** SMS permissions are heavily restricted on Google Play, so the driver app is distributed as a signed APK by the cooperative and the research team, not through the Play Store.
- **Sender whitelist:** the app accepts messages only from the gateway number.
- **Signature and sequence:** every message carries a sequence number and a truncated HMAC. Messages with a bad signature, an old sequence number or a stale timestamp are dropped. This stops anyone from sending a fake heatmap.
- **Stale data rule:** if no valid message arrives for 15 minutes, the heatmap greys out and shows the age of the last update.

### 9.4 Offline UI

- Static map of the assigned route with terminal icons.
- Glowing node over each terminal, sized by waiting count (0, 1 to 4, 5 to 9, 10 or more).
- Large text and 48 dp or larger touch targets, readable in sunlight and in a moving vehicle.
- Status strip showing the beacon (Bluetooth on) and the battery, with "Charging" only while charging (owner decision, 2026-10-18). The time of the last SMS shows above the list and in the stale notice; clock drift shows as a warning only when the clock is off (section 8.2).

### 9.5 Driver registration and approval

Drivers set up the driver app themselves, and the app works only after an admin (the research team) approves them (owner decision, 2026-10-27). This replaces in-person provisioning, where an admin typed each driver's details into a script and the driver scanned the setup QR it printed. Registration is the only way to set up a driver phone: the driver setup QR, its scripts and the app's QR screen were removed (owner decision, 2026-10-28). The gateway phone is still set up by its own QR.

**Registration (in the driver app, online once).**

1. Install the signed APK (15.2).
2. **Mobile number:** the number of the SIM in this phone, typed by the driver; the app goes straight on to the next step. No SMS checks it (owner decision, 2026-10-28, which replaces the verification SMS of 2026-10-27): a wrong number is found when the "approved" text does not arrive, and the admin can see the number in the console. Anyone can start a registration and each start opens two photo uploads, so starts are limited (0.3).
3. **Plate and route:** the driver types the plate (the app checks its format) and picks the route from the app's route list. No vehicle list is prepared in advance.
4. **Name and LTFRB document (owner decision, 2026-11-19):** multicabs are PUVs under the LTFRB, so the driver proves it with an LTFRB document, not a city ID. The driver types the full name as written on the document and picks the document: "Driver's Academy ID (old LTFRB ID)" or "Driver's Academy certificate (LTFRB)".
5. **Photos:** a selfie holding the chosen document, with the face and the name readable (the address may be covered with a finger), and the multicab with its plate visible, with the route signboard in view if possible. Both are taken with the in-app camera only, never from the gallery; the selfie starts on the front camera, and the app records when it was taken. A consent notice before the photos says why they are needed, who sees them and when they and the name are deleted (15.1).
6. **Permissions:** Nearby devices (Bluetooth), notifications and SMS are granted now. This includes the restricted-setting steps on phones that block SMS for apps not installed from Play. Nothing is left to grant after approval.
7. **Submit.** The server makes a random install token, keeps only its hash with the registration, and returns the token once, to the submitting phone, which keeps it in the app's private storage (the app has no secure random source of its own). The token works once, and only after approval, so the Keystore is not needed for it (owner decision, 2026-10-27). It then shows "Waiting for approval", or the reason if the registration was rejected.

**Review (admin console).**

- The console has one admin account for now; more can be added later if needed (owner decision, 2026-10-27).
- **Admin action log (owner, 2026-11-22):** every approval, rejection, retired phone and driver PIN change is recorded with who and when, by database triggers, in a log no one can edit or delete; the console's Settings page lists the newest 50. It holds plates, routes and driver IDs only, never a name, number, photo or PIN.
- **Two-step sign-in (owner, 2026-11-22):** after the password the admin enters a 6-digit code from an authenticator app (TOTP, Supabase Auth MFA); the first sign-in sets it up with a QR code. The database's `is_admin()` accepts only a session that passed it (`aal2`), so every console function and the photo bucket refuse a password-only session. A lost authenticator is removed by the owner in the Supabase dashboard, then set up again.
- Pending registrations show the number, plate, route, typed name, document type, when the selfie was taken, and both photos. Verification is a human decision: no OCR, face recognition or document classification is used.
- The admin marks five checks Pass, Fail or N/A: **Document type** (looks like the LTFRB sample of the chosen type), **Name match** (the name on the document matches the typed name), **On LTFRB list** (checked by the admin outside the app; the list is never imported or stored, as promised to the LTFRB in writing), **Face match** (matches the photo on the old ID; N/A for the certificate, which has none) and **Plate match** (the plate in the photo matches the typed plate, and it is a multicab).
- **Approve** needs Document type, Name match, On LTFRB list and Plate match to pass, and Face match to pass (old ID) or be N/A (certificate). **Reject** needs at least one failed check and a reason, chosen from the failed checks, that the driver sees. The database applies the same rule (`console_decide`), so the console cannot skip it.
- Both photos are deleted right after the decision, approved or rejected. The registration keeps a text record: the driver ID (DRV-0000, assigned by the system), the outcome, each check's result, the document type, who decided and when. It holds no image field and nothing from the LTFRB list.
- Approving creates the vehicle (plate and route) if it does not exist yet, so the vehicle list builds itself.
- If the plate already has an active driver phone, the console warns. Approving then retires the old phone and rotates the vehicle's beacon secret, as a replacement does. **Changed 2026-11-22 (abang, owner):** one multicab may have 2 or 3 drivers, each with their own driver ID and phone. Approving a second driver adds them to the same vehicle; both phones share its beacon secret, so the multicab is one marker and one beacon whoever drives. A phone number can be active only once. Setting up again retires only that number's old phone. Retiring one driver leaves the others working; the beacon secret changes only when the last active driver of the multicab is retired. The SMS worker sends a route's waiting counts to every active phone on it, so each driver of the multicab gets them. There is no "take over this unit" step: after setup the driver app has no internet link, so the server cannot know whose beacon is on.
- The admin sets one PIN for the Admin screen of all pilot driver phones, once, in the console's settings. Drivers are not told it.

**Setup after approval.**

- On approval the gateway texts the driver once: "You're approved. Open Tunton Driver while connected to the internet."
- The driver opens the app while online. The app shows its install token, and the server makes the device's setup at that moment: the vehicle's beacon secret, the device's SMS signing key, the gateway numbers, the plate and route, and the admin PIN hash. It hands the setup over once, so no secret waits in storage. A second request, or one with another token, gets nothing. The secrets go into the Android Keystore, as with the QR.
- With the permissions already granted, the app turns the beacon on and opens the home screen by itself. From then on it works offline, on Bluetooth and SMS only (6.2).
- A setup not collected within 7 days expires, and the driver registers again. A lost install token (app data cleared, phone reset) also means registering again.

**Internet use.** The driver phone needs internet twice, to register and to collect the setup, and never after that. Cooperative Wi-Fi, a hotspot from another phone or a small one-time load is enough.

**After setup.** The console lists active driver phones with their vehicle. Retire and Replace work as the scripts do today, and lost or replaced devices have their secret rotated. Retiring from the console also texts the phone a notice signed with its own key (owner decision, 2026-10-28): the driver app then stops the beacon and says the phone was removed, with "Register again". Since 2026-10-29 (owner decision) the notice goes as a hidden data SMS, so it does not show in the Messages app, and the driver app shows "This phone was removed from Tunton" as a pop-up once (when it arrives, or when the app is next opened) as well as the red card. With the app closed, nothing shows until it is opened; a notification for that case is planned with the next release build.

### 9.6 SMS gateway

- **Gateway app:** a small custom Kotlin app on a dedicated phone on mains power, with a UPS or power bank for outages. It pulls queued messages from the Node.js worker over HTTPS and sends them by SMS.
- **Dispatch policy:** send only when a terminal's count changes by 2 or more, when a terminal that had nobody waiting gets someone, or every 5 minutes while any count is above zero. This limits volume while a lone commuter at an empty terminal still reaches the driver within a minute (owner decision, 2026-10-15).
- **Minimum gap and daily cap (CA2c, 2026-10-29):** a change, a newly filled stop or a clear waits until 120 s after the route's last message; changes meanwhile go in the next one. Each gateway SIM sends at most a daily cap (100 until the real SIM or promo limit is confirmed): past 80 % a route is texted only on the 5-minute interval, and at the cap nothing more that day, with an ops alert.
- **Operating hours:** all day (owner decision, 2026-10-18, so the app can be tested at any hour; the plan's Q6 was 05:00 to 21:00). Whether the pilot keeps 24/7 is decided before the pilot.
- **Volume planning:** at one message per 5 minutes over 14 operating hours, a vehicle receives about 170 messages a day (more if the pilot runs all day while people wait at night). A 10-vehicle pilot is then about 1,700 messages a day, which the SMS plan must be confirmed to allow.
- **Telco terms:** consumer "unlimited SMS" promos usually have fair-use rules. The project must either confirm written allowance, use several SIMs, or move to a licensed SMS provider before the pilot. This is a key risk (section 16).
- **Health monitoring:** the worker tracks send success, delivery latency and battery of the gateway phone and alerts the admin.

## 10. Verification, anti-spoofing and privacy protocols

No single check is trusted. A report becomes public only when beacon, motion and route-geometry checks all pass. Each threshold below is a starting value to be tuned from field data (section 17).

### 10.1 Terminal beacon collision and the Smart Queue

**Problem:** several multicabs of the same route park side by side at terminals such as SM City, so a commuter can hear more than one beacon.

1. **Smoothing:** raw RSSI is smoothed with an exponential moving average (section 12.4). A beacon counts as present when its smoothed RSSI is stronger than the threshold for at least 3 consecutive seconds.
2. **Threshold:** the starting value is -65 dBm. This is a hypothesis; the metal body, open windows and phone position (pocket, bag, hand) all change RSSI, so the final value comes from the field calibration in section 17.
3. **Margin rule:** when two beacons pass, the stronger one wins only if it leads by at least 8 dB (starting value). Otherwise the case goes to the Smart Queue.
4. **Smart Queue:** if two beacons remain ambiguous and the vehicle is stationary, the app does not ask the rider to choose. It queues the report as *Stopped: loading* and holds the reward in escrow.
5. **Kinematic divergence:** when the vehicle departs, the wrong beacon fades from range within roughly 15 m. The app locks the session to the beacon that stays in range while the rider moves, then releases the reward.
6. **Fallback:** if the ambiguity is not resolved within 30 minutes, the session is dropped and no reward is given (RL2c, D12).

### 10.2 Verification window

Before a report is published, the first part of the ride must pass all four tests. The window is about 30 s of travel, extended up to 90 s in slow traffic.

| Test | Pass condition | Notes |
| --- | --- | --- |
| BLE presence | Beacon above threshold for 3 s or more and signature valid | Server validates the rotating code |
| Motion | Activity recognition reports `IN_VEHICLE` for at least 60% of samples, **or** GPS speed holds at 25 km/h or more for 20 s | A grace window replaces v1.0's immediate abort, because stop-and-go traffic often looks like `STILL` or `WALKING` |
| Route geometry | Fix is within 30 m of the primary or an active alternative polyline | Uses GPS fixes of 30 m accuracy or better |
| Displacement | At least 50 m travelled along the route | Measured by progress along the polyline |

**Built (V1a, Nov 2, 2026).** The window is one pure function (`supabase/functions/_shared/verifyWindow.ts`), used by the phone and by the ingest function; its values are server values in `serverConfig.ts`. Motion uses the speed fallback only (25 km/h held for 20 s); activity recognition is V1b (D6). A fix off the route (beyond 30 m) fails at once; otherwise the window is pending until 30 s, extended to 90 s while the multicab is slow, then fails with the tests that did not pass.
- **Phone:** a running relay shows "Checking your ride…" on the relay bar, then "Verified ride" or "Not verified" with the reason in a toast. The beacon passed already (the relay is released only on one, RL2c). A verified relay's Crowdsource post is marked verified (`verify_report`, migration `20261102000000`) and shows a "Verified ride" mark; an unverified relay goes on, unmarked. A demo relay is verified after 20 s.
- **Server:** the ingest function judges each position by the window over the vehicle's last 90 s of history on its route line (`routeLines.generated.ts`). A verified marker stays verified while its positions keep coming. `ENABLE_VERIFICATION` is now `true`; ingest stays limited to the team allowlist.
- **Not changed:** a relay is still public when released (PRD 8.1 step 6's "private until verified" is left for after the first test round), and Energy is earned at release as RL2b decided.
- **V1b (Nov 2, 2026, D6):** on the phone the motion test also passes when Android's activity recognition (Google Play services, `modules/tunton-motion`, the `ACTIVITY_RECOGNITION` permission for the commuter app only) reports "in a vehicle" for at least 60% of its reports since the relay started, with at least 3 reports; so a stop-and-go ride that never holds 25 km/h can pass. The permission is asked once per app session at the first relay; refused, speed alone decides. The server keeps the speed fallback (it has no activity reports).

### 10.3 Device integrity, mock locations and bans

- **Mock location:** the app checks the mock flag on each fix (`isMock()` on newer Android, `isFromMockProvider()` on older). A flagged fix is discarded and counted as a risk signal.
- **Play Integrity:** at registration and before a user's first relay of each day, the app requests a Play Integrity verdict. A failed verdict blocks relay and rewards but not offline features.
- **Device fingerprint:** the Android ID is combined with a server-side secret using HMAC-SHA256 and the result is stored. A plain hash of a stable identifier is still personal data, so the keyed form is used and access is limited.
- **Built 2026-11-22 (owner; migration `20261122000001_device_ban.sql`):** after each sign-in the app sends the Android ID (`expo-application`); the server stores only its HMAC-SHA256 with a key in Vault, in `account_devices`, never the ID. A suspension spreads to every account used on the same phone (at sign-in, and by a trigger when an account is suspended later; lifting it lifts the copies). The location privacy notice says so (owner, 2026-11-30: moved there from the sign-in screen). Play Integrity is still out of scope.
- **What a ban is:** a suspension is bound to the account and the device fingerprint. It raises the cost of abuse but is **not** impossible to evade: a factory reset changes the Android ID, and rooted or emulated devices can fake it. Integrity checks and the strike rules reduce, but do not remove, this risk.
- **Risk score:** repeated mock-location hits, failed integrity or impossible movement (speed jumps, teleporting) raise a risk score that routes the account to moderator review.

### 10.4 Night Mode (anti-stalking)

The v1.0 rule turned off GPS collection from 6:00 PM, which removed the product during the evening commute and also made night reports impossible to verify. v2.0 changes **what is published**, not **what is collected**.

- **Window:** set on the server in Asia/Manila time, default **9:00 PM to 4:59 AM**. The window is configurable. A 9:00 PM start keeps the whole evening commute fully live. Clients cannot change it by altering their clock.
- **Collection continues.** Verified relays still run, so the system stays accurate and energy can still be earned at night.
- **Publishing changes.** During Night Mode the public map shows no markers, moving or standing, and no live coordinates. It shows **static node updates** only, for example *Route 4 passed CSU 3 minutes ago*, snapped to a terminal or stop and delayed by at least 2 minutes.
- **Cost:** the static node view is free (0 Energy).
- **Retention:** raw coordinates from night sessions are deleted after 24 hours; only node passage events and counts are kept.
- **All hours:** markers represent vehicles, never riders, and show no rider identity, avatar or account information.

### 10.5 Dynamic detour detection

Bridge closures force detours. A rigid route-snap rule would reject honest riders, so detours are first-class.

- The route database stores the primary polyline and known alternative polylines (for example the Macapagal Bridge bypass).
- If a fix is more than 30 m from the primary line, Turf.js checks the alternatives. If it snaps to an alternative and activity recognition still reports a vehicle, the session enters **Active Detour Mode**. The polyline renders dashed yellow and the session stays valid.
- **Admin advisories:** an admin can mark a detour active for a route from the console. The server then accepts the alternative polyline immediately for all riders, and the data is synced to devices as a route data update.
- **Unknown detours:** if many verified sessions on a route fall outside every stored polyline, the console flags the route so an admin can add or correct an alternative.
- **Fare:** detours do not change the fare, which always uses the authorized route length.

**Built (DT1, Nov 2, 2026; migration `20261102000003`).** Known detour lines ship with the app (`src/data/seed/detours.ts`, empty until the traced lines come in, D8) and with the ingest function (`routeLines.generated.ts`, `scripts/server-route-lines.ts`). An admin makes one active with `admin_set_detour(route, alternative, active)`; the app reads `active_detours()` when the Map opens and every 5 minutes. While active, the verification window (V1a) accepts a ride that stays on the detour instead of the route line, on the phone and in the ingest function; the relay bar says "On a detour: the route is diverted for now", and the Map draws the detour dashed yellow. Activity recognition is not required (V1b adds it). Unknown detours: the third relay on a route to fail the route test in a Manila day raises one `unknown_detour` row in `ops_alerts`. Fares never read detours.

## 11. Tokenomics, trust and moderation

Incentives reward verified contribution and are limited by daily caps so they cannot be farmed. Early users are not charged for a map that is still sparse.

### 11.1 Tracking Energy economy

- **Wallet:** hard cap of 5 Energy per user.
- **Spending:** opening live view costs 1 Energy per 30 minute viewing session. Offline routing, offline maps, the fare calculator and the Night Mode static view are always free.
- **Pioneer period:** on pilot routes, live view is free until route coverage reaches the target in section 3.3 for two consecutive weeks. This avoids charging users for a map with few markers.

| Source | Energy | Cap | Condition |
| --- | --- | --- | --- |
| Passive refill | +1 | 2 per 24 h, one every 12 h | None |
| Verified relay with GPS | +1.0 | 1 per day | Passes verification window and arrival stop |
| Verified relay, seat updates only | +0.5 | 1 per day | Passes BLE and motion checks |
| Station check-in | +0.3 | 1 per day | Geofence and accuracy pass; not cancelled by fraud checks |

**Prototype economy (CA1.1, Emjay, 2026-10-22; overrides the table for the app):** every account starts with 5 Energy (the full wallet). A station check-in **costs** 0.3 Energy for each route pinged (pinging drivers may cost SMS money later), so the commuter picks only the routes they would take; the check-in card shows the cost and no more routes can be ticked than the balance pays for. Energy comes back only by waiting (the passive refill, its 12-hour clock started by the welcome Energy) or by a relay (RL2b, `20261101000000_relay_energy.sql`: +1.0 on the live map, +0.5 in Crowdsource, every relay with no daily limit; a multicab the rider relayed within 3 hours is refused with "You already relayed this multicab.", even with others between). Tracking one multicab still costs 1 Energy per 30 minutes. A subscription may come later. The server enforces it (`20261022000000_checkin_points.sql`).

A commuter who relays on the morning ride earns enough to open live view on the evening ride, so the loop is self-funding. Rewards are held in escrow while a session is in the Smart Queue and released on lock. All caps reset at midnight Asia/Manila time.

### 11.2 Trust and Merit

The v1.0 mix of a 0 to 100 score and 1,000 point conversion is replaced by two clearly separate values.

| Value | Meaning | Range | Visible to user |
| --- | --- | --- | --- |
| Trust Points (TP) | Lifetime total earned from verified activity | 0 and up | Yes |
| Trust Level | Share of the user's last 30 days of reports that were verified and not upheld as flagged, shown only after 10 reports | 0 to 100 | Yes |
| Merit Point | Earned automatically at every 1,000 TP; maximum 3 held | 0 to 3 | Shown only after use |

- **TP earning:** verified relay with GPS +10, verified relay without GPS +5, check-in +2. Daily TP is capped at 25.
- **Merit shield:** when a strike would be applied to an otherwise trusted user, one Merit Point absorbs it. The user is told afterwards that a shield was used. This keeps the shield from being invisible, and lets the user see why a strike did not apply.

### 11.3 Flagging, strikes and appeals

The v1.0 rule of 10 unique flaggers cannot be reached with a small user base and is easy to brigade. It is replaced by a weighted and moderated process.

1. **Who can flag:** only users who viewed the marker in the last 10 minutes and have a Trust Level of 30 or more, or a new account that has been active for 7 days. Flags per user are rate-limited.
2. **Tags:** `FALSE_LOCATION`, `SPAMMING`, `NOT_A_PUV`, plus optional text.
3. **Contested report:** a report is marked contested when at least 3 unique, eligible users flag it within 24 hours. The system also records automatic evidence, such as route-geometry failures or mock-location flags.
4. **Strike decision:** a strike is issued when a moderator confirms the report, or when automatic evidence and at least 3 flags agree. Strikes target the **account that produced the report**. If the Primary role changed hands mid-ride, the strike goes to the user who was Primary at the flagged time.
5. **Suspension:** two strikes within 30 days lead to a 7-day suspension, tied to the account and device fingerprint. Strikes expire after 60 days.
6. **Brigading defense:** flags from accounts that mostly flag the same target, or from accounts created within the last 48 hours, carry no weight.
7. **Appeals:** every strike and suspension shows the reason and offers an in-app appeal. A moderator reviews it within 72 hours, and an upheld appeal removes the strike and restores any shield used.
8. **Transparency:** users can see their own strike history and the reason in plain language.

**Built (MOD1a and MOD1b, Nov 2, 2026; migration `20261102000002`).** `flag_report(post, tag, note)` replaces `flag_post`: one of the three tags; the flagger needs an account 7 days old or the Trusted badge, and at most 10 flags a day; a flag counts toward hiding only from an account 48 hours old that does not mostly flag one author (3 of their last 5 flags). Weighted flags within 24 hours hide the post at the feed's hide count (3). A hidden post whose author has a risk event (RK1) in the last day gets an automatic strike; a moderator confirms others with `admin_confirm_report` (the admin account or the dashboard). Two counting strikes within 30 days suspend for 7 days (`may_participate()` refuses; account only, D7). Strikes expire after 60 days. A Merit point, one per 100 trust points (B6) up to 3, absorbs a strike and the rider is told once. `appeal_strike` takes one appeal per strike within 30 days; `admin_decide_appeal` lifts an upheld strike, gives back its Merit point and lifts the suspension it caused. Profile shows Trust and safety: the Trust Level after 10 reports (the share of the last 30 days' reports neither hidden nor struck), Merit shields, a suspension's end, and each strike in plain words with Appeal. A suspended rider who relays, checks in or flags is told why. Adapted for the prototype: the "viewed the marker" rule does not apply to Crowdsource posts, and Merit comes from the existing trust points; strikes go to the post's author (a Crowdsource relay has one rider).

## 12. Data models, protocols and formulas

### 12.1 Local SQLite schema (offline data)

The local database is read-only except for the telemetry buffer. Route data carries a version so devices can sync updates.

```sql
CREATE TABLE franchise_routes (
  route_id        TEXT PRIMARY KEY,          -- one row per directed line, 'R4-OUT'
  route_code      TEXT NOT NULL,             -- public route code, 'R4'
  direction       TEXT NOT NULL CHECK (direction IN ('outbound','return')),
  route_name      TEXT NOT NULL,
  route_color     TEXT NOT NULL,             -- '#00F5D4'
  direction_mode  TEXT NOT NULL CHECK (direction_mode IN ('one_way','two_way','loop')),
  base_fare       REAL NOT NULL DEFAULT 14.00,
  base_km         REAL NOT NULL DEFAULT 4.0,
  per_km_rate     REAL NOT NULL DEFAULT 2.00,
  primary_geojson TEXT NOT NULL,             -- GeoJSON Feature (LineString)
  data_version    INTEGER NOT NULL
);

CREATE TABLE route_alternatives (
  alt_id    TEXT PRIMARY KEY,
  route_id  TEXT NOT NULL REFERENCES franchise_routes(route_id),
  label     TEXT NOT NULL,                   -- 'Macapagal Bridge bypass'
  geojson   TEXT NOT NULL,
  active    INTEGER NOT NULL DEFAULT 0       -- set by admin advisory
);

CREATE TABLE stations (
  station_id  TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,          -- 'SM', 'CSU'
  name        TEXT NOT NULL,
  lat         REAL NOT NULL,
  lon         REAL NOT NULL,
  geofence_m  INTEGER NOT NULL DEFAULT 60
);

CREATE TABLE route_stations (
  route_id     TEXT NOT NULL REFERENCES franchise_routes(route_id),
  station_id   TEXT NOT NULL REFERENCES stations(station_id),
  seq          INTEGER NOT NULL,
  chainage_km  REAL NOT NULL,                -- distance along the route
  PRIMARY KEY (route_id, station_id)
);

CREATE TABLE telemetry_buffer (              -- ring buffer, 60 rows max
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  payload     TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
```

### 12.2 Cloud data model (Supabase Postgres)

Row Level Security is on for every table. Users can read only what their role allows, and writes go through Edge Functions that enforce the rules in this document.

| Table | Main fields | Notes |
| --- | --- | --- |
| `profiles` | user\_id, avatar\_id, trust\_points, merit\_points, energy, created\_at | No classification stored |
| `devices` | user\_id, device\_hash, integrity\_status, last\_seen | Keyed HMAC hash; ban state |
| `vehicles` | vehicle\_id, plate, route\_id, secret\_ref, active | Secrets in a vault, not in plain columns; created when a driver registration is approved |
| `driver_registrations` | registration\_id, phone, plate, route\_id, status (pending, approved, rejected, collected, expired), reason, id\_photo\_ref, vehicle\_photo\_ref, install\_token\_hash, decided\_by, decided\_at | Section 9.5. Photos in a private storage bucket that only admins can read, deleted at the decision; the row keeps who decided and when |
| `admin_accounts` | user\_id, added\_at | The admin console's accounts (one for now); checked by every admin function |
| `relay_sessions` | session\_id, user\_id, vehicle\_id, role, dest\_node, verified, started\_at, ended\_at | Raw location links kept 30 days |
| `telemetry_latest` | vehicle\_id, geom, speed, heading, seats, updated\_at | One row per vehicle, used by live view |
| `telemetry_raw` | session\_id, geom, speed, ts | Day mode kept 7 days; night sessions deleted after 24 h |
| `node_events` | route\_id, station\_id, passed\_at | Source of Night Mode static updates |
| `checkins` | user\_id, station\_id, route\_id, created\_at, expires\_at | Counts filter on expires\_at |
| `energy_ledger` | user\_id, delta, reason, created\_at | Append-only, audit trail |
| `flags`, `strikes`, `appeals` | reporter, target, tag, status, decision | Moderation workflow |
| `sms_outbox` | route\_id, seq, payload, status, attempts | Worker queue |
| `route_versions` | version, changed\_routes, published\_at | Drives OTA route sync |

### 12.3 SMS payload protocol v2 (heatmap)

**v3 (CA2-1, 2026-10-29):** the worker sends v3, which lists only the stops with someone waiting: `HM3|R4|0042|1930|F|SM:12,CSU:5|9F2C41AB`. `F` means every stop not listed is 0; a long update continues in `P` messages, which only add. An empty list is `-`. The data-SMS form has format byte `0x03` and one flag byte.

**v4 (CA3, 2026-10-30):** as v3, and a stop may carry the commuters checked in near it, apart from those at it: `HM4|R4|0042|1930|F|SMB:3+1,CSU:0+2|9F2C41AB` (3 at SM Butuan and 1 near it; nobody at CSU, 2 near it). The driver list shows them on a line under the stop, "– Near 1" (at night, bands only: "– Someone near"). The data-SMS form has format byte `0x04` and two more bytes per stop. The worker sends v4 only while someone is near a stop, v3 otherwise, so a driver app that reads only v3 still gets every other update. The driver app reads v2, v3 and v4. The rest of this section describes v2.

The message is ASCII and well under the 160-character single-SMS limit. Each message carries a sequence number, a local time, the demand counts and a truncated HMAC signature.

```text
HM2|<route>|<seq>|<HHMM>|<code>:<count>,<code>:<count>,...|<mac>
HM2|R4|0042|1930|SM:12,CSU:5,RBN:0|9F2C41AB
```

- `mac` is the first 4 bytes (8 hex characters) of `HMAC-SHA256(driverDeviceKey, everything before the last pipe)`.
- The driver app rejects the message if the sender is not the gateway number, the signature fails, the sequence number is not newer (wrap-around aware), or the time is more than 30 minutes off.
- **Parser:** the original regex returned only the last station because JavaScript keeps only the final repetition of a repeated capture group. Validate the whole message with one regex, then split the list.

```javascript
const RE = /^HM2\|(R\d{1,2})\|(\d{4})\|(\d{4})\|([A-Z]{2,4}:\d{1,3}(?:,[A-Z]{2,4}:\d{1,3})*)\|([0-9A-F]{8})$/;

function parseHeatmap(sms) {
  const m = RE.exec(sms.trim());
  if (!m) return null;
  const [, route, seq, hhmm, list, mac] = m;
  const nodes = list.split(',').map(s => {
    const [code, count] = s.split(':');
    return { code, count: Number(count) };
  });
  return { route, seq: Number(seq), hhmm, nodes, mac };
}
```

The primary data-SMS path carries the same fields in a compact binary form, which fits more terminals per message.

### 12.4 Formulas

**Fare.** Let D be the authorized route-slice distance in km between boarding and alighting nodes, F0 the base fare, D0 the base distance, r the per-km rate and M the discount multiplier (0.8 for Student, Senior Citizen and PWD, 1.0 for Regular).

```latex
Fare = \left( F_0 + \max\bigl(0,\ \lceil D - D_0 \rceil\bigr) \times r \right) \times M
```

With the v1.0 values F0 = 15.00, D0 = 4.0 and r = 2.00, a 6.3 km ride is 15 + 3 × 2 = ₱21.00 for a regular fare and ₱16.80 with the discount before rounding. With the app's values since 2026-10-22 (F0 = 14.00, still to be confirmed against the official order for Butuan multicabs) it is 14 + 3 × 2 = ₱20.00, and ₱16.00 with the discount.

**RSSI smoothing.** An exponential moving average with α = 0.3 reduces flicker from signal bounce.

```latex
RSSI_t = \alpha \cdot RSSI_{raw} + (1 - \alpha) \cdot RSSI_{t-1}
```

**Geofence distance.** Check-in and arrival use the Haversine distance between the GPS fix and the station or destination node, together with a GPS accuracy gate.

### 12.5 Pilot route placeholder data (Route 4, De Oro)

These values are placeholders so the prototype can be built now. Replace them with surveyed or official data before the pilot. The route description is read from the Butuan City PUJ (multicab) route map, October 2026 update, which cites City Ordinance No. 7194-2024 (Local Public Transport Route Plan).

**Route as listed on the map:** Jeepney Terminal, Rosales Ave, JAQNO, R. Calo St, T. Sanchez St, M. Calo St, Ampayon, De Oro, JAQNO, R. Calo St, R. Rosales St, North Montilla Blvd, back to Jeepney Terminal.

Unlike routes listed with "vice versa", R4's return path is not the reverse of its outbound path. The prototype therefore stores **two polylines** for R4 (outbound and return), and the routing and fare engines treat them as separate directed lines. The map is marked as not geographically to scale, so it cannot supply the polyline itself. Trace it from a GPS ride on the route or request the city's route plan data.

| Placeholder code | Location | Latitude | Longitude | Status |
| --- | --- | --- | --- | --- |
| RCA | 553 R. Calo, Butuan City (Dunkin Donut) | 8.947459 | 125.541426 | Candidate stop, unconfirmed |
| MCA | 8-318 M. Calo St, Butuan City | 8.947134 | 125.544259 | Candidate stop, unconfirmed |
| JCA | J C Aquino Ave, Butuan City | 8.947506 | 125.541979 | Candidate stop, unconfirmed |
| TSO | Tandang Sora Pob. (Bgy. 12), Butuan City | 8.946096 | 125.533083 | Candidate stop, unconfirmed |
| IMA | Imadejas Pob. (Bgy. 24), Butuan City | 8.947550 | 125.531184 | Candidate stop, unconfirmed |
| DEO | De Oro, near the Free Methodist Church | 8.9165511 | 125.6420476 | Placeholder end-point station, unconfirmed |

Still missing: coordinates for Jeepney Terminal and Ampayon, the real outbound and return polylines, the official fare, and the vehicle list. The placeholder codes follow the letters-only station code format used in the SMS protocol (section 12.3), so a sample message for the pilot reads `HM2|R4|0001|0800|RCA:3,MCA:1,JCA:0|XXXXXXXX`.

#### Placeholder polyline

Until the real route is traced, the prototype uses a **placeholder polyline**: straight segments joining the placeholder stops in travel order, ending at an approximate De Oro point (`DEO`, 8.9165511, 125.6420476, taken from a Google Maps link near the Free Methodist Church in De Oro). The stop order is an assumption.

Coordinates are in GeoJSON order, **longitude first, then latitude**. The return line is the outbound line reversed, because the real return path has not been traced yet. Straight segments cut across blocks, so the 30 m route snap rule will fail on a real ride. That is expected with this data. The unit tests and simulated rides use these lines, and the real polylines replace them by bumping `route_data_version`.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "route_id": "R4", "direction": "outbound", "placeholder": true },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [125.531184, 8.947550],
          [125.533083, 8.946096],
          [125.541426, 8.947459],
          [125.541979, 8.947506],
          [125.544259, 8.947134],
          [125.6420476, 8.9165511]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": { "route_id": "R4", "direction": "return", "placeholder": true },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [125.6420476, 8.9165511],
          [125.544259, 8.947134],
          [125.541979, 8.947506],
          [125.541426, 8.947459],
          [125.533083, 8.946096],
          [125.531184, 8.947550]
        ]
      }
    }
  ]
}
```

Stop order along the outbound line is IMA, TSO, RCA, JCA, MCA, then DEO. The seed script splits this file into the two `primary_geojson` rows for the outbound and return directions (section 12.1).

## 13. Non-functional requirements (ISO/IEC 25010)

Every requirement below is measurable. The v1.0 wording ("100% reliability", "indefinitely") is replaced with targets that a test can pass or fail.

| Quality | Requirement | Target | Test |
| --- | --- | --- | --- |
| Performance efficiency | Live map frame rate with 50 markers in view on the reference device | 55 FPS or higher on average | Profiler run |
| Performance efficiency | Offline route plus fare computation on the pilot route (repeat with all 7 routes before Phase 2) | 250 ms or less at p95 on a 3 GB device | On-device benchmark |
| Performance efficiency | Cold start to usable offline map | 4 s or less | Timed launch |
| Reliability | Offline features in airplane mode | No crashes and no unhandled promise rejections over a 30 minute scripted session | Automated and manual run |
| Reliability | Telemetry delivery after a 10 minute signal loss | 95% of buffered points delivered in order after reconnect | Tunnel simulation |
| Reliability | Marker freshness while broadcasting | p90 age of 30 s or less | Server logs |
| Reliability | SMS gateway delivery latency | p90 of 60 s or less; delivery rate 98% or higher in a 7 day trial | Gateway logs |
| Security | Boarding code cannot be replayed after expiry | Codes older than 2 slots rejected in 100% of tests | Security test |
| Security | Night Mode window enforced by the server | Changing the phone clock has no effect on what is published | Clock manipulation test |
| Security | Sensitive values protected | Device fingerprint is a keyed HMAC; vehicle secrets stored in a vault; all transport over TLS | Code and config review |
| Privacy | Raw night coordinates | Deleted within 24 h in 100% of audits | Retention job audit |
| Operability | Touch targets and readability | All primary controls 48 dp or larger; text contrast meets WCAG AA | UI audit |
| Operability | Language | English and Cebuano UI strings for all user-facing text | Review |
| Resource use | Battery cost for Primary Broadcaster | 5% per hour or less | Controlled ride |
| Resource use | Mobile data while broadcasting | 150 KB per hour or less | Network stats |
| Compatibility | Supported Android range and devices | Android 8.0 and newer, tested on at least six vendor skins | Device matrix |
| Maintainability | Route data update without an app release | Route version change applied on next online launch | Sync test |

## 14. Edge cases and failure recovery

Each row names what the system sees and what it does automatically. Where recovery is best-effort, the table says so.

| Scenario | What the system detects | Automatic recovery |
| --- | --- | --- |
| Driver phone dies or Bluetooth is switched off | Beacon disappears mid-ride | The session continues on GPS if speed stays above 15 km/h and the route snap holds. Reward is still given on arrival. The vehicle is marked "beacon lost" for the admin |
| Primary Broadcaster's phone dies | No packet for 90 s | Server promotes the next eligible Secondary node. Marker shows Stale during the gap, up to about 60 s |
| Phone killed by vendor battery manager | Session service stops without an arrival or user action | App records the event on next open and shows a fix guide; server treats it as a dropout and promotes another node |
| No cellular data on the ride | Upload fails | Points are buffered (60 max, oldest dropped) and flushed in order. Live view and rewards wait for reconnect |
| Complete network outage in the city | Server unreachable | App stays fully usable offline: map, blue dot, routing and fares. Live features pause with a visible banner |
| Supabase outage | API errors | Clients keep offline features; heatmap SMS pauses and resumes from the outbox |
| SMS gateway SIM blocked | Send failures or delivery receipts missing | Worker backs off, switches to a second SIM or provider if configured, and alerts the admin. Driver apps grey out stale heatmaps after 15 minutes |
| Gateway phone loses power | Heartbeat from the gateway stops | Power bank carries it; admin alerted; messages queue |
| Two beacons overlap at a terminal | Margin rule fails | Smart Queue holds the report; resolved on departure or dropped after 30 minutes |
| Rider boards a different vehicle than the beacon they detected | Motion and route checks disagree | Verification fails; no public marker; no strike for a single event |
| Fake GPS app in use | Mock flag or impossible movement | Fix discarded, risk score raised, report goes to moderator review |
| Bridge closure or detour | Fix leaves the primary line within an alternative line | Active Detour Mode; admin advisory can enable it for everyone |
| Poor GPS accuracy near large buildings | Accuracy worse than 30 m | Fix discarded; check-in refused with a message to move into the open |
| Bluetooth or a permission is denied | Permission check fails | Reduced mode per section 4.2; the user can still confirm the route manually, but earns no reward |
| Driver phone clock drift | Beacon time slot differs from server by more than 90 s | Driver app shows a warning; admin notified; reports from that vehicle are marked unverified until fixed |
| Driver registers a plate that already has an active driver phone | Plate match at review | Console warns; approving retires the old phone and rotates the beacon secret (9.5) |
| Verification SMS does not reach the registering phone | No code read within 10 minutes | App offers to send it again and asks the driver to check the number and the SIM; nothing is submitted until the number is verified |
| Approved driver does not open the app online | Setup not collected within 7 days | Setup expires; the driver registers again |
| Driver app data cleared or phone reset before or after setup | Install token or setup missing on the phone | The driver registers again; on approval the old phone is retired as a replacement |
| Wrong or outdated route data | Many verified rides fall outside all polylines | Console flags the route; admin adds or fixes polyline and publishes a new route version |
| Admin changes the Night Mode window | Server config update | Applies at the next publishing cycle for all clients |

## 15. Privacy, legal and distribution compliance

The app handles location and device identifiers, so privacy is a design requirement, not an afterthought. This section is a requirements list, not legal advice; the project should have it reviewed by the university's Data Protection Officer or counsel before the pilot.

### 15.1 Data Privacy Act (RA 10173)

- **Lawful basis and consent:** explicit, separate consent for location collection, with a plain-language privacy notice in English and Cebuano shown before any permission request.
- **Data minimization:** no photos, no phone number, no classification stored in the cloud, and no driver identities on the public map.
- **Driver registration (9.5):** the one exception to "no photos". The selfie holding an LTFRB document and the multicab photo are collected only to approve a driver, after a consent notice that cites R.A. 10173. The driver's full name is kept only while the driver takes part: it is cleared when the registration is rejected, replaced or expires, and when the driver phone is retired. They sit in private storage that only admins can read and are deleted at the decision, approved or rejected; only a text record of who decided and when is kept. The driver's mobile number, plate and route are kept while the device is active, as for provisioned devices. This needs the DPO review before the pilot.
- **Retention:** raw day-mode coordinates 7 days, raw night-mode coordinates 24 hours, session-to-user links 30 days for moderation, then aggregation or deletion. Energy and strike ledgers are kept for the life of the account.
- **Hashed identifiers are still personal data.** The device fingerprint is a keyed HMAC, not a plain hash, and is described that way in the privacy notice.
- **Data subject rights:** in-app account deletion, data export on request, and a contact point for privacy questions.
- **Minors:** students may be under 18. The consent flow and any parental consent need review before launch.
- **Registration and breach process:** the team should check whether registration with the National Privacy Commission applies and prepare a breach response procedure.

### 15.2 Distribution and platform policy

| App | Channel | Reason |
| --- | --- | --- |
| Commuter app | Google Play | Needs a background location declaration, foreground service type declarations, and a complete Data Safety form |
| Driver app | Signed APK, distributed by the cooperative and research team | SMS permissions are restricted on Play |
| Gateway app | Signed APK on one team-managed phone | Sends bulk SMS; Play policy does not suit it |

- **Offline maps size:** the vector tile set is delivered as a Play Asset Delivery pack; sideloaded builds download it on first launch.
- **Release signing:** all builds use a stored release key and signed APK checksums are published for the driver and gateway apps.

### 15.3 Telecom and transport regulation

- **Telco terms:** confirm in writing whether automated, high-volume SMS is permitted on the chosen plan. If not, use a licensed SMS provider.
- **Franchise data:** route polylines and fares are derived from authorized franchise information. Obtain written confirmation of the current route and fare data from LTFRB or the city transport office, and cite the fare order in the app's about page.
- **Fare disclaimer:** the in-app fare is an estimate and does not replace the official fare.
- **Road safety:** the commuter app never prompts the driver, and the driver app has no interactive tasks while the vehicle moves.

## 16. Risk register

The two highest risks are low adoption and Android background reliability. Both can sink the pilot even if every other part works. Owners are to be assigned by the team before the pilot starts.

| # | Risk | Likelihood | Impact | Mitigation | Early signal |
| --- | --- | --- | --- | --- | --- |
| 1 | Too few riders use the app, so most PUVs are invisible | High | High | A single pilot route, team-seeded rides, "No data" state, free viewing during the pioneer period, cooperative partnership | Coverage under 30% of operating hours after week 2 |
| 2 | Vendor battery managers kill relay sessions on low-end phones | High | High | Foreground service, vendor setup guide, health check, six-skin device matrix, handoff to next node | Session dropout rate above 20% |
| 3 | Telco blocks or throttles the gateway SIM | Medium | High | Written confirmation of terms, volume limits, second SIM or licensed provider, outbox with retry | Delivery rate under 95% |
| 4 | Data SMS to a port is filtered by the carrier | Medium | Medium | Test in week 1; use signed text SMS fallback with notifications off | Zero data SMS received in the test |
| 5 | BLE RSSI behaves differently from the assumed -65 dBm | High | Medium | Field calibration, margin rule, Smart Queue | Wrong-vehicle lock above 2% |
| 6 | Drivers do not use or trust the heatmap | Medium | High | Cooperative agreement, in-person onboarding, short feedback loop, no driver tracking | Fewer than half of drivers act on it |
| 7 | Location privacy incident or stalking concern | Low | High | Night Mode, vehicle-only markers, short retention, no rider identity on map | Any report of misuse |
| 8 | Fake or spoofed reports (mock GPS, cloned beacon) | Medium | Medium | Rotating beacon code, integrity checks, risk score, moderation | Rising mock-location hits |
| 9 | Brigading of honest users through flags | Medium | Medium | Eligibility rules, weighting, moderator confirmation, appeals | Many flags from new accounts |
| 10 | Wrong fare data or outdated polylines | Medium | Medium | Written source confirmation, versioned OTA updates, admin console, fare estimate label | Rider complaints, off-route spikes |
| 11 | Play Store rejection for background location or foreground service | Medium | Medium | Complete declarations and video, sideload channel for the pilot | Review rejection notice |
| 12 | Single gateway phone is a point of failure | Medium | Medium | Power bank, health alerts, second gateway device later | Gateway heartbeat gaps |
| 13 | Supabase free tier or cost limits reached | Low | Medium | Usage projections, rate limits, retention jobs | Quota warnings |
| 14 | Data Privacy Act compliance gaps | Medium | High | DPO review, consent flow, retention jobs, data subject tools | Review findings |

## 17. Validation and test plan

Before the pilot, the team runs short field experiments so that thresholds in this document come from measurements, not assumptions. Results feed back into section 10 and section 13.

### 17.1 Pre-pilot field experiments

| # | Experiment | What is varied | Output used for |
| --- | --- | --- | --- |
| E1 | BLE RSSI inside a multicab | Phone in pocket, bag, hand and on seat; windows open and closed; five seat positions; at least 300 samples per setting | RSSI threshold, EMA alpha, margin rule |
| E2 | Terminal collision test | Two to four same-route multicabs parked side by side at SM City and one more terminal | Margin rule, Smart Queue timing |
| E3 | GPS accuracy at terminals | Five terminals, open sky and covered areas, five phones | Geofence radius, accuracy gate |
| E4 | Battery and heat | Primary and Secondary roles on at least three phones, 2 hour rides | Battery targets, polling rules |
| E5 | Background survival | At least six vendor skins, screen-off rides of 60 minutes with and without exemptions | Setup guide, dropout rate |
| E6 | Data usage | One hour of broadcasting with Android network stats | Data budget |
| E7 | SMS path | Data SMS and text SMS on the pilot carrier, 7 days, measuring latency, loss and inbox or notification visibility | Primary path choice, volume plan |
| E8 | Routing benchmark | Pilot route on a 3 GB phone; repeat with all seven routes before Phase 2 | The 250 ms target |
| E9 | Activity recognition | Slow traffic, terminal queues, walking beside a vehicle | Motion rule and grace window |

### 17.2 Pilot protocol

- **Scope:** a single route, about 10 vehicles, 4 to 6 weeks, with team members riding at scheduled times to seed data.
- **Observer log:** an observer logs boardings, vehicle IDs and seat counts on a sample of rides to measure accuracy.
- **Weekly review:** each metric in section 3.3 is checked against target, with decisions to tune, hold or stop.

### 17.3 Acceptance criteria for expanding beyond the pilot

1. Position accuracy, freshness and wrong-vehicle lock targets in section 3.3 are met on the pilot route.
2. Gateway delivery rate is 98% or higher over the last 7 days.
3. Session dropout rate from vendor battery managers is 15% or lower after the setup guide.
4. No unresolved privacy incident.
5. Cooperative and city transport office agree in writing to extend to the next route.

## 18. Assumptions, open questions and glossary

Several values in this PRD are carried over from v1.0 or set as starting hypotheses. The items below need an owner and an answer before the pilot.

### 18.1 Open questions

- [ ] Current Butuan fare order: base fare, base distance, per-km rate, discount rounding rule
- [ ] Night Mode window: 9:00 PM start (proposed), to be confirmed with the cooperative
- [ ] Pilot route: Route 4 (De Oro) is chosen; stop coordinates are placeholders (section 12.5) until surveyed or provided by the city, so confirm the polyline and fare source
- [ ] Does the pilot carrier deliver port-addressed data SMS to the driver phones
- [ ] SMS plan: written confirmation of volume terms, or move to a licensed SMS provider
- [ ] Vehicle capacity: is 16 seats right for every pilot vehicle, or does it vary
- [ ] Cooperative agreement: who signs, and what data the cooperative may see
- [ ] Driver registration (9.5): DPO review of collecting the selfie with an LTFRB document, the multicab photo (both deleted at the decision) and the driver's full name (kept while the driver takes part)
- [ ] Can every pilot driver get online twice at setup (cooperative Wi-Fi, a hotspot or a small load)
- [ ] Free viewing during the pioneer period: how long, and the exit rule
- [ ] Cebuano translation: who reviews the wording

### 18.2 Assumptions

- All commuters and drivers in scope use Android phones.
- Driver devices stay on vehicle charge and have a SIM that can receive SMS.
- Authorized route geometry exists in a usable digital form or can be traced by the team.
- The cooperative allows a phone to be mounted on the dashboard.
- Supabase free or low-cost tier is enough for a pilot of about 10 vehicles.

### 18.3 Glossary

| Term | Meaning |
| --- | --- |
| PUV | Public utility vehicle; here, the multicab |
| BLE | Bluetooth Low Energy |
| Primary Broadcaster | The one rider per vehicle whose phone uses continuous GPS |
| Secondary Node | A rider on the same vehicle whose GPS is idle |
| Smart Queue | Holding an ambiguous boarding report until the vehicle moves |
| Verification window | The first stretch of ride in which BLE, motion and route checks must pass |
| Active Detour Mode | Session state when the vehicle follows a known alternative route |
| Tracking Energy | In-app currency that pays for live view |
| Merit Point | Hidden shield that absorbs one strike |
| Pioneer period | Early phase where live view is free because coverage is still sparse |
| Data SMS | A binary SMS addressed to an app port instead of the inbox |

## 19. User flow v2 (2026-10-03)

Added at Emjay's request. **Where this section disagrees with an earlier section, this section wins.** Earlier sections are not rewritten; the table at the end lists what each overrides. The analysis is `docs/FLOW_GAP_ANALYSIS.md` and the build plan is `docs/IMPLEMENTATION_PLAN_FLOW.md`.

### 19.1 The flow

| Area | What the commuter experiences |
| --- | --- |
| Onboarding | A welcome from the app's persona with sign-in (an account is needed, 7.1), then an optional gender question, an automatically assigned avatar, the commuter type (Regular, Student, Senior Citizen, PWD), and frequent destinations, so the app can suggest which route to board. |
| Greeting | Every time the app opens, one short time-based line from the persona, for example "Where are we going right now?". |
| Live map | All broadcasting PUVs, browsed for free, with a little essential information. Tracking one PUV shows its position, a guide line and an ETA, and fades the other vehicles. |
| Station check-in | The commuter picks a route; its stations show as dots in the route colour, other routes fade; they check in at the station where they wait. |
| My Ride | Origin and destination, the route to board, and the estimated fare. CA1.1: until a destination is being picked, it opens with Tunton's greeting and "Where are you heading today?" (moved from the Map), which starts typing the destination. |
| Crowdsourcing (passenger relay) | The commuter reports the PUV they ride and its seat availability. Bluetooth identifies the vehicle (later); GPS is optional. A report with GPS is broadcast on the live map and earns 1 Energy; without GPS it is posted to the newsfeed and earns 0.5. Reports can be flagged as fake or spam. |
| Profile | Change the username, delete the account, see badges, change the avatar, settings and preferences. |

### 19.2 Decisions

| # | Decision |
| --- | --- |
| D1 | Browsing vehicles on the live map is free. **Tracking one PUV** (ETA, guide line, other vehicles faded) costs 1 Energy per 30-minute session. Tracking is free for the whole prototype and pilot; a config switch turns Energy on for demonstrations. The end rule of 11.1 stays for later. |
| D2 | Newsfeed posts show the pseudonymous username with a **neutral generated badge** (a colour and an initial derived from the username), **never the preset avatar**, and **never on the live map**. Content is fixed fields only, no free text: route, nearby stop, seats (three tiers) and one preset phrase. Posts last 60 minutes; a post with 3 unique flags is hidden and queued for review (both config constants). Only team accounts read and post in v0. |
| D3 | The gender question is optional (Male, Female, Prefer not to say). A stated gender picks at random from its 6 avatars; "Prefer not to say" picks from all 12. The pick happens **once**, is stored on the device and is never re-rolled except by "Shuffle" in Profile; changing the gender answer does not re-roll. The 12 avatars are vector drawings in code, no photos. **The gender answer, the commuter type, the avatar and the frequent destinations stay on the device** and appear only on the user's own Profile. |
| D4 | Frequent destinations come from a local seed file of landmarks (first the placeholder stops; real names and coordinates later), or a point tapped on the map. Names come from the file; the map has no text. |
| D5 | In the prototype a report uses a manual vehicle picker behind a development flag, and is marked unverified. Bluetooth boarding detection replaces it later (real phone and driver beacon). |
| D6 | Email and password accounts for now. An account is needed to use the app (AU1, 2026-10-21; 7.1): sign-in comes on the welcome step, and a saved session keeps working offline. The production sign-in method is decided later. |
| D7 | The username is generated automatically, can be regenerated or edited, is 3 to 20 characters of letters, numbers and underscore, passes a blocklist (a small English list and reserved names in one file now; Emjay supplies the English and Cebuano lists before any public release), and later must be unique in the cloud. |
| D8 | Badges are derived from simple counts (for example first report, 5 reports, first check-in). **No leaderboard and no ranking anywhere**, and no badge that compares users. |
| D9 | ETA is brought forward from Phase 2 in a simple form: distance along the route to the user's boarding point divided by the vehicle's recent speed. Shown only when the vehicle is approaching and the data is good enough; hidden otherwise. |
| D10 | Deleting the account wipes local data now; cloud deletion comes with the backend. |
| D11 | The greeting is one short, time-based line from a small set of variants in the strings file. |
| D12 | (2026-10-26, Emjay: Relay is the middle button of the bottom bar and no longer on the Map; the form works as it did on the Map; see change 24.) A floating Report button on the Live tab; the newsfeed lives in the expanded Live sheet. No fourth tab. |
| D13 | Check-in tab: route chips; the chosen route's stations as dots in its colour; other routes faded. Built generally, though only Route 4 exists. Check-in is a cloud table for team accounts. |
| D14 | (CA1.1, 2026-10-22: check-ins cost 0.3 per route pinged, a report without GPS earns nothing, and every account starts with 5; see 11.1.) Energy is a server-side ledger, built after the backend is live. Numbers as in 11.1: wallet cap 5; passive +1 every 12 hours (at most 2 a day); GPS report +1.0; report without GPS +0.5; check-in +0.3; each earning at most once a day; caps reset at midnight Asia/Manila. |

### 19.3 What this section overrides

| Earlier section | What changes |
| --- | --- |
| 0.6 Out of scope | Energy, the community feed, badges and ETA are now in the prototype scope, in the simple forms above. Trust Points, Merit shields, strikes and appeals stay out. |
| 3.1 Goals | Adds: personalised onboarding and route suggestions from frequent destinations, and a crowdsourced newsfeed for reports without GPS. |
| 3.3 Success metrics | Adds an ETA accuracy measure for D9 (to be defined with field data); the existing targets are unchanged. |
| 5.1 What is in the pilot | The pseudonymous community feed moves from Phase 3 into the pilot (D2, D12). |
| 6.1 Responsibilities | The commuter app also holds onboarding, landmarks, badges and the feed view; Supabase also holds the Energy ledger, feed posts and flags. |
| 7.1 Onboarding and profile | Avatars are assigned automatically from the optional gender answer (D3); a username (D7), badges (D8) and account deletion (D10) are added. The avatar stays visible only in the user's own profile; feed posts use a neutral badge instead (D2). |
| 7.3 Live tracker map | Viewing is free; only tracking one PUV costs Energy (D1). Tracking adds a guide line, an ETA and faded other vehicles. CF1 (2026-10-17): a Stale marker is moved along its line by dead reckoning from 90 s to 5 minutes and labelled Estimated; a route with no Live vehicle shows the coverage nudge and, when one fits, an alternative route. |
| 7.4 Freshness and ETA | A simple ETA moves from Phase 2 into the prototype (D9). |
| 7.5 Station check-in | Route-first selection with route-coloured station dots (D13). |
| 8.1 Relay session lifecycle | Reports can be sent without GPS (newsfeed, +0.5 Energy); the prototype uses a manual vehicle picker (D5). |
| 11.1 Tracking Energy | Spending changes from "opening live view" to "tracking one PUV" (D1). Earning numbers are unchanged (D14). |
| 11.3 Flagging | Feed posts can be flagged; the full strike and appeal process stays deferred. |
| 12.2 Cloud data model | Adds a username to `profiles`, and new `feed_posts`, `feed_flags` and `energy_ledger` details (see the flow plan). |

Sections 3.4 and 5.5, named in the request, do not exist in this document; the nearest sections are listed above (mapping confirmed by Emjay).

### 19.4 Further answers (2026-10-03)

| Topic | Answer |
| --- | --- |
| Persona | Named **Tunton**, short and friendly, English first; 6 to 8 time-based greeting variants in the strings file; Cebuano later from a team member. |
| Frequent destinations | At most 3. |
| Profile | The avatar button opens Profile, which also holds the settings rows (fare type, theme, About, Replay intro). |
| ETA limits | Hidden after 90 s without data, with fewer than 2 moving speeds in 300 s, or beyond 10 km; paused on a short detour. Config constants; starting hypotheses. (Before 2026-11-22 it was also hidden below 5 km/h.) |
| Relay broadcast (T1, 2026-10-21) | Approved by Emjay: foreground only, manual vehicle picker (unverified), store and forward with a batch form of ingest, team accounts only. See 8.4. |
| Relay gate (RL2a, 2026-10-23) | Approved by Emjay (D9 to D11): every relay needs the phone's location, a multicab beacon the server verifies, and the rider within 30 m of that multicab's line or 60 m of one of its stops; otherwise the Relay form is greyed out with the reason ("No registered multicab detected"). Bluetooth fills in the route and plate (never the beacon's id); the manual pickers are gone (demo data picks a made-up multicab by hand). One switch, "Show me on the live map", off by default and remembered: off, the relay is a Crowdsource post naming the stop where it was sent, with no coordinates; on, the location moves the multicab on the live map (any signed-in account since Nov 13, 2026, change 45; team accounts only before). The destination is required and both end by RL1's rules. A Crowdsource post is kept up by a "still riding" signal every 5 minutes and lapses 15 minutes after the last one, so a dead battery takes it down. Once the relay ends it stays, marked ended, until 60 minutes after it was posted (change 44). The server refuses a relay without a valid code, and builds from before RL2a can no longer relay (`20261023000000_relay_gate.sql`). Energy: RL2b (see 11.1). |
| Estimated markers (2026-10-17) | Approved by Emjay: 90 s to 5 minutes, along the route line, faint, labelled Estimated, no ETA; also on demo data. The coverage nudge's button opens Relay. See 7.3. |

### 19.5 Assistant: Ask Tunie (CA1, 2026-10-21; CA1.1, 2026-10-22)

Approved by Emjay. A chat that answers commuter questions from the data already on the phone. CA1.1: the assistant is Tunie (the app stays Tunton), with Emjay's avatar (`assets/chatbot avatar`).

- **Deterministic, works offline (Nov 2, 2026; CA1.1 had made it online only).** No language model. A question is parsed by fixed word rules (`src/shared/assistant/`) into one intent; the same words always give the same answer, and nothing typed is sent anywhere. Trips, fares, the nearest stop and place names are worked out on the phone and answered offline too. It checks the connection on opening, every 30 s and on return to the app; offline, a note says "You are offline. Trips, fares and stops still work; live multicabs need the internet.", and a route-status question answers that the route's live multicabs cannot be shown, with a chip to view the route on the map.
- **Commuter guide (Nov 2, 2026).** For a visitor or a first-time rider, Tunie also answers how to ride, in 12 topics: getting off, what to say to the driver, paying, flagging a multicab, fares and discounts, getting lost, safety, riding at night, manners, Bisaya phrases, tips for first-time riders, and what a multicab is. Answers are in English with the Bisaya to say and how it sounds ("Para!" (PAH-rah)); each offers the related topics as chips. A topic is found by fixed words (`src/shared/assistant/guide.ts`, `GUIDE_WORDS`) before a trip, but a fare, boarding, lost or jeep question with a destination stays a trip ("how much to pay to SM"). No model, offline.
- **Kept for an hour (CA1.1).** The questions are kept on the phone (the newest 50, none older than 1 hour), so closing Ask Tunton, going to My Rides and back, or restarting the app keeps the conversation; the answers are worked out again from the current data. There is no manual delete; Reset app and Delete account remove it. (Changed from CA1, which kept nothing.)
- **A sheet over the Map (CA1.1).** It opens in the same draggable sheet as My Rides, over the Map: it slides up fully open, so the first message shows whole, and can be dragged by its handle to half; it slides away when closed (Close, a tap above the sheet, or dragged to the bottom). Open, it stops below the Map's top bar. It reads like a chat: the newest message last, the message box at the bottom of the visible sheet (above the keyboard while typing, which opens the sheet fully), the conversation scrolling at every height.
- **Intents, tried in order.** Route status ("Is R4 running?", "naa bay R4?"); nearest stop ("nearest stop", "asa ang pinakaduol nga sakayan?", "nearest stop to SM City"); trip and fare ("from X to Y", "to Y", "pila plete gikan X paingon Y", "unsay sakyan paingon Y"); help. Any other text is taken as a destination.
- **Plain English (CA1.1).** "for" marks the destination when no other to-word is used ("what route should I board for Robinsons?"; "the fare for SM to Ampayon" still ends at Ampayon), as do "towards" and "toward"; route, multicab, jeep, should, I, we, board, take, ride, get and on are taken off the ends of a place name.
- **Bisaya.** Common question words are understood, including Butuan contractions: gikan (from); paingon, padulong, padung, ngadto, adto, muadto, hangtod (to), and a short "pa" only at the start or after a ride or fare word, since "pa" also means "still"; pila, pilay, pila'y, plete, pasahe, pamasahe (fare); unsay sakyan, masakyan, kasakyan, sakay (what to ride); naa bay, naa pa bay, naay, gadagan, nagdagan, byahe, gabyahe (is it running); asa (where); sakayan, hulatanan, hunonganan, nauganan, paradahan (stop); pinakaduol, duol (nearest); diri (here). Replies are in English (0.6 exception).
- **Places.** Names are found with My Rides' search over the stops, the user's saved places and the offline map's named places. CA1.1: the best match is always answered at once, never only asked about. A name typed in part ("robinson", "robinso") starts the reply with "Showing results for Robinsons Transport Terminal:"; places that fit as well (up to 2) follow as "Did you mean …?" chips that ask again with that place. When no name starts with what was typed, a few typing mistakes are allowed (edit distance: 2 letters for a word of 6 or more letters, 1 for 4 or 5, none for shorter words; "robinsons" and "robinson" count as the same word), and the reply starts "Did you mean Ampayon? Showing results for it ("ampayun" not found):". With no start named, the trip starts from the commuter's position (GPS, simulated stop or pin); without one, the assistant asks for it.
- **Answers.** Trip: the best route by the offline planner (7.2), the walks, the ride distance and the fare for the commuter's fare type, other routes that serve the trip, and chips to open the trip in My Rides or the route on the Map. Status: Live, Estimated and Stale counts (7.3), Night Mode, and the CF1 alternative route when the route has no Live vehicle; live data for every signed-in account (change 45), the demo for everyone. Nearest stop: its name, code, distance and routes.
- **Where it is.** The last button of the Map's column, Tunie's avatar, larger than the others: "Ask Tunie" with the avatar while no card or bar is shown under the buttons (a multicab, a stop, tracking, a relay, a location notice), the round avatar alone while one is, sliding between the two. Also a Menu row (it opens over the Map) and a bubble in the tips tour. Starter chips let a question be tapped instead of typed. For any signed-in account, while online.

## Changes after audit

Oct 2, 2026. Edits made after the project audit (`docs/AUDIT.md`) and plan approval. Nothing else in this document was changed.

1. **Section 12.1:** added `route_code` and `direction` columns to `franchise_routes`. `route_id` now identifies one directed line (for example `R4-OUT`), so Route 4 is stored as two rows.
2. **Section 12.5:** added `DEO` as a sixth placeholder station in the stop table.
3. **Section 7.2:** added a "Boarding and alighting" paragraph. Riders may board and alight anywhere along the line, snapped to the route within the walking limit.
4. **Section 0.3:** added two config constants: the SMS sequence wrap-around window (1 to 5,000 ahead, modulo 10,000) and the telemetry timestamp limits (older than 120 s, or more than 30 s in the future, is rejected).
5. **Section 7.1:** sign-in for Prototype v0 changed to email and password for team accounts. Google sign-in or email magic link follows after v0.
6. **Section 19 (Oct 3, 2026):** added "User flow v2": the new onboarding, greeting, tracking with Energy and ETA, newsfeed, reports and Profile, with decisions D1 to D14 and the earlier sections they override.
7. **Section 19 (Oct 3, 2026, flow decisions):** D1, D2, D3, D7 and D8 updated with Emjay's answers (neutral feed badge, fixed-field feed, 60-minute posts, avatar pick once, no ranking); added 19.4.
8. **Sections 0.3, 7.3 and 19 (Oct 17, 2026, CF1):** Estimated markers (dead reckoning along the line from 90 s to 5 minutes of silence, no ETA), the coverage nudge and the alternative route chip added to 7.3, with their constants in 0.3 and the override in 19.3 and 19.4 (Emjay approved).
9. **Sections 0.3, 8.4 and 19 (Oct 21, 2026, T1):** the prototype relay broadcast added to 8.4 (foreground only, manual vehicle picker, store and forward with a batch form of the ingest endpoint), with its constants in 0.3 and the answer in 19.4 (Emjay approved).
10. **Sections 0.3, 0.6 and 19 (Oct 21, 2026, CA1):** the offline assistant Ask Tunton added as 19.5 (rule-based, no network, English and Bisaya questions with English replies, trip and fare, route status, nearest stop, starter chips); its constants in 0.3; the Bisaya question words as a scoped exception to the Cebuano strings item in 0.6.
11. **Sections 7.1, 7.3 and 19 (Oct 21, 2026, AU1):** guest mode removed. An account is needed after the introduction (the welcome offers only sign-in; a signed-out user is sent to sign-in with no way back), so Energy, Trust Points, check-ins and relays always belong to an account, Demo mode included; the ST2-D guest locks are gone. A saved session counts as signed in offline, after the access token expires too. A release build without backend keys shows "Backend not configured"; a development build carries on. D6, 19.1, the CF1 nudge in 7.3 and 19.5 amended (Emjay approved).
12. **Sections 0.3, 0.6 and 19.5 (Oct 22, 2026, CA1.1):** after Emjay's emulator test. Ask Tunton now answers the best match at once ("Showing results for …", with "Did you mean" chips for places that fit as well) instead of stopping at "Did you mean"; understands "for", "towards" and plain-English filler round a place ("what route should I board for Robinsons?"); corrects typos by edit distance ("ampayun", "robnson"); opens in My Rides' draggable sheet over the Map (collapsed, half or open by its handle; remembered) as a chat with the message box at the bottom and only a Close button; keeps the conversation on the phone for an hour (50 questions, no manual delete); and works only while online (it no longer says it works offline). Constants in 0.3 (Emjay approved).
13. **Sections 0.3, 7.3, 19.1 and 19.5 (Oct 22, 2026, after Emjay's emulator check):** the assistant is Tunie, with its avatar as the last Map button ("Ask Tunie" until first used); its sheet closes when dragged to the bottom and stops below the top bar. Map controls: zoom in and out buttons, Locate's second tap zooms out, the order zoom, Locate, Relay, Tunie; a slim route bar replaces the Explore card, whose greeting and "Where are you heading today?" moved to My Rides. Relay details from the relay bar: distance left, ride done, minutes left, time shared (Emjay approved).
14. **Sections 0.3, 7.2, 7.3 and 19.5 (Oct 22, 2026, after Emjay's second emulator check):** Tunie's sheet slides up fully open and slides away when closed; its button is the avatar that slides open to "Ask Tunie" at each start; the route bar became a Routes button in the column (zoom, Locate, Relay, Routes, Tunie); the Map shows every route's running multicabs while no route is picked, filtered by a Settings choice; My Rides' "Where are you going?" hint removed (the heading card asks it); search results shimmer briefly before they fade in; smooth fades and resizes for minimizing, expanding, opening and sliding (Emjay approved).
15. **Sections 7.3 and 19.5 (Oct 22, 2026, after Emjay's third emulator check):** "Ask Tunie" only while no card is under the Map's buttons; the other multicabs fade while one is picked; All routes first in the route list (the default); Locate centres a simulated stop or pin directly and says when a GPS position is outside the map; My Rides' heading card no longer resizes in an animation (the greeting fades, the field stays put) (Emjay approved).
16. **Sections 0.2, 0.3, 7.2, 7.3 and 12.4 (Oct 22, 2026):** the multicab fare is the traditional jeepney rate, ₱14.00 for the first 4 km (was ₱15.00), ₱2.00 per km and the 20% discount unchanged, route data version 8 (Emjay chose it from the LTFRB guidelines; still to be confirmed against the official order). Settings' *Multicabs on the map* and *Default route* removed (the Map opens on All routes; its route list picks one). Demo & simulation: the simulated spot can be pinned anywhere on the map. The in-app logo follows the theme (dark tile on the light theme, light tile on the dark one) and the native splash follows the phone's dark mode (Emjay approved).
17. **Sections 0.3, 7.3, 7.5, 11.1 and D14 (Oct 22, 2026, CA1.1):** check-ins cost 0.3 Energy per route pinged instead of earning 0.3; Energy comes back by waiting or a relay with GPS (+1.0), a relay without GPS earns nothing (was +0.5), and every account starts with 5. During a check-in the app asks *Did you board?* when a multicab of a pinged route stands at the stop, and at 5 minutes. The Map remembers the route last picked, and its tab shows a red dot while the tracked multicab is within 1 km (Emjay approved).
18. **Sections 0.3, 8.1 and 8.4 (Oct 22, 2026, RL1):** a relay with GPS ends 60 s after the rider comes within 50 m of the destination (leaving cancels the countdown; was at once at 100 m), after the idle stop, or when *Still riding?* gets no answer 3 hours in (was 90 minutes, no prompt). High-traffic zones hold the idle clock at long traffic lights and on the Magsaysay Bridge at rush hour. The route's first and last stop count as terminals until a real list exists (Emjay's decisions D1 to D3).
19. **Sections 0.3 and 19.4 (Oct 23, 2026, RL2a):** a relay needs location, a verified beacon and the route check, or the form is greyed out; one remembered "Show me on the live map" switch replaces "Share with GPS"; a relay without GPS (60 minutes in the feed) is gone, and a Crowdsource relay lasts until the rider's stop, kept up by a "still riding" signal (Emjay's decisions D9 to D11).
20. **Sections 0.3, 4, 4.1, 5.1, 6.1, 6.2, 9.5, 12.2, 14, 15.1 and 18.1 (Oct 27, 2026, driver registration):** in-person provisioning is replaced by self-registration with admin approval. The driver enters the mobile number (checked by an SMS the app reads by itself), the plate and route, and uploads photos of the CTTDM driver ID and the multicab. The research team approves or rejects in the admin console, which builds the vehicle list as drivers are approved. The setup (beacon secret, SMS key, gateway numbers, admin PIN) is then downloaded once with an install token made at registration. The driver phone needs internet twice at setup and never after. ID photos are deleted at the decision. The setup's secrets are made when it is collected. The install token is made by the server at submission and kept in the app's private storage; one admin account for now; one admin PIN for all pilot phones; verification SMS are limited to 3 per number and 20 in total a day. The provisioning scripts and QR stay for development (owner decisions, plan D1 to D6).
21. **Sections 0.3 and 9.5 (Oct 28, 2026, driver registration):** the mobile number is no longer checked by an SMS; the driver types it and goes on to the next step. Registration starts stay limited to 3 per number and 20 in total a day (owner decision).
22. **Section 9.5 (Oct 28, 2026, driver registration):** the driver setup QR is gone. Registration is the only way to set up a driver phone; the driver Admin screen's "Set up again" starts registration over. The gateway keeps its setup QR (owner decision).
23. **Section 9.5 (Oct 28, 2026, retire notice):** retiring a driver phone in the console texts it a notice signed with its key; the driver app stops the beacon and shows "This phone was removed from Tunton" with "Register again" (owner decision).
24. **Sections 7.3 and D12 (Oct 26, 2026, Emjay's draft):** Relay is the middle button of the bottom bar (Map, Check-in, Relay, My Rides, Crowdsource; icons only, with new icons; a floating card like the top bar, the active tab on a light blue pill, the map running under it), and opens the Relay form over the current tab, reachable with one thumb. The form, its checks (location, beacon, route) and the "Show me on the live map" switch work as before; a relay kept off the live map shows in Crowdsource. The Map loses its Relay button: the Routes button sits at the right under the top bar while no route is picked; once one is, it opens out into the route's card, which opens the route list; the card's chevron (no Hide X) folds it back into the button and shows All routes. The column is zoom, the tracked multicab, Locate, Tunie. *Not enough Energy* on Track and the coverage nudge's share button open the form. The relay bar of a running relay stays on the Map. The tips tour points at Routes first, then zoom, Locate, Tunie, and at Relay in the bottom bar.
25. **Section 9.5 (Oct 29, 2026, retire notice):** the notice goes as a hidden data SMS (the same signed text in the data-SMS form, route byte 0), and the driver app also shows it as a one-time pop-up; a notification while the app is closed is planned for the next release build (owner decision).
26. **Sections 7.5 and 12.3 (Oct 30, 2026, CA3, Emjay):** the fill stops are gone; the Check-in card offers *At a stop* (within 300 m) or *Near the route* (within 40 m of the line, counted near the nearest stop). A check-in ends by itself when the commuter leaves the stop's 300 m or the near spot's 70 m (2 readings in a row, app open). SMS v4 carries the near counts; drivers see "SM Butuan 3, – Near 1".
27. **Sections 0.3 and 11.1 (Oct 31, 2026, RL2b, Emjay's D10):** every relay earns: +1.0 on the live map, +0.5 in Crowdsource, with no daily limit (the cap of 5 stays). A multicab the rider relayed within 3 hours is refused with "You already relayed this multicab.", even with other multicabs in between; different multicabs always earn.
28. **Sections 8.5 and 10.1 (Oct 31, 2026, RL2c and B1, Emjay's D5 and D12):** Send queues every relay on the phone; it is sent when exactly one beacon is heard and the rider has moved 50 m along the route line, on that multicab, naming the stop nearest the rider then. No beacon for 30 s, location off, 30 minutes, another route or the same multicab within 3 hours ends it with nothing sent. While a relay is queued or running, a location foreground service ("Sharing your ride on R4") keeps positions and the Bluetooth scan going in other apps, if the rider allowed location "all the time" (asked once, with an explainer); otherwise the relay pauses outside the app. A gap of over 2 minutes shows a vendor battery guide once. The location notice (consent version 3) says so; it still needs the DPO review.
29. **Section 19.5 (Nov 2, 2026, Emjay):** Ask Tunie works offline again: trips, fares, the nearest stop and places are answered on the phone; offline, a note says live multicabs need the internet, and a route-status question says the route's live multicabs cannot be shown (CA1.1 had locked the assistant offline).
30. **Section 19.5 (Nov 2, 2026, Emjay):** Tunie's commuter guide: 12 topics on how to ride a multicab in Butuan for visitors and first-time riders, in English with the Bisaya phrases to say and their pronunciation; on the phone, offline, no model (the owner declined an AI model to keep the app small).
31. **Sections 0.7 and 10.2 (Nov 2, 2026, V1a):** the verification window is built and `ENABLE_VERIFICATION` is on: speed fallback, 30 m route snap, 50 m displacement and the beacon, on the phone (relay bar, verified Crowdsource posts) and in the ingest function (verified markers). Relays stay public at release and earn at release (RL2b).
32. **Section 8.3 (Nov 2, 2026, BT1):** Primary and Secondary relay riders: heartbeats, the server's ranking and promotion after 90 s of silence, markers moved only by the Primary, backup riders send nothing; the drop-off stays on the phone (only a changed flag is sent).
33. **Sections 11.2 and 11.3 (Nov 2, 2026, MOD1a and MOD1b):** moderation: tagged, eligible, limited and weighted flags; strikes from a moderator or automatic evidence; 7-day suspensions after 2 strikes in 30 days; Merit shields from trust points; appeals; Trust Level and strikes on Profile.
34. **Section 10.5 (Nov 2, 2026, DT1):** detours: known lines in the app and the ingest function, made active by an admin; an active detour passes the route test (Active Detour Mode, dashed yellow); unknown detours raise an ops alert after 3 route failures in a day; fares unchanged.
35. **Section 10.2 (Nov 2, 2026, V1b, Emjay approved the dependency):** activity recognition in the motion test on the phone: in a vehicle for 60% of at least 3 reports, or the speed fallback.
36. **Sections 0.2 S10 and 17.1 (Nov 2, 2026, S10 tools):** a field test log in the app (Demo and simulation) and docs/FIELD_TESTS.md; only the field rides remain.
37. **Section 7.5 (Nov 2, 2026, Emjay):** one check-in with no At a stop or Near the route choice: at a stop within 40 m, else near the route within 40 m of the line; the card names the spot ("Near Flying V"). A tapped station is for looking; it checks in only when the commuter is at it.
38. **Section 8.1 step 8 (Nov 2, 2026, Emjay):** a relay says "Get ready to get off" once at 300 m from the destination, before the 50 m arrival countdown. The introduction's Arrival alerts row now names Tracking and Relay instead of "Coming later".
39. **Sections 10.1 and 14 (Nov 2, 2026):** the Smart Queue's fallback is 30 minutes, not 10, as built in RL2c (D12, change 28).
40. **Section 7.3 (Nov 3, 2026, Emjay):** the Map tab's red dot shows for the whole tracking session, not only within 1 km, so the commuter does not forget a tracked multicab.
41. **Section 10.4 (Nov 3, 2026, Emjay):** at night the map hides standing multicabs too (it showed those under 2 km/h); only the night stop view remains. Live-map relays still send positions at night, which record the stop passages. Migration `20261103000000`.
42. **Section 14 (Nov 3, 2026, Emjay):** the last live Crowdsource feed that loaded is kept on the phone and shown, with how long ago it loaded, while the feed cannot load (offline, or the load failed), never past its hour. It is cleared by Reset app. A flag sent offline says to flag again online.
43. **Section 14 (Nov 3, 2026, Emjay):** demo check-ins are refused offline like live ones (they used to be kept on the phone), so the demo shows what a commuter sees offline.
44. **Sections 8.1 and 14 (Nov 5, 2026, Emjay):** an ended Crowdsource relay stays in the feed until 60 minutes after it was posted (it used to leave the moment the relay ended), marked "Ride ended · seats may have changed", so commuters further along the route still see it. A relay that ran longer leaves at once; a live-map relay, a lapsed post and a hidden post leave as before, and an ended relay no longer sets the multicab's status. Clients read only whether a relay ended, never when (`20261105000000_relay_end_keep.sql`).
45. **Sections 0.7, 7.3 and 8.4 (Nov 13, 2026, Emjay):** the live map is open to every signed-in account that may take part (not suspended): reading live multicabs, relaying on the live map, tracking and the relay baton. Until now only accounts in `team_accounts` could, the v0 safety rule of 0.7 from when nothing checked a relay; relays are now checked by the beacon (RL2a), the route, the ride (V1a), flags and suspensions (MOD1). `app_config.live_map_team_only` (off) puts the team rule back without a migration; the ingest function follows it. Night Mode and the active-vehicle rule are unchanged (`20261113000000_live_map_open.sql`).
46. **Sections 7.3, 8.1 and 19.1 (Nov 13, 2026, Emjay; S6):** ride alerts reach the lock screen. Local phone notifications (`expo-notifications`, made on the phone, no push server or token) on a "Ride alerts" channel with a strong vibration: Get ready to get off during a relay, and the tracked multicab's ETA alert, distance alerts and arrival. The notification permission is asked when tracking or a relay starts; without it the in-app alerts remain. At the get-off point the in-app buzz repeats until "Got it" (at most 30 s). During a relay the Map draws the ride left to the destination as a solid line along the route, the same part of the line as the relay bar's distance.
47. **Section 19, decision D3 (Nov 13, 2026, Emjay):** the preset avatar follows the account, so the same account shows the same avatar on every phone. Only its number (0 to 15; no image) is kept, on the account's own `profiles` row, which only that account can read (`set_avatar`, `20261113000001_profile_avatar.sql`). On sign-in the saved avatar replaces a phone's own draw; a phone saves only when none is saved yet or when the rider picks or shuffles it. The fare type and the gender answer still stay on the phone, though the avatar's number shows which preset set it came from.
48. **Sections 9.5, 15.1 and 18.1 (Nov 22, 2026, Emjay; owner decision of Nov 19):** multicabs fall under the LTFRB, not the city transport office (CTTDM). Registration asks for the full name as written on an LTFRB document and which document it is (Driver's Academy ID, the old LTFRB ID, or the Driver's Academy certificate). The first photo is a selfie holding that document, taken with the in-app camera (front camera first), with its time recorded. The admin marks five checks Pass, Fail or N/A, and the database allows Approve only when the rule passes; Reject needs a failed check. The decision keeps each check's result and the document type, no image and nothing from the LTFRB list, which the admin checks outside the app. The full name is cleared when the driver leaves. Change 20 above keeps its CTTDM wording as the record of what was decided then.
49. **Sections 0.3, 7.3, 7.4, 8.4 and 19.4 (Nov 22, 2026, Emjay; field test on a real multicab):** the marker was right, but arrival was late because of unloading stops, lights and traffic, and the multicab sometimes left its line (a gas station). The ETA now uses the moving speed only (2 km/h or more over 300 s) plus 30 s per km, holds while the multicab stands, and is no longer hidden under 5 km/h. A short detour (beyond 60 m, up to 300 m and 10 minutes) keeps the marker at its last on-route position with *ETA paused*, and ends a relay past either limit. The marker shows the position only; Moving, Stopped and Off route are in the Track view. A relay is not ended by Bluetooth beacon loss: that needs a scan for the whole ride, which would mean a native change (owner decision: not now), so the idle stop stays. The high-traffic zones stay for the idle stop only.
50. **Section 9.5 (Nov 22, 2026, Emjay; owner decisions of Nov 19):** abang, 2 or 3 drivers on one multicab (migration 20261122000000_abang_shared_plate.sql). One active phone per number replaces one active phone per vehicle; the drivers of a multicab share its vehicle and beacon secret; Set up again retires only the same number's phone; retiring one driver replaces the beacon secret only when no other driver of the multicab is active. The console's Drivers table shows "Also on this plate". No takeover step; the waiting counts go to every driver of the multicab.
51. **Sections 10.3 and 15.1 (Nov 22, 2026, Emjay):** the device fingerprint is built, replacing the deferral D7: a suspended rider cannot carry on with another account on the same phone. Only a keyed HMAC of the Android ID is stored (migration 20261122000001_device_ban.sql; new dependency `expo-application`). A factory reset, another phone or a rooted phone still evades it, as 10.3 says.
52. **Section 9.5 (Nov 22, 2026, Emjay):** two-step sign-in for the admin console (an authenticator app's code after the password); `is_admin()` needs the session's second factor (migration 20261122000002_admin_mfa.sql).
53. **Section 9.5 (Nov 22, 2026, Emjay):** the admin action log (migration 20261122000003_admin_log.sql): approve, reject, retire and PIN change, with who and when, shown on the console's Settings page.
54. **Section 9.5 (Nov 22, 2026, Emjay; weak-point fixes):** the admin console signs out after 20 minutes without activity (`ADMIN_IDLE_SIGNOUT_MIN`), and the admin may add up to 2 backup authenticator apps on other phones (`ADMIN_MAX_AUTHENTICATORS` 3), so a lost phone does not lock the console. No database change.
55. **Section 7 data use (Nov 22, 2026, Emjay; ISO self-test step 13 measured 425.5 KB per hour against the 150 KB target):** the live map re-reads a route every 120 s instead of 30 s (`LIVE_RELOAD_INTERVAL_S`), and at once when its Realtime channel rejoins after a drop; the Check-in tab reads the waiting counts only while it is on screen, every 60 s instead of 30 s (`CHECKIN_COUNTS_REFRESH_S`). Data use to be measured again with the next commuter APK.
56. **Sections 11.2, 11.3 and 9.5 (Nov 23, 2026, Emjay; owner decisions of Nov 23):** automatic moderation and the console's Moderation page (migration 20261123000000_auto_moderation.sql). A flag tells the report's author at once (in-app notice with the tag, never who flagged). A report hidden by 3 weighted flags gives its author a strike automatically when it was not a verified ride (new reason `flagged_unverified`); a hidden verified ride gives no strike and waits for an admin, because the evidence conflicts. 2 strikes in 30 days still give a 7-day suspension; after a suspension, 2 new strikes in 30 days give a permanent ban (stored as a suspension 100 years ahead, so every existing check and the device ban apply it). An upheld appeal lifts the strike and any suspension or ban it caused. The console's Moderation tab lists flagged reports with their evidence (ride check, beacon check, phone evidence, weighted flags, notes, the author's strikes), appeals, and suspended and banned accounts, with Confirm, Dismiss, Uphold, Deny, Suspend (1 to 30 days or a ban, 5 reasons) and Lift; every action goes into Admin activity. This replaces "no permanent ban" in the earlier moderation rules. The commuter app's part (the flag icon and the notices) is a later step.
57. **Section 9.5 (Nov 23, 2026, Emjay):** suspensions and bans come only from the moderation rules: the console's manual Suspend form is removed and its functions closed to clients (migration 20261123000001_rules_only_suspend.sql). The admin decides conflicts (hidden verified rides) and appeals, and may lift a suspension or ban to fix a mistake.
58. **N1 and section 11.3 (Nov 23, 2026, Emjay):** the commuter app's part of automatic moderation. A report the rider flagged stays in their Crowdsource feed with a filled red flag and "Flagged" (kept on the phone for 24 hours, `FLAGGED_KEEP_H`), instead of disappearing; it still disappears for everyone at 3 weighted flags. The server's notices (a flag on their report, a strike, a suspension, a ban, a lift, an appeal decided) show once: a suspension, ban or lift as a dialog, the rest in the in-app notifications. A banned account reads "Account banned" on Profile and when it tries to relay, check in or flag. Needs a new commuter APK.
59. **Section 10.4 Night Mode (Nov 23, 2026, Emjay):** from 9 PM to 5 AM every relay goes to Crowdsource: the relay sheet's "Show me on the live map" switch is off and locked, and the server stores a night relay off the live map whatever the app asks and pays it as a live map relay (+1.0 Energy; migration 20261123000002_night_relays_feed.sql). The Map's "Where R4 has been" stop list (NM1) is removed, since at night no relay is on the live map; a Night Mode note with a See Crowdsource button takes its place. The night Crowdsource rules stay (the 2-minute delay for a post naming a stop; only authors who relayed before show). The stop view's database function stays, unused. Needs a new commuter APK.
60. **Section 9.5 (Nov 23, 2026, Emjay):** a plain Approve or Reject for driver registrations: the five Pass, Fail or N/A checks of change 47 are removed (migration 20261123000003_plain_registration_decision.sql: console_decide needs no checks; Reject still needs a reason the driver sees). The verification stays a human comparison of the selfie, the LTFRB document, the name and the plate, with the LTFRB list checked outside the app. The console's confirmations (Approve, Retire, Remove authenticator, the Moderation actions) use its own dialog instead of the browser's.
61. **Section 7 alerts, S6 (Nov 23, 2026, Emjay):** ride alerts work from other apps and with the screen off. While the rider tracks a multicab or is checked in (and no relay runs), a location foreground service with its own notice keeps Tunton running, so the track alerts and "Did you board?" (a multicab standing at the stop) reach the shade; it needs "Allow all the time", asked once per app session. The 5-minute "Did you board?" is scheduled with Android at check-in and comes even if Tunton is closed; it is cancelled when the check-in ends first. Server-side notices (moderation, Energy) still show only in the app: no server push. Needs a new commuter APK.
62. **Sections 7.3 and 19.2, field test fixes (Nov 24, 2026, Emjay):** (a) A multicab with no new position is Live up to 60 s (two 30 s send intervals; was 90 s), Estimated up to 120 s (was 5 minutes; moved at most 1 km, was 2 km), Stale up to 10 minutes, then removed from every map, list and tracking panel (before, it stayed greyed on a picked route for as long as its last row existed). The database hides a telemetry_latest row older than app_config.vehicle_gone_s (600 s) and closes relay sessions silent that long, by any heartbeat and by the relay-sessions-sweep cron job (migration 20261124000000_vehicle_gone.sql; supabase/cron/retention.sql). (b) Tracking: a rider within 50 m of the tracked multicab sees "Here · 0 min" (before, a rider level with it could see about 6 km, a whole loop); a multicab that went by the rider more recently than it will next reach them reads Passed, with its next time round shown apart and never used for alerts; the ETA aims at the stop ahead of the multicab nearest the rider. Needs a new commuter APK.
