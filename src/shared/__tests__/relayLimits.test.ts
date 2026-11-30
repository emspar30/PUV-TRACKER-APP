// RL1 (PRD 8.1, 8.4; Emjay's D1 to D3, 2026-10-22): how a relay with GPS ends by itself.

import {
  HIGH_TRAFFIC_LIGHT_RADIUS_M,
  HIGH_TRAFFIC_STRETCH_RADIUS_M,
  HIGH_TRAFFIC_ZONES,
  RELAY_ARRIVAL_COUNTDOWN_S,
  RELAY_ARRIVAL_PASS_NEAR_M,
  RELAY_ARRIVAL_RADIUS_M,
  RELAY_ARRIVAL_REACHED_M,
  RELAY_CAP_ANSWER_MIN,
  RELAY_CHECK_S,
  RELAY_GET_OFF_WARN_M,
  RELAY_IDLE_MIN,
  RELAY_IDLE_RADIUS_M,
  RELAY_IDLE_TERMINAL_MIN,
  RELAY_SESSION_CAP_H,
  SHORT_DETOUR_FROM_M,
  SHORT_DETOUR_MAX_M,
  SHORT_DETOUR_MAX_MIN,
} from '../config';
import type { LatLon } from '../geo/haversine';
import type { RelayBroadcast } from '../relay/broadcast';
import {
  activeZone,
  approachM,
  arrivalLeftS,
  askedWatch,
  askInMin,
  capDue,
  relayEnd,
  renewedWatch,
  startWatch,
  watchRelay,
  type RelayEnd,
  type RelayWatch,
} from '../relay/limits';

const S = 1000;
const MIN = 60_000;
const HOUR = 3_600_000;
// 10:00 and 17:00 in Manila (UTC+8)
const DAY = Date.UTC(2026, 9, 22, 2, 0, 0);
const RUSH = Date.UTC(2026, 9, 22, 9, 0, 0);
// About 111 m per 0.001 degree of latitude
const DEG_PER_M = 0.001 / 111;
const north = (from: LatLon, m: number) => ({ lat: from.lat + m * DEG_PER_M, lon: from.lon });

const DEST = { code: 'DST', name: 'Destination', lat: 8.99, lon: 125.6 };
// A spot on no zone, no terminal and far from the destination
const ROAD = { lat: 8.93, lon: 125.5 };
// A zone's point (its first point for a stretch of road)
const spot = (id: string, index = 0): LatLon => {
  const found = HIGH_TRAFFIC_ZONES.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found.points[index];
};
const BRIDGE = 'RH2-RH3';
const bridgeMiddle = { lat: (spot(BRIDGE, 0).lat + spot(BRIDGE, 1).lat) / 2, lon: (spot(BRIDGE, 0).lon + spot(BRIDGE, 1).lon) / 2 };
const session = (startedMs: number, terminals: LatLon[] = []): RelayBroadcast => ({
  mode: 'live',
  post: null,
  routeCode: 'R4',
  vehicleId: null,
  seatTier: 'green',
  destination: DEST,
  startedMs,
  startPoint: null,
  terminals,
});

// Looks at the position every RELAY_CHECK_S from fromMs to toMs, as the app's clock does; stops at the first end
function run(relay: RelayBroadcast, watch: RelayWatch, position: LatLon | null, fromMs: number, toMs: number) {
  let current = watch;
  for (let at = fromMs; at <= toMs; at += RELAY_CHECK_S * S) {
    current = watchRelay(current, relay, position, at);
    const end = relayEnd(relay, current, at);
    if (end) return { watch: current, end, atMs: at };
  }
  return { watch: current, end: null as RelayEnd | null, atMs: toMs };
}

// Feeds the positions in order, one new reading every 2 s from DAY
function ride(relay: RelayBroadcast, positions: LatLon[]) {
  let watch = startWatch(DAY);
  let end: RelayEnd | null = null;
  positions.forEach((position, index) => {
    if (end) return;
    watch = watchRelay(watch, relay, position, DAY + index * 2 * S);
    end = relayEnd(relay, watch, DAY + index * 2 * S);
  });
  return { watch, end };
}

describe('RL1 arrival: stopped near (the short countdown)', () => {
  const relay = session(DAY);

  it('starts within the radius and ends the relay after the countdown', () => {
    const at = north(DEST, RELAY_ARRIVAL_RADIUS_M - 1);
    const watch = watchRelay(startWatch(DAY), relay, at, DAY);
    expect(watch.arrivingSinceMs).toBe(DAY);
    expect(arrivalLeftS(watch, DAY + 4 * S)).toBe(RELAY_ARRIVAL_COUNTDOWN_S - 4);
    expect(relayEnd(relay, watch, DAY + (RELAY_ARRIVAL_COUNTDOWN_S - 1) * S)).toBeNull();
    expect(relayEnd(relay, watch, DAY + RELAY_ARRIVAL_COUNTDOWN_S * S)).toBe('arrived');
  });

  it('keeps its start while the rider stays, and leaving the radius cancels it', () => {
    const inside = watchRelay(startWatch(DAY), relay, north(DEST, 20), DAY);
    const still = watchRelay(inside, relay, north(DEST, 22), DAY + 3 * S);
    expect(still.arrivingSinceMs).toBe(DAY);
    // Out of the radius, but not far enough past the closest approach to count as passed
    const left = watchRelay(still, relay, north(DEST, RELAY_ARRIVAL_RADIUS_M + 10), DAY + 5 * S);
    expect(left.arrivingSinceMs).toBeNull();
    expect(arrivalLeftS(left, DAY + 5 * S)).toBeNull();
    expect(relayEnd(relay, left, DAY + 2 * MIN)).toBeNull();
    // Back inside: a new countdown
    expect(watchRelay(left, relay, north(DEST, 20), DAY + 8 * S).arrivingSinceMs).toBe(DAY + 8 * S);
  });
});

describe('RL1 arrival: reached (owner, 2026-11-25)', () => {
  const relay = session(DAY);

  it(`ends at once within ${RELAY_ARRIVAL_REACHED_M} m`, () => {
    expect(ride(relay, [north(DEST, 200), north(DEST, 60), north(DEST, RELAY_ARRIVAL_REACHED_M - 1)]).end).toBe('arrived');
    expect(ride(relay, [north(DEST, 200), north(DEST, 60), north(DEST, RELAY_ARRIVAL_REACHED_M + 5)]).end).toBeNull();
  });

  it('counts a fast pass with one reading on each side of the destination', () => {
    const watch = ride(relay, [north(DEST, 200), north(DEST, 40), north(DEST, -40)]);
    expect(watch.end).toBe('arrived');
    expect(approachM(DEST, north(DEST, 40), north(DEST, -40))).toBeLessThan(1);
  });
});

describe('RL1 arrival: passed (owner, 2026-11-25)', () => {
  // The road runs 30 m east of the destination (a pin set back from the road): the multicab passes
  // 30 m away and never comes within the reached distance
  const relay = session(DAY);
  const road = (northM: number) => ({ lat: DEST.lat + northM * DEG_PER_M, lon: DEST.lon + 30 * DEG_PER_M });

  it('ends after two readings well past the closest approach, without stopping', () => {
    const result = ride(relay, [road(300), road(100), road(0), road(-30), road(-60), road(-80)]);
    expect(result.end).toBe('arrived');
    expect(result.watch.closestM).toBeCloseTo(30, 0);
  });

  it('one jittery reading does not end it', () => {
    const watch = ride(relay, [road(100), road(20), road(-55), road(5)]).watch;
    expect(watch.awayReadings).toBe(0);
    expect(relayEnd(relay, watch, DAY + MIN)).toBeNull();
  });

  it('a clock tick on the same position is not a second reading', () => {
    const near = ride(relay, [road(100), road(0), road(-60)]).watch;
    expect(near.awayReadings).toBe(1);
    const tick = watchRelay(near, relay, road(-60), DAY + 30 * S);
    expect(tick.awayReadings).toBe(1);
    expect(relayEnd(relay, tick, DAY + 30 * S)).toBeNull();
  });

  it(`does not count a pass farther than ${RELAY_ARRIVAL_PASS_NEAR_M} m`, () => {
    const far = (northM: number) => ({ lat: DEST.lat + northM * DEG_PER_M, lon: DEST.lon + 80 * DEG_PER_M });
    const result = ride(relay, [far(300), far(0), far(-100), far(-200), far(-300)]);
    expect(result.end).toBeNull();
    expect(result.watch.closestM).toBeNull();
  });
});

describe('get off soon (Emjay, 2026-11-02)', () => {
  const relay = session(DAY);

  it('says so once, when the rider first comes within the distance', () => {
    const far = watchRelay(startWatch(DAY), relay, north(DEST, RELAY_GET_OFF_WARN_M + 200), DAY);
    expect(far.getOffSoon).toBe(false);
    const near = watchRelay(far, relay, north(DEST, RELAY_GET_OFF_WARN_M - 20), DAY + 30 * S);
    expect(near.getOffSoon).toBe(true);
    // Stepping back out and in again does not say it twice: it stays said
    const out = watchRelay(near, relay, north(DEST, RELAY_GET_OFF_WARN_M + 50), DAY + 60 * S);
    expect(out.getOffSoon).toBe(true);
  });

  it('is not said when the relay starts that close', () => {
    const start = watchRelay(startWatch(DAY), relay, north(DEST, RELAY_GET_OFF_WARN_M - 100), DAY);
    expect(start.getOffSoon).toBe(false);
    expect(watchRelay(start, relay, north(DEST, RELAY_GET_OFF_WARN_M - 150), DAY + 30 * S).getOffSoon).toBe(false);
  });
});

describe('RL1 idle stop', () => {
  it(`ends after ${RELAY_IDLE_MIN} min within ${RELAY_IDLE_RADIUS_M} m of one spot`, () => {
    const relay = session(DAY);
    const result = run(relay, startWatch(DAY), ROAD, DAY, DAY + HOUR);
    expect(result.end).toBe('idle');
    expect(result.atMs).toBe(DAY + RELAY_IDLE_MIN * MIN);
  });

  it('starts again when the rider moves more than the radius', () => {
    const relay = session(DAY);
    const first = run(relay, startWatch(DAY), ROAD, DAY, DAY + 15 * MIN);
    expect(first.end).toBeNull();
    // Jitter within the radius does not count as moving
    const jitter = watchRelay(first.watch, relay, north(ROAD, RELAY_IDLE_RADIUS_M - 5), DAY + 15 * MIN);
    expect(jitter.idle?.sinceMs).toBe(DAY);
    const moved = watchRelay(first.watch, relay, north(ROAD, RELAY_IDLE_RADIUS_M + 10), DAY + 15 * MIN);
    expect(moved.idle?.sinceMs).toBe(DAY + 15 * MIN);
  });

  it(`waits ${RELAY_IDLE_TERMINAL_MIN} min at a terminal (D3)`, () => {
    const relay = session(DAY, [north(ROAD, 50)]);
    const result = run(relay, startWatch(DAY), ROAD, DAY, DAY + HOUR);
    expect(result.end).toBe('idle');
    expect(result.atMs).toBe(DAY + RELAY_IDLE_TERMINAL_MIN * MIN);
  });

  it('without a position nothing changes', () => {
    const watch = startWatch(DAY);
    expect(watchRelay(watch, session(DAY), null, DAY + MIN)).toBe(watch);
  });
});

describe('RL1 high-traffic zones (D1; every zone 15:30 to 20:00 Manila, owner 2026-11-26)', () => {
  // About 110 km per degree of longitude this close to the equator (cos 8.93 degrees)
  const east = (from: LatLon, m: number) => ({ lat: from.lat, lon: from.lon + m / (111_320 * Math.cos((from.lat * Math.PI) / 180)) });
  const JAM = 'RH4-RH5';
  const jamMiddle = { lat: (spot(JAM, 0).lat + spot(JAM, 1).lat) / 2, lon: (spot(JAM, 0).lon + spot(JAM, 1).lon) / 2 };

  it('holds the idle clock in its hours, at every zone', () => {
    for (const zone of HIGH_TRAFFIC_ZONES) {
      expect(run(session(RUSH), startWatch(RUSH), spot(zone.id), RUSH, RUSH + 2 * HOUR).end).toBeNull();
    }
  });

  it('counts from 15:30 to 20:00 Manila only', () => {
    // 15:29, 15:30, 20:00 and 20:01 Manila
    expect(activeZone(spot('HT1'), Date.UTC(2026, 9, 22, 7, 29, 0))).toBeNull();
    expect(activeZone(spot('HT1'), Date.UTC(2026, 9, 22, 7, 30, 0))?.id).toBe('HT1');
    expect(activeZone(spot('HT1'), Date.UTC(2026, 9, 22, 12, 0, 0))?.id).toBe('HT1');
    expect(activeZone(spot('HT1'), Date.UTC(2026, 9, 22, 12, 1, 0))).toBeNull();
    const morning = run(session(DAY), startWatch(DAY), spot('HT1'), DAY, DAY + HOUR);
    expect(morning.end).toBe('idle');
    expect(morning.atMs).toBe(DAY + RELAY_IDLE_MIN * MIN);
  });

  it('a traffic light counts within its queue length', () => {
    expect(activeZone(north(spot('HT3'), HIGH_TRAFFIC_LIGHT_RADIUS_M - 10), RUSH)?.id).toBe('HT3');
    expect(activeZone(north(spot('HT3'), HIGH_TRAFFIC_LIGHT_RADIUS_M + 10), RUSH)).toBeNull();
    expect(activeZone(spot('HT4'), RUSH)?.id).toBe('HT4');
  });

  it('the Magsaysay Bridge counts along its whole length, not only at its ends', () => {
    expect(activeZone(spot(BRIDGE, 0), RUSH)?.name).toBe('Magsaysay Bridge');
    expect(activeZone(spot(BRIDGE, 1), RUSH)?.id).toBe(BRIDGE);
    // The middle is about 550 m from either end
    expect(activeZone(bridgeMiddle, RUSH)?.id).toBe(BRIDGE);
    // The bridge runs about 27 degrees off east, so a step north is about 0.89 of it across the bridge
    expect(activeZone(north(bridgeMiddle, 120), RUSH)?.id).toBe(BRIDGE);
    expect(activeZone(north(bridgeMiddle, 250), RUSH)).toBeNull();
    expect(activeZone(bridgeMiddle, DAY)).toBeNull();
    expect(run(session(RUSH), startWatch(RUSH), bridgeMiddle, RUSH, RUSH + HOUR).end).toBeNull();
  });

  it('the stretch from ACE Medical Center to the intersection counts along it, within its width', () => {
    // The middle is about 430 m from either end, farther than a light's queue
    expect(activeZone(jamMiddle, RUSH)?.id).toBe(JAM);
    expect(activeZone(east(jamMiddle, HIGH_TRAFFIC_STRETCH_RADIUS_M - 10), RUSH)?.id).toBe(JAM);
    expect(activeZone(east(jamMiddle, HIGH_TRAFFIC_STRETCH_RADIUS_M + 10), RUSH)).toBeNull();
  });

  it('the clock starts when the rider leaves the zone', () => {
    const relay = session(RUSH);
    const held = run(relay, startWatch(RUSH), spot('HT1'), RUSH, RUSH + HOUR);
    const away = north(spot('HT1'), HIGH_TRAFFIC_LIGHT_RADIUS_M + 100);
    const after = run(relay, held.watch, away, RUSH + HOUR, RUSH + 2 * HOUR);
    expect(after.end).toBe('idle');
    expect(after.atMs).toBe(RUSH + HOUR + RELAY_IDLE_MIN * MIN);
  });
});

describe('RL1 3-hour cap', () => {
  const capMs = RELAY_SESSION_CAP_H * HOUR;

  it('asks "Still riding?" after the cap, and ends with no answer', () => {
    const watch = startWatch(DAY);
    expect(capDue(watch, DAY + capMs - 1)).toBe(false);
    expect(capDue(watch, DAY + capMs)).toBe(true);
    const asked = askedWatch(watch, DAY + capMs);
    expect(capDue(asked, DAY + capMs + MIN)).toBe(false);
    expect(relayEnd(session(DAY), asked, DAY + capMs + (RELAY_CAP_ANSWER_MIN * MIN - 1))).toBeNull();
    expect(relayEnd(session(DAY), asked, DAY + capMs + RELAY_CAP_ANSWER_MIN * MIN)).toBe('capped');
  });

  it('Keep sharing starts the hours again', () => {
    const renewed = renewedWatch(askedWatch(startWatch(DAY), DAY + capMs), DAY + capMs + MIN);
    expect(relayEnd(session(DAY), renewed, DAY + capMs + 10 * MIN)).toBeNull();
    expect(capDue(renewed, DAY + capMs + MIN + capMs - 1)).toBe(false);
    expect(capDue(renewed, DAY + capMs + MIN + capMs)).toBe(true);
    expect(askInMin(renewed.capFromMs, DAY + capMs + MIN)).toBe(RELAY_SESSION_CAP_H * 60);
  });
});

describe('Phase 2: a short detour off the route', () => {
  // A route line running east from ROAD; north(ROAD, m) is m metres from it
  const LINE = [
    [ROAD.lon, ROAD.lat],
    [ROAD.lon + 0.02, ROAD.lat],
  ] as const;
  const withLine = (startedMs: number): RelayBroadcast => ({ ...session(startedMs), lines: [LINE.map(([lon, lat]) => [lon, lat] as [number, number])] });

  it('a stop on the route never ends the relay before the idle limit', () => {
    const relay = withLine(DAY);
    expect(run(relay, startWatch(DAY), ROAD, DAY, DAY + (RELAY_IDLE_MIN - 1) * MIN).end).toBeNull();
  });

  it(`continues off the route up to ${SHORT_DETOUR_MAX_M} m and ${SHORT_DETOUR_MAX_MIN} min`, () => {
    const relay = withLine(DAY);
    const gasStation = north(ROAD, SHORT_DETOUR_MAX_M - 50);
    const watch = watchRelay(startWatch(DAY), relay, gasStation, DAY);
    expect(watch.offRoute).toMatchObject({ sinceMs: DAY });
    expect(relayEnd(relay, watchRelay(watch, relay, gasStation, DAY + (SHORT_DETOUR_MAX_MIN * MIN - S)), DAY + (SHORT_DETOUR_MAX_MIN * MIN - S))).toBeNull();
  });

  it(`ends after ${SHORT_DETOUR_MAX_MIN} min off the route`, () => {
    const relay = withLine(DAY);
    const off = north(ROAD, SHORT_DETOUR_FROM_M + 40);
    const watch = watchRelay(startWatch(DAY), relay, off, DAY);
    const later = DAY + SHORT_DETOUR_MAX_MIN * MIN;
    expect(relayEnd(relay, watchRelay(watch, relay, off, later), later)).toBe('detour');
  });

  it(`ends at once farther than ${SHORT_DETOUR_MAX_M} m from the route`, () => {
    const relay = withLine(DAY);
    const far = north(ROAD, SHORT_DETOUR_MAX_M + 50);
    expect(relayEnd(relay, watchRelay(startWatch(DAY), relay, far, DAY), DAY)).toBe('detour');
  });

  it('back on the route clears the detour clock', () => {
    const relay = withLine(DAY);
    const off = watchRelay(startWatch(DAY), relay, north(ROAD, SHORT_DETOUR_FROM_M + 40), DAY);
    const back = watchRelay(off, relay, north(ROAD, 10), DAY + 5 * MIN);
    expect(back.offRoute).toBeNull();
    const again = watchRelay(back, relay, north(ROAD, SHORT_DETOUR_FROM_M + 40), DAY + 6 * MIN);
    expect(relayEnd(relay, again, DAY + 14 * MIN)).toBeNull();
  });

  it('a terminal off the line is on the route; a relay without lines has no detour check', () => {
    const terminal = north(ROAD, 200);
    const relay = { ...withLine(DAY), terminals: [terminal] };
    expect(watchRelay(startWatch(DAY), relay, terminal, DAY).offRoute).toBeNull();
    expect(watchRelay(startWatch(DAY), session(DAY), north(ROAD, 1000), DAY).offRoute).toBeNull();
  });
});
