// Wrong-password cooldown on the commuter app (owner, 2026-12-01): after SIGNIN_MAX_FAILURES wrong
// passwords in a row, Sign in waits SIGNIN_LOCK_S. Counted on this phone, for any email, and kept
// when the app closes. A right password clears it. Only a wrong password counts: no internet, an
// unconfirmed email or a server limit does not. Pure: the screen passes the clock in.

import { SIGNIN_LOCK_S, SIGNIN_MAX_FAILURES } from '../config';

export type SignInLock = {
  // Wrong passwords in a row since the last right one or the last cooldown
  failures: number;
  // When Sign in works again (ms since 1970), or null when there is no cooldown
  lockedUntilMs: number | null;
};

export const NO_LOCK: SignInLock = { failures: 0, lockedUntilMs: null };

const MS_PER_S = 1000;

// Whole seconds left in the cooldown, 0 when Sign in is open. Never more than SIGNIN_LOCK_S, so a
// phone clock moved back cannot lock Sign in for longer.
export function lockRemainingS(lock: SignInLock, nowMs: number): number {
  if (lock.lockedUntilMs === null) return 0;
  return Math.min(SIGNIN_LOCK_S, Math.max(0, Math.ceil((lock.lockedUntilMs - nowMs) / MS_PER_S)));
}

// After a wrong password. The last one of the run starts the cooldown and restarts the count.
export function afterWrongPassword(lock: SignInLock, nowMs: number): SignInLock {
  if (lockRemainingS(lock, nowMs) > 0) return lock;
  const failures = lock.failures + 1;
  if (failures >= SIGNIN_MAX_FAILURES) return { failures: 0, lockedUntilMs: nowMs + SIGNIN_LOCK_S * MS_PER_S };
  return { failures, lockedUntilMs: null };
}

// Tries left before the cooldown starts
export function triesLeft(lock: SignInLock): number {
  return Math.max(0, SIGNIN_MAX_FAILURES - lock.failures);
}

// A stored value read back: anything unexpected counts as no lock
export function readLock(stored: unknown): SignInLock {
  if (typeof stored !== 'object' || stored === null) return NO_LOCK;
  const { failures, lockedUntilMs } = stored as Record<string, unknown>;
  const count = typeof failures === 'number' && Number.isInteger(failures) && failures >= 0 ? Math.min(failures, SIGNIN_MAX_FAILURES - 1) : 0;
  const until = typeof lockedUntilMs === 'number' && Number.isFinite(lockedUntilMs) ? lockedUntilMs : null;
  return { failures: count, lockedUntilMs: until };
}
