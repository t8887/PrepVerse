import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

interface ScreenHeaderProps {
  /** Main heading, rendered in serif title font. */
  title: string;
  /** Called when the back arrow is pressed. */
  onBack: () => void;
  /** Optional subtitle line below the title. */
  subtitle?: string;
  /** Optional element anchored to the right side of the header. */
  right?: React.ReactNode;
}

/** Shared screen header: back arrow + serif title, opaque status-bar strip, same height on every screen. */
export function ScreenHeader({ title, onBack, subtitle, right }: ScreenHeaderProps) {
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + space[2], backgroundColor: roles.bg, borderBottomColor: roles.border },
      ]}
    >
      <View style={styles.row}>
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={24} color={String(roles.accent)} />
        </Pressable>
        <View style={styles.titleArea}>
          <AppText variant="title" numberOfLines={1}>{title}</AppText>
          {subtitle ? <AppText variant="sm" tone="muted">{subtitle}</AppText> : null}
        </View>
        {right ? <View style={styles.rightSlot}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: space[2],
    paddingHorizontal: space[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  backBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -space[3],
  },
  titleArea: {
    flex: 1,
    paddingLeft: space[1],
  },
  rightSlot: {
    marginLeft: space[2],
  },
});
