import { Pressable, StyleSheet } from 'react-native';
import { touchTarget } from '../theme/tokens';

/** Exactly the icon dimensions; outer touch target is 48 dp per §13.3 and §16.4. */
const ICON_SIZE = 24;
const TARGET_SIZE = touchTarget; // 48

interface IconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
}

/** A 24 dp icon inside a 48 dp pressable touch target with pressed feedback. */
export function IconButton({ onPress, accessibilityLabel, children }: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={(TARGET_SIZE - ICON_SIZE) / 2}
      style={({ pressed }) => [styles.target, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    width: TARGET_SIZE,
    height: TARGET_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
});
