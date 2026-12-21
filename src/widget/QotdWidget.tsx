import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { palette } from '../theme/tokens';

interface Props {
  /** The question to show, or null when nothing is due ("All caught up"). */
  question: string | null;
}

/** Dark-scheme variant of the Question-of-the-Day widget. */
export function QotdWidgetDark({ question }: Props) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={question ?? 'All caught up'}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'center',
        backgroundColor: palette.neutral900,
        borderRadius: 16,
        padding: 14,
      }}
    >
      <TextWidget
        text="PrepVerse"
        style={{
          fontSize: 10,
          fontWeight: '600',
          color: palette.lime300,
          marginBottom: 6,
        }}
      />
      <TextWidget
        text={question ?? 'All caught up ✓'}
        maxLines={4}
        truncate="END"
        style={{
          fontSize: 14,
          color: palette.neutral100,
          lineHeight: 20,
        }}
      />
    </FlexWidget>
  );
}

/** Light-scheme variant of the Question-of-the-Day widget. */
export function QotdWidgetLight({ question }: Props) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={question ?? 'All caught up'}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'center',
        backgroundColor: palette.neutral50,
        borderRadius: 16,
        padding: 14,
      }}
    >
      <TextWidget
        text="PrepVerse"
        style={{
          fontSize: 10,
          fontWeight: '600',
          color: palette.olive700,
          marginBottom: 6,
        }}
      />
      <TextWidget
        text={question ?? 'All caught up ✓'}
        maxLines={4}
        truncate="END"
        style={{
          fontSize: 14,
          color: palette.neutral900,
          lineHeight: 20,
        }}
      />
    </FlexWidget>
  );
}
