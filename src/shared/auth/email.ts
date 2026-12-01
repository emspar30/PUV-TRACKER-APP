// Email address checks before an account is made or signed in to (owner, 2026-12-01). The format is
// checked here; that the inbox is real is proved by the confirmation email Supabase sends (Confirm
// email on in the dashboard). Any provider is accepted, not only Gmail.

// One @, no spaces, a dot in the domain, and a top-level part of at least 2 letters
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i;
const MAX_EMAIL_LENGTH = 254;

// Common misspellings of the big providers, and the domain that was meant
const DOMAIN_TYPOS: Readonly<Record<string, string>> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outlook.co': 'outlook.com',
};

// The address as Supabase stores it: no spaces around it, lower case
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH) return false;
  if (email.includes('..')) return false;
  return EMAIL_RE.test(email);
}

// The address with the domain spelled right ("juan@gmial.com" gives "juan@gmail.com"), or null when
// the domain is not a known misspelling
export function suggestEmail(raw: string): string | null {
  const email = normalizeEmail(raw);
  const at = email.lastIndexOf('@');
  if (at <= 0) return null;
  const meant = DOMAIN_TYPOS[email.slice(at + 1)];
  return meant ? `${email.slice(0, at)}@${meant}` : null;
}
