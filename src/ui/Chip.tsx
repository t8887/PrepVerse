import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { fontFamily, fontSize, lineHeight, radius, space } from '../theme/tokens';
import { AppText } from './AppText';

interface Props {
  /** Display label. */
  label: string;
  /** Whether the chip is currently selected. */
  active: boolean;
  /** Callback when tapped. */
  onPress: () => void;
}

/** Togglable filter chip: accent fill when active, outlined when inactive. */
export function Chip({ label, active, onPress }: Props) {
  const { roles } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active
            ? pressed
              ? roles.accentHover
              : roles.accent
            : pressed
              ? roles.accentTint
              : 'transparent',
          borderColor: active ? roles.accent : roles.border,
        },
      ]}
    >
      <AppText
        style={[
          styles.label,
          { color: active ? roles.onAccent : roles.textSoft },
        ]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  label: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: fontSize.sm,
    lineHeight: Math.round(fontSize.sm * lineHeight.body),
    includeFontPadding: false,
  },
});
