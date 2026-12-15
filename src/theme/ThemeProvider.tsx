import { createContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { oliveDark, paper, type Roles } from './tokens';

/** User's theme choice; `system` follows the OS. */
export type ThemePreference = 'system' | 'dark' | 'light';

/** What `useTheme` returns. */
export interface ThemeContextValue {
  roles: Roles;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

/** React context holding the active theme; use `useTheme` instead of reading it directly. */
export const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Provides the active role map; persistence arrives with Settings (P1-T11). */
export function ThemeProvider({
  children,
  initial = 'system',
}: {
  children: ReactNode;
  initial?: ThemePreference;
}) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>(initial);
  const value = useMemo<ThemeContextValue>(() => {
    const dark = preference === 'system' ? system !== 'light' : preference === 'dark';
    return { roles: dark ? oliveDark : paper, preference, setPreference };
  }, [preference, system]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
