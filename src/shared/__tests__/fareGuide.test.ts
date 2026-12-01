import {
  FARE_BASE_KM,
  FARE_BASE_PHP,
  FARE_DISCOUNTED_CLASSES,
  FARE_DISCOUNT_MULTIPLIER,
  FARE_PER_KM_PHP,
  FARE_ROUNDING_STEP_PHP,
} from '../config';
import { computeFare, discountMultiplier, type FareParams } from '../fare/fare';

// The LTFRB PUJ General Fare Guides, effective September 28, 2026 (assets/LTFRB_PUJ_Fare_Guides_2026.md).
// Each row: [whole km, new regular fare, new student / elderly / PWD fare].

// Guide 1: traditional PUJ, the rate Tunton's multicabs charge.
const GUIDE_1: readonly (readonly [number, number, number])[] = [
  [1, 14.00, 11.25],
  [2, 14.00, 11.25],
  [3, 14.00, 11.25],
  [4, 14.00, 11.25],
  [5, 16.00, 12.75],
  [6, 18.00, 14.50],
  [7, 20.00, 16.00],
  [8, 22.00, 17.50],
  [9, 24.00, 19.25],
  [10, 26.00, 20.75],
  [11, 28.00, 22.50],
  [12, 30.00, 24.00],
  [13, 32.00, 25.50],
  [14, 34.00, 27.25],
  [15, 36.00, 28.75],
  [16, 38.00, 30.50],
  [17, 40.00, 32.00],
  [18, 42.00, 33.50],
  [19, 44.00, 35.25],
  [20, 46.00, 36.75],
  [21, 48.00, 38.50],
  [22, 50.00, 40.00],
  [23, 52.00, 41.50],
  [24, 54.00, 43.25],
  [25, 56.00, 44.75],
  [26, 58.00, 46.50],
  [27, 60.00, 48.00],
  [28, 62.00, 49.50],
  [29, 64.00, 51.25],
  [30, 66.00, 52.75],
  [31, 68.00, 54.50],
  [32, 70.00, 56.00],
  [33, 72.00, 57.50],
  [34, 74.00, 59.25],
  [35, 76.00, 60.75],
  [36, 78.00, 62.50],
  [37, 80.00, 64.00],
  [38, 82.00, 65.50],
  [39, 84.00, 67.25],
  [40, 86.00, 68.75],
  [41, 88.00, 70.50],
  [42, 90.00, 72.00],
  [43, 92.00, 73.50],
  [44, 94.00, 75.25],
  [45, 96.00, 76.75],
  [46, 98.00, 78.50],
  [47, 100.00, 80.00],
  [48, 102.00, 81.50],
  [49, 104.00, 83.25],
  [50, 106.00, 84.75],
];

// Guide 2: aircon modern and electric PUJ. Reference only: it proves the discount method with other rates.
const GUIDE_2: readonly (readonly [number, number, number])[] = [
  [1, 17.00, 13.50],
  [2, 17.00, 13.50],
  [3, 17.00, 13.50],
  [4, 17.00, 13.50],
  [5, 19.50, 15.50],
  [6, 21.75, 17.50],
  [7, 24.25, 19.25],
  [8, 26.50, 21.25],
  [9, 29.00, 23.25],
  [10, 31.50, 25.00],
  [11, 33.75, 27.00],
  [12, 36.25, 29.00],
  [13, 38.50, 31.00],
  [14, 41.00, 32.75],
  [15, 43.50, 34.75],
  [16, 45.75, 36.75],
  [17, 48.25, 38.50],
  [18, 50.50, 40.50],
  [19, 53.00, 42.50],
  [20, 55.50, 44.25],
  [21, 57.75, 46.25],
  [22, 60.25, 48.25],
  [23, 62.50, 50.00],
  [24, 65.00, 52.00],
  [25, 67.50, 54.00],
  [26, 69.75, 55.75],
  [27, 72.25, 57.75],
  [28, 74.50, 59.75],
  [29, 77.00, 61.50],
  [30, 79.50, 63.50],
  [31, 81.75, 65.50],
  [32, 84.25, 67.25],
  [33, 86.50, 69.25],
  [34, 89.00, 71.25],
  [35, 91.50, 73.00],
  [36, 93.75, 75.00],
  [37, 96.25, 77.00],
  [38, 98.50, 79.00],
  [39, 101.00, 80.75],
  [40, 103.50, 82.75],
  [41, 105.75, 84.75],
  [42, 108.25, 86.50],
  [43, 110.50, 88.50],
  [44, 113.00, 90.50],
  [45, 115.50, 92.25],
  [46, 117.75, 94.25],
  [47, 120.25, 96.25],
  [48, 122.50, 98.00],
  [49, 125.00, 100.00],
  [50, 127.50, 102.00],
];

const APP_RATE: FareParams = { baseFare: FARE_BASE_PHP, baseKm: FARE_BASE_KM, perKmRate: FARE_PER_KM_PHP };
const MODERN_RATE: FareParams = { baseFare: 17, baseKm: 4, perKmRate: 2.4 };
const REGULAR = discountMultiplier('regular');

describe('LTFRB fare guide 1 (traditional PUJ), the app rate', () => {
  it('uses P14.00 for the first 4 km, P2.00 a km after, a 20% discount and P0.25 rounding', () => {
    expect(APP_RATE).toEqual({ baseFare: 14, baseKm: 4, perKmRate: 2 });
    expect(FARE_DISCOUNT_MULTIPLIER).toBe(0.8);
    expect(FARE_ROUNDING_STEP_PHP).toBe(0.25);
    expect(FARE_DISCOUNTED_CLASSES).toEqual(['student', 'senior', 'pwd']);
  });

  it('lists all 50 rows', () => {
    expect(GUIDE_1.map(([km]) => km)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  it.each(GUIDE_1)('%p km: regular %p, discounted %p', (km, regular, discounted) => {
    expect(computeFare(km, APP_RATE, REGULAR).rounded).toBe(regular);
    expect(computeFare(km, APP_RATE, discountMultiplier('student')).rounded).toBe(discounted);
    expect(computeFare(km, APP_RATE, discountMultiplier('senior')).rounded).toBe(discounted);
    expect(computeFare(km, APP_RATE, discountMultiplier('pwd')).rounded).toBe(discounted);
  });
});

describe('LTFRB fare guide 2 (modern PUJ), the discount method with other rates', () => {
  it('lists all 50 rows', () => {
    expect(GUIDE_2.map(([km]) => km)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  it.each(GUIDE_2)('%p km: regular %p, discounted %p', (km, regular, discounted) => {
    expect(computeFare(km, MODERN_RATE, REGULAR).rounded).toBe(regular);
    expect(computeFare(km, MODERN_RATE, FARE_DISCOUNT_MULTIPLIER).rounded).toBe(discounted);
  });
});
