import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import {
  fontFamily,
  fontSize,
  maxDisplayFontScale,
  sectionNumberOpacity,
  space,
} from '../theme/tokens';
import { AppText } from './AppText';

/** Library folder heading: a huge faint number behind the title. */
export function SectionHeading({
  number,
  title,
  meta,
}: {
  number: string;
  title: string;
  meta?: string;
}) {
  const { roles } = useTheme();
  return (
    <View style={styles.wrap} accessible accessibilityRole="header" accessibilityLabel={title}>
      <AppText
        accessibilityElementsHidden
        importantForAccessibility="no"
        maxFontSizeMultiplier={maxDisplayFontScale}
        style={[
          styles.number,
          { color: roles.text, opacity: sectionNumberOpacity, fontFamily: fontFamily.display },
        ]}
      >
        {number}
      </AppText>
      <AppText variant="title">{title}</AppText>
      {meta ? (
        <AppText variant="label" tone="muted">
          {meta}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: space[4], gap: space[1], justifyContent: 'flex-end', minHeight: 96 },
  number: {
    position: 'absolute',
    left: 0,
    top: 0,
    fontSize: fontSize.sectionNumber,
    lineHeight: fontSize.sectionNumber,
  },
});
