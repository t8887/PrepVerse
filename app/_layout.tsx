import { useFonts } from 'expo-font';
import { Redirect, Stack, useRootNavigationState } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { disableExecuTorchTelemetry } from '../src/platform/execuTorchTelemetry';
import { useDbState, DbProvider } from '../src/db/DbProvider';
import { metaRepo } from '../src/db/repositories/meta';
import { fontAssets } from '../src/theme/fonts';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { useTheme } from '../src/theme/useTheme';

void SplashScreen.preventAutoHideAsync();
// Disable ExecuTorch telemetry at startup (SPEC §2.4 / hard rule 4)
disableExecuTorchTelemetry();

/**
 * Checks whether a first sync has ever completed and redirects to /onboarding
 * if not. Only runs once the DB is ready and the navigator is mounted.
 */
function OnboardingGate() {
  const dbState = useDbState();
  const navState = useRootNavigationState();
  const [synced, setSynced] = useState<boolean | null>(null);

  useEffect(() => {
    if (dbState.status !== 'ready' || !navState?.key) return;
    metaRepo.get(dbState.db, 'synced_commit').then((v) => setSynced(v !== null)).catch(() => setSynced(false));
  }, [dbState, navState?.key]);

  // Redirect to onboarding only once we know the answer
  if (synced === false) return <Redirect href="/onboarding" />;
  return null;
}

function ThemedStack() {
  const { roles } = useTheme();
  return (
    <>
      <StatusBar style={roles.scheme === 'dark' ? 'light' : 'dark'} />
      <OnboardingGate />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: roles.bg } }} />
    </>
  );
}

/** Root layout: loads fonts, provides the theme, holds the splash until ready. */
export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <ThemeProvider>
      <DbProvider>
        <ThemedStack />
      </DbProvider>
    </ThemeProvider>
  );
}
