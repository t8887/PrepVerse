import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import type { CardRow } from '../../src/db/repositories/cards';
import { metaRepo } from '../../src/db/repositories/meta';
import { progressRepo } from '../../src/db/repositories/progress';
import { activityRepo } from '../../src/db/repositories/activity';
import type { ActivityDay } from '../../src/db/repositories/activity';
import { createDeviceSyncDeps } from '../../src/sync/syncRuntime';
import { runSync } from '../../src/sync/syncRunner';
import { displayTitle } from '../../src/content/displayTitle';
import { pickContinueReading } from '../../src/content/continueReading';
import { computeStreak, toISTDate } from '../../src/review/streak';
import { scheduleReminder, cancelReminder } from '../../src/notifications/reminder';
import { useSettings } from '../../src/settings/settingsStore';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { goalFraction } from '../../src/game/goals';
import { levelForXP } from '../../src/game/levels';
import { ActionRow, AppText, Button, Heatmap, IconButton, ProgressRing } from '../../src/ui';

// ─── helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Deterministic "question of the day": picks a card offset by day-of-year. */
async function getDailyCard(db: Parameters<typeof metaRepo.get>[0]): Promise<CardRow | null> {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86_400_000);

  const countRow = await db.get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM cards WHERE active = 1 AND is_private = 0 AND has_answer = 1",
  );
  const count = countRow?.c ?? 0;
  if (count === 0) return null;

  const offset = dayOfYear % count;
  return db.get<CardRow>(
    "SELECT * FROM cards WHERE active = 1 AND is_private = 0 AND has_answer = 1 ORDER BY id LIMIT 1 OFFSET ?",
    [offset],
  );
}

// ─── card widgets ─────────────────────────────────────────────────────────────

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { roles } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
      <AppText variant="lead" tone="soft" style={styles.cardTitle}>{title}</AppText>
      {children}
    </View>
  );
}

// ─── Today screen ─────────────────────────────────────────────────────────────

interface TodayData {
  lastNote: { path: string; readPct: number; title: string } | null;
  dailyCard: CardRow | null;
  syncedCommit: string | null;
  syncedAt: string | null;
  streak: number;
  totalXP: number;
  todayXP: number;
  dueCount: number;
  heatmap: Record<string, ActivityDay>;
}

/** Today: streak, XP, due count, heatmap, continue reading, question of the day, last sync. */
export default function Today() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const [data, setData] = useState<TodayData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);

  const load = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;

    const synced = await metaRepo.get(db, 'synced_commit');
    if (!synced) {
      router.replace('/onboarding');
      return;
    }

    const now = new Date();
    const [recent, card, syncedAt, activeDays, totalXP, dueCount, heatmapData] = await Promise.all([
      progressRepo.recent(db, 20),
      getDailyCard(db),
      metaRepo.get(db, 'synced_at'),
      activityRepo.activeDays(db),
      activityRepo.totalXP(db),
      activityRepo.dueCount(db, now),
      activityRepo.heatmap(db, 26),
    ]);

    const { current: streak } = computeStreak(activeDays, toISTDate(now));

    let lastNote: TodayData['lastNote'] = null;
    const entry = pickContinueReading(recent.map(r => ({ path: r.path, read_pct: r.read_pct })));
    if (entry) {
      const fileRow = await db.get<{ title: string }>('SELECT title FROM files WHERE path = ?', [entry.path]);
      lastNote = {
        path: entry.path,
        readPct: entry.read_pct,
        title: displayTitle(entry.path, fileRow?.title),
      };
    }

    const todayKey = toISTDate(now);
    const todayXP = heatmapData[todayKey]?.xp ?? 0;

    setData({
      lastNote, dailyCard: card, syncedCommit: synced, syncedAt,
      streak, totalXP, todayXP, dueCount, heatmap: heatmapData,
    });
    setShowAnswer(false);

    // Manage daily reminder: cancel when today has a study action, reschedule when not.
    const { reminderTime } = settings;
    if (reminderTime) {
      const todayKey = toISTDate(now);
      const todayActivity = heatmapData[todayKey];
      if (todayActivity && todayActivity.actions > 0) {
        void cancelReminder();
      } else {
        const [hStr, mStr] = reminderTime.split(':');
        const hour = parseInt(hStr ?? '20', 10);
        const minute = parseInt(mStr ?? '30', 10);
        void scheduleReminder(hour, minute, dueCount);
      }
    }
  }, [dbState, router, settings]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function handleRefresh() {
    if (dbState.status !== 'ready') return;
    setRefreshing(true);
    await runSync(createDeviceSyncDeps(dbState.db));
    await load();
    setRefreshing(false);
  }

  if (dbState.status === 'loading') {
    return (
      <View style={[styles.screen, { backgroundColor: roles.bg, paddingTop: insets.top }]}>
        <AppText tone="muted">Loading…</AppText>
      </View>
    );
  }

  if (!data) {
    return <View style={[styles.screen, { backgroundColor: roles.bg }]} />;
  }

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          tintColor={roles.accent}
        />
      }
    >
      <View style={styles.headerRow}>
        <AppText variant="title">Today</AppText>
        <IconButton
          onPress={() => router.push('/settings' as never)}
          accessibilityLabel="Settings"
        >
          <Ionicons name="settings-outline" size={24} color={roles.accent} />
        </IconButton>
      </View>

      {/* Streak + XP + Daily goal ring */}
      <SectionCard title="Progress">
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <AppText variant="title">{data.streak}</AppText>
            <AppText variant="label" tone="muted">day streak</AppText>
          </View>
          <View style={[styles.statDivider, { backgroundColor: roles.border }]} />
          <View style={styles.statItem}>
            <AppText variant="title">{data.totalXP}</AppText>
            <AppText variant="label" tone="muted">total XP · Lv {levelForXP(data.totalXP)}</AppText>
          </View>
          <View style={[styles.statDivider, { backgroundColor: roles.border }]} />
          <View style={styles.statItem}>
            <ProgressRing
              ratio={goalFraction(data.todayXP, settings.dailyGoal)}
              size={40}
              strokeWidth={4}
            />
            <AppText variant="label" tone="muted">{data.todayXP}/{settings.dailyGoal} XP</AppText>
          </View>
        </View>
        <Heatmap data={data.heatmap} weeks={26} />
      </SectionCard>

      {/* Due count + Start review */}
      <SectionCard title="Review">
        {data.dueCount > 0 ? (
          <View style={styles.reviewRow}>
            <AppText tone="soft">
              {data.dueCount} card{data.dueCount !== 1 ? 's' : ''} due
            </AppText>
            <Button
              label="Start review"
              variant="primary"
              onPress={() => router.push('/(tabs)/review' as never)}
            />
          </View>
        ) : (
          <AppText tone="muted">All caught up — no cards due right now.</AppText>
        )}
      </SectionCard>

      {/* Continue reading */}
      {data.lastNote ? (
        <SectionCard title="Continue reading">
          <Pressable
            onPress={() => {
              const segs = data.lastNote!.path.split('/');
              router.push({ pathname: '/note/[...path]', params: { path: segs } });
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <AppText style={styles.noteTitle}>{data.lastNote.title}</AppText>
            <AppText tone="muted">{Math.round(data.lastNote.readPct)}% read</AppText>
          </Pressable>
        </SectionCard>
      ) : (
        <SectionCard title="Continue reading">
          <AppText tone="muted">Open a note from the Library to start reading.</AppText>
        </SectionCard>
      )}

      {/* Question of the day */}
      {data.dailyCard ? (
        <SectionCard title="Question of the day">
          <AppText style={styles.question}>{data.dailyCard.question}</AppText>
          {showAnswer ? (
            <AppText tone="soft" style={styles.answer}>{data.dailyCard.answer_md}</AppText>
          ) : (
            <Pressable
              onPress={() => setShowAnswer(true)}
              style={({ pressed }) => [
                styles.revealBtn,
                { borderColor: roles.accent, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <AppText tone="accent">Show answer</AppText>
            </Pressable>
          )}
        </SectionCard>
      ) : null}

      {/* STAR Stories */}
      <SectionCard title="STAR Stories">
        <ActionRow
          label="Build your behavioral interview bank."
          action="Open"
          onAction={() => router.push('/star' as never)}
        />
      </SectionCard>

      {/* Inbox */}
      <SectionCard title="Inbox">
        <ActionRow
          label="Text and links shared from other apps."
          action="Open"
          onAction={() => router.push('/inbox' as never)}
        />
      </SectionCard>

      {/* Last sync */}
      <SectionCard title="Sync">
        {data.syncedCommit ? (
          <>
            <AppText tone="muted">Commit {data.syncedCommit.slice(0, 7)}</AppText>
            {data.syncedAt ? (
              <AppText tone="muted">Last synced {fmtDate(data.syncedAt)}</AppText>
            ) : null}
          </>
        ) : (
          <AppText tone="muted">Never synced</AppText>
        )}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: {
    paddingHorizontal: space[4],
    gap: space[4],
    paddingBottom: space[12],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space[2],
  },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[2],
  },
  cardTitle: {},
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  statItem: { alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 36 },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  noteTitle: { marginBottom: space[1] },
  question: { lineHeight: 24 },
  answer: { lineHeight: 24 },
  revealBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    marginTop: space[1],
  },
});
