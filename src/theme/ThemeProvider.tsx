import { createContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useSettings, updateSettings } from '../settings/settingsStore';
import { oliveDark, paper, comicBook, type Roles } from './tokens';
import { resolveScheme } from './resolveScheme';

/** User's theme choice; `system` follows the OS, `comic` uses the comic-book skin. */
export type ThemePreference = 'system' | 'dark' | 'light' | 'comic';

/** What `useTheme` returns. */
export interface ThemeContextValue {
  roles: Roles;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

/** React context holding the active theme; use `useTheme` instead of reading it directly. */
export const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Provides the active role map, persisted via settingsStore. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const preference = useSettings((s) => s.theme);
  const value = useMemo<ThemeContextValue>(() => {
    let roles: Roles;
    if (preference === 'comic') {
      roles = comicBook;
    } else {
      const scheme = resolveScheme(preference, system);
      roles = scheme === 'dark' ? oliveDark : paper;
    }
    return {
      roles,
      preference,
      setPreference: (p) => updateSettings({ theme: p }),
    };
  }, [preference, system]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
