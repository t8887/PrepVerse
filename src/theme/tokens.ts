/** Raw colour palette; roles below are the only thing components may use. */
export const palette = {
  neutral50: '#f4f2e6',
  neutral100: '#eeebe5',
  neutral200: '#cfcac1',
  neutral400: '#9a948a',
  neutral500: '#6f6a62',
  neutral600: '#4d4840',
  neutral700: '#2e2b26',
  neutral800: '#201e1a',
  neutral850: '#1f1d19',
  neutral900: '#171613',
  neutral950: '#0f0e0c',
  lime200: '#e4e9a6',
  lime300: '#d8de8a',
  olive700: '#3b4320',
  olive900: '#23280f',
  olive950: '#23261a',
  white: '#ffffff',
  // Comic-book skin palette
  comicPaper: '#f9f5eb',
  comicSurface: '#fff9f0',
  comicRed: '#c01f14',
  comicRedDark: '#961712',
  comicYellow: '#f7c948',
} as const;

/** Semantic colour roles for one theme. */
export interface Roles {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceRaised: string;
  text: string;
  textSoft: string;
  textMuted: string;
  textFaint: string; // fails contrast: decoration and large text only
  border: string;
  borderStrong: string;
  accent: string;
  onAccent: string;
  brandOlive: string;
  onBrandOlive: string;
  focus: string;
  accentHover: string;
  accentTint: string;
  gridDot: string;
  shadow: string;
  /** Display/title font family; Bangers for comic-book, EB Garamond otherwise. */
  displayFont: string;
  /** Card border width in dp; 2 for comic-book ink borders, 1 otherwise. */
  cardBorderWidth: 1 | 2;
}

/** Portfolio olive-dark theme (default). */
export const oliveDark: Roles = {
  scheme: 'dark',
  bg: palette.neutral950,
  surface: palette.neutral900,
  surfaceRaised: palette.neutral800,
  text: palette.neutral100,
  textSoft: palette.neutral200,
  textMuted: palette.neutral400,
  textFaint: palette.neutral500,
  border: palette.neutral700,
  borderStrong: palette.neutral600,
  accent: palette.lime300,
  onAccent: palette.olive900,
  brandOlive: palette.olive700,
  onBrandOlive: palette.neutral100,
  focus: palette.lime300,
  accentHover: palette.lime200,
  accentTint: 'rgba(216,222,138,0.12)',
  gridDot: 'rgba(238,235,229,0.06)',
  shadow: 'rgba(0,0,0,0.35)',
  displayFont: 'EBGaramond-SemiBold',
  cardBorderWidth: 1,
} satisfies Roles;

/** Comic-book skin: newsprint bg, bold ink borders, vivid red accent. */
export const comicBook: Roles = {
  scheme: 'light',
  bg: palette.comicPaper,
  surface: palette.comicSurface,
  surfaceRaised: palette.white,
  text: palette.neutral950,
  textSoft: palette.neutral800,
  textMuted: palette.neutral600,
  textFaint: palette.neutral400,
  border: palette.neutral950,
  borderStrong: palette.neutral950,
  accent: palette.comicRed,
  onAccent: palette.white,
  brandOlive: palette.comicYellow,
  onBrandOlive: palette.neutral950,
  focus: palette.comicRed,
  accentHover: palette.comicRedDark,
  accentTint: 'rgba(192,31,20,0.10)',
  gridDot: 'rgba(10,8,6,0.07)',
  shadow: 'rgba(10,8,6,0.40)',
  displayFont: 'Bangers-Regular',
  cardBorderWidth: 2,
} satisfies Roles;

/** Portfolio paper (light) theme. */
export const paper: Roles = {
  scheme: 'light',
  bg: palette.neutral50,
  surface: palette.neutral100,
  surfaceRaised: palette.white,
  text: palette.neutral950,
  textSoft: palette.neutral800,
  textMuted: palette.neutral600,
  textFaint: palette.neutral400,
  border: palette.neutral200,
  borderStrong: palette.neutral400,
  accent: palette.olive700,
  onAccent: palette.neutral50,
  brandOlive: palette.lime300,
  onBrandOlive: palette.olive900,
  focus: palette.olive700,
  accentHover: palette.olive900,
  accentTint: 'rgba(59,67,32,0.10)',
  gridDot: 'rgba(15,14,12,0.08)',
  shadow: 'rgba(15,14,12,0.12)',
  displayFont: 'EBGaramond-SemiBold',
  cardBorderWidth: 1,
} satisfies Roles;

/** Spacing scale in dp. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;
/** Corner radii in dp. */
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
/** Animation durations in ms. */
export const duration = { fast: 150, base: 300, slow: 500 } as const;
/** Ease-out bezier control points (use with Easing.bezier). */
export const easeOut = [0.22, 1, 0.36, 1] as const;
/** Font sizes in sp (the portfolio's 390 px end of each fluid range). */
export const fontSize = {
  tag: 11,
  label: 12,
  badge: 12,
  sm: 15,
  base: 16,
  metricLabel: 17,
  lead: 18,
  xl: 20,
  cardTitle: 24,
  listTitle: 24,
  wordmark: 24,
  title: 28,
  stat: 32,
  display: 44,
  metric: 56,
  sectionNumber: 88,
} as const;
/** Font family names as registered by the embedded TTFs. */
export const fontFamily = {
  display: 'EBGaramond-SemiBold',
  displayRegular: 'EBGaramond-Regular',
  body: 'InstrumentSans-Regular',
  bodyMedium: 'InstrumentSans-Medium',
  bodySemibold: 'InstrumentSans-SemiBold',
  mono: 'GeistMono-Regular',
  monoMedium: 'GeistMono-Medium',
  /** Display font for the comic-book skin (SIL OFL). */
  comicDisplay: 'Bangers-Regular',
} as const;
/** Opacity of the big faint section number. */
export const sectionNumberOpacity = 0.06;
/** Dot-grid pitch in dp. */
export const gridSpacing = 24;

/** Line-height multipliers (addition to the spec: see D-014). */
export const lineHeight = { tight: 1.15, body: 1.6 } as const;
/** Minimum touch target in dp. */
export const touchTarget = 48;
/** Largest font scale applied to display-size text. */
export const maxDisplayFontScale = 1.3;
