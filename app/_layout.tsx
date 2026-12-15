import { Stack } from 'expo-router';

/** Root layout: a bare stack until the theme and DB bootstrap land (P0-T02, P1-T01). */
export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
