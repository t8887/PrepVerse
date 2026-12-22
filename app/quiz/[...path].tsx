/* eslint-disable react-hooks/set-state-in-effect -- async loadSection calls setState only after awaits */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chunksRepo } from '../../src/db/repositories/chunks';
import { useDbState } from '../../src/db/DbProvider';
import { loadGenerator } from '../../src/ai/ExecuTorchGenerator';
import type { Generator } from '../../src/ai/ExecuTorchGenerator';
import { buildQuizPrompt, parseQuizResponse } from '../../src/practice/quiz';
import type { QuizQuestion, QuizResponse } from '../../src/practice/quiz';
import { fontFamily, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';
import Ionicons from '@expo/vector-icons/Ionicons';

// ─── types ───────────────────────────────────────────────────────────────────

type Phase =
  | 'loading'
  | 'no-generator'
  | 'generating'
  | 'quiz'
  | 'error';

interface AnswerState {
  /** Index of the option the user tapped, or null if unanswered. */
  chosen: number | null;
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function pathFromParams(raw: string | string[]): string {
  return Array.isArray(raw) ? raw.join('/') : (raw ?? '');
}

/** Calls the generator with retry logic per SPEC §12. Returns null only after both attempts fail. */
async function generateQuiz(
  gen: Generator,
  sectionText: string,
  sectionLabel: string,
): Promise<QuizResponse | null> {
  const req = buildQuizPrompt(sectionText, sectionLabel);

  for (let attempt = 0; attempt < 2; attempt++) {
    let raw = '';
    // eslint-disable-next-line no-await-in-loop
    await gen.generate(req, (t) => { raw += t; });
    const quiz = parseQuizResponse(raw);
    if (quiz) return quiz;
    // First attempt failed — retry once (second iteration)
  }
  return null;
}

// ─── Quiz screen ──────────────────────────────────────────────────────────────

/** MCQ quiz screen for one note section — per SPEC §12 quiz mode. */
export default function QuizScreen() {
  const { path: pathParam, anchor, heading } = useLocalSearchParams<{
    path: string | string[];
    anchor?: string;
    heading?: string;
  }>();
  const path = pathFromParams(pathParam);
  const router = useRouter();
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();

  const [phase, setPhase] = useState<Phase>('loading');
  const [quiz, setQuiz] = useState<QuizResponse | null>(null);
  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  // ─── load section and generate quiz ────────────────────────────────────────

  useEffect(() => {
    if (!path || dbState.status !== 'ready') return;
    void (async () => {
      // Load section text from DB
      const sectionText = await chunksRepo.textForSection(
        dbState.db,
        path,
        anchor ?? '',
      );
      if (!sectionText.trim()) {
        setErrorMsg('This section has no text to quiz on.');
        setPhase('error');
        return;
      }

      const sectionLabel = heading ?? path;
      setPhase('generating');

      let gen: Generator;
      try {
        gen = await loadGenerator();
      } catch {
        setPhase('no-generator');
        return;
      }

      const result = await generateQuiz(gen, sectionText, sectionLabel);
      if (!result) {
        setErrorMsg('Could not generate valid quiz questions. Try a different section.');
        setPhase('error');
        return;
      }

      setQuiz(result);
      setAnswers(result.questions.map(() => ({ chosen: null })));
      setCurrentQ(0);
      setPhase('quiz');
    })();
  }, [path, anchor, heading, dbState]);

  // ─── actions ───────────────────────────────────────────────────────────────

  function choose(optionIdx: number) {
    setAnswers((prev) =>
      prev.map((a, i) => (i === currentQ ? { chosen: optionIdx } : a)),
    );
  }

  function next() {
    if (quiz && currentQ < quiz.questions.length - 1) {
      setCurrentQ((q) => q + 1);
    } else {
      setCurrentQ(quiz ? quiz.questions.length : 0); // go to summary
    }
  }

  // ─── render ────────────────────────────────────────────────────────────────

  const padTop = insets.top + space[3];
  const padBot = insets.bottom + space[6];

  const headerTitle = heading ?? 'Quiz';
  const currentAnswer = answers[currentQ];
  const q: QuizQuestion | undefined = quiz?.questions[currentQ];
  const isDone = quiz ? currentQ >= quiz.questions.length : false;

  const score = quiz
    ? quiz.questions.filter((qq, i) => answers[i]?.chosen === qq.answer).length
    : 0;

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: padTop, paddingBottom: padBot }]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={roles.text} />
        </IconButton>
        <AppText variant="lead" style={styles.headerTitle} numberOfLines={2}>
          {headerTitle}
        </AppText>
      </View>

      {/* Loading */}
      {phase === 'loading' ? (
        <AppText tone="muted">Loading section…</AppText>
      ) : null}

      {/* Generating */}
      {phase === 'generating' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Generating quiz questions…</AppText>
          <AppText variant="sm" tone="muted">This may take a few seconds.</AppText>
        </View>
      ) : null}

      {/* No generator */}
      {phase === 'no-generator' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead">No AI model downloaded</AppText>
          <AppText tone="muted">
            Download a generator in Settings › Models to use quiz mode.
          </AppText>
          <Button
            label="Go to Models"
            variant="ghost"
            onPress={() => router.push('/settings/models')}
            style={styles.mt3}
          />
        </View>
      ) : null}

      {/* Error */}
      {phase === 'error' ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText variant="lead">Quiz unavailable</AppText>
          <AppText tone="muted">{errorMsg}</AppText>
          <Button label="Go back" variant="ghost" onPress={() => router.back()} style={styles.mt3} />
        </View>
      ) : null}

      {/* Quiz: active question */}
      {phase === 'quiz' && q && !isDone ? (
        <>
          {/* Progress */}
          <AppText variant="sm" tone="muted">
            Question {currentQ + 1} of {quiz!.questions.length}
          </AppText>

          {/* Question */}
          <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
            <AppText variant="cardTitle">{q.q}</AppText>
          </View>

          {/* Options */}
          {q.options.map((opt, idx) => {
            const chosen = currentAnswer?.chosen;
            const hasAnswered = chosen !== null;
            const isCorrect = idx === q.answer;
            const isChosen = idx === chosen;

            let borderColor = roles.border;
            let bg = roles.surface;
            if (hasAnswered) {
              if (isCorrect) { bg = roles.accentTint; borderColor = roles.accent; }
              else if (isChosen) { bg = roles.surfaceRaised; borderColor = roles.borderStrong; }
            }

            return (
              <Button
                key={idx}
                label={`${String.fromCharCode(65 + idx)}. ${opt}`}
                variant="ghost"
                onPress={() => { if (!hasAnswered) choose(idx); }}
                disabled={hasAnswered && !isChosen && !isCorrect}
                style={[
                  styles.optionBtn,
                  { backgroundColor: bg, borderColor, borderWidth: 1, borderRadius: radius.md },
                ]}
              />
            );
          })}

          {/* Explanation (shown after answering) */}
          {currentAnswer?.chosen !== null ? (
            <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
              <AppText variant="label" tone="muted">
                {currentAnswer.chosen === q.answer ? '✓ Correct' : '✗ Incorrect'}
              </AppText>
              <AppText tone="soft">{q.why}</AppText>
            </View>
          ) : null}

          {/* Next / Finish */}
          {currentAnswer?.chosen !== null ? (
            <Button
              label={currentQ < quiz!.questions.length - 1 ? 'Next Question' : 'See Score'}
              variant="primary"
              onPress={next}
              style={styles.mt2}
            />
          ) : null}
        </>
      ) : null}

      {/* Quiz: summary */}
      {phase === 'quiz' && isDone && quiz ? (
        <>
          <View style={[styles.scoreBanner, { backgroundColor: roles.accentTint, borderColor: roles.accent }]}>
            <AppText variant="display" tone="accent">
              {score} / {quiz.questions.length}
            </AppText>
            <AppText tone="soft">
              {score === quiz.questions.length
                ? 'Perfect!'
                : score >= Math.ceil(quiz.questions.length / 2)
                ? 'Good job!'
                : 'Keep studying!'}
            </AppText>
          </View>

          {/* Review all questions */}
          {quiz.questions.map((qq, i) => {
            const chosen = answers[i]?.chosen;
            const correct = chosen === qq.answer;
            return (
              <View
                key={i}
                style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}
              >
                <AppText variant="label" tone={correct ? 'accent' : 'muted'}>
                  {correct ? '✓' : '✗'} Q{i + 1}
                </AppText>
                <AppText>{qq.q}</AppText>
                <AppText variant="sm" tone="muted">
                  Correct: {String.fromCharCode(65 + qq.answer)}. {qq.options[qq.answer]}
                </AppText>
                {!correct && chosen !== null ? (
                  <AppText variant="sm" tone="muted">
                    You chose: {String.fromCharCode(65 + chosen)}. {qq.options[chosen]}
                  </AppText>
                ) : null}
                <AppText variant="sm" tone="soft">{qq.why}</AppText>
              </View>
            );
          })}

          <Button
            label="Done"
            variant="ghost"
            onPress={() => router.back()}
            style={styles.mt2}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[4] },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headerTitle: { flex: 1, fontFamily: fontFamily.bodySemibold },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[3],
  },
  scoreBanner: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space[4],
    alignItems: 'center',
    gap: space[2],
  },
  optionBtn: {
    justifyContent: 'flex-start',
    paddingHorizontal: space[3],
    paddingVertical: space[3],
  },
  mt2: { marginTop: space[2] },
  mt3: { marginTop: space[3] },
});
