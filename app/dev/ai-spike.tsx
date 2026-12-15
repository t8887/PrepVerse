/** Web stub — react-native-executorch requires a native Android/iOS build. */
import { View } from 'react-native';
import { AppText } from '../../src/ui/AppText';
import { useTheme } from '../../src/theme/useTheme';
import { space } from '../../src/theme/tokens';

export default function AiSpikeScreen() {
  const { roles } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: roles.bg, padding: space[6] }}>
      <AppText variant="title">AI Spike</AppText>
      <AppText tone="muted" style={{ marginTop: space[3], textAlign: 'center' }}>
        react-native-executorch requires a native Android build.{'\n'}
        Run via: npx expo run:android --device
      </AppText>
    </View>
  );
}
