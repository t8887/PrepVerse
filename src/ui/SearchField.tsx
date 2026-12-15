import { useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { fontFamily, fontSize, radius, space, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';

interface Props extends Omit<TextInputProps, 'onChangeText'> {
  /** Current value. */
  value: string;
  /** Called with the debounced value (~150 ms after typing stops). */
  onChangeDebounced: (v: string) => void;
  /** Called immediately on every keystroke — use to sync controlled value. */
  onChangeText: (v: string) => void;
  /** Accessible label for the clear button. */
  clearLabel?: string;
}

/**
 * Debounced search text input with an inline clear button.
 * Fires `onChangeDebounced` ~150 ms after the last keystroke.
 */
export function SearchField({
  value,
  onChangeDebounced,
  onChangeText,
  clearLabel = 'Clear search',
  placeholder = 'Search notes…',
  ...rest
}: Props) {
  const { roles } = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChange(text: string) {
    onChangeText(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onChangeDebounced(text), 150);
  }

  function handleClear() {
    if (timer.current) clearTimeout(timer.current);
    onChangeText('');
    onChangeDebounced('');
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: roles.surface, borderColor: roles.border },
      ]}
    >
      <TextInput
        {...rest}
        value={value}
        onChangeText={handleChange}
        placeholder={placeholder}
        placeholderTextColor={roles.textMuted}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.input,
          {
            color: roles.text,
            fontFamily: fontFamily.body,
            fontSize: fontSize.base,
          },
        ]}
      />
      {value.length > 0 && (
        <Pressable
          onPress={handleClear}
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
          style={styles.clearBtn}
          hitSlop={8}
        >
          <AppText tone="muted" style={styles.clearGlyph}>
            ✕
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space[3],
  },
  input: {
    flex: 1,
    paddingVertical: space[2],
  },
  clearBtn: {
    paddingLeft: space[2],
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearGlyph: {
    fontSize: fontSize.sm,
  },
});
