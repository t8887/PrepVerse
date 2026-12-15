import { useContext } from 'react';
import { ThemeContext, type ThemeContextValue } from './ThemeProvider';

/** Returns the active theme; throws outside a ThemeProvider. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
