// Owner, 2026-11-26 (option c): what the multicab card asks and shows about a shared multicab.

import { RELAY_REACH_ASK_MIN } from '../config';
import { boundFor, reachAsk, reachFresh } from '../relay/reach';
import type { DirectedLine, RouteStop } from '../routing/types';
import type { Eta } from '../tracking/eta';

const MIN = 60_000;
const FARE = { baseFare: 14, baseKm: 4, perKm: 2, discount: 0.8, roundingStep: 0.25 } as unknown as DirectedLine['fare'];
// A straight line north, about 2.2 km
const LINE: DirectedLine = {
  id: 'R9-out',
  routeCode: 'R9',
  direction: 'outbound',
  directionMode: 'two_way',
  name: 'R9',
  color: '#000',
  coordinates: [
    [125.5, 8.93],
    [125.5, 8.95],
  ],
  fare: FARE,
};
const stop = (code: string, lat: number, routeCodes?: string[]): RouteStop => ({ code, name: `Stop ${code}`, lat, lon: 125.5, routeCodes });

describe('boundFor', () => {
  it('is the route stop farthest along the current leg', () => {
    const stops = [stop('A', 8.931), stop('C', 8.949), stop('B', 8.94)];
    expect(boundFor('R9-out', [LINE], stops)?.code).toBe('C');
  });

  it("skips another route's stop on the same street", () => {
    const stops = [stop('A', 8.931, ['R9']), stop('X', 8.949, ['R1'])];
    expect(boundFor('R9-out', [LINE], stops)?.code).toBe('A');
  });

  it('is null for an unknown line or no stop on it', () => {
    expect(boundFor('nope', [LINE], [stop('A', 8.931)])).toBeNull();
    expect(boundFor('R9-out', [LINE], [{ code: 'F', name: 'Far', lat: 8.94, lon: 125.6 }])).toBeNull();
  });
});

describe('reachAsk', () => {
  const approaching: Eta = { kind: 'approaching', distanceKm: 1.234, etaS: 300, speedKmh: 15, movingNow: true };

  it('sends whole metres by road while the multicab comes toward the commuter', () => {
    expect(reachAsk(approaching, false)).toBe(1234);
  });

  it('asks nothing for a demo multicab, one gone past, or one whose line does not come near', () => {
    expect(reachAsk(approaching, true)).toBeNull();
    expect(reachAsk({ kind: 'passed' }, false)).toBeNull();
    expect(reachAsk({ kind: 'unknown', reason: 'off_line' }, false)).toBeNull();
    expect(reachAsk(null, false)).toBeNull();
  });
});

describe('reachFresh', () => {
  it('keeps an answer for RELAY_REACH_ASK_MIN, as the server repeats it', () => {
    expect(reachFresh(0, RELAY_REACH_ASK_MIN * MIN - 1)).toBe(true);
    expect(reachFresh(0, RELAY_REACH_ASK_MIN * MIN)).toBe(false);
  });
});
