import { isValidEmail, normalizeEmail, suggestEmail } from '../auth/email';
import { isRecoveryRedirect } from '../auth/recovery';
import { afterWrongPassword, lockRemainingS, NO_LOCK, readLock, triesLeft, type SignInLock } from '../auth/signInLock';
import { SIGNIN_LOCK_S, SIGNIN_MAX_FAILURES } from '../config';

const T0 = 1_000_000;
const S = 1000;

describe('email format (owner, 2026-12-01)', () => {
  it.each(['juan@gmail.com', ' Juan.Dela.Cruz@GMAIL.com ', 'maria+tunton@yahoo.com', 'student@carsu.edu.ph', 'a_b-c@outlook.com'])(
    'accepts %p',
    (email) => {
      expect(isValidEmail(email)).toBe(true);
    },
  );

  it.each(['', 'juan', 'juan@', '@gmail.com', 'juan@gmail', 'juan@gmail.c', 'juan @gmail.com', 'juan@@gmail.com', 'juan..cruz@gmail.com', 'juan@gmail..com', 'juan@.com'])(
    'refuses %p',
    (email) => {
      expect(isValidEmail(email)).toBe(false);
    },
  );

  it('refuses an address longer than 254 characters', () => {
    expect(isValidEmail(`${'a'.repeat(250)}@gmail.com`)).toBe(false);
  });

  it('normalizes as Supabase stores it', () => {
    expect(normalizeEmail('  Juan@Gmail.COM ')).toBe('juan@gmail.com');
  });

  it.each([
    ['juan@gmial.com', 'juan@gmail.com'],
    ['Juan@GMAIL.CO', 'juan@gmail.com'],
    ['juan@gamil.com', 'juan@gmail.com'],
    ['maria@yaho.com', 'maria@yahoo.com'],
  ])('suggests a fix for %p', (typed, meant) => {
    expect(suggestEmail(typed)).toBe(meant);
  });

  it.each(['juan@gmail.com', 'juan', 'student@carsu.edu.ph'])('suggests nothing for %p', (email) => {
    expect(suggestEmail(email)).toBeNull();
  });
});

describe('wrong-password cooldown (owner, 2026-12-01)', () => {
  const wrong = (times: number, start: SignInLock = NO_LOCK, at = T0): SignInLock => {
    let lock = start;
    for (let i = 0; i < times; i += 1) lock = afterWrongPassword(lock, at);
    return lock;
  };

  it('is 5 wrong passwords and 60 seconds', () => {
    expect(SIGNIN_MAX_FAILURES).toBe(5);
    expect(SIGNIN_LOCK_S).toBe(60);
  });

  it('counts down the tries before the cooldown', () => {
    expect(triesLeft(NO_LOCK)).toBe(5);
    expect(triesLeft(wrong(1))).toBe(4);
    expect(triesLeft(wrong(4))).toBe(1);
    expect(lockRemainingS(wrong(4), T0)).toBe(0);
  });

  it('the 5th wrong password starts a 60-second cooldown', () => {
    const lock = wrong(5);
    expect(lockRemainingS(lock, T0)).toBe(60);
    expect(lockRemainingS(lock, T0 + 59.5 * S)).toBe(1);
    expect(lockRemainingS(lock, T0 + 60 * S)).toBe(0);
  });

  it('a wrong password during the cooldown does not lengthen it', () => {
    const lock = wrong(5);
    expect(afterWrongPassword(lock, T0 + 30 * S)).toEqual(lock);
  });

  it('after the cooldown, 5 more wrong passwords start it again', () => {
    const after = T0 + 61 * S;
    const lock = wrong(4, wrong(5), after);
    expect(lockRemainingS(lock, after)).toBe(0);
    expect(lockRemainingS(afterWrongPassword(lock, after), after)).toBe(60);
  });

  it('never waits longer than 60 seconds, even if the phone clock moved back', () => {
    expect(lockRemainingS(wrong(5), T0 - 3600 * S)).toBe(60);
  });

  it('reads a stored value back, and anything odd as no cooldown', () => {
    expect(readLock({ failures: 3, lockedUntilMs: null })).toEqual({ failures: 3, lockedUntilMs: null });
    expect(readLock({ failures: 0, lockedUntilMs: T0 })).toEqual({ failures: 0, lockedUntilMs: T0 });
    expect(readLock(undefined)).toEqual(NO_LOCK);
    expect(readLock({ failures: -1, lockedUntilMs: 'soon' })).toEqual(NO_LOCK);
    expect(readLock({ failures: 99, lockedUntilMs: null }).failures).toBe(4);
  });
});

describe('admin reset link', () => {
  it('knows a reset link by its address', () => {
    expect(isRecoveryRedirect('#access_token=abc&expires_in=3600&refresh_token=def&token_type=bearer&type=recovery')).toBe(true);
  });

  it.each(['', '#registrations', '#access_token=abc&type=signup', '#type=recovery'])('ignores %p', (hash) => {
    expect(isRecoveryRedirect(hash)).toBe(false);
  });
});
