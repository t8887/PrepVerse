import { Redirect, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runtime } from '../../src/platform/runtime';
import { useDbState } from '../../src/db/DbProvider';
import { filesRepo, type FileRow } from '../../src/db/repositories';
import { createSyncController, type SyncState } from '../../src/sync/syncController';
import { runSync } from '../../src/sync/syncRunner';
import { space, touchTarget } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, ErrorState, MonoLabel } from '../../src/ui';

/**
 * Dev-only stand-in until Onboarding and Library exist (P1-T11, P1-T08): sync the notes and
 * open any of them in the reader.
 */
export default function DevNotes() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const [files, setFiles] = useState<FileRow[]>([]);
  const [sync, setSync] = useState<SyncState | null>(null);

  const controller = useMemo(() => {
    if (dbState.status !== 'ready') return null;
    const db = dbState.db;
    return createSyncController((onProgress) =>
      runSync({ ...runtime.createSyncDeps(db), onProgress }),
    );
  }, [dbState]);

  const [listVersion, setListVersion] = useState(0);

  useEffect(() => {
    if (dbState.status !== 'ready') return;
    let cancelled = false;
    void filesRepo.list(dbState.db).then((list) => {
      if (!cancelled) setFiles(list);
    });
    return () => {
      cancelled = true;
    };
  }, [dbState, listVersion]);

  useEffect(() => {
    if (!controller) return;
    return controller.subscribe((s) => {
      setSync(s);
      if (s.status === 'idle') setListVersion((v) => v + 1);
    });
  }, [controller]);

  if (!__DEV__) return <Redirect href="/" />;
  if (dbState.status === 'error') {
    return <ErrorState title="Needs the Android app" message={dbState.message} />;
  }

  const phase = sync?.progress
    ? `${sync.progress.phase}${sync.progress.filesDone !== undefined ? ` ${sync.progress.filesDone}/${sync.progress.filesTotal ?? '?'}` : ''}`
    : null;

  return (
    <View style={[styles.root, { backgroundColor: roles.bg, paddingTop: insets.top + space[3] }]}>
      <View style={styles.top}>
        <AppText variant="title">Notes (dev)</AppText>
        <View style={styles.actions}>
          <Button
            label={sync?.status === 'syncing' ? 'Syncing…' : 'Sync now'}
            disabled={!controller || sync?.status === 'syncing'}
            onPress={() => void controller?.sync()}
          />
          <Button label="Back" variant="ghost" onPress={() => router.back()} />
        </View>
        <AppText tone="muted">
          {phase ?? (sync?.last ? sync.last.message : `${files.length} notes indexed`)}
        </AppText>
      </View>
      <FlatList
        data={files}
        keyExtractor={(f) => f.path}
        contentContainerStyle={{ paddingBottom: insets.bottom + space[6] }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.title}`}
            onPress={() =>
              router.push({
                pathname: '/note/[...path]',
                params: { path: item.path.split('/') },
              } as unknown as Href)
            }
            style={({ pressed }) => [
              styles.row,
              { borderColor: roles.border },
              pressed && { backgroundColor: roles.accentTint },
            ]}
          >
            <AppText numberOfLines={1}>{item.title}</AppText>
            <MonoLabel>{item.path}</MonoLabel>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: space[4], gap: space[3], paddingBottom: space[3] },
  actions: { flexDirection: 'row', gap: space[2] },
  row: {
    minHeight: touchTarget,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderTopWidth: 1,
    justifyContent: 'center',
  },
});
