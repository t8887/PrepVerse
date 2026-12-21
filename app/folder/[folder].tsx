import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useDbState } from '../../src/db/DbProvider';
import type { FolderFileRow } from '../../src/db/repositories/library';
import { libraryRepo } from '../../src/db/repositories/library';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, ErrorState, MonoLabel, StatusPill, type Status } from '../../src/ui';

/** Formats an ISO timestamp as a short relative label. */
function relativeDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function FileRow({
  item,
  onPress,
  onPackPress,
}: {
  item: FolderFileRow;
  onPress: () => void;
  onPackPress?: () => void;
}) {
  const { roles } = useTheme();
  const hasStatus = item.status != null;
  const validStatuses: Status[] = ['todo', 'draft', 'solid', 'mastered', 'active', 'private'];
  const statusVal =
    item.is_private === 1
      ? 'private'
      : hasStatus && validStatuses.includes(item.status as Status)
        ? (item.status as Status)
        : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? roles.accentTint : roles.surface,
          borderColor: roles.border,
        },
      ]}
    >
      <View style={styles.rowTop}>
        <AppText variant="lead" style={{ flex: 1 }} numberOfLines={2}>
          {item.title}
        </AppText>
        {statusVal ? <StatusPill status={statusVal} /> : null}
      </View>

      <MonoLabel>{item.path}</MonoLabel>

      <View style={styles.rowMeta}>
        {item.question_count > 0 ? (
          <AppText variant="sm" tone="muted">
            {item.question_count} cards
          </AppText>
        ) : null}
        {item.read_pct > 0 ? (
          <AppText variant="sm" tone="muted">
            {item.read_pct}% read
          </AppText>
        ) : null}
        {item.last_opened_at ? (
          <AppText variant="sm" tone="muted">
            {relativeDate(item.last_opened_at)}
          </AppText>
        ) : null}
        {item.is_private === 1 && item.question_count > 0 && onPackPress ? (
          <Pressable
            onPress={(e) => { e.stopPropagation(); onPackPress(); }}
            accessibilityRole="button"
            accessibilityLabel="Start interview pack"
            hitSlop={8}
          >
            <AppText variant="sm" tone="accent">Start Pack →</AppText>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function FolderScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const { folder } = useLocalSearchParams<{ folder: string }>();
  const dbState = useDbState();
  const [files, setFiles] = useState<FolderFileRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (dbState.status !== 'ready' || !folder) return;
      void libraryRepo.filesForFolder(dbState.db, folder, true).then(setFiles);
    }, [dbState, folder]),
  );

  if (dbState.status === 'error') {
    return <ErrorState title="Database error" message={dbState.message} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: roles.bg }}>
      {/* Back header */}
      <View style={[styles.header, { borderBottomColor: roles.border }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={{ marginRight: space[3] }}
        >
          <AppText tone="accent">← Back</AppText>
        </Pressable>
        <AppText variant="title" numberOfLines={1} style={{ flex: 1 }}>
          {folder ?? ''}
        </AppText>
      </View>

      <FlatList
        data={files}
        keyExtractor={(item) => item.path}
        contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[8] }}
        renderItem={({ item }) => (
          <FileRow
            item={item}
            onPress={() =>
              router.push({
                pathname: '/note/[...path]',
                params: { path: item.path.split('/') },
              })
            }
            onPackPress={() =>
              // Route types are build-generated; '/pack/[...path]' appears after next expo start (D-092)
              router.push(
                { pathname: '/pack/[...path]', params: { path: item.path.split('/') } } as unknown as Parameters<typeof router.push>[0],
              )
            }
          />
        )}
        ListEmptyComponent={
          <View style={styles.center}>
            {dbState.status === 'loading' ? (
              <AppText tone="muted">Loading…</AppText>
            ) : (
              <AppText tone="muted">No files in this folder.</AppText>
            )}
          </View>
        }
      />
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
  row: {
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: space[3],
    padding: space[4],
    gap: space[2],
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
  },
  rowMeta: {
    flexDirection: 'row',
    gap: space[3],
    flexWrap: 'wrap',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: space[16],
  },
});
