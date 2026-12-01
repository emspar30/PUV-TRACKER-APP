import { Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';

import { DialogHost } from '@/components/Dialog';
import { ThemeProvider, useTheme } from '@/theme';

import { useDeviceCheck } from '../features/setup/deviceCheck';

// The driver app's root (APP_VARIANT=driver; app.config.js points Expo Router here).
// One-way by design (PRD 6.2): nothing under src/driver may reach the cloud; lint enforces it.
// DR4: the screen stays on while the app is open, as a dashboard phone on the vehicle charger.
// The app's dialog is drawn above every screen, as in the commuter app (the retired pop-up uses it).
// Unmounted after its activity is gone (a reload with the app in the background), releasing the
// lock is refused; nothing is left to release, so that is not reported as an error.
// 2026-12-01 (owner): with internet, the app also asks whether an admin retired this phone, and sends
// a leave request kept from an offline leave (features/setup/deviceCheck.ts), on every screen.
export default function DriverLayout() {
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  useDeviceCheck();
  return (
    <ThemeProvider>
      <ThemedStack />
    </ThemeProvider>
  );
}

function ThemedStack() {
  const { scheme, colors } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
      <DialogHost />
    </>
  );
}
