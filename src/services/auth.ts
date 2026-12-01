import { normalizeEmail } from '@/shared/auth/email';

import { getSupabase } from './supabase';

// code: Supabase Auth's error code when it gave one (invalid_credentials, email_not_confirmed ...)
export type AuthResult = { ok: true } | { ok: false; message: string; code?: string };

function refused(error: { message: string; code?: string }): AuthResult & { ok: false } {
  return error.code ? { ok: false, message: error.message, code: error.code } : { ok: false, message: error.message };
}

// Open sign-up (2026-10-05): anyone creates an account with an email and a password. When the
// project asks for email confirmation, the account works after the link in that email is opened.
// 2026-12-01 (owner): confirmation is on, so every account has a real inbox.
export async function signUpWithPassword(email: string, password: string): Promise<AuthResult & { confirm?: boolean }> {
  try {
    const { data, error } = await getSupabase().auth.signUp({ email: normalizeEmail(email), password });
    if (error) return refused(error);
    return { ok: true, confirm: data.session === null };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

// Email and password, for any account (team accounts were created in the Supabase dashboard)
export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  try {
    const { error } = await getSupabase().auth.signInWithPassword({ email: normalizeEmail(email), password });
    return error ? refused(error) : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

// ST2-A: emails a password reset link. The link's page and the email itself are set in the Supabase
// dashboard. Supabase answers the same whether or not the email has an account.
export async function sendPasswordReset(email: string): Promise<AuthResult> {
  try {
    const { error } = await getSupabase().auth.resetPasswordForEmail(normalizeEmail(email));
    return error ? refused(error) : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

// 2026-12-01: sends the sign-up confirmation email again, for an account not yet confirmed
export async function resendConfirmation(email: string): Promise<AuthResult> {
  try {
    const { error } = await getSupabase().auth.resend({ type: 'signup', email: normalizeEmail(email) });
    return error ? refused(error) : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function signOut(): Promise<AuthResult> {
  try {
    const { error } = await getSupabase().auth.signOut();
    return error ? { ok: false, message: error.message } : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

// PRD 15.1, D10: deletes the signed-in account and everything it holds on the server
// (delete_my_account), then drops the session on this phone only: the account no longer exists, so
// a global sign-out would fail. The caller then clears the phone (resetApp).
export async function deleteMyAccount(): Promise<AuthResult> {
  try {
    const supabase = getSupabase();
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return { ok: false, message: error.message };
    await supabase.auth.signOut({ scope: 'local' });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
