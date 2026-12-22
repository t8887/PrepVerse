import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { fontFamily, fontSize, radius, space, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';

interface ActionRowProps {
  /** Left-side text — takes all available width, never shrinks below the button. */
  label: string;
  /** Button label. */
  action: string;
  /** Called when the button is pressed. */
  onAction: () => void;
  /** When true the button is rendered but non-interactive. */
  disabled?: boolean;
}

/** A row with shrinkable label text on the left and a compact ghost button on the right. */
export function ActionRow({ label, action, onAction, disabled }: ActionRowProps) {
  const { roles } = useTheme();
  return (
    <View style={styles.row}>
      <AppText tone="soft" style={styles.label}>{label}</AppText>
      <Pressable
        onPress={onAction}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={action}
        hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
        style={({ pressed }) => [
          styles.btn,
          {
            borderColor: roles.borderStrong,
            backgroundColor: pressed ? roles.accentTint : 'transparent',
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <AppText
          tone="accent"
          style={{ fontFamily: fontFamily.bodySemibold, fontSize: fontSize.sm }}
        >
          {action}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  label: {
    flex: 1,
    flexShrink: 1,
  },
  btn: {
    height: 36,
    minWidth: touchTarget,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
