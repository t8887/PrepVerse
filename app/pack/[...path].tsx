import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import type { LinkedNote, PackCard, PackData } from '../../src/db/repositories/pack';
import { packRepo } from '../../src/db/repositories/pack';
import { pathFromParams } from '../../src/reader/readerUtils';
import { fontSize, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, ErrorState } from '../../src/ui';

const PACK_DURATION = 45 * 60; // 2700 seconds

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function NoteRow({
  note,
  checked,
  onToggle,
  onOpen,
}: {
  note: LinkedNote;
  checked: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { roles } = useTheme();
  return (
    <View style={[styles.checkRow, { borderColor: roles.border, backgroundColor: roles.surface }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        hitSlop={8}
        style={[styles.checkbox, { borderColor: checked ? roles.accent : roles.border, backgroundColor: checked ? roles.accent : 'transparent' }]}
      >
        {checked ? <AppText style={{ color: roles.onAccent, fontSize: fontSize.tag, lineHeight: 14 }}>✓</AppText> : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <AppText numberOfLines={1}>{note.title}</AppText>
        <AppText variant="sm" tone="muted" numberOfLines={1}>{note.path}</AppText>
      </View>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open ${note.title}`}
        hitSlop={8}
      >
        <AppText tone="accent">→</AppText>
      </Pressable>
    </View>
  );
}

function CardRow({
  card,
  checked,
  onToggle,
}: {
  card: PackCard;
  checked: boolean;
  onToggle: () => void;
}) {
  const { roles } = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={[styles.checkRow, { borderColor: roles.border, backgroundColor: roles.surface }]}
    >
      <View
        style={[styles.checkbox, { borderColor: checked ? roles.accent : roles.border, backgroundColor: checked ? roles.accent : 'transparent' }]}
      >
        {checked ? <AppText style={{ color: roles.onAccent, fontSize: fontSize.tag, lineHeight: 14 }}>✓</AppText> : null}
      </View>
      <View style={{ flex: 1 }}>
        <AppText numberOfLines={2}>{card.question}</AppText>
        <AppText variant="sm" tone="muted">
          {card.domain}
          {card.source === 'weak' ? ' · weak spot' : ''}
          {card.lapses > 0 ? ` · ${card.lapses} ${card.lapses === 1 ? 'lapse' : 'lapses'}` : ''}
        </AppText>
      </View>
    </Pressable>
  );
}

export default function PackScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const params = useLocalSearchParams<{ path: string | string[] }>();
  const filePath = pathFromParams(params.path);

  const [pack, setPack] = useState<PackData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(PACK_DURATION);
  const [paused, setPaused] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    packRepo
      .forFile(dbState.db, filePath)
      .then(setPack)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Failed to load pack'),
      );
  }, [dbState, filePath]);

  useEffect(() => {
    if (paused || secondsLeft <= 0) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [paused, secondsLeft]);

  function toggle(key: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  if (error) return <ErrorState title="Pack error" message={error} />;
  if (dbState.status === 'error') return <ErrorState title="Database error" message={dbState.message} />;

  const timeColor = secondsLeft < 10 * 60 ? roles.accent : roles.text;

  const doneCount = checked.size;
  const totalItems = (pack?.linkedNotes.length ?? 0) + (pack?.cards.length ?? 0);

  return (
    <View style={{ flex: 1, backgroundColor: roles.bg }}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: roles.border, paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={styles.iconBack}
        >
          <Ionicons name="arrow-back" size={24} color={String(roles.accent)} />
        </Pressable>
        <View style={{ flex: 1, paddingHorizontal: space[3] }}>
          <AppText variant="lead" numberOfLines={1}>
            {pack?.fileTitle ?? filePath.split('/').pop() ?? 'Pack'}
          </AppText>
          <AppText variant="sm" tone="muted">
            {doneCount}/{totalItems} done
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <AppText style={{ fontSize: fontSize.xl, fontVariant: ['tabular-nums'], color: timeColor }}>
            {formatTime(secondsLeft)}
          </AppText>
          <Pressable
            onPress={() => setPaused((p) => !p)}
            accessibilityRole="button"
            accessibilityLabel={paused ? 'Resume timer' : 'Pause timer'}
            hitSlop={8}
          >
            <AppText variant="sm" tone="accent">
              {paused ? 'Resume' : 'Pause'}
            </AppText>
          </Pressable>
        </View>
      </View>

      {pack == null ? (
        <View style={styles.center}>
          <AppText tone="muted">Loading…</AppText>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[8] }}>
          {/* Topic notes section */}
          {pack.linkedNotes.length > 0 ? (
            <>
              <AppText
                variant="sm"
                tone="muted"
                style={{ marginTop: space[5], marginBottom: space[2] }}
              >
                TOPIC NOTES ({pack.linkedNotes.length})
              </AppText>
              {pack.linkedNotes.map((note) => (
                <NoteRow
                  key={note.path}
                  note={note}
                  checked={checked.has('note:' + note.path)}
                  onToggle={() => toggle('note:' + note.path)}
                  onOpen={() =>
                    router.push({
                      pathname: '/note/[...path]',
                      params: { path: note.path.split('/') },
                    })
                  }
                />
              ))}
            </>
          ) : null}

          {/* Cards section */}
          {pack.cards.length > 0 ? (
            <>
              <AppText
                variant="sm"
                tone="muted"
                style={{ marginTop: space[5], marginBottom: space[2] }}
              >
                CARDS ({pack.cards.length})
              </AppText>
              {pack.cards.map((card) => (
                <CardRow
                  key={card.id}
                  card={card}
                  checked={checked.has('card:' + card.id)}
                  onToggle={() => toggle('card:' + card.id)}
                />
              ))}
            </>
          ) : null}

          {pack.linkedNotes.length === 0 && pack.cards.length === 0 ? (
            <View style={[styles.center, { paddingTop: space[16] }]}>
              <AppText tone="muted">No cards or linked notes found for this file.</AppText>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: 1,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: space[2],
    paddingHorizontal: space[3],
    paddingVertical: space[3],
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBack: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
