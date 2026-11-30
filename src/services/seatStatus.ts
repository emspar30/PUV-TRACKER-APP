import { isSeatTier, type SeatTier } from '@/shared/telemetry/occupancy';

import { getSupabase, isSupabaseConfigured } from './supabase';

// Owner, 2026-11-26: the seat status a rider gives as they get off, for their relay post. Returns
// the Energy booked (0 when already answered or the wallet is full), or null when it failed.
export async function sendSeatStatus(postId: string, tier: SeatTier): Promise<number | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await getSupabase().rpc('seat_status', { post: Number(postId), seat_tier: tier });
    if (error) return null;
    return typeof data === 'number' ? data : Number(data ?? 0);
  } catch {
    return null;
  }
}

// For a rider relaying the multicab: the newest seat status another rider gave after they joined,
// or null (none, or the server could not be reached)
export async function relaySeatLevel(vehicleId: string): Promise<SeatTier | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await getSupabase().rpc('relay_seat_level', { vehicle: vehicleId });
    if (error) return null;
    return isSeatTier(data) ? data : null;
  } catch {
    return null;
  }
}
