import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme/tokens';
import { AppText } from './AppText';
import { Button } from './Button';

/** Bottom sheet over a dimmed backdrop; Android Back and a tap outside both close it. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: roles.shadow }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`Close ${title}`}
        />
        <View
          style={[
            styles.panel,
            {
              backgroundColor: roles.surfaceRaised,
              borderColor: roles.border,
              paddingBottom: insets.bottom + space[4],
            },
          ]}
        >
          <View style={styles.header}>
            <AppText variant="cardTitle" style={styles.title} numberOfLines={1}>
              {title}
            </AppText>
            <Button label="Close" variant="ghost" onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    maxHeight: '70%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    paddingTop: space[4],
    paddingHorizontal: space[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    marginBottom: space[2],
  },
  title: { flex: 1 },
});
