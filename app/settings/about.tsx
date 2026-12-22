import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import RNWebView from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { renderPage } from '../../src/render/template';
import { renderMarkdown } from '../../src/render/markdownIt';
import { space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { ScreenHeader } from '../../src/ui';

/** Markdown content bundled at build time. Update when ARCHITECTURE.md changes. */
const CONTENT = `
# How PrepVerse works

PrepVerse is a private, offline Android study app. It syncs markdown notes from GitHub, lets you read them, search them, ask an on-device LLM that cites the exact line it used, and review Q&A cards with spaced repetition.

## Stack

- **Expo SDK 58** · React Native 0.88.2 · TypeScript strict · New Architecture
- **SQLite** (expo-sqlite + FTS5 + sqlite-vec) for all notes, cards, and progress
- **MMKV** for settings, model state, and render cache
- **react-native-executorch** v1.0 for on-device AI (Qwen3 1.7B, LFM2.5 1.2B, Kokoro TTS, Nomic Embed)

## Sync

The app downloads a GitHub tarball, parses 142 markdown files into sections, chunks, and cards, then stores them in SQLite. FTS5, trigram, and 384-dim vector indexes are built at index time. Incremental syncs re-index only changed files.

## Search

Three indexes merged with **Reciprocal Rank Fusion**: FTS5 (porter stemmer), trigram (exact substring), and vector KNN (semantic). The "By meaning" toggle loads the embedding model on demand.

## Ask

1. Retrieve the top 3 note chunks (RRF score).
2. Guardrail: skip the model if no relevant note found (score &lt; 0.01).
3. Trim each note to its 8 most relevant sentences.
4. Send to Qwen3 1.7B with a short system prompt: answer only from the notes.
5. Post-guardrail: cut trailing sentence, validate citation numbers, strip meta openers.
6. Citation chips jump to the source line.

## Review

FSRS (Free Spaced Repetition Scheduler) models stability and difficulty per card. Ratings: Again / Hard / Good / Easy. Good/Easy → 3 XP; Again/Hard → 1 XP. Every 5-combo gives +2 bonus XP.

## Gamification

Levels (XP threshold = 50 × n × (n+1) / 2), daily goal ring, combo, streak freeze, 8 achievements. Sounds via react-native-audio-api; haptics via expo-haptics.

## Privacy

Five private folders are indexed on-device but never shown in widgets, notifications, or logs. The app never writes to GitHub.

---

For the full architecture guide with Mermaid diagrams and design decisions, see \`docs/ARCHITECTURE.md\` in the source repo.
`;

const { html, hasMermaid } = renderMarkdown(CONTENT, { path: 'docs/ARCHITECTURE.md' });
const HTML = renderPage(html, { title: 'How PrepVerse works', hasMermaid });

/** Settings › About › How PrepVerse works — bundled architecture guide. */
export default function AboutScreen() {
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.screen, { backgroundColor: roles.bg, paddingTop: insets.top }]}>
      <ScreenHeader title="How PrepVerse works" onBack={() => router.back()} />
      <RNWebView
        source={{ html: HTML }}
        style={styles.webView}
        originWhitelist={['*']}
        javaScriptEnabled
        scrollEnabled
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  webView: { flex: 1, marginTop: space[1] },
});
