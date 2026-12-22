import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { storiesRepo } from '../../src/db/repositories/stories';
import type { StoryRow } from '../../src/db/repositories/stories';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';

/** STAR story list — entry point for the story builder (§12). */
export default function StarIndex() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();
  const [stories, setStories] = useState<StoryRow[]>([]);

  const load = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setStories(await storiesRepo.list(dbState.db));
  }, [dbState]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
    >
      <View style={styles.headerRow}>
        <IconButton
          onPress={() => router.back()}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={24} color={roles.text} />
        </IconButton>
        <AppText variant="title" style={styles.heading}>STAR Stories</AppText>
        <Button
          label="New"
          variant="primary"
          onPress={() => router.push('/star/new' as never)}
        />
      </View>

      {stories.length === 0 ? (
        <View style={[styles.empty, { borderColor: roles.border }]}>
          <AppText tone="muted">No stories yet.</AppText>
          <AppText tone="muted">Tap New to record your first STAR story.</AppText>
        </View>
      ) : (
        stories.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => router.push(`/star/${s.id}` as never)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: roles.surface,
                borderColor: roles.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <AppText variant="lead" style={styles.cardTitle}>{s.title}</AppText>
            {s.metrics ? (
              <AppText tone="muted" variant="sm">{s.metrics}</AppText>
            ) : s.star_r ? (
              <AppText tone="muted" variant="sm" numberOfLines={1}>{s.star_r}</AppText>
            ) : null}
            {s.tags ? (
              <AppText tone="accent" variant="sm">{s.tags}</AppText>
            ) : null}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: space[4],
    gap: space[3],
    paddingBottom: space[12],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginBottom: space[2],
  },
  heading: { flex: 1 },
  empty: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space[6],
    alignItems: 'center',
    gap: space[2],
  },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[1],
  },
  cardTitle: {},
});
