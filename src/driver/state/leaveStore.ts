import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { readPendingLeave, type PendingLeave } from '@/shared/driver/leave';

// A leave request the server has not had yet (owner, 2026-12-01). Kept apart from the driver store,
// because leaving clears that store. Only the device id and the request's signature: never a key.

type Stored = { pending: PendingLeave | null };

type LeaveState = Stored & {
  setPending: (pending: PendingLeave | null) => void;
};

const deviceStorage = createJSONStorage<Stored>(() => ({
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => {
    Storage.removeItemSync(key);
  },
}));

export const useLeaveStore = create<LeaveState>()(
  persist(
    (set) => ({
      pending: null,
      setPending: (pending) => set({ pending }),
    }),
    {
      name: 'driver-leave',
      storage: deviceStorage,
      partialize: ({ pending }) => ({ pending }),
      merge: (persisted, current) => ({ ...current, pending: readPendingLeave((persisted as Partial<Stored> | undefined)?.pending) }),
    },
  ),
);
