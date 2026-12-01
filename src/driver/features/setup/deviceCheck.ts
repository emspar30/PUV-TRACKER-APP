import { useEffect } from 'react';
import { AppState } from 'react-native';

import { DRIVER_STATUS_CHECK_MIN } from '@/shared/config';
import { refreshedGatewayNumbers } from '@/shared/driver/gatewayNumbers';
import { afterLeaveAnswer, retiredByServer } from '@/shared/driver/leave';
import { leaveMac } from '@/shared/sms/protocol';

import { useDriverStore } from '../../state/driverStore';
import { useLeaveStore } from '../../state/leaveStore';
import { getSmsKey, isBeaconAvailable, stopAdvertising } from '../../../../modules/tunton-beacon';
import { deviceStatus, leaveTunton } from '../registration/api';
import { clearSetup } from './clearSetup';

// Owner, 2026-12-01: a retired phone is told so over the internet too, and a driver can leave Tunton.
// SMS stays the main way (the phone is offline first); these run only when there is internet, and
// any failure just waits for the next check.

const MS_PER_MIN = 60_000;
let running: Promise<void> | null = null;

// Asks the server whether this phone was retired; a retire text signed with this phone's key turns
// it off exactly as the SMS does (shared/driver/inbox.ts, features/heatmap/inbox.ts). 2026-12-01:
// it also takes the gateway numbers the server lists, so a new gateway SIM needs no new setup.
async function checkRetired(): Promise<void> {
  const { setup, retiredAtMs } = useDriverStore.getState();
  if (!setup || retiredAtMs !== null || !isBeaconAvailable()) return;
  const key = await getSmsKey();
  if (!key) return;
  const answer = await deviceStatus(setup.deviceId);
  if (!answer.ok) return;
  if (retiredByServer(answer.notice, setup.deviceId, key)) {
    useDriverStore.getState().setRetired(Date.now());
    await stopAdvertising().catch(() => undefined);
    return;
  }
  const numbers = refreshedGatewayNumbers(setup.gatewayNumbers, answer.gatewayNumbers);
  if (numbers) useDriverStore.getState().setGatewayNumbers(numbers);
}

// Sends a leave request kept from an earlier offline leave
async function sendPendingLeave(): Promise<void> {
  const { pending, setPending } = useLeaveStore.getState();
  if (!pending) return;
  const step = afterLeaveAnswer(await leaveTunton(pending.deviceId, pending.mac));
  if (step !== 'retry') setPending(null);
}

// Both checks, one run at a time
export function runDeviceCheck(): Promise<void> {
  running ??= Promise.all([sendPendingLeave(), checkRetired()])
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      running = null;
    });
  return running;
}

// When the app starts, when it comes back to the screen, and every DRIVER_STATUS_CHECK_MIN
export function useDeviceCheck(): void {
  useEffect(() => {
    void runDeviceCheck();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void runDeviceCheck();
    });
    const timer = setInterval(() => void runDeviceCheck(), DRIVER_STATUS_CHECK_MIN * MS_PER_MIN);
    return () => {
      foreground.remove();
      clearInterval(timer);
    };
  }, []);
}

// The driver leaves Tunton: the request is signed while the key is still on the phone, the beacon
// stops and the setup is cleared at once, and the request goes to the server now or at the next check
export async function leaveThisPhone(): Promise<void> {
  const { setup } = useDriverStore.getState();
  const key = setup && isBeaconAvailable() ? await getSmsKey().catch(() => null) : null;
  if (setup && key) useLeaveStore.getState().setPending({ deviceId: setup.deviceId, mac: leaveMac(setup.deviceId, key) });
  if (isBeaconAvailable()) await stopAdvertising().catch(() => undefined);
  await clearSetup();
  await sendPendingLeave().catch(() => undefined);
}
