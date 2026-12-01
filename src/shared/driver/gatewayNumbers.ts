// The gateway numbers a driver phone accepts SMS from (owner, 2026-12-01). The phone first gets them
// with its setup; with internet, the online check (features/setup/deviceCheck.ts) also takes the
// numbers the server lists, so a new gateway SIM reaches the driver phones without registering them
// again. A message still counts only when this phone's key signed it (shared/sms/protocol.ts), so a
// wrong number here cannot make a forged message count. Pure: the server's answer is passed in.

import { DRIVER_GATEWAY_NUMBERS_MAX } from '../config';
import { normalizePhNumber } from './phone';

// The server's list when it is usable and different from the phone's, else null (keep the phone's).
// An empty, malformed or too long answer never replaces the list, so the phone is never left with none.
export function refreshedGatewayNumbers(current: readonly string[], fromServer: unknown): string[] | null {
  if (!Array.isArray(fromServer) || fromServer.length === 0 || fromServer.length > DRIVER_GATEWAY_NUMBERS_MAX) return null;
  const numbers: string[] = [];
  for (const raw of fromServer) {
    const number = typeof raw === 'string' ? normalizePhNumber(raw) : null;
    if (!number) return null;
    if (!numbers.includes(number)) numbers.push(number);
  }
  const have = current.map(normalizePhNumber);
  const same = numbers.length === have.length && numbers.every((number) => have.includes(number));
  return same ? null : numbers;
}
