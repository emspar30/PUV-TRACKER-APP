import type { RelayReach } from '@/shared/relay/reach';

import { getSupabase, isSupabaseConfigured } from './supabase';

// Owner, 2026-11-26: whether a shared multicab's sharing passes the commuter's spot, given the metres
// by road from the multicab to it (the commuter's position is not sent). null when no rider shares
// it, or the server could not be reached; the card then says nothing about it.
export async function relayReach(vehicleId: string, aheadM: number): Promise<RelayReach | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await getSupabase().rpc('relay_reach', { vehicle: vehicleId, ahead_m: Math.max(0, aheadM) });
    if (error) return null;
    return data === 'passes' || data === 'ends_before' ? data : null;
  } catch {
    return null;
  }
}
