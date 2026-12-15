import { Tabs } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { fontFamily, fontSize, space } from '../../src/theme/tokens';

/** Bottom-tab navigator. Ask/Review screens are added in later tasks. */
export default function TabsLayout() {
  const { roles } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: roles.surface,
          borderTopColor: roles.border,
          borderTopWidth: 1,
          paddingBottom: space[1],
          paddingTop: space[1],
        },
        tabBarActiveTintColor: roles.accent,
        tabBarInactiveTintColor: roles.textMuted,
        tabBarLabelStyle: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.label },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
    </Tabs>
  );
}
