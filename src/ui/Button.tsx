import { useState } from 'react';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { fontFamily, fontSize, radius, space, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';

/** Primary (accent fill) or ghost (tinted on press) button, 48 dp tall. */
export function Button({
  label,
  variant = 'primary',
  ...rest
}: Omit<PressableProps, 'children'> & { label: string; variant?: 'primary' | 'ghost' }) {
  const { roles } = useTheme();
  const [focused, setFocused] = useState(false);
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...rest}
      onFocus={(e) => {
        setFocused(true);
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        rest.onBlur?.(e);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: primary
            ? pressed
              ? roles.accentHover
              : roles.accent
            : pressed
              ? roles.accentTint
              : 'transparent',
          borderColor: focused ? roles.focus : primary ? roles.accent : roles.borderStrong,
          borderWidth: focused ? 2 : 1,
          opacity: rest.disabled ? 0.5 : 1,
        },
      ]}
    >
      <AppText
        tone={primary ? 'onAccent' : 'accent'}
        style={{ fontFamily: fontFamily.bodySemibold, fontSize: fontSize.base }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    paddingHorizontal: space[5],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
