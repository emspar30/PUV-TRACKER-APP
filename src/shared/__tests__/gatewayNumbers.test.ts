import { DRIVER_GATEWAY_NUMBERS_MAX } from '../config';
import { refreshedGatewayNumbers } from '../driver/gatewayNumbers';

// Made-up numbers
const GLOBE = '+639951234567';
const TNT = '+639511234567';

describe('gateway numbers from the online check (owner, 2026-12-01)', () => {
  it('takes a new gateway number', () => {
    expect(refreshedGatewayNumbers([TNT], [GLOBE])).toEqual([GLOBE]);
    expect(refreshedGatewayNumbers([TNT], [GLOBE, TNT])).toEqual([GLOBE, TNT]);
  });

  it('keeps the list when the server lists the same numbers, in any order or form', () => {
    expect(refreshedGatewayNumbers([GLOBE, TNT], [TNT, GLOBE])).toBeNull();
    expect(refreshedGatewayNumbers([GLOBE], ['09951234567'])).toBeNull();
  });

  it('stores the numbers in E.164, without repeats', () => {
    expect(refreshedGatewayNumbers([TNT], ['0995 123 4567', '+639951234567'])).toEqual([GLOBE]);
  });

  it('never leaves the phone without a number, or with a bad one', () => {
    for (const bad of [undefined, null, [], 'x', [GLOBE, 'not a number'], [GLOBE, 42], Array(DRIVER_GATEWAY_NUMBERS_MAX + 1).fill(GLOBE)]) {
      expect(refreshedGatewayNumbers([TNT], bad)).toBeNull();
    }
  });
});
