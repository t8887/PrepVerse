import { StyleSheet, View } from 'react-native';
import { space } from '../theme/tokens';
import { AppText } from './AppText';

interface Props {
  /** Short headline, e.g. "No results". */
  title: string;
  /** Optional body text explaining why or what to try. */
  message?: string;
}

/** Centred empty / no-hits placeholder. */
export function EmptyState({ title, message }: Props) {
  return (
    <View style={styles.container}>
      <AppText variant="lead" tone="muted" style={styles.title}>
        {title}
      </AppText>
      {message ? (
        <AppText tone="muted" style={styles.message}>
          {message}
        </AppText>
      ) : undefined}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[8],
    gap: space[2],
  },
  title: {
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
  },
});
