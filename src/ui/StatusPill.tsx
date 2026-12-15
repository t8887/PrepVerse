import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme/tokens';
import { AppText } from './AppText';

/** Note or card status; always shown with a text label, never colour alone. */
export type Status = 'todo' | 'draft' | 'solid' | 'mastered' | 'active' | 'private';

const LABEL: Record<Status, string> = {
  todo: 'To do',
  draft: 'Draft',
  solid: 'Solid',
  mastered: 'Mastered',
  active: 'Active',
  private: 'Private',
};

/** Small pill with a status word; `private` uses the brand-olive fill. */
export function StatusPill({ status }: { status: Status }) {
  const { roles } = useTheme();
  const isPrivate = status === 'private';
  const filled = status === 'mastered' || status === 'solid';
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${LABEL[status]}`}
      style={[
        styles.pill,
        {
          backgroundColor: isPrivate ? roles.brandOlive : filled ? roles.accentTint : 'transparent',
          borderColor: isPrivate ? roles.brandOlive : roles.borderStrong,
        },
      ]}
    >
      <AppText
        variant="label"
        style={{ color: isPrivate ? roles.onBrandOlive : roles.textSoft }}
        maxFontSizeMultiplier={1.3}
      >
        {LABEL[status]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
