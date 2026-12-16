/** Web stub — eval screen requires the Android native build. */
import { View } from 'react-native';
import { AppText } from '../../src/ui/AppText';
import { useTheme } from '../../src/theme/useTheme';
import { space } from '../../src/theme/tokens';

export default function EvalScreen() {
  const { roles } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: roles.bg, padding: space[6] }}>
      <AppText variant="title">Ask Eval</AppText>
      <AppText tone="muted" style={{ marginTop: space[3], textAlign: 'center' }}>
        Requires a native Android build.{'\n'}
        Run via: npx expo run:android --device
      </AppText>
    </View>
  );
}
