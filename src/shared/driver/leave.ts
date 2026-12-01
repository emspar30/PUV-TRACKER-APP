// Reaching a retired driver phone without SMS, and a driver leaving Tunton (owner, 2026-12-01). Pure:
// the driver app passes in the server's answers and the phone's key.
//
// Online check: with internet the app asks the server whether this phone was retired. The answer is
// the signed retire text the gateway would have texted; it counts only when this phone's own key
// signed it for this phone, so a wrong or fake answer changes nothing.
//
// Leaving: the phone stops its beacon and forgets its setup at once, even offline. The signed leave
// request is kept until the server has it, so the admin's list stops showing the phone.

import { verifiedRetiredNotice } from '../sms/protocol';

// A request still to be sent: the phone's id and the request's signature (never the key)
export type PendingLeave = { deviceId: string; mac: string };

const DEVICE_ID_RE = /^DRV-[0-9]{4}$/;
const MAC_RE = /^[0-9A-F]{8}$/;

// The server's retire text counts only when it is this phone's, signed with this phone's key
export function retiredByServer(notice: string | null, deviceId: string, key: string): boolean {
  if (!notice) return false;
  return verifiedRetiredNotice(notice, key) === deviceId;
}

// What to do with a pending leave after an answer: done (the server has it, or the phone is already
// retired), retry (offline or a server error: try on the next check), drop (refused for good: the
// request cannot become valid, and the admin can still retire the phone)
export type LeaveStep = 'done' | 'retry' | 'drop';

export function afterLeaveAnswer(answer: { ok: true } | { ok: false; error: string }): LeaveStep {
  if (answer.ok) return 'done';
  return answer.error === 'offline' || answer.error === 'server_error' || answer.error === 'not_configured' ? 'retry' : 'drop';
}

// A stored value read back: anything unexpected counts as nothing pending
export function readPendingLeave(stored: unknown): PendingLeave | null {
  if (typeof stored !== 'object' || stored === null) return null;
  const { deviceId, mac } = stored as Record<string, unknown>;
  return typeof deviceId === 'string' && DEVICE_ID_RE.test(deviceId) && typeof mac === 'string' && MAC_RE.test(mac) ? { deviceId, mac } : null;
}
