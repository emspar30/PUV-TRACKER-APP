// Phase 2 (owner, 2026-11-22; docs/APP_CHANGES_PLAN.md): what the tracked multicab is doing, shown only
// in the Track view, so the map marker stays a simple position. Moving, Stopped (with how long, from
// its speeds) or Off route (a short detour within SHORT_DETOUR_MAX_MIN is temporary).
// Owner, 2026-11-30: a tracked multicab that is stopped inside an active high-traffic zone (relay
// limits' HIGH_TRAFFIC_ZONES, in HIGH_TRAFFIC_HOURS) is In traffic. Only its tracker sees this: the
// Track view and a traffic mark on its map marker. A demo layover is never traffic.
// Pure: no React Native or Expo imports.

import { SHORT_DETOUR_MAX_MIN, STATIONARY_SPEED_KMH } from '../config';
import { activeZone } from '../relay/limits';
import { isStopped } from '../telemetry/stopped';
import type { VehicleSnapshot } from '../telemetry/vehicle';

const MS_PER_MIN = 60_000;

export type TrackStatus =
  | { kind: 'moving' }
  | { kind: 'stopped'; minutes: number }
  | { kind: 'traffic'; minutes: number }
  | { kind: 'off_route'; temporary: boolean };

type Tracked = Pick<VehicleSnapshot, 'lat' | 'lon' | 'recentSpeeds' | 'lastPacketMs' | 'layover' | 'offRouteSinceMs'>;

// Whole minutes stopped: since the last moving speed, or since the oldest speed kept when none moved
export function stoppedMinutes(vehicle: Pick<VehicleSnapshot, 'recentSpeeds'>, nowMs: number): number {
  const moving = vehicle.recentSpeeds.filter((sample) => sample.speedKmh >= STATIONARY_SPEED_KMH);
  const fromMs = moving.length > 0 ? moving[moving.length - 1].atMs : (vehicle.recentSpeeds[0]?.atMs ?? nowMs);
  return Math.max(0, Math.floor((nowMs - fromMs) / MS_PER_MIN));
}

export function trackStatus(vehicle: Tracked, nowMs: number): TrackStatus {
  if (vehicle.offRouteSinceMs !== undefined) {
    return { kind: 'off_route', temporary: nowMs - vehicle.offRouteSinceMs < SHORT_DETOUR_MAX_MIN * MS_PER_MIN };
  }
  if (vehicle.layover === true) return { kind: 'stopped', minutes: stoppedMinutes(vehicle, nowMs) };
  if (isStopped(vehicle.recentSpeeds, vehicle.lastPacketMs)) {
    const kind = activeZone({ lat: vehicle.lat, lon: vehicle.lon }, nowMs) ? 'traffic' : 'stopped';
    return { kind, minutes: stoppedMinutes(vehicle, nowMs) };
  }
  return { kind: 'moving' };
}
