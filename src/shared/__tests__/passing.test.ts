// Owner, 2026-11-26: which multicabs pass the commuter (faded markers, route list counts).

import { ON_ROUTE_ROAD_M } from '../config';
import type { DirectedLine } from '../routing/types';
import { onRoute, passedIds, routeCounts } from '../tracking/passing';

// A one-way line north along longitude 125.5, about 2.2 km
const LINE = {
  id: 'R9-out',
  routeCode: 'R9',
  direction: 'outbound',
  directionMode: 'one_way',
  name: 'R9',
  color: '#000',
  coordinates: [
    [125.5, 8.93],
    [125.5, 8.95],
  ],
  fare: {},
} as unknown as DirectedLine;
const LINES = [LINE];
// About 110 m per 0.001 degree of longitude here
const M_PER_DEG_LON = 110_000;
const COMMUTER = { lat: 8.94, lon: 125.5 };
const beside = (m: number) => ({ lat: COMMUTER.lat, lon: COMMUTER.lon + m / M_PER_DEG_LON });
const cab = (id: string, lat: number, routeCode = 'R9') => ({ id, routeCode, lat, lon: 125.5, lineId: 'R9-out', lastPacketMs: 0, recentSpeeds: [] });
const COMING = cab('coming', 8.935);
const PASSED = cab('passed', 8.945);

describe('onRoute', () => {
  it(`counts within ${ON_ROUTE_ROAD_M} m of the road only`, () => {
    expect(onRoute('R9', LINES, beside(ON_ROUTE_ROAD_M - 10))).toBe(true);
    expect(onRoute('R9', LINES, beside(ON_ROUTE_ROAD_M + 10))).toBe(false);
    expect(onRoute('R1', LINES, COMMUTER)).toBe(false);
  });
});

describe('passedIds', () => {
  it('fades the multicabs that went past a commuter on the route', () => {
    expect(passedIds([COMING, PASSED], LINES, COMMUTER)).toEqual(['passed']);
  });

  it('fades nothing off the route or without a position', () => {
    expect(passedIds([COMING, PASSED], LINES, beside(ON_ROUTE_ROAD_M + 10))).toEqual([]);
    expect(passedIds([COMING, PASSED], LINES, null)).toEqual([]);
  });
});

describe('routeCounts', () => {
  it('counts every broadcasting multicab, and those still coming on the commuter route', () => {
    const counts = routeCounts(['R9', 'R1'], [COMING, PASSED, cab('other', 8.94, 'R1')], LINES, COMMUTER);
    expect(counts.get('R9')).toEqual({ broadcasting: 2, coming: 1 });
    // The commuter is not on R1 (it has no line here): no coming count
    expect(counts.get('R1')).toEqual({ broadcasting: 1, coming: null });
  });

  it('has no coming count without a position', () => {
    expect(routeCounts(['R9'], [COMING], LINES, null).get('R9')).toEqual({ broadcasting: 1, coming: null });
  });
});
