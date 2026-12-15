import { StyleSheet, View } from 'react-native';
import { space } from '../theme/tokens';
import { AppText } from './AppText';
import { Button } from './Button';

/** Centered message with an optional retry-style action. */
export function ErrorState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <AppText variant="title" style={styles.center}>
        {title}
      </AppText>
      {message ? (
        <AppText tone="muted" style={styles.center}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[6],
    gap: space[4],
  },
  center: { textAlign: 'center' },
});
