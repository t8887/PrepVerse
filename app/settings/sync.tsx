import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { metaRepo } from '../../src/db/repositories/meta';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import { createDeviceSyncDeps } from '../../src/sync/syncRuntime';
import { runSync } from '../../src/sync/syncRunner';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';

function Row({ label, value }: { label: string; value: string }) {
  const { roles } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: roles.border }]}>
      <AppText tone="muted" style={styles.rowLabel}>{label}</AppText>
      <AppText style={styles.rowValue}>{value}</AppText>
    </View>
  );
}

/** Sync sub-screen: last commit, last sync time, Sync now, Auto-sync toggle. */
export default function SyncSettingsScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const settings = useSettings();
  const [commit, setCommit] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    const [c, s] = await Promise.all([
      metaRepo.get(dbState.db, 'synced_commit'),
      metaRepo.get(dbState.db, 'synced_at'),
    ]);
    setCommit(c);
    setSyncedAt(s);
  }, [dbState]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function handleSyncNow() {
    if (dbState.status !== 'ready') return;
    setSyncing(true);
    setMessage(null);
    const outcome = await runSync(createDeviceSyncDeps(dbState.db));
    setMessage(outcome.ok ? outcome.message : outcome.message);
    setSyncing(false);
    await load();
  }

  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
    >
      <Pressable
        onPress={() => router.back()}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={styles.backBtn}
      >
        <AppText tone="accent">← Back</AppText>
      </Pressable>
      <AppText variant="title" style={styles.heading}>Sync</AppText>

      {commit ? (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <Row label="Commit" value={commit.slice(0, 7)} />
          {syncedAt ? (
            <Row
              label="Last sync"
              value={new Date(syncedAt).toLocaleString('en-IN', {
                day: 'numeric', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
              })}
            />
          ) : null}
        </View>
      ) : (
        <AppText tone="muted">Never synced</AppText>
      )}

      {message ? (
        <AppText tone="muted" style={styles.message}>{message}</AppText>
      ) : null}

      <View style={styles.actions}>
        {syncing ? (
          <ActivityIndicator color={roles.accent} />
        ) : (
          <Button
            label="Sync now"
            onPress={() => void handleSyncNow()}
            disabled={dbState.status !== 'ready'}
          />
        )}
      </View>

      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <View style={styles.switchRow}>
          <AppText style={{ flex: 1 }}>Auto-sync on Wi-Fi</AppText>
          <AppText
            tone={settings.autoSyncWifi ? 'accent' : 'muted'}
            onPress={() => updateSettings({ autoSyncWifi: !settings.autoSyncWifi })}
            style={styles.toggle}
          >
            {settings.autoSyncWifi ? 'On' : 'Off'}
          </AppText>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[4], paddingBottom: space[12] },
  backBtn: { marginBottom: space[2] },
  heading: { marginBottom: space[2] },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { flex: 1 },
  rowValue: { textAlign: 'right' },
  actions: { alignItems: 'center' },
  message: { textAlign: 'center' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  toggle: { fontWeight: '600' },
});
