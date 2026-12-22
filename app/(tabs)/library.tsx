import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import type { DomainRing, FolderSummary } from '../../src/db/repositories/library';
import { libraryRepo } from '../../src/db/repositories/library';
import { createDeviceSyncDeps } from '../../src/sync/syncRuntime';
import { runSync } from '../../src/sync/syncRunner';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import {
  AppText,
  ErrorState,
  IconButton,
  ProgressRing,
  SectionHeading,
  StatusPill,
} from '../../src/ui';

function fmt(n: number): string {
  return n.toLocaleString('en-IN');
}

function FolderRow({
  item,
  ring,
  onPress,
}: {
  item: FolderSummary;
  ring: DomainRing | undefined;
  onPress: () => void;
}) {
  const { roles } = useTheme();
  const pad2 = item.folder_no != null ? String(item.folder_no).padStart(2, '0') : '—';
  const meta = `${item.file_count} ${item.file_count === 1 ? 'file' : 'files'} · ${fmt(item.word_count)} words`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.domain} folder`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? roles.accentTint : roles.surface,
          borderColor: roles.border,
        },
      ]}
    >
      <View style={styles.rowInner}>
        <View style={{ flex: 1 }}>
          <SectionHeading number={pad2} title={item.domain} meta={meta} />
        </View>
        {ring != null && ring.active > 0 ? (
          <ProgressRing ratio={ring.ratio} size={32} strokeWidth={3} />
        ) : null}
      </View>
      <View style={styles.pills}>
        {item.is_private === 1 ? <StatusPill status="private" /> : null}
        {item.question_count > 0 ? (
          <AppText variant="label" tone="muted">
            {item.question_count} cards
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Library() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();
  const [allFolders, setAllFolders] = useState<FolderSummary[]>([]);
  const [ringMap, setRingMap] = useState<Map<string, DomainRing>>(new Map());
  const [showPrivate, setShowPrivate] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);

  const load = useCallback(
    async (db: NonNullable<Extract<typeof dbState, { status: 'ready' }>['db']>) => {
      const [rows, rings] = await Promise.all([
        libraryRepo.folders(db, true),
        libraryRepo.domainRings(db),
      ]);
      setAllFolders(rows);
      setRingMap(new Map(rings.map((r) => [r.domain, r])));
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      if (dbState.status !== 'ready') return;
      void load(dbState.db).then(() => { setLoaded(true); loadedRef.current = true; });
    }, [dbState, load]),
  );

  const onRefresh = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setRefreshing(true);
    setSyncMessage(null);
    const outcome = await runSync(createDeviceSyncDeps(dbState.db));
    setSyncMessage(outcome.message);
    await load(dbState.db);
    setRefreshing(false);
  }, [dbState, load]);

  if (dbState.status === 'error') {
    return <ErrorState title="Database error" message={dbState.message} />;
  }
  if (dbState.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: roles.bg }]}>
        <AppText tone="muted">Loading…</AppText>
      </View>
    );
  }

  const folders = allFolders.filter((f) => showPrivate || f.is_private !== 1);
  const privateCount = allFolders.filter((f) => f.is_private === 1).length;

  return (
    <View style={{ flex: 1, backgroundColor: roles.bg }}>
      {/* Header row */}
      <View style={[styles.header, { borderBottomColor: roles.border, paddingTop: insets.top + 12 }]}>
        <AppText variant="title" style={{ flex: 1 }}>Library</AppText>
        <IconButton
          onPress={() => router.push('/graph' as Parameters<typeof router.push>[0])}
          accessibilityLabel="Knowledge graph"
        >
          <Ionicons name="git-network-outline" size={22} color={String(roles.textSoft)} />
        </IconButton>
        <View style={styles.toggle}>
          <AppText variant="sm" tone="muted">
            Private
          </AppText>
          <Switch
            value={showPrivate}
            onValueChange={setShowPrivate}
            trackColor={{ false: roles.border, true: roles.accent }}
            thumbColor={roles.surface}
            accessibilityLabel="Show private folders"
          />
        </View>
      </View>

      {syncMessage ? (
        <View style={[styles.syncBar, { backgroundColor: roles.accentTint }]}>
          <AppText variant="sm" tone="muted">
            {syncMessage}
          </AppText>
        </View>
      ) : null}

      <FlatList
        data={folders}
        keyExtractor={(item) => item.folder}
        contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[8] }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={roles.accent}
            colors={[roles.accent]}
          />
        }
        renderItem={({ item }) => (
          <FolderRow
            item={item}
            ring={ringMap.get(item.domain)}
            onPress={() =>
              router.push({
                pathname: '/folder/[folder]',
                params: {
                  folder: item.folder,
                  domain: item.domain,
                  fileCount: String(item.file_count),
                  cardCount: String(item.question_count),
                },
              })
            }
          />
        )}
        ListEmptyComponent={
          <View style={styles.center}>
            {!loaded ? (
              <AppText tone="muted">Loading…</AppText>
            ) : !showPrivate && privateCount === 0 ? (
              <AppText tone="muted">No notes yet. Pull down to sync.</AppText>
            ) : !showPrivate ? (
              <AppText tone="muted">
                {privateCount} private {privateCount === 1 ? 'folder' : 'folders'} hidden.
              </AppText>
            ) : (
              <AppText tone="muted">No notes yet. Pull down to sync.</AppText>
            )}
          </View>
        }
        ListFooterComponent={
          !showPrivate && privateCount > 0 ? (
            <AppText
              variant="sm"
              tone="muted"
              style={{ textAlign: 'center', marginTop: space[4] }}
            >
              {privateCount} private {privateCount === 1 ? 'folder' : 'folders'} hidden.
            </AppText>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: 1,
  },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  syncBar: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    alignItems: 'center',
  },
  row: {
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: space[3],
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    overflow: 'hidden',
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    marginBottom: space[2],
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: space[16],
  },
});
