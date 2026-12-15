import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { DbProvider } from '../src/db/DbProvider';
import { fontAssets } from '../src/theme/fonts';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { useTheme } from '../src/theme/useTheme';

void SplashScreen.preventAutoHideAsync();

function ThemedStack() {
  const { roles } = useTheme();
  return (
    <>
      <StatusBar style={roles.scheme === 'dark' ? 'light' : 'dark'} />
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
