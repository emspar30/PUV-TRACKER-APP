// Single source of every threshold, fare value and feature flag (PRD 0.3).
// All values are starting hypotheses (PRD 17). No other module may contain a threshold literal.

// The removal age is also the Stale limit below, so it is read here as well as re-exported
import { VEHICLE_GONE_S } from '../../../supabase/functions/_shared/serverConfig.ts';

// --- Values the server enforces too. They are defined once, beside the Edge Function that uses them
// (which can only load files from its own folder), and re-exported here:
//   ENABLE_VERIFICATION (PRD 0.7; read in one place only: verifyReport), STATIONARY_SPEED_KMH (7.3),
//   PACKET_MAX_AGE_S and PACKET_MAX_FUTURE_S (0.3), VEHICLE_CAPACITY_SEATS (7.3),
//   PACKET_MAX_BYTES (8.4), INGEST_LOG_RETENTION_DAYS, PACKET_MAX_SPEED_KMH, and the T1 batch limits
//   TELEMETRY_BATCH_MAX_POINTS, TELEMETRY_BATCH_MAX_BYTES and PACKET_BACKLOG_MAX_AGE_S; NM1's
//   NODE_PASS_RADIUS_M, NODE_PASS_GAP_MIN and NIGHT_STOP_WINDOW_MIN; RK1's IMPOSSIBLE_SPEED_KMH and
//   SPEED_JUMP_ALLOWANCE_M; V1a's verification window values (10.2); and the driver registration
//   values (PRD 9.5, 0.3).
export {
  ENABLE_VERIFICATION,
  IMPOSSIBLE_SPEED_KMH,
  INGEST_LOG_RETENTION_DAYS,
  NIGHT_STOP_WINDOW_MIN,
  NODE_PASS_GAP_MIN,
  NODE_PASS_RADIUS_M,
  PACKET_BACKLOG_MAX_AGE_S,
  PACKET_MAX_AGE_S,
  PACKET_MAX_BYTES,
  PACKET_MAX_FUTURE_S,
  PACKET_MAX_SPEED_KMH,
  SPEED_JUMP_ALLOWANCE_M,
  STATIONARY_SPEED_KMH,
  TELEMETRY_BATCH_MAX_BYTES,
  TELEMETRY_BATCH_MAX_POINTS,
  VEHICLE_CAPACITY_SEATS,
  // Driver registration (PRD 9.5; DRG3)
  DRIVER_NAME_MAX_CHARS,
  DRIVER_NAME_MIN_CHARS,
  PLATE_MAX_CHARS,
  PLATE_MIN_CHARS,
  PROVISIONING_QR_TTL_MIN,
  REGISTRATION_CHECK_MAX_TRIES,
  REGISTRATION_CHECK_RESEND_MIN,
  REGISTRATION_CHECK_TTL_MIN,
  REGISTRATION_CHECKS_PER_DAY,
  REGISTRATION_CHECKS_PER_NUMBER_PER_DAY,
  REGISTRATION_CODE_DIGITS,
  REGISTRATION_PHOTO_MAX_BYTES,
  REGISTRATION_PHOTO_MAX_PX,
  REGISTRATION_SETUP_TTL_DAYS,
  REGISTRATION_SUBMIT_WITHIN_MIN,
  MIN_DISPLACEMENT_M,
  MOTION_IN_VEHICLE_SHARE,
  MOTION_MIN_ACTIVITY_SAMPLES,
  MOTION_SPEED_FALLBACK_KMH,
  MOTION_SPEED_FALLBACK_S,
  ROUTE_SNAP_DISTANCE_M,
  VERIFY_FIX_ACCURACY_M,
  VERIFY_WINDOW_MAX_S,
  VERIFY_WINDOW_S,
  VEHICLE_GONE_S,
} from '../../../supabase/functions/_shared/serverConfig.ts';

// --- Position send rule (PRD 8.4)
export const POSITION_SEND_DISTANCE_M = 100;
export const POSITION_SEND_INTERVAL_S = 30;

// --- Stationary bubble (PRD 7.3). The speed threshold is one of the server values above.
export const STATIONARY_DURATION_S = 45;

// --- Liveness and coverage states (PRD 7.3, 8.4)
export const LIVENESS_TIMEOUT_S = 90;
// 2026-11-24 (field test: a force-stopped relay kept its multicab on other maps). A marker is Live
// while its last position is at most COVERAGE_LIVE_MAX_AGE_S old: two send intervals
// (POSITION_SEND_INTERVAL_S is 30 s), so one lost packet does not grey it. Estimated up to
// GHOST_MAX_AGE_S, Stale (greyed at its last fix) up to COVERAGE_STALE_MAX_AGE_S, then removed from
// every map, list and tracking panel. The server hides the same rows and closes the relay session
// after that age (VEHICLE_GONE_S, app_config.vehicle_gone_s).
export const COVERAGE_LIVE_MAX_AGE_S = 60;
export const COVERAGE_STALE_MAX_AGE_S = VEHICLE_GONE_S;
export const LIVE_UI_REFRESH_INTERVAL_S = 5;

// --- CF1 coverage fallbacks (PRD 7.3 as amended 2026-10-17; 2026-11-24: Estimated up to 2 minutes, was 5)
// Estimated markers: a vehicle silent from COVERAGE_LIVE_MAX_AGE_S up to this age is drawn where it
// probably is, moved along its line at its recent speed (dead reckoning), faded, labelled
// "Estimated" and without an ETA. Older Stale vehicles stay greyed at their last fix.
export const GHOST_MAX_AGE_S = 120;
// The speed it is moved at: the median of its speeds over ETA_SAMPLE_WINDOW_S before its last
// packet, capped here; it is not moved when stopped or under STATIONARY_SPEED_KMH
export const GHOST_MAX_SPEED_KMH = 40;
// It is never moved further than this along its line, and never past the line's end (2026-11-24: 1 km,
// as the Estimated window is now 2 minutes: 40 km/h for 2 minutes is 1.3 km)
export const GHOST_MAX_DISTANCE_KM = 1;
// While an Estimated marker shows, positions are worked out this often (the live feed ticks every
// LIVE_UI_REFRESH_INTERVAL_S), so the marker glides instead of jumping
export const GHOST_TICK_MS = 1000;
// Smart alternatives: a route sharing a stop with the empty one, passing within MAX_WALK_PER_LEG_M
// of the commuter, with a Live vehicle within this distance of them (or of a shared stop)
export const ALTERNATIVE_NEARBY_M = 2000;

// --- CA1 assistant (PRD 19.5): no model; rules over the data on the phone (CA1.1: online only)
// The best match is answered at once; "Did you mean" chips offer at most this many places in all
export const ASSISTANT_CHOICES_MAX = 3;
// A name typed in part that fits several different places as well ("robinsons") is asked about
// first, with at most this many places to pick from
export const ASSISTANT_ASK_CHOICES_MAX = 5;
// Places looked at when matching a name in a question
export const ASSISTANT_SEARCH_LIMIT = 8;
// The longest question that can be typed
export const ASSISTANT_INPUT_MAX_CHARS = 120;
// A trip's two ends closer than this are the same place: there is nothing to ride (and places this
// close are offered as one choice)
export const ASSISTANT_SAME_PLACE_M = 50;
// CA1.1 typo matching, used only when no name starts with what was typed: a typed word of at least
// ASSISTANT_FUZZY_MIN_CHARS letters may differ from a word of the name by this many letters
// (inserted, removed or changed); words up to ASSISTANT_FUZZY_SHORT_CHARS letters by one only
export const ASSISTANT_FUZZY_MAX_EDITS = 2;
export const ASSISTANT_FUZZY_SHORT_CHARS = 5;
export const ASSISTANT_FUZZY_MIN_CHARS = 4;
// A typed word of at least ASSISTANT_KEYWORD_MIN_CHARS letters that is one letter off a single from or
// to marker ("paingln", "gikn") is read as that marker, so a typo does not lose the destination
export const ASSISTANT_KEYWORD_MIN_CHARS = 4;
export const ASSISTANT_KEYWORD_MAX_EDITS = 1;
// CA1.1 conversation kept on the phone: the newest questions (each with its answer), none older
// than this; there is no manual clear (Emjay, 2026-10-22)
export const ASSISTANT_HISTORY_MAX = 50;
export const ASSISTANT_HISTORY_MAX_AGE_MIN = 60;

// --- Username (PRD 19 D7; the same rule as set_username in the migration)
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
// ST2-B: the suggested username (a word pair and this many digits), retried if a pair is not allowed
export const USERNAME_SUGGEST_DIGITS = 3;
export const USERNAME_SUGGEST_ATTEMPTS = 5;
// ST2-B: places listed in the introduction before "Show more"
export const ONBOARDING_PLACES_PREVIEW = 5;
// D7 blocklist, checked on the phone (any case): names no one may take, and words no name may
// contain. A small English list for now; Emjay supplies the full English and Cebuano lists before
// any public release.
export const USERNAME_RESERVED: readonly string[] = [
  'admin', 'administrator', 'anonymous', 'commuter', 'deleted', 'demo', 'mod', 'moderator', 'null',
  'official', 'root', 'staff', 'support', 'system', 'team', 'tunton', 'undefined',
];
export const USERNAME_BLOCKED_WORDS: readonly string[] = [
  'bitch', 'cunt', 'faggot', 'fuck', 'nazi', 'nigga', 'nigger', 'pussy', 'shit', 'slut', 'whore',
];

// --- Tracking one vehicle and its ETA (L2; PRD 19.2 D9, plan decision 17). ETA = distance along the
// line to the boarding point / moving speed, plus a stop allowance per km. The distance is still
// known when the ETA is hidden, so arrival and the distance alerts keep working.
// Phase 2 (field test on a real multicab; docs/APP_CHANGES_PLAN.md, owner 2026-11-22): stops at
// stops, lights and traffic delayed arrival. The moving speed is the mean of the speeds of
// STATIONARY_SPEED_KMH or more in the last ETA_MOVING_WINDOW_S, so a stop no longer drags it down or
// hides the ETA (the old rule hid it under 5 km/h); at least ETA_MIN_SAMPLES of them are needed.
// ETA_STOP_ALLOWANCE_S_PER_KM adds the time lost on the way: a starting guess of about one unloading
// stop or red light a km at 30 s each, to be tuned with the field test log's ETA error.
export const ETA_MOVING_WINDOW_S = 300;
export const ETA_STOP_ALLOWANCE_S_PER_KM = 30;
export const ETA_MIN_SAMPLES = 2;
// Dead reckoning (CF1) still uses the recent speeds of this window
export const ETA_SAMPLE_WINDOW_S = 90;
// Relay details only (CA1.1): the minutes left are hidden while the rider's own speed is under this
export const ETA_MIN_SPEED_KMH = 5;
// PRD 19.4 (Emjay, 2026-10-08: back from B2's 60 km to the PRD value)
export const ETA_MAX_KM = 10;
// "Alert near arrival" fires once when the ETA drops to this (in-app banner and a short vibration)
export const TRACK_ALERT_ETA_S = 120;
// B2: in-app alerts (a toast and a short vibration) as the tracked multicab comes within each of these
export const TRACK_DISTANCE_ALERTS_M = [1000, 500, 250, 100] as const;
// CA1.1: a red dot on the Map tab while the tracked multicab is this close (the first alert's distance)
export const TRACK_NEAR_BADGE_M = 1000;
// B2: tracking ends by itself when the multicab is this close to the commuter's boarding point, or
// when it passed between two readings (the last reading within TRACK_ARRIVED_PASS_M, then a jump
// of more than that: it has gone by and is counting to its next time round)
export const TRACK_ARRIVED_M = 50;
export const TRACK_ARRIVED_PASS_M = 200;
// 2026-11-24 (field test: a rider tracking the multicab they were in saw about 6 km): the tracker
// within TRACK_HERE_M of the multicab is shown "Here" (0 min), and a pass of the tracker up to this far
// behind the multicab along its line counts as reached, never as a whole loop away
export const TRACK_HERE_M = 50;
// How long an in-app toast stays on screen
export const TOAST_VISIBLE_MS = 4000;
// The Notifications page keeps this many of the newest notices
export const NOTIFICATIONS_KEEP = 30;
// Other vehicles fade to this while one is tracked
export const TRACK_OTHERS_OPACITY = 0.35;
// Owner, 2026-11-26: the Map tells which multicabs will pass the commuter. Within ON_ROUTE_ROAD_M of
// a route's road the commuter counts as on that route (the same distance as a check-in near the
// route, CHECKIN_LINE_M); its multicabs that already passed them fade to PASSED_OPACITY (on a loop
// they come round again, so they stay on the map) and the route list counts those still coming.
export const ON_ROUTE_ROAD_M = 40;
export const PASSED_OPACITY = 0.35;
// Demo mode: the commuter waits at this stop, until "Use my location" (G0) gives a real position
export const DEMO_COMMUTER_STOP_CODE = 'SMB';

// My Rides keeps this many recent rides (from "I boarded" at check-in, later from relay reports)
export const RECENT_RIDES_MAX = 5;

// --- Live vehicles from the database (L1)
// Speeds kept per vehicle for the stopped check and the moving-speed ETA (at least ETA_MOVING_WINDOW_S)
export const LIVE_SPEED_HISTORY_S = 300;
// Lines within this much of the nearest are compared by heading (two-way roads share a street)
export const LIVE_LINE_TIE_M = 30;
// The line's direction is read over this distance around the snapped point
export const LIVE_HEADING_PROBE_M = 20;
// The whole route is read again this often, in case a Realtime change was missed. Also read again
// whenever the Realtime channel rejoins after a drop. Was 30 s: with one subscription per route in
// the All routes view, that alone came near the measured 425.5 KB per hour (ISO step 13, 2026-11-22)
export const LIVE_RELOAD_INTERVAL_S = 120;
// Development simulator (scripts/sim-ingest.ts): one packet per vehicle this often
export const SIM_INGEST_INTERVAL_S = 5;

// --- Offline buffer (PRD 8.4, T1). A broadcasting phone keeps its newest OFFLINE_BUFFER_SIZE positions
// on the phone until the server has them (at most TELEMETRY_BATCH_MAX_POINTS, all sent as one batch).
// A failed send is tried again after TELEMETRY_RETRY_MIN_S, doubling up to TELEMETRY_RETRY_MAX_S.
export const OFFLINE_BUFFER_SIZE = 60;
export const TELEMETRY_RETRY_MIN_S = 5;
export const TELEMETRY_RETRY_MAX_S = 60;
// The seats taken a relay's seat answer is sent as: the middle of each occupancy band below
export const RELAY_SEATS_BY_TIER = { green: 2, yellow: 6, amber: 10, red: 15 } as const;

// --- Occupancy, by seats taken (PRD 7.3). The capacity is one of the server values above.
// Owner, 2026-11-26: four levels of four seats each on 17 seats (the front seat counted): 0 to 4,
// 5 to 8, 9 to 12, 13 to 17
export const OCCUPANCY_GREEN_MAX_TAKEN = 4;
export const OCCUPANCY_YELLOW_MAX_TAKEN = 8;
export const OCCUPANCY_AMBER_MAX_TAKEN = 12;

// --- Fare (PRD 12.4)
// Source: LTFRB PUJ General Fare Guide (traditional PUJ), effective September 28, 2026. Add-on method:
// P14.00 for the first 4 km, P2.00 per succeeding km; discounted P11.20 and P1.60; rounded to the
// nearest P0.25. Update these values and bump ROUTE_DATA_VERSION when a new fare order is issued.
// These are the defaults the seed writes into each route row; the fare engine reads the row.
// 2026-10-22 (Emjay): the traditional jeepney rate (LTFRB), ₱14.00 for the first 4 km (was ₱15.00);
// ₱2.00 per further km and the 20% discount unchanged. A change here needs ROUTE_DATA_VERSION bumped.
// 2026-12-01: checked against all 50 rows of the guide (src/shared/__tests__/fareGuide.test.ts).
export const FARE_BASE_PHP = 14.0;
export const FARE_BASE_KM = 4.0;
export const FARE_PER_KM_PHP = 2.0;
export const FARE_DISCOUNT_MULTIPLIER = 0.8;
export const FARE_REGULAR_MULTIPLIER = 1.0;
// The guide rounds to the nearest ₱0.25 (PRD 7.2). Set to null for no rounding.
export const FARE_ROUNDING_STEP_PHP: number | null = 0.25;
// Distances are rounded to this many decimals of a km before the per-km ceiling,
// so floating-point noise cannot add a kilometre.
export const FARE_DISTANCE_DECIMALS = 6;

export const CLASSIFICATIONS = ['regular', 'student', 'senior', 'pwd'] as const;
export type Classification = (typeof CLASSIFICATIONS)[number];
export const FARE_DISCOUNTED_CLASSES: readonly Classification[] = ['student', 'senior', 'pwd'];

// --- Routing (PRD 7.2, 3.3)
export const MAX_WALK_PER_LEG_M = 500;
// Check-in card: "2 min walk" from the distance, at an unhurried 80 m a minute (about 4.8 km/h)
export const WALK_SPEED_M_PER_MIN = 80;
// Best match (Emjay, 2026-10-26): routes are ranked by door-to-door minutes first, with the ride at
// this average multicab speed; trips within RANK_TIME_TIE_MIN of the quickest count as equal, and
// then the free seats on multicabs still coming decide
export const RANK_RIDE_SPEED_KMH = 18;
export const RANK_TIME_TIE_MIN = 3;
// A tapped point is named after a map place this close ("VALLEN ONE"), or "Near" a stop or place
// within PIN_NAME_NEAR_M; farther than that it is a "Pinned point" (Emjay, 2026-10-26)
export const PIN_NAME_AT_M = 30;
export const PIN_NAME_NEAR_M = 250;
// A map tap this close to a shown stop picks that stop, so a tap just beside its small dot still
// snaps to it instead of naming a map place next to it (Emjay, 2026-10-27)
export const STOP_TAP_SNAP_M = 40;
// The walk to and from the multicab is drawn along the streets (Emjay, 2026-10-26) when both of its
// ends are within this distance of a street; otherwise it is drawn as a straight line
export const WALK_SNAP_MAX_M = 150;
// A walk may start or end on any street up to this much farther than the nearest one, so a point at a
// dead end can step to a street a few metres away; steps off the streets count this many times their
// length (Emjay, 2026-10-26)
export const WALK_SNAP_CHOICE_M = 20;
export const WALK_OFFSTREET_FACTOR = 2;
// The walk to and from the multicab ends where a street first comes this close to the route line
// (the drawn route and the street need not lie exactly on each other), searched up to this much
// walking
export const WALK_ROUTE_REACH_M = 20;
export const WALK_SEARCH_MAX_M = 3000;
// The walk may meet the ridden line up to this far before or after the planned boarding (or
// alighting) point; the ride is then drawn from where it meets the line
export const WALK_ROUTE_WINDOW_M = 1000;
// B3: an in-app reminder this long into a check-in, when the Check-in tab is not in front
export const CHECKIN_REMINDER_MIN = 5;
// B3: the "Safe travel" card after "I boarded" stays this long, then the card goes back to stations
export const CHECKIN_FAREWELL_S = 6;
export const ROUTING_P95_BUDGET_MS = 250;

// --- Route data checks (seeding now, the import script later)
// A stop is listed on a line only if it lies within the maximum distance of it
export const ROUTE_STOP_WARN_DISTANCE_M = 50;
export const ROUTE_STOP_MAX_DISTANCE_M = 150;
// RR3 (Emjay, 2026-10-08): a listed stop farther than ROUTE_STOP_MAX_DISTANCE_M from its route but
// within this is moved onto the nearest point of the line; one farther still is left out until its
// coordinates are corrected
export const ROUTE_STOP_SNAP_MAX_M = 500;
// CA3 (Emjay, 2026-10-30): two ways to check in. At a stop: within CHECKIN_STOP_MAX_M of it.
// Near the route: within CHECKIN_LINE_M of a pinged route's line, counted as "near" the nearest stop
// of those routes. The check-in ends by itself once the phone leaves: farther than CHECKIN_STOP_MAX_M
// from the stop, or CHECKIN_LEAVE_M from where a near check-in was made, for CHECKIN_LEAVE_READINGS
// GPS readings in a row (one jumpy reading does not end it).
export const CHECKIN_LINE_M = 40;
// Emjay, 2026-11-02: one check-in, no choice. Within this of a stop it counts at the stop; farther,
// on the route, it counts near the nearest stop (shared/checkin/geofence findCheckInSpot).
export const CHECKIN_AT_STOP_M = 40;
export const CHECKIN_STOP_MAX_M = 300;
export const CHECKIN_LEAVE_M = 70;
export const CHECKIN_LEAVE_READINGS = 2;
export const ROUTE_SIMPLIFY_TOLERANCE_M = 5;
// Route import (RR1, scripts/import-route.ts). Run on the PC, never at app runtime.
// A line with more points than this after simplification is reported
export const ROUTE_MAX_POINTS_PER_LINE = 1500;
// Points outside the map's tile bounds warn (more loudly beyond the first value); further
// outside than the second fails the import (Emjay, 2026-10-04: raised to 2 km for R5)
export const ROUTE_IMPORT_WARN_OUTSIDE_M = 1000;
export const ROUTE_IMPORT_FAIL_OUTSIDE_M = 2000;
// A line whose start and end are this close is a loop
export const ROUTE_LOOP_CLOSE_M = 100;
// R4 (closes_back): the traced line ends where it passed earlier when its end is this close to an
// earlier pass, at least ROUTE_CLOSE_BACK_MIN_GAP_M before the end
export const ROUTE_CLOSE_BACK_M = 30;
export const ROUTE_CLOSE_BACK_MIN_GAP_M = 1000;
// RR2 trim: a leg is cut at its trim point (the terminal) only if the point lies this close to the
// line and the part beyond it is longer than the second value (Emjay, 2026-10-05)
export const ROUTE_TRIM_MAX_OFFSET_M = 150;
export const ROUTE_TRIM_MIN_TAIL_M = 300;
// RR3 loop report: a self-overlap is the line coming back within the first value of a part at least
// the second value earlier; a near return (a block loop such as R. Calo, T. Sanchez, M. Calo) comes
// back within the third value of a part at least the fourth value earlier. Loops longer than the
// last value are listed for Emjay's confirmation; none fails the import.
export const ROUTE_OVERLAP_M = 20;
export const ROUTE_OVERLAP_MIN_GAP_M = 150;
export const ROUTE_NEAR_RETURN_M = 300;
export const ROUTE_NEAR_RETURN_MIN_GAP_M = 600;
export const ROUTE_LOOP_CONFIRM_M = 400;
// Stops reported per leg when they lie this close to it
export const ROUTE_STOP_REPORT_M = 150;
// Separate pieces of one line are joined only when the gap between them is at most this
export const ROUTE_SEGMENT_JOIN_M = 20;
// Coordinates must be near Butuan: longitude about 125 and latitude about 9, within this many degrees
export const ROUTE_EXPECTED_LON = 125.5;
export const ROUTE_EXPECTED_LAT = 9;
export const ROUTE_EXPECTED_SPREAD_DEG = 1;

// --- Local database start-up
// If the database is still locked by a previous start of the app, wait and try again this many times
export const DB_LOCK_RETRY_ATTEMPTS = 10;
export const DB_LOCK_RETRY_DELAY_MS = 500;

// --- Offline map (PRD 7.2)
// How far the map may zoom in past the tile set's last zoom level by stretching its tiles
// The OpenStreetMap credit shows in full this long when a map opens, then folds into an (i) button
export const MAP_ATTRIBUTION_SHOW_S = 5;
export const MAP_OVERZOOM_LEVELS = 4;
// LB1a glyph proof: in development builds only, print one test label ("Butuan") at the city centre.
// Off except while checking the offline fonts (passed 2026-10-05); real labels come with LB1b.
export const MAP_LABEL_PROOF_DEV = false;

// --- Map labels (LB1b; docs/LABELS_PLAN.md §3). Labels sit under the route lines and dim while a
// route is selected. "Map labels" in Settings, on by default, removes them when off.
export const LABEL_CITY_MIN_ZOOM = 11;
export const LABEL_BARANGAY_MIN_ZOOM = 13;
export const LABEL_MAJOR_ROAD_MIN_ZOOM = 13;
export const LABEL_STREET_MIN_ZOOM = 15;
// ST2-C3: building and other place names (schools, banks, churches ...) when zoomed in to the street
export const LABEL_POI_MIN_ZOOM = 16;
// Place names give way to streets when zoomed in: city names hide from 14, barangay names from 16
export const LABEL_CITY_MAX_ZOOM = 14;
export const LABEL_BARANGAY_MAX_ZOOM = 16;
export const LABEL_DIMMED_OPACITY = 0.5;
export const MAP_LABELS_DEFAULT = true;

// ST2-D: the tips tour starts this long after the Map tab first shows, once the map and cards are laid out
export const TOUR_START_DELAY_MS = 1200;

// --- Route lines on the map (UX3; PRD 7.2: other routes fade to 8% opacity)
// Lines are drawn only for a selected route; routes that are not selected are drawn this faint
export const UNSELECTED_ROUTE_OPACITY = 0.08;

// --- Demo mode (AF2, AF3; docs/APP_FEEL_PLAN.md). Simulated data on the phone only, always labelled
// "Demo". Emjay, 2026-10-04: on by default for the prototype and the panel; a Settings row turns it off.
export const DEMO_MODE_DEFAULT = true;
// One seed gives the same vehicles, speeds, stops and seats every time
export const DEMO_SEED = 20261004;
export const DEMO_VEHICLES_MIN_PER_ROUTE = 2;
export const DEMO_VEHICLES_MAX_PER_ROUTE = 3;
export const DEMO_SPEED_MIN_KMH = 15;
export const DEMO_SPEED_MAX_KMH = 35;
// B2: short stops, so demo vehicles keep moving like a multicab picking up and dropping off
export const DEMO_STOP_MIN_S = 8;
export const DEMO_STOP_MAX_S = 20;
// At a terminal, where a leg drives on into the next, the wait is longer, as real multicabs do
// (long enough to show Stopped, PRD 7.3)
export const DEMO_TERMINAL_MIN_S = 50;
export const DEMO_TERMINAL_MAX_S = 90;
// A route with no stops (R3, R5) stops this often along its line
export const DEMO_STOP_SPACING_KM = 1.2;
// Seats taken change by at most this many at each stop
export const DEMO_SEAT_CHANGE_MAX = 4;
// One vehicle per route sends for this long, then is silent for this long (Live, Stale, No data), then repeats
export const DEMO_SILENT_SEND_S = 60;
export const DEMO_SILENT_GAP_S = 660;
// CF1: routes with no demo vehicles, so the coverage nudge and the alternative chip can be seen
export const DEMO_EMPTY_ROUTES: readonly string[] = ['R14'];
// At the end of a leg a vehicle drives on to the route's next leg when it starts within this
// distance; otherwise it lays over (shown as Stopped), then starts its trip again from the first leg
export const DEMO_LEG_JOIN_M = 300;
export const DEMO_LAYOVER_S = 30;
// Around that restart the marker is hidden this long on each side, so it never slides across the map
export const DEMO_RESTART_FADE_S = 1;
// How often demo positions are refreshed on screen
export const DEMO_TICK_MS = 1000;
// NM1 with demo data: the demo multicabs' stop passages are worked out from their positions this often
export const DEMO_PASSAGE_SAMPLE_S = 5;
// NM1 (PRD 10.4): at night stop-level updates show at least this late (server: app_config.night_feed_delay_min)
export const NIGHT_FEED_DELAY_MIN = 2;
// Speeds kept per vehicle for the stopped check, this far apart
export const DEMO_SPEED_SAMPLE_S = 5;
// Phase 2: older demo speeds, back to ETA_MOVING_WINDOW_S, are sampled this sparsely (fewer position look-ups)
export const DEMO_SPEED_SAMPLE_FAR_S = 30;
// Demo feed (Crowdsource tab, restyle): one slot of this many minutes holds 0 to DEMO_FEED_SLOT_MAX posts
export const DEMO_FEED_SLOT_MIN = 6;
export const DEMO_FEED_SLOT_MAX = 2;
// Demo check-in counts (C1): other people waiting at a station, 0 to this many, new every slot
export const DEMO_CHECKIN_OTHERS_MAX = 3;
export const DEMO_CHECKIN_SLOT_MIN = 5;
// Development stress setting: this many demo markers on the selected route (PRD 13: 55 FPS with 50)
export const DEMO_STRESS_MARKERS = 50;
export const DEMO_STRESS_DEV = false;

// --- Bottom sheet over the map (docs/DESIGN.md "Layout Principles")
// Visible height of the sheet at each snap point: a fixed peek, then shares of the screen height
export const SHEET_PEEK_DP = 72;
export const SHEET_HALF_FRACTION = 0.4;
export const SHEET_EXPANDED_FRACTION = 0.9;
// A release faster than this (dp per second) moves to the next snap point in that direction
export const SHEET_FLICK_VELOCITY_DP_S = 500;

// --- Blue dot (PRD 7.3), from the partner's GPS work (merge of b21b0c1). BLUE DOT ONLY: how often
// the foreground position is refreshed for display. Nothing is sent; the relay send rule is
// POSITION_SEND_DISTANCE_M and POSITION_SEND_INTERVAL_S above.
export const BLUE_DOT_UPDATE_INTERVAL_S = 2;
export const BLUE_DOT_UPDATE_DISTANCE_M = 5;
// Zoom used when the camera follows the blue dot
export const MAP_FOLLOW_ZOOM = 16;
// CA1.1: the Map's + and - buttons zoom by this many levels a tap
export const MAP_ZOOM_STEP = 1;
// B8: skeletons show at least this long on a tab's first visit; longer on Crowdsource, Profile and
// Notifications, whose data comes over the network
export const SKELETON_MIN_MS = 400;
export const SKELETON_LONG_MS = 900;
// CA1.1: search results (My Rides, the relay's destination) shimmer this long after each change of
// the typed text, then fade in; the rows shown meanwhile
export const SEARCH_SKELETON_MS = 350;
export const SEARCH_SKELETON_ROWS = 3;
// B8: a route framed this recently is framed again when the cards over the map change size (the
// bottom card swaps as the route is picked), so it sits in the space they leave
export const MAP_REFIT_WINDOW_MS = 1500;
// ST2-C3: the camera stays over the offline tiles: the screen edge stops at the tile edge at any zoom
// (the limit follows the visible area, rounded to MAP_VIEW_STEP_DEG; MAP_VIEW_START_DEG is assumed
// across before the first camera report), and it zooms out no further than MAP_MIN_ZOOM (the whole
// route area on a phone).
export const MAP_VIEW_START_DEG = 0.1;
export const MAP_VIEW_STEP_DEG = 0.004;
export const MAP_MIN_ZOOM = 11.5;

// --- Verification window and check-in (PRD 10.2, 8.4, 7.5). The window's own values (V1a) are
// server values, re-exported above.
export const GPS_ACCURACY_GATE_RELAY_M = 30;
export const GPS_ACCURACY_GATE_CHECKIN_M = 25;
// V1a: a running relay's verification is looked at again this often when no new fix comes
export const VERIFY_CHECK_S = 5;
// G0: a fix older than this is stale and refused wherever the gates apply (PRD 10.3)
export const LOCATION_FIX_MAX_AGE_S = 30;
// G0: the version of the location consent notice; a new notice asks again (PRD 7.1, 15.1).
// 2 (owner, 2026-10-18, backlog 118): the notice names the Bluetooth search in Relay
export const LOCATION_CONSENT_VERSION = 3;
// G0: the development fake location source (emulator only): accuracies either side of both gates,
// and how old a "stale" fix is
export const FAKE_FIX_ACCURACY_OPTIONS_M = [10, 25, 28, 40] as const;
export const FAKE_FIX_DEFAULT_ACCURACY_M = 10;
export const FAKE_FIX_STALE_AGE_S = 120;
export const CHECKIN_RADIUS_M = 60;
// A check-in lasts this long (PRD 7.5). The 5-minute reminder arrives with notifications in G1.
export const CHECKIN_LIFETIME_S = 900;
export const CHECKIN_REMINDER_S = 300;
// CA1.1 (Emjay, 2026-10-22): "Did you board?" as soon as a Live multicab of a pinged route stands
// (under STATIONARY_SPEED_KMH) this close to the check-in's stop for this long, before the 5-minute
// reminder (which asks the same). Demo multicabs stand 8 to 20 s at a stop, and a quick stop to
// let someone on can be shorter still (Emjay, 2026-10-29: 10 s missed the short stops at Tiniwisan),
// so the dwell stays below DEMO_STOP_MIN_S with a tick to spare (a test checks it).
export const CHECKIN_BOARD_NEAR_M = 60;
export const CHECKIN_BOARD_DWELL_S = 5;

// --- Night Mode window (PRD 10.4). Setting only in v0.
export const NIGHT_MODE_START = '21:00';
export const NIGHT_MODE_END = '04:59';
export const NIGHT_MODE_TZ = 'Asia/Manila';

// --- Energy, feed and tracking (PRD 19, D1, D2, D14; SB1). The same values are the defaults of the
// server's app_config table, which is what the server enforces; these are for the app and the tests.
export const ENERGY_ENABLED_DEFAULT = false;
// ST2-D2: tracking one multicab costs Energy again, in the demo wallet too (Emjay, 2026-10-09: 1 per
// 30-minute session, PRD 11.1); the live switch is app_config.energy_enabled (20261012000000)
export const ENERGY_ENABLED_DEMO = true;
// The Energy balance, refill, history and earn lines. ST2-D: shown again (Emjay, 2026-10-09) so
// commuters see their balance grow as they check in and relay; tracking stays free (charging off, D1).
export const ENERGY_UI_VISIBLE = true;
export const ENERGY_WALLET_CAP = 5;
// CA1.1 (Emjay, 2026-10-22; server: 20261022000000_checkin_points): a check-in costs this much for each
// route pinged (pinging drivers may cost SMS money later); Energy comes back only by waiting (the
// passive refill) or a relay with GPS, the verified kind; a relay without GPS earns nothing (was 0.5).
// Every account starts with ENERGY_WELCOME (the full wallet).
export const ENERGY_GPS_REPORT = 1.0;
export const ENERGY_NO_GPS_REPORT = 0;
// RL2b (D10, Emjay 2026-10-23; server: 20261101000000_relay_energy): every relay has a verified
// beacon (RL2a), and each earns, with no daily limit: on the live map ENERGY_LIVE_REPORT, in
// Crowdsource ENERGY_FEED_REPORT. The two kinds above stay for the history of earlier relays.
export const ENERGY_LIVE_REPORT = 1.0;
export const ENERGY_FEED_REPORT = 0.5;
// Owner, 2026-11-26 (server: 20261126000002_seat_status, app_config.energy_seat_status): the seat
// status a rider gives as they get off earns this, once per relay
export const ENERGY_SEAT_STATUS = 0.5;
// RL2b: a multicab the rider relayed within this many hours is refused, even with others between
export const RELAY_SAME_VEHICLE_GAP_H = 3;
export const ENERGY_CHECKIN_ROUTE_COST = 0.3;
export const ENERGY_WELCOME = 5;
export const ENERGY_PASSIVE_AMOUNT = 1;
export const ENERGY_PASSIVE_INTERVAL_H = 12;
export const ENERGY_PASSIVE_DAILY_MAX = 2;
export const ENERGY_TRACKING_COST = 1;
export const TRACKING_SESSION_MIN = 30;
// SB2: the newest Energy history lines shown in Profile
export const ENERGY_HISTORY_LIMIT = 20;
// How often the refill countdown in the top bar and Profile updates
export const ENERGY_COUNTDOWN_TICK_S = 30;
// C1: how often the station counts reload while Check-in is open; RP1/N1: the feed lines read
// (read only while the Check-in tab is on screen; was 30 s before the data-use fix of 2026-11-22)
export const CHECKIN_COUNTS_REFRESH_S = 60;
export const FEED_READ_LIMIT = 50;
export const FEED_LIFETIME_MIN = 60;
// VS1 (Emjay, V3, 2026-10-29): a relay's "Loading passengers", "Heavy traffic" or "Not moving" shows
// on that multicab's marker while the relay is in the feed, for at most this long
export const VEHICLE_STATUS_RELAY_MAX_MIN = 10;
export const FEED_FLAG_HIDE_COUNT = 3;
// N1: the neutral author badges cycle through this many theme colours (PRD 19 D2)
export const FEED_BADGE_COLOR_COUNT = 6;
export const FEED_PHRASES = ['full', 'few_seats', 'not_moving', 'heavy_traffic', 'loading'] as const;
// B6: a relay names the nearest stop within this distance of the phone ("Near ..."), or none
export const FEED_STOP_NEAR_M = 500;
// B6: trust points for the Trusted badge: one per check-in and per relay nobody flagged (server:
// app_config.trust_badge_points)
export const TRUST_BADGE_POINTS = 5;
// B6: at most this many trust points a Manila day (server: app_config.trust_daily_max)
export const TRUST_DAILY_MAX = 3;

// MOD1 moderation (PRD 11.2, 11.3). The server's app_config holds the same values (migration
// 20261102000002); shared/moderation/rules.ts mirrors its rules. A flag needs an account
// FLAG_MIN_ACCOUNT_DAYS old (or the Trusted badge), at most FLAG_DAILY_MAX a day; it counts toward hiding
// only from an account FLAG_WEIGHT_MIN_AGE_H old that does not mostly flag one author. SUSPENSION_STRIKES
// strikes within SUSPENSION_WINDOW_DAYS suspend for SUSPENSION_DAYS; a strike lasts STRIKE_EXPIRY_DAYS
// and may be appealed within APPEAL_WINDOW_DAYS. One Merit point per MERIT_POINTS_PER trust points, at
// most MERIT_MAX, absorbs a strike. The Trust Level shows after TRUST_LEVEL_MIN_REPORTS reports.
export const FLAG_MIN_ACCOUNT_DAYS = 7;
export const FLAG_WEIGHT_MIN_AGE_H = 48;
export const FLAG_DAILY_MAX = 10;
export const STRIKE_EXPIRY_DAYS = 60;
export const SUSPENSION_STRIKES = 2;
export const SUSPENSION_WINDOW_DAYS = 30;
export const SUSPENSION_DAYS = 7;
export const APPEAL_WINDOW_DAYS = 30;
export const MERIT_POINTS_PER = 100;
export const MERIT_MAX = 3;
export const TRUST_LEVEL_MIN_REPORTS = 10;
export const FLAG_TAGS = ['false_location', 'spamming', 'not_a_puv'] as const;
export type FlagTag = (typeof FLAG_TAGS)[number];
export const APPEAL_MAX_CHARS = 500;
// Automatic moderation (owner, 2026-11-23; migration 20261123000000_auto_moderation.sql, whose
// app_config holds the same values): after a first suspension, BAN_STRIKES new strikes within
// SUSPENSION_WINDOW_DAYS ban the account. A ban is a suspension more than BAN_READS_AFTER_YEARS ahead
// (the server stores it BAN_YEARS ahead). The console's Moderation page lists flagged posts of the
// last MODERATION_LIST_DAYS. Only the rules suspend or ban; the admin may lift (owner, 2026-11-23).
export const BAN_STRIKES = 2;
// A flag sent from this phone is kept this long, so the report keeps its red flag after a restart
// (owner, 2026-11-23: the flagged card stays, marked Flagged, instead of disappearing)
export const FLAGGED_KEEP_H = 24;
export const BAN_YEARS = 100;
export const BAN_READS_AFTER_YEARS = 10;
export const MODERATION_LIST_DAYS = 7;
// RL1 (PRD 8.1 step 8): a relay with GPS ends as arrived in any of three ways (owner, 2026-11-25,
// after a field test where a multicab drove past the destination without stopping and the old
// 50 m for 60 s countdown never finished):
// - Reached: the rider's path between two readings comes within RELAY_ARRIVAL_REACHED_M of the
//   destination (the path, so a fast pass between two readings still counts).
// - Passed: after coming within RELAY_ARRIVAL_PASS_NEAR_M, the rider is RELAY_ARRIVAL_PASS_AWAY_M
//   farther than their closest, on RELAY_ARRIVAL_PASS_READINGS new readings in a row (one reading of
//   GPS jitter in a jam just before the stop does not end it). Walking away after getting off counts.
// - Stopped near: the rider stays within RELAY_ARRIVAL_RADIUS_M for RELAY_ARRIVAL_COUNTDOWN_S;
//   leaving that radius cancels the countdown.
export const RELAY_ARRIVAL_REACHED_M = 10;
export const RELAY_ARRIVAL_PASS_NEAR_M = 50;
export const RELAY_ARRIVAL_PASS_AWAY_M = 30;
export const RELAY_ARRIVAL_PASS_READINGS = 2;
export const RELAY_ARRIVAL_RADIUS_M = 25;
export const RELAY_ARRIVAL_COUNTDOWN_S = 10;
// Emjay, 2026-11-02: once, when the rider first comes within this of the destination, a toast and a
// vibration say to get ready to get off, before the arrival countdown above
export const RELAY_GET_OFF_WARN_M = 300;
// Tester note (2026-11-13): ride alerts that can wake a sleeping rider. The phone notification's
// channel and the in-app buzz use this pattern (milliseconds: wait, buzz, pause, buzz, ...); at the
// get-off point the in-app buzz repeats until "Got it", for at most GET_OFF_BUZZ_MAX_S
export const RIDE_ALERT_VIBRATION_MS = [0, 800, 400, 800, 400, 1200] as const;
export const GET_OFF_BUZZ_MAX_S = 30;
// RL1 (PRD 8.4): idle stop. Fixes that stay within RELAY_IDLE_RADIUS_M for RELAY_IDLE_MIN end the
// relay; RELAY_IDLE_TERMINAL_MIN within RELAY_TERMINAL_RADIUS_M of a terminal (the route's first and
// last stop until real terminals are listed, D3)
export const RELAY_IDLE_RADIUS_M = 30;
export const RELAY_IDLE_MIN = 20;
export const RELAY_IDLE_TERMINAL_MIN = 30;
export const RELAY_TERMINAL_RADIUS_M = 100;
// RL1 (PRD 8.4): after RELAY_SESSION_CAP_H the relay asks "Still riding?"; with no answer within
// RELAY_CAP_ANSWER_MIN it ends. Keep sharing starts the hours again.
export const RELAY_SESSION_CAP_H = 3;
export const RELAY_CAP_ANSWER_MIN = 5;
// RL1 (Emjay, D1, 2026-10-22): where multicabs wait long in traffic. Inside an active zone the idle
// clock is held, so a long red light or a jammed bridge (30 minutes to an hour) never ends a relay.
// A zone with one point is a traffic light or intersection: its queue reaches up to
// HIGH_TRAFFIC_LIGHT_RADIUS_M. A zone with two points is a jammed stretch of road: it counts within
// HIGH_TRAFFIC_STRETCH_RADIUS_M of the straight line between them.
// Owner, 2026-11-26: traffic cannot be predicted, so every zone is active in one Manila window,
// HIGH_TRAFFIC_HOURS, start and end minute included.
export const HIGH_TRAFFIC_LIGHT_RADIUS_M = 200;
export const HIGH_TRAFFIC_STRETCH_RADIUS_M = 150;
export const HIGH_TRAFFIC_HOURS: readonly [start: string, end: string] = ['15:30', '20:00'];
export const HIGH_TRAFFIC_ZONES: readonly {
  id: string;
  name: string | null;
  points: readonly { lat: number; lon: number }[];
}[] = [
  { id: 'HT1', name: null, points: [{ lat: 8.94764, lon: 125.540652 }] },
  { id: 'HT2', name: null, points: [{ lat: 8.947401, lon: 125.536297 }] },
  { id: 'HT3', name: null, points: [{ lat: 8.945686, lon: 125.531917 }] },
  { id: 'HT4', name: null, points: [{ lat: 8.943436, lon: 125.540321 }] },
  { id: 'RH1', name: null, points: [{ lat: 8.961681, lon: 125.602418 }] },
  // Emjay: the jam runs the whole Magsaysay Bridge, from RH2 to RH3 (about 1.1 km, straight)
  {
    id: 'RH2-RH3',
    name: 'Magsaysay Bridge',
    points: [
      { lat: 8.951828, lon: 125.553233 },
      { lat: 8.947254, lon: 125.544264 },
    ],
  },
  // Owner, 2026-11-26: from ACE Medical Center south to the intersection (about 860 m, straight).
  // Road works, so it may be removed later
  {
    id: 'RH4-RH5',
    name: null,
    points: [
      { lat: 8.932864, lon: 125.539602 },
      { lat: 8.925117, lon: 125.539613 },
    ],
  },
  // Owner, 2026-11-30: Macapagal Bridge has slight traffic (about 1 km, straight). Mostly trucks and
  // private vehicles use it; multicabs and motorcycles take Magsaysay Bridge
  {
    id: 'RH6-RH7',
    name: 'Macapagal Bridge',
    points: [
      { lat: 8.922008, lon: 125.549008 },
      { lat: 8.923294, lon: 125.558077 },
    ],
  },
];
// Phase 2 (field test, owner 2026-11-22): a short detour, such as a gas station or a blocked street.
// A position farther than SHORT_DETOUR_FROM_M from the route line is off the route (the line's 30 m
// snap plus GPS slack, as RELAY_STOP_AREA_M). Up to SHORT_DETOUR_MAX_M away and SHORT_DETOUR_MAX_MIN
// long it is allowed: the map keeps the multicab at its last position on the route and the Track view
// says ETA paused. Past either limit a relay ends. Hand-mapped zones are not used for this.
export const SHORT_DETOUR_FROM_M = 60;
export const SHORT_DETOUR_MAX_M = 300;
export const SHORT_DETOUR_MAX_MIN = 10;
// B4: how often the relay's limits are checked while it shares the location
export const RELAY_CHECK_S = 30;
// RL2a (Emjay, D10, 2026-10-23): a relay needs a verified multicab beacon. With none verified after
// RELAY_BEACON_WAIT_S the Relay form says no registered multicab was detected (it keeps listening).
export const RELAY_BEACON_WAIT_S = 15;
// RL2a (D10): the rider must be within ROUTE_SNAP_DISTANCE_M of the multicab's route line, or within
// RELAY_STOP_AREA_M of one of its stops (a terminal's parking may sit off the line)
export const RELAY_STOP_AREA_M = 60;
// RL2a (D12): a Crowdsource relay stays up while the phone says "still riding" every
// RELAY_HEARTBEAT_MIN; it lapses RELAY_POST_GRACE_MIN after the last one (the battery ran out), and
// a post that lapsed less than RELAY_POST_REVIVE_MIN ago (a dead zone) comes back on the next one.
// Server: app_config.relay_post_grace_min and relay_post_revive_min
export const RELAY_HEARTBEAT_MIN = 5;
// BT1 (PRD 8.3): riders relaying the same multicab on the live map heartbeat every BATON_HEARTBEAT_S;
// a Primary silent for RELAY_LIVENESS_S (the server's app_config.relay_liveness_s) is replaced. A rider
// leads only with PRIMARY_MIN_BATTERY_PCT or more battery, no battery saver and location on.
export const BATON_HEARTBEAT_S = 30;
export const RELAY_LIVENESS_S = 90;
export const PRIMARY_MIN_BATTERY_PCT = 30;
// Owner, 2026-11-26 (option c): the multicab card says whether a multicab's sharing passes the
// commuter's spot or ends before it. The server answers once per multicab per RELAY_REACH_ASK_MIN
// (app_config.relay_reach_ask_min; it also allows relay_reach_slack_m of walking); the phone keeps
// the answer as long and does not ask again.
export const RELAY_REACH_ASK_MIN = 15;
// DT1 (PRD 10.5): active detours are read again this often while the Map is open, and drawn dashed
// (dash and gap in line widths) at this width
export const DETOUR_REFRESH_MIN = 5;
export const DETOUR_DASH = [2, 1.5] as const;
export const DETOUR_WIDTH = 4;
// S10 field test log: at most FIELD_LOG_MAX_EVENTS kept; while recording a relay, the battery is read
// every FIELD_BATTERY_SAMPLE_MIN and a Bluetooth reading noted at most every FIELD_LOG_RSSI_EVERY_S
export const FIELD_LOG_MAX_EVENTS = 5000;
export const FIELD_BATTERY_SAMPLE_MIN = 5;
export const FIELD_LOG_RSSI_EVERY_S = 2;
// N1 (proposal 3.3.2.2): a position should reach the other phones' maps within this many seconds; the
// field test log's summary gives the share of live updates under it
export const FIELD_DELAY_TARGET_S = 5;
// V1b: during a relay the phone's activity recognition reports about this often
export const MOTION_SAMPLE_INTERVAL_MS = 5000;
export const RELAY_POST_GRACE_MIN = 15;
export const RELAY_POST_REVIVE_MIN = 30;
// RL2c (Emjay's D12, 2026-10-23): every relay is queued on the phone first and released (posted, or
// put on the live map) when exactly one beacon is heard and the rider has moved RELAY_QUEUE_RELEASE_M
// along the route line. It ends with nothing posted when no beacon is heard for
// RELAY_QUEUE_BEACON_GONE_S (the rider walked away), location goes off, or RELAY_QUEUE_MAX_MIN pass.
export const RELAY_QUEUE_RELEASE_M = 50;
export const RELAY_QUEUE_BEACON_GONE_S = 30;
export const RELAY_QUEUE_MAX_MIN = 30;
// How often a queued relay looks at the beacons and the position
export const RELAY_QUEUE_TICK_S = 2;
// B1 (PRD 8.5): during a relay, no background position for longer than this means the phone stopped
// Tunton, and the rider is shown how to keep it running
export const BACKGROUND_RELAY_GAP_MIN = 2;
// RL2a polish (Emjay, 2026-10-25): demo data has no beacons, so a moving demo multicab within
// DEMO_BEACON_RANGE_M of the rider counts as heard, after the Relay form has searched for
// DEMO_BEACON_FOUND_AFTER_S (demo only). Kept at ROUTE_SNAP_DISTANCE_M or less, so a multicab heard
// always leaves the rider on its route.
export const DEMO_BEACON_RANGE_M = 30;
export const DEMO_BEACON_FOUND_AFTER_S = 2;
// CA1.1 relay info: the rider and the destination count as on the route line within this distance
export const RELAY_PROGRESS_SNAP_M = 100;
// Asia/Manila is UTC+8 all year (no daylight saving).
export const MANILA_UTC_OFFSET_MIN = 480;

// --- Onboarding v2 and the greeting (PRD 19, D3 and D11)
// Asia/Manila hour at which each greeting period starts; night runs from the last to the first
export const GREETING_MORNING_START_H = 5;
export const GREETING_AFTERNOON_START_H = 11;
export const GREETING_EVENING_START_H = 17;
export const GREETING_NIGHT_START_H = 21;
// Preset avatars: ids 0 to AVATAR_COUNT - 1. A stated gender picks from its own set; no answer or
// "Prefer not to say" picks from all of them. ST2-C: Emjay's 16 illustrations, 10 male and 6 female.
export const AVATAR_COUNT = 16;
export const AVATAR_IDS_MALE: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
export const AVATAR_IDS_FEMALE: readonly number[] = [10, 11, 12, 13, 14, 15];
// ST2-C2: matches listed under From or To while typing in My Rides
export const PLACE_SEARCH_MAX_RESULTS = 6;
// Frequent destinations kept on the phone (decision 5)
export const FREQUENT_DESTINATIONS_MAX = 3;
// F5: badges from simple counts (PRD 19, D8); no ranking. The "first" badges need one.
export const BADGE_STOP_REGULAR_CHECKINS = 5;
export const BADGE_HELPING_HAND_REPORTS = 5;
export const BADGE_ROAD_REGULAR_REPORTS = 20;
// F3: a place saved from a map tap is named by its position, rounded to about 1 m
export const PLACE_ID_DECIMALS = 5;

// --- Connection (PRD 14: in a network outage live features pause with a visible banner). The app
// asks the server every CONNECTION_PROBE_S while live data is on; no answer in the timeout is offline.
export const CONNECTION_PROBE_S = 30;
export const CONNECTION_PROBE_TIMEOUT_MS = 5000;

// --- Privacy (PRD 15.1): the contact point for privacy questions and data requests (Emjay, 2026-10-08)
export const PRIVACY_CONTACT_EMAIL = 'emspar30@gmail.com';
// P1 (Emjay, 2026-10-30): the tester survey, opened from Menu, Give feedback. Empty hides the row.
export const FEEDBACK_FORM_URL = '';

// --- BLE (PRD 10.1, 12.4). Starting hypotheses, tuned by field experiments E1 and E2 (PRD 17.1).
export const RSSI_SMOOTHING_ALPHA = 0.3;
// 2026-11-24 (owner, field test: the multicab was sometimes slow to be heard): -75 dBm, was -65. A
// phone in a pocket or bag, or a body between the phones, kept the signal under -65 inside the multicab.
export const RSSI_PRESENCE_THRESHOLD_DBM = -75;
// The stronger of two beacons wins only if it leads by this much; otherwise ambiguous (PRD 10.1)
export const RSSI_MARGIN_DB = 8;
// A beacon is present after its smoothed signal stays above the threshold this long (PRD 10.1)
export const BEACON_PRESENCE_S = 3;
// 2026-11-24 (owner): a dip under the threshold up to this long does not restart the BEACON_PRESENCE_S
// count (a body passing between the phones); a longer one does
export const BEACON_DIP_GRACE_S = 2;
// DR2: a beacon not heard for this long is gone, whatever its last signal (hypothesis; E1)
export const BEACON_LOST_S = 10;
// The commuter app listens for this long once armed (PRD 8.1)
export const ARMED_SCAN_MIN = 15;
// Tester note (2026-11-13): the Relay panel keeps a found multicab through short signal drops, but
// lets it go once it has not been heard for this long (as a queued relay ends, RELAY_QUEUE_BEACON_GONE_S)
export const RELAY_PANEL_BEACON_GONE_S = 30;
// Tester note (2026-11-13): the Relay panel stops scanning after this long without hearing any
// multicab, to save battery, and offers Try again
export const RELAY_PANEL_SEARCH_S = 120;

// --- Driver beacon (PRD 8.2, 9.2; DR2, docs/IMPLEMENTATION_PLAN_DRIVER.md section 6.1). Not a secret:
// every Tunton beacon advertises this service UUID, so commuter phones can filter on it.
export const BEACON_SERVICE_UUID = '45ca985d-065a-488b-b652-af6ec6cf1b4e';
export const BEACON_PAYLOAD_VERSION = 1;
// The rotating code changes every slot; the server accepts the current slot plus or minus the tolerance
export const BEACON_SLOT_S = 60;
export const BEACON_SLOT_TOLERANCE = 1;
// Advertising settings passed to the native module (PRD 9.2: balanced, about 250 ms; power tuned in E1).
// The native module (BeaconAdvertiserService.kt) maps the mode to Android's interval: low_latency about
// 100 ms, balanced about 250 ms, low_power about 1 s; and the power: ultra_low about -21 dBm, low about
// -15 dBm, medium about -7 dBm, high about +1 dBm.
export type BeaconAdvertiseMode = 'low_latency' | 'balanced' | 'low_power';
export type BeaconTxPower = 'ultra_low' | 'low' | 'medium' | 'high';
export const BEACON_ADVERTISE_MODE: BeaconAdvertiseMode = 'balanced';
export const BEACON_TX_POWER: BeaconTxPower = 'medium';
// Phase 5 (owner, 2026-11-22; docs/APP_CHANGES_PLAN.md, battery test procedure): lower-power settings
// to try in a real multicab. At about 1 s a commuter phone scanning at low latency still hears about 3
// packets within BEACON_PRESENCE_S; inside a multicab (under 5 m) about -15 dBm should stay above
// RSSI_PRESENCE_THRESHOLD_DBM. Not the default: BEACON_LOW_POWER stays false until the retest passes,
// then turning it on needs only a new driver APK (no native change).
export const BEACON_ADVERTISE_MODE_LOW_POWER: BeaconAdvertiseMode = 'low_power';
export const BEACON_TX_POWER_LOW_POWER: BeaconTxPower = 'low';
export const BEACON_LOW_POWER = false;
// DR8: the commuter app scans at low latency while the Relay panel is open (the user is waiting on it)
export const BEACON_SCAN_MODE = 'low_latency';
// DR8: verify_beacon calls a user may make a minute (the migration repeats it; a test checks they agree)
export const BEACON_VERIFY_PER_MIN = 30;

// --- SMS protocol v2 (PRD 12.3)
export const SMS_MAX_AGE_MIN = 30;
export const SMS_STALE_HEATMAP_MIN = 15;
// Emjay, 2026-11-16: after a message saying nobody waits anywhere on the route, the worker sends nothing
// more until someone checks in, so the driver list stays calm ("Nobody waiting") this long before it
// warns that the counts are old
export const SMS_STALE_QUIET_MIN = 60;
export const SMS_SEQ_MODULUS = 10000;
// A sequence number is newer if it is 1 to this many ahead of the last one, modulo SMS_SEQ_MODULUS.
export const SMS_SEQ_NEWER_WINDOW = 5000;
// One text SMS holds 160 GSM-7 septets; a data SMS 140 bytes, less the 7-byte port header
// (DATA_SMS_MAX_BYTES is confirmed on the pilot carrier in DR5)
export const SMS_TEXT_MAX_SEPTETS = 160;
export const DATA_SMS_MAX_BYTES = 133;
// The driver app listens for data SMS on this port (not a well-known port)
export const DATA_SMS_PORT = 8901;

// --- Heatmap dispatch (PRD 9.6; the SMS worker, DR6). Per route, the worker sends when a stop's
// count changes by DISPATCH_MIN_CHANGE or more, when an empty stop gets someone (owner, 2026-10-15),
// when any stop's count goes down (owner, 2026-12-01),
// or every DISPATCH_INTERVAL_MIN while any count is above zero, and only between the operating hours (minutes after midnight, Asia/Manila).
// Owner, 2026-10-18: all day, so the app can be tested at any hour (Q6 was 05:00 to 21:00: 300 and 1260)
export const SMS_DISPATCH_MIN_CHANGE = 2;
export const SMS_DISPATCH_INTERVAL_MIN = 5;
export const SMS_OPERATING_START_MIN = 0;
export const SMS_OPERATING_END_MIN = 1440;
// CA2c (Emjay's D3, 2026-10-29): a change or a newly filled stop waits until this long after the
// route's last message (changes meanwhile go in the next one), so check-ins in and out cannot make
// the worker text a route every cycle
export const SMS_DISPATCH_MIN_GAP_S = 120;
// CA2c (D4): messages one gateway SIM may send in a Manila day. TODO(placeholder): 100 until Emjay
// confirms the SIM's or promo's real limit. Past SMS_GATEWAY_CAP_NEAR_SHARE of it a route is texted
// only on the interval; at the cap nothing more is sent that day and an ops alert is raised.
export const SMS_GATEWAY_DAILY_CAP = 100;
export const SMS_GATEWAY_CAP_NEAR_SHARE = 0.8;
// The gateway waits this long between two sends (PRD 16 risk 3: carrier spam filters). DR5's
// carrier test uses it; the gateway service in DR7 too.
export const GATEWAY_SEND_GAP_MS = 1500;

// --- SMS worker (DR6; docs/IMPLEMENTATION_PLAN_DRIVER.md section 7). The worker checks the counts
// every WORKER_CYCLE_S and reloads the driver phones (and their keys) when its list is older than
// WORKER_DEVICE_REFRESH_S. 2026-12-01 (owner): was 10 minutes, so a newly approved phone got nothing
// for up to 10 minutes and a replaced phone was still texted; now every cycle (under WORKER_CYCLE_S,
// so timing jitter cannot skip a reload).
export const WORKER_CYCLE_S = 30;
export const WORKER_DEVICE_REFRESH_S = 25;
// A queued message not sent within this is dropped: a stale count is worse than none (it must stay
// under SMS_MAX_AGE_MIN, or the driver phone would refuse it anyway)
export const SMS_OUTBOX_TTL_MIN = 10;
// The gateway has this long to report a message it took, before it goes back to the queue
export const SMS_CLAIM_LEASE_S = 120;
export const SMS_SEND_MAX_ATTEMPTS = 3;
// 2026-12-01 (owner): a notice ("approved", "retired") that fails is not given up after
// SMS_SEND_MAX_ATTEMPTS; it is tried again this long after each failure, until it expires
// (REGISTRATION_NOTICE_TTL_MIN). Migration 20261201000000_driver_retire_reach.sql.
export const SMS_NOTICE_RETRY_S = 300;
// The gateway's HTTP API: request bodies above this are refused; at most GATEWAY_PULL_MAX messages
// per pull; the gateway pulls every GATEWAY_PULL_S and sends a heartbeat every GATEWAY_HEARTBEAT_S
export const WORKER_BODY_MAX_BYTES = 4096;
export const GATEWAY_PULL_MAX = 10;
export const GATEWAY_PULL_S = 10;
export const GATEWAY_HEARTBEAT_S = 60;
// The gateway gives up waiting for Android's "sent" result after this (DR7)
export const GATEWAY_SENT_TIMEOUT_S = 30;
// DR7: when the worker cannot be reached, the gateway waits these steps before trying again (then
// stays at the last), and keeps this many recent events for its log screen
export const GATEWAY_BACKOFF_S = [10, 30, 60, 120] as const;
export const GATEWAY_EVENTS_MAX = 100;
// Health alerts (Q9: dashboard only), checked during the operating hours (now all day), at most one per kind per
// OPS_ALERT_QUIET_MIN: no gateway heartbeat for GATEWAY_HEARTBEAT_ALERT_MIN; more than
// GATEWAY_FAIL_ALERT_RATIO of the last hour's messages failed (once at least
// GATEWAY_FAIL_ALERT_MIN_MESSAGES were tried); 90 % of messages took more than SMS_LATENCY_P90_TARGET_S
// from queued to sent (PRD 13)
export const GATEWAY_HEARTBEAT_ALERT_MIN = 5;
export const GATEWAY_FAIL_ALERT_RATIO = 0.05;
export const GATEWAY_FAIL_ALERT_MIN_MESSAGES = 20;
export const SMS_LATENCY_P90_TARGET_S = 60;
export const OPS_ALERT_QUIET_MIN = 60;
// The worker's port when PORT is not set (the gateway's development setup code uses it)
export const WORKER_DEFAULT_PORT = 8787;

// --- Driver app (PRD 9.4; DR5). Waiting counts are shown in bands: 0, 1 to 4, 5 to 9, 10 or more.
export const HEATMAP_BAND_EDGES = [1, 5, 10] as const;
// Q5: exact numbers in the list (the map shows bands). Q11: bands only during Night Mode.
export const DRIVER_SHOW_EXACT_COUNTS = true;
export const DRIVER_NIGHT_BANDS_ONLY = true;
// Backlog 125: the driver home on a short phone (the HONOR X8c is 360 x 804 dp, the Xiaomi
// 2311DRK48G 406 x 904). Below this height the stale notice shows its title only and the plate card is
// tighter, so the stop list and the map keep their room
export const DRIVER_COMPACT_HEIGHT_DP = 860;
// The driver phone warns when its clock is off by more than this (PRD 8.2, 14)
export const CLOCK_DRIFT_WARN_S = 90;
// The clock estimate looks at the last few heatmap messages' carrier timestamps
export const CLOCK_DRIFT_SAMPLES = 5;
// DR5: the native inbox keeps this many heatmap messages until the app drains them (the oldest go
// first), and the admin screen lists this many recent results, accepted or not
export const DRIVER_INBOX_MAX = 50;
export const DRIVER_RECENT_LOG_MAX = 20;
// The driver's map (owner's decision 2026-10-14, replacing "no gestures"): it may be dragged and
// zoomed within the offline tiles; each zoom button moves this many levels, and from this many levels
// above the default view (the route framed) each stop shows its count instead of only its colour
export const DRIVER_MAP_ZOOM_STEP = 1;
export const DRIVER_MAP_DETAIL_ZOOM = 0.75;
// It zooms out no further than the default view (the route framed between the panels, worked out
// per screen) and in at most this many levels more
export const DRIVER_MAP_MAX_ZOOM_IN = 3;

// --- Provisioning (PRD 9.5; DR3, DR4). PROVISIONING_QR_TTL_MIN (how long a setup QR or a collected
// setup is accepted) and the driver registration values (PLATE_*, REGISTRATION_*) are server values,
// re-exported at the top of this file.
// Q12: the admin screens are behind a PIN of this many digits
export const ADMIN_PIN_DIGITS = 6;

// --- Driver registration in the driver app (DRG4; PRD 9.5). A request to the registration function
// gives up after this long (a weak signal at the cooperative); while it waits for approval, it asks
// for the status this often (and each time the app comes back to the screen).
export const DRIVER_REQUEST_TIMEOUT_MS = 20000;
export const REGISTRATION_STATUS_POLL_S = 60;
// The photos are taken at most this good (0 to 1); a photo over REGISTRATION_PHOTO_MAX_BYTES is retaken
export const REGISTRATION_PHOTO_QUALITY = 0.6;

// --- The admin console (DRG5; PRD 9.5, admin/). Its photo links work this long (the photos are shown
// once and enlarged from the page, so a link is not needed again); the review list reloads this
// often while the page is in view. The "approved" text waits for the gateway at most a day, then
// expires unsent (the setup can still be collected for REGISTRATION_SETUP_TTL_DAYS). A rejection
// reason is at most this long (the database keeps no more).
export const CONSOLE_PHOTO_LINK_TTL_S = 300;
// 2026-11-22: the admin activity list on the console's Settings page shows the newest this many
export const CONSOLE_LOG_ROWS = 50;
// Sign-up passwords: at least this long. Supabase Auth refuses shorter ones too (dashboard,
// Authentication, Email, Minimum password length: 8, set 2026-11-22 after the Security Advisor)
export const PASSWORD_MIN_LENGTH = 8;
// 2026-12-01 (owner): after this many wrong passwords in a row on the commuter app, Sign in waits
// this long. Counted on the phone (src/shared/auth/signInLock.ts); a right password clears the count.
export const SIGNIN_MAX_FAILURES = 5;
export const SIGNIN_LOCK_S = 60;
export const CONSOLE_REFRESH_S = 30;
// 2026-11-22 (weak-point fixes): the console signs out after this long without a click, key press,
// scroll or touch, so a console left open on a shared PC does not stay signed in. Checked this often.
export const ADMIN_IDLE_SIGNOUT_MIN = 20;
export const ADMIN_IDLE_CHECK_S = 30;
// 2026-11-22: authenticator apps the admin account may have (the first plus backups on other phones,
// so a lost phone does not lock the console). Supabase allows up to 10.
export const ADMIN_MAX_AUTHENTICATORS = 3;
export const REGISTRATION_NOTICE_TTL_MIN = 1440;
// 2026-12-01 (owner): with internet, the driver app asks the server this often (and when it opens)
// whether an admin retired the phone, in case the retire text never arrived
export const DRIVER_STATUS_CHECK_MIN = 30;
// 2026-12-01 (owner): the same check also takes the gateway numbers the server lists, at most this
// many, so a new gateway SIM reaches the driver phones without registering them again
export const DRIVER_GATEWAY_NUMBERS_MAX = 5;
export const REGISTRATION_REASON_MAX_CHARS = 200;
