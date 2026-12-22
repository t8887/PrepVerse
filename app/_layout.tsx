import '../src/widget/widgetTaskHandler';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { disableExecuTorchTelemetry } from '../src/platform/execuTorchTelemetry';
import { useModelStore } from '../src/ai/modelStore';
import { useDbState, DbProvider } from '../src/db/DbProvider';
import { metaRepo } from '../src/db/repositories/meta';
import { fontAssets } from '../src/theme/fonts';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { useTheme } from '../src/theme/useTheme';

SplashScreen.setOptions({ fade: true });
void SplashScreen.preventAutoHideAsync();
// Disable ExecuTorch telemetry at startup (SPEC §2.4 / hard rule 4)
disableExecuTorchTelemetry();
// Rescue models already on disk and validate stale ready records (FIX-03 T01 / B01-B05)
void useModelStore.getState().initialize();
// Show notifications when the app is in foreground (required by expo-notifications)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Checks whether a first sync has ever completed and imperatively navigates
 * to /onboarding if not. Uses a ref so the redirect fires exactly once —
 * a declarative <Redirect> would re-trigger on every navState key change,
 * causing an infinite update loop.
 */
function OnboardingGate() {
  const dbState = useDbState();
  const navState = useRootNavigationState();
  const router = useRouter();
  const redirected = useRef(false);

  useEffect(() => {
    if (dbState.status !== 'ready' || !navState?.key || redirected.current) return;
    metaRepo.get(dbState.db, 'synced_commit')
      .then((v) => {
        if (v === null && !redirected.current) {
          redirected.current = true;
          router.replace('/onboarding');
        }
      })
      .catch(() => {
        if (!redirected.current) {
          redirected.current = true;
          router.replace('/onboarding');
        }
      });
  }, [dbState, navState?.key, router]);

  return null;
}

function NotificationHandler() {
  const router = useRouter();
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const action = response.notification.request.content.data?.action as string | undefined;
      if (action === 'review') {
        router.push('/(tabs)/review' as never);
      } else {
        router.push('/(tabs)/today' as never);
      }
    });
    return () => sub.remove();
  }, [router]);
  return null;
}

function ThemedStack() {
  const { roles } = useTheme();
  return (
    <>
      <StatusBar style={roles.scheme === 'dark' ? 'light' : 'dark'} />
      <OnboardingGate />
      <NotificationHandler />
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
    <KeyboardProvider>
      <ThemeProvider>
        <DbProvider>
          <ThemedStack />
        </DbProvider>
      </ThemeProvider>
    </KeyboardProvider>
  );
}
