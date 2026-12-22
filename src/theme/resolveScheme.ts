import type { ThemePreference } from './ThemeProvider';

/** Pure: resolves a user preference + phone colour scheme to 'dark' or 'light'. */
export function resolveScheme(
  preference: ThemePreference,
  phoneScheme: 'dark' | 'light' | null | undefined,
): 'dark' | 'light' {
  if (preference === 'dark') return 'dark';
  if (preference === 'light' || preference === 'comic') return 'light';
  return phoneScheme === 'light' ? 'light' : 'dark';
}
