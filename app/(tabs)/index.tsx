import { Link, type Href } from 'expo-router';
import { View } from 'react-native';
import { space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText } from '../../src/ui';

/** Placeholder Today screen proving the theme and fonts load. */
export default function Today() {
  const { roles } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[4],
        backgroundColor: roles.bg,
      }}
    >
      <AppText variant="display">PrepVerse</AppText>
      {__DEV__ ? (
        <>
          <Link href={'/dev/notes' as Href}>
            <AppText tone="accent">Open notes (dev)</AppText>
          </Link>
          <Link href={'/dev/kitchen-sink' as Href}>
            <AppText tone="accent">Open kitchen sink</AppText>
          </Link>
        </>
      ) : null}
    </View>
  );
}
