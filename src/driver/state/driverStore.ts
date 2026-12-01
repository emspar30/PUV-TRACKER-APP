import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { DriverProvisioning } from '@/shared/driver/provisioning';

// DR4: what the driver phone keeps about its setup. Never a secret: the beacon secret and the SMS key
// go straight from the setup code into the native module (Android Keystore). The admin PIN is kept
// only as its salted hash.

export type DriverSetup = Pick<
  DriverProvisioning,
  'deviceId' | 'vehicleId' | 'shortId' | 'routeCode' | 'plate' | 'gatewayNumbers' | 'adminPinHash' | 'adminPinSalt'
> & { provisionedAtMs: number };

type Stored = {
  setup: DriverSetup | null;
  beaconEnabled: boolean;
  // When a signed retire notice for this phone arrived (an admin retired it), or null
  retiredAtMs: number | null;
  // The retiredAtMs whose pop-up was shown (shared/driver/retireNotice.ts), or null
  retiredDialogSeenAtMs: number | null;
};

type DriverState = Stored & {
  setSetup: (setup: DriverSetup) => void;
  setBeaconEnabled: (on: boolean) => void;
  setRetired: (atMs: number) => void;
  // 2026-12-01: the gateway numbers the server lists (shared/driver/gatewayNumbers.ts)
  setGatewayNumbers: (numbers: string[]) => void;
  markRetiredDialogSeen: (retiredAtMs: number) => void;
  resetDriver: () => void;
};

const DEFAULTS: Stored = { setup: null, beaconEnabled: false, retiredAtMs: null, retiredDialogSeenAtMs: null };

const deviceStorage = createJSONStorage<Stored>(() => ({
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => {
    Storage.removeItemSync(key);
  },
}));

// The secrets must never be stored here, whatever the caller passes
export function setupFrom(payload: DriverProvisioning, nowMs: number): DriverSetup {
  const { deviceId, vehicleId, shortId, routeCode, plate, gatewayNumbers, adminPinHash, adminPinSalt } = payload;
  return { deviceId, vehicleId, shortId, routeCode, plate, gatewayNumbers: [...gatewayNumbers], adminPinHash, adminPinSalt, provisionedAtMs: nowMs };
}

const isString = (value: unknown): value is string => typeof value === 'string';

function validSetup(value: unknown): DriverSetup | null {
  if (typeof value !== 'object' || value === null) return null;
  const s = value as Record<string, unknown>;
  const ok =
    isString(s.deviceId) &&
    isString(s.vehicleId) &&
    typeof s.shortId === 'number' &&
    isString(s.routeCode) &&
    isString(s.plate) &&
    Array.isArray(s.gatewayNumbers) &&
    s.gatewayNumbers.every(isString) &&
    isString(s.adminPinHash) &&
    isString(s.adminPinSalt) &&
    typeof s.provisionedAtMs === 'number';
  return ok ? setupFrom(s as unknown as DriverProvisioning, s.provisionedAtMs as number) : null;
}

export const useDriverStore = create<DriverState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setSetup: (setup) => set({ setup }),
      setBeaconEnabled: (beaconEnabled) => set({ beaconEnabled }),
      setGatewayNumbers: (numbers) => set((state) => (state.setup ? { setup: { ...state.setup, gatewayNumbers: [...numbers] } } : {})),
      // The first notice counts; a repeat does not move the time
      setRetired: (atMs) => set((state) => ({ retiredAtMs: state.retiredAtMs ?? atMs, beaconEnabled: false })),
      markRetiredDialogSeen: (retiredAtMs) => set({ retiredDialogSeenAtMs: retiredAtMs }),
      resetDriver: () => set(DEFAULTS),
    }),
    {
      name: 'driver',
      storage: deviceStorage,
      partialize: ({ setup, beaconEnabled, retiredAtMs, retiredDialogSeenAtMs }) => ({ setup, beaconEnabled, retiredAtMs, retiredDialogSeenAtMs }),
      // A damaged or old saved value falls back to "not set up", never to a half setup
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Stored>;
        return {
          ...current,
          setup: validSetup(saved.setup),
          beaconEnabled: typeof saved.beaconEnabled === 'boolean' ? saved.beaconEnabled : current.beaconEnabled,
          retiredAtMs: typeof saved.retiredAtMs === 'number' ? saved.retiredAtMs : null,
          retiredDialogSeenAtMs: typeof saved.retiredDialogSeenAtMs === 'number' ? saved.retiredDialogSeenAtMs : null,
        };
      },
    },
  ),
);
