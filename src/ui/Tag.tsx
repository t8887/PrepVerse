import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme/tokens';
import { AppText } from './AppText';

/** Compact outlined tag for domains and difficulty. */
export function Tag({ label }: { label: string }) {
  const { roles } = useTheme();
  return (
    <View style={[styles.tag, { borderColor: roles.border, backgroundColor: roles.surfaceRaised }]}>
      <AppText variant="label" tone="soft">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.sm,
    borderWidth: 1,
  },
});
