import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import type { Embedder } from '../../src/ai/embeddingJob';
import { loadGenerator } from '../../src/ai/ExecuTorchGenerator';
import type { Generator } from '../../src/ai/ExecuTorchGenerator';
import { retrieve, type AnswerCard, type NoteForPrompt } from '../../src/ai/retrieval';
import { buildAskPrompt as buildPrompt } from '../../src/ai/prompts/ask';
import { parseCitations, isNotInNotes, lowCoverage, stripMetaOpeners } from '../../src/ai/citations';
import {
  shouldSkipModel,
  cutTrailingSentence,
  validateCitations as filterCitations,
  buildSpeedLabel,
} from '../../src/ai/guardrails';
import { gapsRepo, askRepo } from '../../src/db/repositories';
import type { GapRow } from '../../src/db/repositories';
import { useDbState } from '../../src/db/DbProvider';
import { useSettings } from '../../src/settings/settingsStore';
import { useTheme } from '../../src/theme/useTheme';
import { fontFamily, fontSize, radius, space } from '../../src/theme/tokens';
import { AppText } from '../../src/ui/AppText';
import { Chip } from '../../src/ui/Chip';
import { EmptyState } from '../../src/ui/EmptyState';
import { MonoLabel } from '../../src/ui/MonoLabel';
import { hitLocation } from '../../src/search/hitLocation';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RichCitation {
  n: number;
  path: string;
  anchor: string;
  line: number;
}

interface Turn {
  id: string;
  question: string;
  cards: AnswerCard[];
  streaming: boolean;
  answer: string;
  notInNotes: boolean;
  lowCov: boolean;
  citations: RichCitation[];
  modelName: string;
  tokensPerSec: number;
  speedLabel: string;
  hasGenerator: boolean | null; // null = unknown (loading)
}

type Segment = 'ask' | 'gaps';

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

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
      <AppText variant="body" numberOfLines={2}>
        {card.question}
      </AppText>
      <AppText variant="sm" tone="muted" numberOfLines={3}>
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

function CitationChip({
  citation,
  notes,
  onPress,
}: {
  citation: RichCitation;
  notes: NoteForPrompt[];
  onPress: () => void;
}) {
  const note = notes.find((n) => n.index === citation.n);
  const label = note
    ? `[${citation.n}] ${note.label.split(' › ').slice(-1)[0] ?? ''}`
    : `[${citation.n}]`;
  return <Chip label={label} active={false} onPress={onPress} />;
}

function TurnRow({
  turn,
  notes,
  onCardPress,
  onCitationPress,
  onCopyPress,
  onDownloadPress,
}: {
  turn: Turn;
  notes: NoteForPrompt[];
  onCardPress: (card: AnswerCard) => void;
  onCitationPress: (c: RichCitation) => void;
  onCopyPress: () => void;
  onDownloadPress: () => void;
}) {
  const { roles } = useTheme();

  return (
    <View style={styles.turn}>
      {/* Question bubble */}
      <View style={[styles.questionBubble, { backgroundColor: roles.accentTint }]}>
        <AppText variant="body">{turn.question}</AppText>
      </View>

      {/* Tier-0 cards */}
      {turn.cards.map((card) => (
        <AnswerCardRow key={card.chunkId} card={card} onPress={() => onCardPress(card)} />
      ))}

      {/* Generator area */}
      {turn.hasGenerator === null && (
        <ActivityIndicator color={String(roles.accent)} style={styles.genSpinner} />
      )}

      {turn.hasGenerator === false && turn.cards.length > 0 && (
        <Pressable onPress={onDownloadPress}>
          <AppText variant="sm" tone="muted" style={styles.downloadHint}>
            Download a model to get a full answer ›
          </AppText>
        </Pressable>
      )}

      {turn.hasGenerator === true && (
        <>
          {/* Streaming or final answer */}
          {(turn.streaming || turn.answer) && !turn.notInNotes && (
            <View style={[styles.answerBox, { borderColor: roles.border }]}>
              <AppText variant="body">
                {turn.answer}
                {turn.streaming && (
                  <AppText variant="body" tone="muted">
                    {' ▌'}
                  </AppText>
                )}
              </AppText>

              {/* Low coverage warning */}
              {!turn.streaming && turn.lowCov && (
                <AppText variant="sm" tone="muted" style={styles.lowCovWarning}>
                  Some sentences have no source.
                </AppText>
              )}

              {/* Citation chips */}
              {!turn.streaming && turn.citations.length > 0 && (
                <View style={styles.chipRow}>
                  {turn.citations.map((c) => (
                    <CitationChip
                      key={c.n}
                      citation={c}
                      notes={notes}
                      onPress={() => onCitationPress(c)}
                    />
                  ))}
                </View>
              )}

              {/* Model + speed line */}
              {!turn.streaming && turn.speedLabel && (
                <AppText variant="sm" tone="muted">
                  {turn.speedLabel}
                </AppText>
              )}

              {/* Copy */}
              {!turn.streaming && turn.answer && (
                <Pressable onPress={onCopyPress} style={styles.copyBtn}>
                  <AppText variant="sm" tone="muted">
                    Copy
                  </AppText>
                </Pressable>
              )}
            </View>
          )}

          {/* NOT_IN_NOTES */}
          {!turn.streaming && turn.notInNotes && (
            <View style={[styles.answerBox, { borderColor: roles.border }]}>
              <AppText variant="body" tone="muted">
                Not in your notes yet.
              </AppText>
            </View>
          )}
        </>
      )}
    </View>
  );
}

function GapListRow({
  gap,
  onResolve,
}: {
  gap: GapRow;
  onResolve: () => void;
}) {
  const { roles } = useTheme();
  return (
    <View style={[styles.gapRow, { borderColor: roles.border }]}>
      <AppText variant="body" style={styles.gapQuestion}>
        {gap.question}
      </AppText>
      <AppText variant="sm" tone="muted">
        {gap.asked_at.slice(0, 10)}
      </AppText>
      <Pressable
        onPress={onResolve}
        style={[styles.resolveBtn, { borderColor: roles.border }]}
      >
        <AppText variant="sm" tone="muted">
          Mark resolved
        </AppText>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

/** Ask screen — full retrieval + generation pipeline with citation chips and gap list. */
export default function AskScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const showPrivate = useSettings((s) => s.showPrivate);

  const [segment, setSegment] = useState<Segment>('ask');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [notesByTurn, setNotesByTurn] = useState<Record<string, NoteForPrompt[]>>({});
  const [gaps, setGaps] = useState<GapRow[]>([]);

  const embedderRef = useRef<Embedder | null>(null);
  const generatorRef = useRef<Generator | null>(null);
  const threadIdRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList<Turn>>(null);

  // Load gaps when switching to Gaps segment
  useEffect(() => {
    if (segment !== 'gaps' || dbState.status !== 'ready') return;
    gapsRepo.list(dbState.db).then(setGaps).catch(() => null);
  }, [segment, dbState]);

  // Dispose embedder on unmount
  useEffect(
    () => () => {
      embedderRef.current = null;
      disposeEmbedder();
    },
    [],
  );

  async function ensureEmbedder(): Promise<Embedder | null> {
    if (embedderRef.current) return embedderRef.current;
    try {
      embedderRef.current = await loadEmbedder();
      return embedderRef.current;
    } catch {
      return null;
    }
  }

  async function ensureGenerator(): Promise<Generator | null> {
    if (generatorRef.current) return generatorRef.current;
    try {
      generatorRef.current = await loadGenerator();
      return generatorRef.current;
    } catch {
      return null;
    }
  }

  const handleAsk = useCallback(async () => {
    const q = input.trim();
    if (!q || loading || dbState.status !== 'ready') return;

    setInput('');
    setLoading(true);

    const turnId = Date.now().toString();

    // Add a placeholder turn immediately
    setTurns((prev) => [
      ...prev,
      {
        id: turnId,
        question: q,
        cards: [],
        streaming: false,
        answer: '',
        notInNotes: false,
        lowCov: false,
        citations: [],
        modelName: '',
        tokensPerSec: 0,
        speedLabel: '',
        hasGenerator: null,
      },
    ]);

    // Scroll to bottom after render
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));

    // Retrieve
    const embedder = await ensureEmbedder();
    let notes: NoteForPrompt[] = [];
    let cards: AnswerCard[] = [];
    try {
      const result = await retrieve(dbState.db, q, embedder, { showPrivate });
      notes = result.notes;
      cards = result.cards;
    } catch {
      // proceed with empty results
    }

    setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, cards } : t)));
    setNotesByTurn((prev) => ({ ...prev, [turnId]: notes }));

    // Persist user message
    if (threadIdRef.current === null && dbState.status === 'ready') {
      try {
        threadIdRef.current = await askRepo.createThread(dbState.db);
      } catch {}
    }
    if (threadIdRef.current !== null) {
      askRepo.saveMessage(dbState.db, threadIdRef.current, 'user', q).catch(() => null);
    }

    // Pre-guardrail: skip model if no useful retrieval result
    const bestScore = cards[0]?.score ?? 0;
    if (notes.length === 0 || shouldSkipModel(q, bestScore)) {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, hasGenerator: true, streaming: false, notInNotes: true } : t,
        ),
      );
      await gapsRepo.add(dbState.db, q).catch(() => null);
      setLoading(false);
      return;
    }

    // Load generator
    const gen = await ensureGenerator();

    if (!gen) {
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, hasGenerator: false } : t)),
      );
      setLoading(false);
      return;
    }

    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, hasGenerator: true, streaming: true } : t)),
    );

    const req = buildPrompt(q, notes);
    const abort = new AbortController();
    abortRef.current = abort;

    let streamed = '';
    const genStartMs = Date.now();
    let firstTokenMs = 0;

    try {
      const genResult = await gen.generate(
        req,
        (token) => {
          if (firstTokenMs === 0) firstTokenMs = Date.now() - genStartMs;
          streamed += token;
          const snap = streamed;
          setTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, answer: snap } : t)),
          );
        },
        abort.signal,
      );

      const rawText = genResult.text || streamed;
      // Post-guardrails: strip openers, cut trailing sentence, validate citations
      const stripped = isNotInNotes(rawText) ? rawText : stripMetaOpeners(rawText);
      const cut = isNotInNotes(stripped) ? stripped : cutTrailingSentence(stripped);
      const finalText = filterCitations(cut, notes.length);
      const nin = isNotInNotes(finalText);
      const rawCits = parseCitations(finalText, notes.length);
      const richCits: RichCitation[] = rawCits.flatMap((c) => {
        const note = notes.find((n) => n.index === c.n);
        return note ? [{ n: c.n, path: note.path, anchor: note.anchor, line: note.line }] : [];
      });
      const lowCov = !nin && lowCoverage(finalText);
      const tps =
        genResult.tokens > 0 && genResult.ms > 0
          ? Math.round(genResult.tokens / (genResult.ms / 1000))
          : 0;
      const ttf = firstTokenMs > 0 ? firstTokenMs : genResult.ms;
      const speedLabel = tps > 0 ? buildSpeedLabel(gen.name, ttf, tps) : gen.name;

      if (nin) {
        await gapsRepo.add(dbState.db, q).catch(() => null);
      }

      if (threadIdRef.current !== null) {
        askRepo
          .saveMessage(
            dbState.db,
            threadIdRef.current,
            'assistant',
            finalText,
            JSON.stringify(richCits),
            gen.name,
          )
          .catch(() => null);
      }

      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? {
                ...t,
                streaming: false,
                answer: finalText,
                notInNotes: nin,
                lowCov,
                citations: richCits,
                modelName: gen.name,
                tokensPerSec: tps,
                speedLabel,
              }
            : t,
        ),
      );
    } catch {
      if (!abort.signal.aborted) {
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId ? { ...t, streaming: false, hasGenerator: false } : t,
          ),
        );
      }
    } finally {
      setLoading(false);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [input, loading, dbState, showPrivate]);

  function handleCardPress(card: AnswerCard) {
    router.push({
      pathname: '/note/[...path]',
      params: { path: card.path.split('/'), anchor: card.anchor, line: String(card.line) },
    });
  }

  function handleCitationPress(c: RichCitation) {
    router.push({
      pathname: '/note/[...path]',
      params: { path: c.path.split('/'), anchor: c.anchor, line: String(c.line) },
    });
  }

  function handleCopy(turn: Turn) {
    Share.share({ message: turn.answer }).catch(() => null);
  }

  async function handleResolve(id: number) {
    if (dbState.status !== 'ready') return;
    await gapsRepo.resolve(dbState.db, id).catch(() => null);
    setGaps((prev) => prev.filter((g) => g.id !== id));
  }

  async function handleCopyAllGaps() {
    const md = gaps.map((g) => `- ${g.question}`).join('\n');
    Share.share({ message: md }).catch(() => null);
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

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
        {/* Segment tabs */}
        <View style={styles.segmentRow}>
          <Chip label="Ask" active={segment === 'ask'} onPress={() => setSegment('ask')} />
          <Chip label="Gaps" active={segment === 'gaps'} onPress={() => setSegment('gaps')} />
        </View>
      </View>

      {/* Ask segment */}
      {segment === 'ask' && (
        <KeyboardAvoidingView behavior="height" style={styles.askSegment}>
          <FlatList
            ref={listRef}
            data={turns}
            keyExtractor={(t) => t.id}
            renderItem={({ item: turn }) => (
              <TurnRow
                turn={turn}
                notes={notesByTurn[turn.id] ?? []}
                onCardPress={handleCardPress}
                onCitationPress={handleCitationPress}
                onCopyPress={() => handleCopy(turn)}
                onDownloadPress={() => router.push('/settings/models')}
              />
            )}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => {
              if (loading) listRef.current?.scrollToEnd({ animated: false });
            }}
            ListEmptyComponent={
              <EmptyState
                title="Ask a question"
                message="Type a question below and tap Ask to see relevant notes and get an AI answer."
              />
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
              onFocus={() => { void ensureGenerator(); }}
              onSubmitEditing={handleAsk}
              placeholder="Ask anything about your notes…"
              placeholderTextColor={String(roles.textMuted)}
              style={[
                styles.input,
                {
                  backgroundColor: roles.bg,
                  borderColor: roles.border,
                  color: String(roles.text),
                },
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
                  backgroundColor: !input.trim() || loading ? roles.border : roles.accent,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              {loading ? (
                <ActivityIndicator color={String(roles.onAccent)} size="small" />
              ) : (
                <AppText
                  variant="body"
                  style={{ color: String(!input.trim() ? roles.textMuted : roles.onAccent) }}
                >
                  Ask
                </AppText>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Gaps segment */}
      {segment === 'gaps' && (
        <FlatList
          data={gaps}
          keyExtractor={(g) => String(g.id)}
          renderItem={({ item: gap }) => (
            <GapListRow gap={gap} onResolve={() => handleResolve(gap.id)} />
          )}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            gaps.length > 0 ? (
              <Pressable onPress={handleCopyAllGaps} style={styles.copyAllBtn}>
                <AppText variant="sm" tone="muted">
                  Copy all as markdown
                </AppText>
              </Pressable>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              title="No gaps yet"
              message="Questions that your notes don't answer will appear here."
            />
          }
        />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screen: { flex: 1 },
  askSegment: { flex: 1 },
  header: {
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    borderBottomWidth: 1,
    gap: space[3],
  },
  title: { marginTop: space[1] },
  segmentRow: { flexDirection: 'row', gap: space[2] },
  list: { padding: space[4], gap: space[3] },

  // Turn
  turn: { gap: space[3] },
  questionBubble: {
    alignSelf: 'flex-end',
    borderRadius: radius.md,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    maxWidth: '85%',
  },

  // Card
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    gap: space[2],
  },

  // Answer
  answerBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    gap: space[3],
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  lowCovWarning: { fontStyle: 'italic' },
  copyBtn: { alignSelf: 'flex-end' },

  // Misc
  genSpinner: { marginVertical: space[2] },
  downloadHint: { textDecorationLine: 'underline' },

  // Gaps
  gapRow: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    gap: space[2],
  },
  gapQuestion: { flexShrink: 1 },
  resolveBtn: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
  },
  copyAllBtn: { alignSelf: 'flex-end', marginBottom: space[3] },

  // Composer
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
    minWidth: 60,
    alignItems: 'center',
  },
});
