import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { inboxRepo } from '../../src/db/repositories/inbox';
import type { InboxRow } from '../../src/db/repositories/inbox';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';

/** Formats a unix timestamp as a readable date string. */
function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

/** Inbox: receives text shared from other apps, lists saved items, exports as markdown. */
export default function InboxScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<InboxRow[]>([]);
  const params = useLocalSearchParams<{ text?: string; subject?: string }>();
  const savedRef = useRef(false);

  // Save incoming shared text from deep link params (fires once per mount with params)
  useEffect(() => {
    if (!params.text || savedRef.current || dbState.status !== 'ready') return;
    savedRef.current = true;
    const text = decodeURIComponent(params.text);
    const subject = params.subject ? decodeURIComponent(params.subject) : '';
    inboxRepo.add(dbState.db, text, subject)
      .then(() => {
        // Clear params so back-nav doesn't re-save
        router.replace('/inbox');
      })
      .catch(() => {/* ignore */});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.text, dbState.status]);

  const load = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setItems(await inboxRepo.list(dbState.db));
  }, [dbState]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function handleDelete(id: number) {
    if (dbState.status !== 'ready') return;
    await inboxRepo.remove(dbState.db, id);
    await load();
  }

  async function handleExport() {
    const md = inboxRepo.exportMarkdown(items);
    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      Alert.alert('Sharing not available', 'Cannot share on this device.');
      return;
    }
    // Write to a temp file then share via the system share sheet
    const { File, Paths } = await import('expo-file-system');
    const tmpFile = new File(Paths.cache, 'prepverse_inbox.md');
    await tmpFile.write(md);
    await Sharing.shareAsync(tmpFile.uri, { mimeType: 'text/markdown', dialogTitle: 'Share inbox' });
  }

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
    >
      <View style={styles.headerRow}>
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={roles.text} />
        </IconButton>
        <AppText variant="title" style={styles.heading}>Inbox</AppText>
        {items.length > 0 ? (
          <Button
            label="Export"
            variant="ghost"
            onPress={() => void handleExport()}
          />
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      {items.length === 0 ? (
        <View style={[styles.empty, { borderColor: roles.border }]}>
          <AppText tone="muted">Inbox is empty.</AppText>
          <AppText tone="muted">Share text from any app and choose PrepVerse.</AppText>
        </View>
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}
          >
            <View style={styles.cardHeader}>
              {item.subject ? (
                <AppText variant="lead" numberOfLines={1} style={styles.subject}>
                  {item.subject}
                </AppText>
              ) : null}
              <IconButton
                onPress={() => void handleDelete(item.id)}
                accessibilityLabel="Delete"
              >
                <Ionicons name="trash-outline" size={18} color={roles.textMuted} />
              </IconButton>
            </View>
            <AppText tone="soft" numberOfLines={4} style={styles.text}>{item.text}</AppText>
            <AppText variant="label" tone="muted">{fmtDate(item.created_at)}</AppText>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  heading: { flex: 1, marginLeft: space[2] },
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
    gap: space[2],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subject: { flex: 1, marginRight: space[2] },
  text: { lineHeight: 22 },
});
