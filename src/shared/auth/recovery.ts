// Admin console password reset (owner, 2026-12-01). The reset email's link opens the console with
// "#...&type=recovery" in the address (supabase-js implicit flow). The console reads that before
// Supabase clears it, asks for the two-factor code as at every sign-in, then asks for a new password.

export function isRecoveryRedirect(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.get('type') === 'recovery' && params.has('access_token');
}
