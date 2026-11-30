// Owner, 2026-11-26: which multicabs will pass the commuter, for the Map's faded markers and the
// route list's counts. The commuter is on a route when within ON_ROUTE_ROAD_M of one of its legs;
// off every leg, nothing is said (no multicab is faded, no "coming" count).
// Pure: no React Native or Expo imports.

import { ON_ROUTE_ROAD_M } from '../config';
import type { LatLon } from '../geo/haversine';
import { projectOntoLine } from '../geo/line';
import type { DirectedLine } from '../routing/types';
import type { VehicleSnapshot } from '../telemetry/vehicle';
import { etaTo } from './eta';

type Moving = Parameters<typeof etaTo>[0] & Pick<VehicleSnapshot, 'id' | 'routeCode'>;

// True when the commuter stands within ON_ROUTE_ROAD_M of one of the route's legs
export function onRoute(routeCode: string, lines: readonly DirectedLine[], commuter: LatLon): boolean {
  return lines.some(
    (line) => line.routeCode === routeCode && line.coordinates.length > 0 && projectOntoLine(line.coordinates, commuter).offsetM <= ON_ROUTE_ROAD_M,
  );
}

// True when the multicab has gone past the commuter on its way (a loop brings it round again later).
// Only for a commuter on the multicab's route.
export function hasPassed(vehicle: Parameters<typeof etaTo>[0], lines: readonly DirectedLine[], commuter: LatLon): boolean {
  return etaTo(vehicle, lines, commuter, ON_ROUTE_ROAD_M).kind === 'passed';
}

// The ids of the multicabs to fade: those that passed the commuter on a route the commuter is on
export function passedIds(vehicles: readonly Moving[], lines: readonly DirectedLine[], commuter: LatLon | null): string[] {
  if (!commuter) return [];
  const on = new Map<string, boolean>();
  const isOn = (code: string) => {
    if (!on.has(code)) on.set(code, onRoute(code, lines, commuter));
    return on.get(code) === true;
  };
  return vehicles.filter((vehicle) => isOn(vehicle.routeCode) && hasPassed(vehicle, lines, commuter)).map((vehicle) => vehicle.id);
}

// Per route: how many multicabs broadcast, and how many of them are still coming to the commuter
// (null when the commuter is not on that route, or has no position)
export function routeCounts(
  routeCodes: readonly string[],
  vehicles: readonly Moving[],
  lines: readonly DirectedLine[],
  commuter: LatLon | null,
): Map<string, { broadcasting: number; coming: number | null }> {
  const counts = new Map<string, { broadcasting: number; coming: number | null }>();
  for (const code of routeCodes) {
    const ofRoute = vehicles.filter((vehicle) => vehicle.routeCode === code);
    const coming = commuter && onRoute(code, lines, commuter) ? ofRoute.filter((vehicle) => !hasPassed(vehicle, lines, commuter)).length : null;
    counts.set(code, { broadcasting: ofRoute.length, coming });
  }
  return counts;
}
