import {
  Component,
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  type ComponentClass,
} from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import RNWebView, { type WebViewMessageEvent } from 'react-native-webview';
import { encodeToWeb, parseFromWeb } from '../render/bridge';
import type { NoteWebViewHandle, NoteWebViewProps } from './NoteWebView.types';

/**
 * The props this screen uses. react-native-webview's own typings intersect the iOS, Android
 * and Windows props into `never`, so the component is typed here, in one place.
 */
interface WebProps {
  source: { uri: string };
  style: StyleProp<ViewStyle>;
  originWhitelist: string[];
  allowFileAccess: boolean;
  allowFileAccessFromFileURLs: boolean;
  javaScriptEnabled: boolean;
  domStorageEnabled: boolean;
  setSupportMultipleWindows: boolean;
  mixedContentMode: 'never' | 'always' | 'compatibility';
  injectedJavaScriptBeforeContentLoaded: string;
  onMessage: (e: WebViewMessageEvent) => void;
  onShouldStartLoadWithRequest: (request: { url: string }) => boolean;
  onError: () => void;
  onHttpError: () => void;
  onRenderProcessGone: () => void;
  menuItems?: { key: string; label: string }[];
  onCustomMenuItemSelected?: (e: { nativeEvent: { key: string } }) => void;
}

type WebInstance = Component<WebProps> & { injectJavaScript(script: string): void };

const Web = RNWebView as unknown as ComponentClass<WebProps>;

/** Sets the theme as soon as the document exists, before the page's own script runs. */
function schemeScript(scheme: 'dark' | 'light'): string {
  return `(function(){var s='${scheme}';function a(){if(document.documentElement)document.documentElement.setAttribute('data-scheme',s)}a();document.addEventListener('readystatechange',a);})();true;`;
}

/**
 * The note page in a locked-down WebView: only the cached file may load, scripts and
 * fonts come from `document/web/`, and every message from the page is validated.
 */
export const NoteWebView = forwardRef<NoteWebViewHandle, NoteWebViewProps>(function NoteWebView(
  { uri, initialScheme, backgroundColor, onMessage, onFailure },
  ref,
) {
  const web = useRef<WebInstance>(null);
  useImperativeHandle(
    ref,
    () => ({ send: (msg) => web.current?.injectJavaScript(encodeToWeb(msg)) }),
    [],
  );
  const before = useMemo(() => schemeScript(initialScheme), [initialScheme]);
  const handle = useCallback(
    (e: WebViewMessageEvent) => {
      const msg = parseFromWeb(e.nativeEvent.data);
      if (msg) onMessage(msg);
    },
    [onMessage],
  );
  const handleCustomMenu = useCallback(
    (e: { nativeEvent: { key: string } }) => {
      if (e.nativeEvent.key === 'highlight') {
        web.current?.injectJavaScript('window.__pvHighlight();true;');
      }
    },
    [],
  );
  return (
    <Web
      ref={web}
      source={{ uri }}
      style={[styles.web, { backgroundColor }]}
      originWhitelist={['file://*']}
      allowFileAccess
      allowFileAccessFromFileURLs
      javaScriptEnabled
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      mixedContentMode="never"
      injectedJavaScriptBeforeContentLoaded={before}
      onMessage={handle}
      onShouldStartLoadWithRequest={(r) => r.url === uri || r.url.startsWith(`${uri}#`)}
      onError={onFailure}
      onHttpError={onFailure}
      onRenderProcessGone={onFailure}
      menuItems={[{ key: 'highlight', label: 'Highlight' }]}
      onCustomMenuItemSelected={handleCustomMenu}
    />
  );
});

const styles = StyleSheet.create({ web: { flex: 1 } });
