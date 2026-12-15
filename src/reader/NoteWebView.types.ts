import type { FromWeb, ToWeb } from '../render/bridge';

/** What the reader screen can do with the page. */
export interface NoteWebViewHandle {
  send(msg: ToWeb): void;
}

/** Props of the note page view. */
export interface NoteWebViewProps {
  /** `file://` URI of the cached page. */
  uri: string;
  /** Theme to show before the page's own script runs, to avoid a flash. */
  initialScheme: 'dark' | 'light';
  backgroundColor: string;
  onMessage: (msg: FromWeb) => void;
  /** The page failed to load or the WebView process died. */
  onFailure: () => void;
}
