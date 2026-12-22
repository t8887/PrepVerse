import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme/tokens';

/** Surface container with border and large radius. */
export function Card({ style, ...rest }: ViewProps) {
  const { roles } = useTheme();
  return (
    <View
      {...rest}
      style={[
        styles.card,
        {
          backgroundColor: roles.surface,
          borderColor: roles.border,
          borderWidth: roles.cardBorderWidth,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space[4] },
});
