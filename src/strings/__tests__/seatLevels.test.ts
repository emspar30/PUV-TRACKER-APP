// Owner, 2026-11-26: each seat level's label names the seats it covers, from the config, and the
// four levels cover 0 to the capacity with no gap.

import { VEHICLE_CAPACITY_SEATS } from '@/shared/config';
import { SEAT_TIERS, seatRange } from '@/shared/telemetry/occupancy';

import { en } from '../en';

describe('seat level labels', () => {
  it('match the config ranges, in order, with no gap', () => {
    let next = 0;
    for (const tier of SEAT_TIERS) {
      const [from, to] = seatRange(tier);
      expect(from).toBe(next);
      expect(en.live.vehicle.seatLevel[tier]).toContain(`(${from} to ${to})`);
      next = to + 1;
    }
    expect(next).toBe(VEHICLE_CAPACITY_SEATS + 1);
  });
});
