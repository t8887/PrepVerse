import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { space } from '../theme/tokens';
import { AppText } from '../ui/AppText';
import type { NoteWebViewHandle, NoteWebViewProps } from './NoteWebView.types';

/** Fallback for the web preview: the reader page needs the Android WebView. */
export const NoteWebView = forwardRef<NoteWebViewHandle, NoteWebViewProps>(function NoteWebView(
  { backgroundColor },
  ref,
) {
  const { roles } = useTheme();
  useImperativeHandle(ref, () => ({ send: () => undefined }), []);
  return (
    <View style={[styles.wrap, { backgroundColor }]}>
      <AppText tone="muted" style={{ color: roles.textMuted }}>
        The reader needs the Android app.
      </AppText>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
});
