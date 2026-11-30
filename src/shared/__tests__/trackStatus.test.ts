// Phase 2: what the tracked multicab is doing, shown only in the Track view. Fixtures only.

import { HIGH_TRAFFIC_ZONES, SHORT_DETOUR_MAX_MIN } from '../config';
import { stoppedMinutes, trackStatus } from '../tracking/status';

const NOW = Date.UTC(2026, 10, 22, 2, 0, 0);
// 18:00 in Manila (10:00 UTC), inside HIGH_TRAFFIC_HOURS
const RUSH = Date.UTC(2026, 10, 22, 10, 0, 0);
const S = 1000;
const MIN = 60_000;
const speeds = (...pairs: [secondsAgo: number, kmh: number][]) => pairs.map(([ago, kmh]) => ({ atMs: NOW - ago * S, speedKmh: kmh }));
const rushSpeeds = (...pairs: [secondsAgo: number, kmh: number][]) => pairs.map(([ago, kmh]) => ({ atMs: RUSH - ago * S, speedKmh: kmh }));
// Far from every high-traffic zone
const AWAY = { lat: 8.98, lon: 125.6 };
const zone = (id: string) => {
  const found = HIGH_TRAFFIC_ZONES.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`no zone ${id}`);
  return found;
};
const firstPoint = (id: string) => ({ lat: zone(id).points[0].lat, lon: zone(id).points[0].lon });

describe('the Track view status', () => {
  it('says Moving while the multicab drives', () => {
    expect(trackStatus({ ...AWAY, recentSpeeds: speeds([60, 20], [30, 22], [0, 18]), lastPacketMs: NOW }, NOW)).toEqual({ kind: 'moving' });
  });

  it('says Stopped with the minutes since it last moved', () => {
    const vehicle = { ...AWAY, recentSpeeds: speeds([200, 20], [150, 0], [60, 0], [0, 0]), lastPacketMs: NOW };
    expect(trackStatus(vehicle, NOW)).toEqual({ kind: 'stopped', minutes: 3 });
    expect(stoppedMinutes(vehicle, NOW + MIN)).toBe(4);
  });

  it('says Off route, temporary within the detour limit', () => {
    const base = { ...AWAY, recentSpeeds: speeds([0, 20]), lastPacketMs: NOW };
    expect(trackStatus({ ...base, offRouteSinceMs: NOW - 2 * MIN }, NOW)).toEqual({ kind: 'off_route', temporary: true });
    expect(trackStatus({ ...base, offRouteSinceMs: NOW - SHORT_DETOUR_MAX_MIN * MIN }, NOW)).toEqual({ kind: 'off_route', temporary: false });
  });
});

describe('In traffic (owner, 2026-11-30)', () => {
  const stoppedAt = (position: { lat: number; lon: number }) => ({ ...position, recentSpeeds: rushSpeeds([200, 20], [150, 0], [60, 0], [0, 0]), lastPacketMs: RUSH });

  it('says In traffic when stopped in a zone during traffic hours', () => {
    expect(trackStatus(stoppedAt(firstPoint('HT1')), RUSH)).toEqual({ kind: 'traffic', minutes: 3 });
    expect(trackStatus(stoppedAt(firstPoint('RH2-RH3')), RUSH)).toEqual({ kind: 'traffic', minutes: 3 });
  });

  it('counts the whole Macapagal Bridge', () => {
    const [start, end] = zone('RH6-RH7').points;
    const middle = { lat: (start.lat + end.lat) / 2, lon: (start.lon + end.lon) / 2 };
    expect(zone('RH6-RH7').name).toBe('Macapagal Bridge');
    expect(trackStatus(stoppedAt(middle), RUSH)).toEqual({ kind: 'traffic', minutes: 3 });
  });

  it('stays Stopped outside a zone or outside traffic hours', () => {
    expect(trackStatus(stoppedAt(AWAY), RUSH)).toEqual({ kind: 'stopped', minutes: 3 });
    const morning = { ...firstPoint('HT1'), recentSpeeds: speeds([200, 20], [150, 0], [60, 0], [0, 0]), lastPacketMs: NOW };
    expect(trackStatus(morning, NOW)).toEqual({ kind: 'stopped', minutes: 3 });
  });

  it('stays Moving in a zone while the multicab drives', () => {
    const driving = { ...firstPoint('HT1'), recentSpeeds: rushSpeeds([60, 20], [30, 22], [0, 18]), lastPacketMs: RUSH };
    expect(trackStatus(driving, RUSH)).toEqual({ kind: 'moving' });
  });

  it('never calls a demo layover traffic', () => {
    expect(trackStatus({ ...stoppedAt(firstPoint('HT1')), layover: true }, RUSH)).toEqual({ kind: 'stopped', minutes: 3 });
  });
});
