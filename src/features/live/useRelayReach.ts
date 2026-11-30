import { useEffect, useRef, useState } from 'react';

import { relayReach } from '@/services/relayReach';
import { reachFresh, type RelayReach } from '@/shared/relay/reach';

// Answers kept for the app's life, by multicab, so reopening a card does not ask again
const kept = new Map<string, { answer: RelayReach; atMs: number }>();

// Owner, 2026-11-26 (option c): the answer for the multicab on the card, asked once when the card
// opens (with the distance at that moment) and kept for RELAY_REACH_ASK_MIN; null while unknown.
// An answer that comes after the card moved to another multicab is kept but not shown for it.
export function useRelayReach(vehicleId: string | null, aheadM: number | null): RelayReach | null {
  const [answer, setAnswer] = useState<{ vehicleId: string; reach: RelayReach | null } | null>(null);
  // The multicab last asked about while its card is open: a new distance does not ask again
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (!vehicleId) {
      asked.current = null;
      return;
    }
    if (aheadM === null || asked.current === vehicleId) return;
    asked.current = vehicleId;
    const earlier = kept.get(vehicleId);
    if (earlier && reachFresh(earlier.atMs, Date.now())) return;
    void relayReach(vehicleId, aheadM).then((reach) => {
      if (reach) kept.set(vehicleId, { answer: reach, atMs: Date.now() });
      else kept.delete(vehicleId);
      setAnswer({ vehicleId, reach });
    });
  }, [vehicleId, aheadM]);

  if (!vehicleId) return null;
  if (answer && answer.vehicleId === vehicleId) return answer.reach;
  return kept.get(vehicleId)?.answer ?? null;
}
