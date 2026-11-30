// Owner, 2026-11-26 (option c): what the multicab card tells a would-be tracker about a shared
// multicab, without showing where any rider gets off.
// - boundFor: the last stop of the leg the multicab drives now (route data, public).
// - reachAsk: the metres by road from the multicab to the commuter, sent to the server, which answers
//   only whether the sharing passes that spot or ends before it.
// Pure: no React Native or Expo imports.

import { RELAY_REACH_ASK_MIN, ROUTE_STOP_MAX_DISTANCE_M } from '../config';
import { linePasses } from '../geo/line';
import type { DirectedLine, RouteStop } from '../routing/types';
import type { Eta } from '../tracking/eta';

const M_PER_KM = 1000;
const MS_PER_MIN = 60_000;

export type RelayReach = 'passes' | 'ends_before';

// The stop farthest along the multicab's current leg, among the route's stops; null without one
export function boundFor(lineId: string, lines: readonly DirectedLine[], stops: readonly RouteStop[]): RouteStop | null {
  const line = lines.find((candidate) => candidate.id === lineId);
  if (!line || line.coordinates.length === 0) return null;
  let best: { stop: RouteStop; km: number } | null = null;
  for (const stop of stops) {
    if (stop.routeCodes && !stop.routeCodes.includes(line.routeCode)) continue;
    for (const pass of linePasses(line.coordinates, stop, ROUTE_STOP_MAX_DISTANCE_M).passes) {
      if (!best || pass.chainageKm > best.km) best = { stop, km: pass.chainageKm };
    }
  }
  return best?.stop ?? null;
}

// The metres by road from the multicab to the commuter to ask about, or null when there is nothing
// to ask: it has passed the commuter, its line does not come near them, or it is a demo multicab
export function reachAsk(eta: Eta | null, demo: boolean): number | null {
  if (demo || !eta || eta.kind !== 'approaching') return null;
  return Math.round(eta.distanceKm * M_PER_KM);
}

// A kept answer is used until RELAY_REACH_ASK_MIN after it came (the server would repeat it)
export function reachFresh(answeredMs: number, nowMs: number): boolean {
  return nowMs - answeredMs < RELAY_REACH_ASK_MIN * MS_PER_MIN;
}
