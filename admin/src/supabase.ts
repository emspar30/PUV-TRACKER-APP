import { createClient } from '@supabase/supabase-js';

import { isRecoveryRedirect } from '@/shared/auth/recovery';

import { consoleApi } from './api';

// 2026-12-01: the page was opened from a password reset email. Read before the client is made,
// because Supabase clears the address once it has signed in from it.
export const openedFromReset = isRecoveryRedirect(window.location.hash);

// The one Supabase client of the console, signed in as the admin account (D4). It keeps the session in
// this browser, so the console stays signed in until Sign out. Null when the build has no address.
const url = import.meta.env.EXPO_PUBLIC_SUPABASE_URL;
const key = import.meta.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const client = url && key ? createClient(url, key) : null;
export const api = client ? consoleApi(client) : null;
