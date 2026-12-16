import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import type { Embedder } from '../../src/ai/embeddingJob';
import { retrieve, type AnswerCard } from '../../src/ai/retrieval';
import { useDbState } from '../../src/db/DbProvider';
import { useTheme } from '../../src/theme/useTheme';
import { fontFamily, fontSize, radius, space } from '../../src/theme/tokens';
import { AppText } from '../../src/ui/AppText';
import { EmptyState } from '../../src/ui/EmptyState';
import { MonoLabel } from '../../src/ui/MonoLabel';
import { hitLocation } from '../../src/search/hitLocation';

/** One Tier-0 Answer card row. */
function AnswerCardRow({
  card,
  onPress,
}: {
  card: AnswerCard;
  onPress: () => void;
}) {
  const { roles } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? roles.accentTint : roles.surface,
          borderColor: roles.border,
        },
      ]}
    >
      <AppText variant="body" style={styles.question} numberOfLines={2}>
        {card.question}
      </AppText>
      <AppText tone="muted" style={styles.shortAnswer} numberOfLines={3}>
        {card.shortAnswer}
      </AppText>
      <MonoLabel>
        {hitLocation({
          path: card.path,
          kind: card.kind,
          headingPath: card.headingPath,
          line: card.line,
          cardId: card.cardId,
        })}
      </MonoLabel>
    </Pressable>
  );
}

/** Ask screen — shows Tier-0 Answer cards for the user's question. */
export default function AskScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();

  const [input, setInput] = useState('');
  const [cards, setCards] = useState<AnswerCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [asked, setAsked] = useState(false);

  const embedderRef = useRef<Embedder | null>(null);
  const embedderLoadingRef = useRef(false);

  async function handleAsk() {
    const q = input.trim();
    if (!q || dbState.status !== 'ready') return;

    setLoading(true);
    setAsked(true);

    // Lazy-load the embedder on first ask
    if (!embedderRef.current && !embedderLoadingRef.current) {
      embedderLoadingRef.current = true;
      try {
        embedderRef.current = await loadEmbedder();
      } catch {
        // proceed without vec
      } finally {
        embedderLoadingRef.current = false;
      }
    }

    try {
      const result = await retrieve(dbState.db, q, embedderRef.current);
      setCards(result.cards);
    } catch {
      setCards([]);
    } finally {
      setLoading(false);
    }
  }

  function handleCardPress(card: AnswerCard) {
    router.push({
      pathname: '/note/[...path]',
      params: { path: card.path.split('/'), anchor: card.anchor, line: String(card.line) },
    });
  }

  // Dispose embedder on unmount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useState(() => () => {
    if (embedderRef.current) {
      embedderRef.current = null;
      disposeEmbedder();
    }
  });

  return (
    <View style={[styles.screen, { backgroundColor: roles.bg }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: roles.border, paddingTop: insets.top + space[4] },
        ]}
      >
        <AppText variant="title" style={styles.title}>
          Ask
        </AppText>
      </View>

      {/* Results */}
      <FlatList
        data={cards}
        keyExtractor={(c) => String(c.chunkId)}
        renderItem={({ item }) => (
          <AnswerCardRow card={item} onPress={() => handleCardPress(item)} />
        )}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              style={styles.spinner}
              color={String(roles.accent)}
            />
          ) : asked ? (
            <EmptyState
              title="Nothing found"
              message="Try rephrasing your question or syncing more notes."
            />
          ) : (
            <EmptyState
              title="Ask a question"
              message="Type a question below and tap Ask to see relevant notes."
            />
          )
        }
      />

      {/* Composer */}
      <View
        style={[
          styles.composer,
          {
            borderTopColor: roles.border,
            backgroundColor: roles.surface,
            paddingBottom: insets.bottom + space[2],
          },
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleAsk}
          placeholder="Ask anything about your notes…"
          placeholderTextColor={String(roles.textMuted)}
          style={[
            styles.input,
            { backgroundColor: roles.bg, borderColor: roles.border, color: String(roles.text) },
          ]}
          multiline={false}
          returnKeyType="send"
          blurOnSubmit
        />
        <Pressable
          onPress={handleAsk}
          disabled={!input.trim() || loading}
          style={({ pressed }) => [
            styles.askBtn,
            {
              backgroundColor:
                !input.trim() || loading ? roles.border : roles.accent,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <AppText
            variant="body"
            style={{ color: String(!input.trim() || loading ? roles.textMuted : roles.onAccent) }}
          >
            Ask
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: space[4],
    paddingBottom: space[4],
    borderBottomWidth: 1,
  },
  title: { marginTop: space[1] },
  list: { padding: space[4], gap: space[3] },
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    gap: space[2],
  },
  question: { flexShrink: 1 },
  shortAnswer: { fontSize: fontSize.sm },
  spinner: { marginTop: space[8] },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    padding: space[3],
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    fontFamily: fontFamily.body,
    fontSize: fontSize.base,
  },
  askBtn: {
    borderRadius: radius.md,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
});
