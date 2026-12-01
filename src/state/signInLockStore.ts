import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { afterWrongPassword, NO_LOCK, readLock, type SignInLock } from '@/shared/auth/signInLock';

// The wrong-password count and cooldown of the sign-in screen (owner, 2026-12-01). Stored on this
// device, so closing the app does not end the cooldown.

type SignInLockState = SignInLock & {
  wrongPassword: (nowMs: number) => void;
  clear: () => void;
};

const deviceStorage = createJSONStorage<SignInLock>(() => ({
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => {
    Storage.removeItemSync(key);
  },
}));

export const useSignInLockStore = create<SignInLockState>()(
  persist(
    (set, get) => ({
      ...NO_LOCK,
      wrongPassword: (nowMs) => set(afterWrongPassword(get(), nowMs)),
      clear: () => set(NO_LOCK),
    }),
    {
      name: 'sign-in-lock',
      storage: deviceStorage,
      partialize: ({ failures, lockedUntilMs }) => ({ failures, lockedUntilMs }),
      merge: (persisted, current) => ({ ...current, ...readLock(persisted) }),
    },
  ),
);
