// Seat levels by seats taken, of VEHICLE_CAPACITY_SEATS (PRD 7.3; owner, 2026-11-26: four levels on
// 17 seats, the front seat counted): 0 to 4 green "Many seats", 5 to 8 yellow "Some seats", 9 to 12
// amber "Few seats", 13 or more red "Full".

import { OCCUPANCY_AMBER_MAX_TAKEN, OCCUPANCY_GREEN_MAX_TAKEN, OCCUPANCY_YELLOW_MAX_TAKEN, VEHICLE_CAPACITY_SEATS } from '../config';

// Emptiest first
export const SEAT_TIERS = ['green', 'yellow', 'amber', 'red'] as const;
export type SeatTier = (typeof SEAT_TIERS)[number];

export function isSeatTier(value: unknown): value is SeatTier {
  return (SEAT_TIERS as readonly unknown[]).includes(value);
}

export function seatTier(seatsTaken: number): SeatTier {
  if (seatsTaken <= OCCUPANCY_GREEN_MAX_TAKEN) return 'green';
  if (seatsTaken <= OCCUPANCY_YELLOW_MAX_TAKEN) return 'yellow';
  if (seatsTaken <= OCCUPANCY_AMBER_MAX_TAKEN) return 'amber';
  return 'red';
}

// The map's "Seats available" filter: Many seats or Some seats
export function hasSeats(seatsTaken: number): boolean {
  const tier = seatTier(seatsTaken);
  return tier === 'green' || tier === 'yellow';
}

// The seats taken that each level covers, for its label: [from, to]
export function seatRange(tier: SeatTier): readonly [number, number] {
  switch (tier) {
    case 'green':
      return [0, OCCUPANCY_GREEN_MAX_TAKEN];
    case 'yellow':
      return [OCCUPANCY_GREEN_MAX_TAKEN + 1, OCCUPANCY_YELLOW_MAX_TAKEN];
    case 'amber':
      return [OCCUPANCY_YELLOW_MAX_TAKEN + 1, OCCUPANCY_AMBER_MAX_TAKEN];
    case 'red':
      return [OCCUPANCY_AMBER_MAX_TAKEN + 1, VEHICLE_CAPACITY_SEATS];
  }
}

// Seats taken, kept between 0 and the vehicle's capacity
export function clampSeats(seatsTaken: number): number {
  return Math.min(VEHICLE_CAPACITY_SEATS, Math.max(0, Math.round(seatsTaken)));
}
