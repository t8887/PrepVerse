import Ionicons from '@expo/vector-icons/Ionicons';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { QotdWidgetDark, QotdWidgetLight } from '../../src/widget/QotdWidget';
import { widgetRepo } from '../../src/db/repositories/widget';
import { cancelReminder } from '../../src/notifications/reminder';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import RNWebView from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Grade } from 'ts-fsrs';
import { createEmptyCard, scheduler } from '../../src/review/scheduler';
import type { Card, CardStateRow } from '../../src/review/scheduler';
import { buildQueue } from '../../src/review/queue';
import type { QueueCard } from '../../src/review/queue';
import { buildWeakSpotQueue } from '../../src/review/weakSpot';
import { reviewRepo } from '../../src/db/repositories/review';
import { activityRepo } from '../../src/db/repositories/activity';
import { cardsRepo } from '../../src/db/repositories/cards';
import type { CardRow } from '../../src/db/repositories/cards';
import { useDbState } from '../../src/db/DbProvider';
import { useSettings } from '../../src/settings/settingsStore';
import { toISTDate } from '../../src/review/streak';
import { xpForRating } from '../../src/review/xp';
import { incrementCombo, comboBonus } from '../../src/game/combo';
import { renderFragment } from '../../src/render/template';
import { fontFamily, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { isPointerAnswer } from '../../src/render/inlineMarkdown';
import { AppText, Button, IconButton, InlineMarkdown, MonoLabel, Sheet, Tag } from '../../src/ui';

// ─── helpers ────────────────────────────────────────────────────────────────

const GRADES: { grade: Grade; label: string }[] = [
  { grade: 1, label: 'Again' },
  { grade: 2, label: 'Hard' },
  { grade: 3, label: 'Good' },
  { grade: 4, label: 'Easy' },
];

/** Format a future Date relative to now (e.g. "10m", "3d"). */
function fmtDue(due: Date, now: Date): string {
  const diff = due.getTime() - now.getTime();
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hours = Math.round(diff / 3_600_000);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(diff / 86_400_000);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round(days / 365)}y`;
}

/** Format an ISO string as a readable date. */
function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** SPEC §11.3 MonoLabel: `folder › filename · line N`. */
function monoRef(card: QueueCard): string {
  const filename = card.path.slice(card.path.lastIndexOf('/') + 1).replace(/\.md$/i, '');
  return `${card.path.split('/')[0]} › ${filename} · line ${card.start_line}`;
}

/** Reconstruct a ts-fsrs Card from a saved state row, or create an empty card. */
function toFsrsCard(state: CardStateRow | null, now: Date): Card {
  if (!state) return createEmptyCard(now);
  return {
    due: new Date(state.due),
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsed_days,
    scheduled_days: state.scheduled_days,
    learning_steps: 0,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state,
    last_review: state.last_review ? new Date(state.last_review) : undefined,
  };
}

// ─── WeakSpotToggle ──────────────────────────────────────────────────────────

import type { Roles } from '../../src/theme/tokens';

/** Chip that shows the current weak-spot mode state and toggles it. */
function WeakSpotToggle({
  on,
  domain,
  onToggle,
  roles,
}: {
  on: boolean;
  domain: string | null;
  onToggle: () => void;
  roles: Roles;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={on ? 'Disable weak-spot mode' : 'Enable weak-spot mode'}
      style={({ pressed }) => [
        wsStyles.chip,
        {
          backgroundColor: on ? roles.accentTint : roles.surface,
          borderColor: on ? roles.accent : roles.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons name="flash" size={14} color={on ? roles.accent : roles.textMuted} />
      <AppText variant="label" tone={on ? 'accent' : 'muted'}>
        {on && domain ? `Weak-spot: ${domain}` : 'Weak-spot mode'}
      </AppText>
    </Pressable>
  );
}

const wsStyles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    marginTop: space[4],
  },
});

// ─── types ──────────────────────────────────────────────────────────────────

interface SessionItem {
  queueCard: QueueCard;
  cardRow: CardRow;
  currentState: CardStateRow | null;
}

interface UndoEntry {
  itemIndex: number;
  logId: number;
  prevState: CardStateRow | null;
}

type Phase = 'loading' | 'empty' | 'front' | 'answer' | 'done';

interface SessionState {
  items: SessionItem[];
  index: number;
  phase: Phase;
  rated: number;
  correct: number;
  sessionXP: number;
  combo: number;
  maxCombo: number;
  nextDue: string | null;
  undoEntry: UndoEntry | null;
  fullAnswerHtml: string | null;
}

// ─── Review screen ───────────────────────────────────────────────────────────

/** Tab: spaced-repetition review session per §11.3. */
export default function Review() {
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const dbState = useDbState();
  const { newCardsPerDay, showPrivate } = useSettings();
  const nowRef = useRef(new Date());

  const [sess, setSess] = useState<SessionState>({
    items: [], index: 0, phase: 'loading',
    rated: 0, correct: 0, sessionXP: 0, combo: 0, maxCombo: 0,
    nextDue: null, undoEntry: null, fullAnswerHtml: null,
  });
  const [weakSpotMode, setWeakSpotMode] = useState(false);
  const [focusedDomain, setFocusedDomain] = useState<string | null>(null);

  // ─── load ─────────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    nowRef.current = new Date();
    const now = nowRef.current;
    const today = toISTDate(now);

    const [queueRows, counts, weak] = await Promise.all([
      reviewRepo.forQueue(db),
      reviewRepo.countToday(db, today),
      weakSpotMode ? reviewRepo.weakDomain(db) : Promise.resolve(null),
    ]);

    setFocusedDomain(weak);

    const base = buildQueue(queueRows, {
      now, today,
      newPerDay: newCardsPerDay,
      newReviewedToday: counts.newCards,
      totalReviewedToday: counts.total,
      showPrivate,
    });

    const ordered = weakSpotMode ? buildWeakSpotQueue(base, weak) : base;

    if (ordered.length === 0) {
      const nd = await reviewRepo.nextDue(db, now);
      setSess({ items: [], index: 0, phase: 'empty', rated: 0, correct: 0, sessionXP: 0, combo: 0, maxCombo: 0, nextDue: nd, undoEntry: null, fullAnswerHtml: null });
      return;
    }

    const items: SessionItem[] = await Promise.all(
      ordered.map(async (qc) => {
        const [cardRow, currentState] = await Promise.all([
          cardsRepo.get(db, qc.id),
          reviewRepo.getState(db, qc.id),
        ]);
        return { queueCard: qc, cardRow: cardRow!, currentState };
      }),
    );

    setSess({ items, index: 0, phase: 'front', rated: 0, correct: 0, sessionXP: 0, combo: 0, maxCombo: 0, nextDue: null, undoEntry: null, fullAnswerHtml: null });
  }, [dbState, newCardsPerDay, showPrivate, weakSpotMode]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // ─── actions ──────────────────────────────────────────────────────────────

  async function refreshWidget(db: NonNullable<Extract<typeof dbState, { status: 'ready' }>['db']>) {
    const card = await widgetRepo.nextDuePublicCard(db);
    const question = card?.question ?? null;
    await requestWidgetUpdate({
      widgetName: 'QotdWidget',
      renderWidget: () => ({ light: <QotdWidgetLight question={question} />, dark: <QotdWidgetDark question={question} /> }),
    });
  }

  async function handleRate(grade: Grade) {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    const item = sess.items[sess.index];
    if (!item) return;

    const now = nowRef.current;
    const fsrsCard = toFsrsCard(item.currentState, now);
    const record = scheduler.next(fsrsCard, now, grade);
    const day = toISTDate(now);
    const baseXP = xpForRating(grade);
    const newCombo = incrementCombo(sess.combo, grade);
    const bonus = comboBonus(newCombo);
    const totalXP = baseXP + bonus;
    const [logId] = await Promise.all([
      reviewRepo.save(db, item.queueCard.id, record),
      activityRepo.record(db, day, totalXP),
    ]);

    const undoEntry: UndoEntry = {
      itemIndex: sess.index,
      logId,
      prevState: item.currentState,
    };

    const nextIndex = sess.index + 1;
    const done = nextIndex >= sess.items.length;
    const isGoodOrEasy = grade === 3 || grade === 4;
    setSess((s) => ({
      ...s,
      index: done ? s.index : nextIndex,
      phase: done ? 'done' : 'front',
      rated: s.rated + 1,
      correct: s.correct + (isGoodOrEasy ? 1 : 0),
      sessionXP: s.sessionXP + totalXP,
      combo: newCombo,
      maxCombo: Math.max(s.maxCombo, newCombo),
      undoEntry,
      fullAnswerHtml: null,
    }));

    if (done) {
      void refreshWidget(db);
      void cancelReminder();
    }
  }

  async function handleUndo() {
    if (!sess.undoEntry || dbState.status !== 'ready') return;
    const db = dbState.db;
    const { itemIndex, logId, prevState } = sess.undoEntry;
    const item = sess.items[itemIndex];
    if (!item) return;
    await reviewRepo.undo(db, item.queueCard.id, logId, prevState);

    const updatedItems = sess.items.map((it, i) =>
      i === itemIndex ? { ...it, currentState: prevState } : it,
    );
    setSess((s) => ({
      ...s,
      items: updatedItems,
      index: itemIndex,
      phase: 'answer',
      rated: Math.max(0, s.rated - 1),
      undoEntry: null,
      fullAnswerHtml: null,
    }));
  }

  function handleFullAnswer() {
    const item = sess.items[sess.index];
    if (!item) return;
    setSess((s) => ({ ...s, fullAnswerHtml: renderFragment(item.cardRow.answer_md) }));
  }

  // ─── interval previews ────────────────────────────────────────────────────

  function intervalFor(grade: Grade, currentItem: SessionItem): string {
    const now = new Date();
    const fsrsCard = toFsrsCard(currentItem.currentState, now);
    const previews = scheduler.repeat(fsrsCard, now);
    return fmtDue(previews[grade].card.due, now);
  }

  // ─── render ───────────────────────────────────────────────────────────────

  const item = sess.items[sess.index];
  const total = sess.items.length;
  const sheetOpen = sess.fullAnswerHtml !== null;

  const padTop = insets.top + space[3];

  if (sess.phase === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: roles.bg, paddingTop: padTop }]}>
        <AppText tone="muted">Loading…</AppText>
      </View>
    );
  }

  if (sess.phase === 'empty') {
    return (
      <View style={[styles.screen, { backgroundColor: roles.bg, paddingTop: padTop }]}>
        <AppText variant="title" style={styles.mb4}>Review</AppText>
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead">All caught up!</AppText>
          <AppText tone="muted">
            {sess.nextDue
              ? `Next card due ${fmtDate(sess.nextDue)}`
              : 'No cards in the queue yet. Sync to load your notes.'}
          </AppText>
        </View>
        <WeakSpotToggle
          on={weakSpotMode}
          domain={focusedDomain}
          onToggle={() => { setWeakSpotMode((v) => !v); void load(); }}
          roles={roles}
        />
      </View>
    );
  }

  if (sess.phase === 'done') {
    const accuracy = sess.rated > 0 ? Math.round((sess.correct / sess.rated) * 100) : 0;
    return (
      <View style={[styles.screen, { backgroundColor: roles.bg, paddingTop: padTop }]}>
        <AppText variant="title" style={styles.mb4}>Review</AppText>
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead">Session complete!</AppText>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <AppText variant="title">{sess.rated}</AppText>
              <AppText variant="label" tone="muted">cards</AppText>
            </View>
            <View style={[styles.statDivider, { backgroundColor: roles.border }]} />
            <View style={styles.summaryItem}>
              <AppText variant="title">{accuracy}%</AppText>
              <AppText variant="label" tone="muted">accuracy</AppText>
            </View>
            <View style={[styles.statDivider, { backgroundColor: roles.border }]} />
            <View style={styles.summaryItem}>
              <AppText variant="title">+{sess.sessionXP}</AppText>
              <AppText variant="label" tone="muted">XP</AppText>
            </View>
            <View style={[styles.statDivider, { backgroundColor: roles.border }]} />
            <View style={styles.summaryItem}>
              <AppText variant="title">{sess.maxCombo}</AppText>
              <AppText variant="label" tone="muted">combo</AppText>
            </View>
          </View>
        </View>
        {sess.undoEntry ? (
          <Button label="Undo last rating" variant="ghost" onPress={() => void handleUndo()} style={styles.mt4} />
        ) : null}
        <Button label="Start another session" variant="primary" onPress={() => void load()} style={styles.mt3} />
        <WeakSpotToggle
          on={weakSpotMode}
          domain={focusedDomain}
          onToggle={() => { setWeakSpotMode((v) => !v); void load(); }}
          roles={roles}
        />
      </View>
    );
  }

  if (!item) return null;

  return (
    <View style={{ flex: 1, backgroundColor: roles.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.list,
          { paddingTop: padTop, paddingBottom: insets.bottom + space[6] },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Weak-spot banner */}
        {weakSpotMode && focusedDomain ? (
          <View style={[styles.weakBanner, { backgroundColor: roles.accentTint, borderColor: roles.accent }]}>
            <Ionicons name="flash" size={14} color={roles.accent} />
            <AppText variant="label" tone="accent">Focusing on: {focusedDomain}</AppText>
          </View>
        ) : null}

        {/* Header: title + counter + undo */}
        <View style={styles.headerRow}>
          <AppText variant="title">Review</AppText>
          <View style={styles.headerRight}>
            <AppText tone="muted" style={styles.counter}>
              {sess.index + 1} / {total}
            </AppText>
            {sess.undoEntry ? (
              <IconButton onPress={() => void handleUndo()} accessibilityLabel="Undo last rating">
                <Ionicons name="arrow-undo-outline" size={24} color={roles.accent} />
              </IconButton>
            ) : null}
          </View>
        </View>

        {/* Card front */}
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <View style={styles.metaRow}>
            {item.cardRow.difficulty ? <Tag label={item.cardRow.difficulty} /> : null}
            {item.cardRow.where_asked ? (
              <AppText variant="label" tone="muted" style={styles.whereAsked}>
                {item.cardRow.where_asked}
              </AppText>
            ) : null}
          </View>
          <AppText variant="cardTitle" style={styles.question}>
            {item.cardRow.question}
          </AppText>
          <MonoLabel>{monoRef(item.queueCard)}</MonoLabel>
        </View>

        {/* Answer + ratings */}
        {sess.phase === 'answer' ? (
          <>
            <View style={[styles.card, { backgroundColor: roles.surfaceRaised, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">Answer</AppText>
              {(() => {
                const answerText = item.cardRow.short_answer_md ?? item.cardRow.answer_md;
                if (isPointerAnswer(answerText)) {
                  return (
                    <>
                      <AppText tone="muted" style={styles.answerText}>{answerText}</AppText>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/note/[...path]',
                            params: { path: item.queueCard.path.split('/') },
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel="Open source section"
                        style={({ pressed }) => [
                          styles.fullAnswerBtn,
                          { borderColor: roles.border, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <AppText tone="accent">Open section</AppText>
                      </Pressable>
                    </>
                  );
                }
                return <InlineMarkdown md={answerText} />;
              })()}
              {item.cardRow.short_answer_md && !isPointerAnswer(item.cardRow.short_answer_md) ? (
                <Pressable
                  onPress={handleFullAnswer}
                  accessibilityRole="button"
                  accessibilityLabel="Full answer"
                  style={({ pressed }) => [
                    styles.fullAnswerBtn,
                    { borderColor: roles.border, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <AppText tone="accent">Full answer</AppText>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.ratingsRow}>
              {GRADES.map(({ grade, label }) => (
                <Pressable
                  key={grade}
                  onPress={() => void handleRate(grade)}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} — next review in ${intervalFor(grade, item)}`}
                  style={({ pressed }) => [
                    styles.ratingBtn,
                    {
                      borderColor: roles.border,
                      backgroundColor: pressed ? roles.accentTint : roles.surface,
                    },
                  ]}
                >
                  <AppText variant="label" tone="muted">{intervalFor(grade, item)}</AppText>
                  <AppText style={styles.ratingLabel}>{label}</AppText>
                </Pressable>
              ))}
            </View>
            <Button
              label="Explain Drill"
              variant="ghost"
              onPress={() => router.push({ pathname: '/drill/[cardId]', params: { cardId: item.queueCard.id } })}
              style={styles.drillBtn}
            />
          </>
        ) : (
          <Button
            label="Show answer"
            variant="primary"
            onPress={() => setSess((s) => ({ ...s, phase: 'answer' }))}
            style={styles.showBtn}
          />
        )}
      </ScrollView>

      {/* Full-answer sheet */}
      <Sheet
        visible={sheetOpen}
        title="Full answer"
        onClose={() => setSess((s) => ({ ...s, fullAnswerHtml: null }))}
      >
        {sheetOpen && sess.fullAnswerHtml ? (
          <RNWebView
            source={{ html: sess.fullAnswerHtml }}
            style={styles.answerWebView}
            originWhitelist={['*']}
            javaScriptEnabled={false}
            scrollEnabled
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, padding: space[4] },
  mb4: { marginBottom: space[4] },
  mt4: { marginTop: space[4] },
  mt3: { marginTop: space[3] },
  list: { paddingHorizontal: space[4], gap: space[4] },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  counter: { fontVariant: ['tabular-nums'] },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[3],
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
  whereAsked: { flexShrink: 1 },
  question: { lineHeight: 28 },
  answerText: { lineHeight: 24 },
  fullAnswerBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    marginTop: space[1],
  },
  showBtn: { alignSelf: 'stretch' },
  drillBtn: { alignSelf: 'stretch' },
  ratingsRow: { flexDirection: 'row', gap: space[2] },
  ratingBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space[3],
    alignItems: 'center',
    gap: space[1],
    minHeight: 64,
    justifyContent: 'center',
  },
  ratingLabel: { fontFamily: fontFamily.bodySemibold },
  answerWebView: { height: 380 },
  weakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  summaryItem: { alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 36 },
});
