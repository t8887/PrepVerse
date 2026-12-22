import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { fontFamily, fontSize, lineHeight, maxDisplayFontScale } from '../theme/tokens';

/** Typographic roles available to screens. */
export type AppTextVariant =
  'display' | 'title' | 'cardTitle' | 'lead' | 'body' | 'sm' | 'label' | 'mono';

/** Text colour roles (never `textFaint`, which fails contrast). */
export type AppTextTone = 'text' | 'soft' | 'muted' | 'accent' | 'onAccent';

/** Static variant styles; display family is overridden per-theme at render time. */
const VARIANTS: Record<AppTextVariant, TextStyle> = {
  display: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.display,
    lineHeight: Math.round(fontSize.display * lineHeight.tight),
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.title,
    lineHeight: Math.round(fontSize.title * lineHeight.tight),
  },
  cardTitle: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.cardTitle,
    lineHeight: Math.round(fontSize.cardTitle * lineHeight.tight),
  },
  lead: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.lead,
    lineHeight: Math.round(fontSize.lead * lineHeight.body),
  },
  body: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.base,
    lineHeight: Math.round(fontSize.base * lineHeight.body),
  },
  sm: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    lineHeight: Math.round(fontSize.sm * lineHeight.body),
  },
  label: {
    fontFamily: fontFamily.monoMedium,
    fontSize: fontSize.label,
    lineHeight: Math.round(fontSize.label * lineHeight.body),
  },
  mono: {
    fontFamily: fontFamily.mono,
    fontSize: fontSize.sm,
    lineHeight: Math.round(fontSize.sm * lineHeight.body),
  },
};

/** Display variants that use the theme's displayFont (Bangers in comic-book mode). */
const DISPLAY_VARIANTS: AppTextVariant[] = ['display', 'title', 'cardTitle'];
const CAPPED: AppTextVariant[] = ['display', 'title', 'cardTitle'];

/** Themed text with a typographic variant and a colour tone. */
export function AppText({
  variant = 'body',
  tone = 'text',
  style,
  ...rest
}: TextProps & { variant?: AppTextVariant; tone?: AppTextTone }) {
  const { roles } = useTheme();
  const color = {
    text: roles.text,
    soft: roles.textSoft,
    muted: roles.textMuted,
    accent: roles.accent,
    onAccent: roles.onAccent,
  }[tone];
  const fontFamilyOverride = DISPLAY_VARIANTS.includes(variant)
    ? { fontFamily: roles.displayFont }
    : {};
  return (
    <Text
      maxFontSizeMultiplier={CAPPED.includes(variant) ? maxDisplayFontScale : undefined}
      {...rest}
      style={[
        { includeFontPadding: false },
        VARIANTS[variant],
        fontFamilyOverride,
        { color },
        style,
      ]}
    />
  );
}
