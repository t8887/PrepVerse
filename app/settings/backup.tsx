import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { buildBackup } from '../../src/backup/export';
import type { BackupCounts } from '../../src/backup/export';
import { parseBackup, importBackup, eraseProgress } from '../../src/backup/import';
import { useSettings } from '../../src/settings/settingsStore';
import { toISTDate } from '../../src/review/streak';
import { fontSize, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button } from '../../src/ui';

type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'exported'; filename: string }
  | { kind: 'imported'; counts: BackupCounts }
  | { kind: 'erased' }
  | { kind: 'error'; message: string };

/** Backup export, import and erase screen (§15). */
export default function BackupScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [resetText, setResetText] = useState('');

  async function handleExport() {
    if (dbState.status !== 'ready') return;
    setStatus({ kind: 'busy' });
    try {
      const backup = await buildBackup(dbState.db, settings);
      const json = JSON.stringify(backup, null, 2);
      const date = toISTDate(new Date());
      const filename = `prepverse-backup-${date}.json`;
      const file = new File(Paths.cache, filename);
      await file.write(json);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save backup' });
      setStatus({ kind: 'exported', filename });
    } catch (e) {
      setStatus({ kind: 'error', message: String(e) });
    }
  }

  async function handleImport() {
    if (dbState.status !== 'ready') return;
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;

    setStatus({ kind: 'busy' });
    try {
      const json = await new File(asset.uri).text();
      const backup = parseBackup(json);
      const counts = await importBackup(dbState.db, backup);
      setStatus({ kind: 'imported', counts });
    } catch (e) {
      setStatus({ kind: 'error', message: String(e) });
    }
  }

  async function handleErase() {
    if (dbState.status !== 'ready') return;
    setStatus({ kind: 'busy' });
    try {
      await eraseProgress(dbState.db, resetText);
      setResetText('');
      setStatus({ kind: 'erased' });
    } catch (e) {
      setStatus({ kind: 'error', message: String(e) });
    }
  }

  const busy = status.kind === 'busy';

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

      <AppText variant="title" style={styles.heading}>Backup &amp; import</AppText>

      {/* Export */}
      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <AppText variant="lead">Export backup</AppText>
        <AppText tone="muted" style={styles.desc}>
          Saves progress, review history, bookmarks, highlights and settings to a JSON file via the share sheet.
        </AppText>
        <AppText tone="muted" style={[styles.desc, styles.warning]}>
          The backup may contain text from private notes (highlights, Ask answers).
        </AppText>
        <Button label={busy ? 'Working…' : 'Export'} onPress={() => void handleExport()} disabled={busy} />
        {status.kind === 'exported' && (
          <AppText tone="soft" style={styles.feedback}>Shared {status.filename}</AppText>
        )}
      </View>

      {/* Import */}
      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <AppText variant="lead">Import backup</AppText>
        <AppText tone="muted" style={styles.desc}>
          Pick a prepverse-backup-*.json file. All current progress will be replaced.
        </AppText>
        <Button label={busy ? 'Working…' : 'Import from file'} onPress={() => void handleImport()} disabled={busy} />
        {status.kind === 'imported' && (
          <View style={styles.counts}>
            <AppText tone="soft">Imported:</AppText>
            {Object.entries(status.counts).map(([k, v]) => (
              <AppText key={k} tone="muted" variant="label">  {k}: {v}</AppText>
            ))}
          </View>
        )}
      </View>

      {/* Erase */}
      <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
        <AppText variant="lead">Erase all progress</AppText>
        <AppText tone="muted" style={styles.desc}>
          Permanently deletes all review history, bookmarks, highlights, activity and settings. Cannot be undone.
        </AppText>
        <TextInput
          value={resetText}
          onChangeText={setResetText}
          placeholder="Type RESET to confirm"
          placeholderTextColor={roles.textMuted}
          autoCapitalize="characters"
          style={[styles.input, { color: roles.text, borderColor: roles.border }]}
          accessibilityLabel="Type RESET to confirm erase"
        />
        <Button
          label={busy ? 'Working…' : 'Erase progress'}
          onPress={() => void handleErase()}
          disabled={busy || resetText !== 'RESET'}
        />
        {status.kind === 'erased' && (
          <AppText tone="soft" style={styles.feedback}>All progress erased.</AppText>
        )}
      </View>

      {status.kind === 'error' && (
        <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
          <AppText tone="muted">Error: {status.message}</AppText>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[3], paddingBottom: space[12] },
  backBtn: { marginBottom: space[2] },
  heading: { marginBottom: space[2] },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[4],
    gap: space[3],
  },
  desc: { lineHeight: 20 },
  warning: { fontStyle: 'italic' },
  feedback: { marginTop: space[1] },
  counts: { gap: 2 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    fontSize: fontSize.sm,
  },
});
