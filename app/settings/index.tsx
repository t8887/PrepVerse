import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText } from '../../src/ui';

function SettingsRow({
  label,
  right,
  onPress,
  last,
}: {
  label: string;
  right?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const { roles } = useTheme();
  return (
    <View
      style={[
        styles.row,
        {
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: roles.border,
        },
      ]}
    >
      <AppText style={{ flex: 1 }}>{label}</AppText>
      {right}
    </View>
  );
}

function GroupCard({ children }: { children: React.ReactNode }) {
  const { roles } = useTheme();
  return (
    <View style={[styles.group, { backgroundColor: roles.surface, borderColor: roles.border }]}>
      {children}
    </View>
  );
}

function GroupLabel({ label }: { label: string }) {
  return <AppText tone="muted" style={styles.groupLabel}>{label}</AppText>;
}

/** Settings index — theme, privacy, sync link, about. */
export default function SettingsScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const settings = useSettings();

  return (
    <ScrollView style={{ backgroundColor: roles.bg }} contentContainerStyle={styles.list}>
      <AppText variant="title" style={styles.heading}>Settings</AppText>

      {/* Appearance */}
      <GroupLabel label="Appearance" />
      <GroupCard>
        {(['system', 'dark', 'light'] as const).map((t, i, arr) => (
          <SettingsRow
            key={t}
            label={t === 'system' ? 'Follow system' : t === 'dark' ? 'Dark' : 'Light'}
            last={i === arr.length - 1}
            right={
              <AppText tone={settings.theme === t ? 'accent' : 'muted'}>
                {settings.theme === t ? '✓' : ''}
              </AppText>
            }
            onPress={() => updateSettings({ theme: t })}
          />
        ))}
      </GroupCard>

      {/* Privacy */}
      <GroupLabel label="Privacy" />
      <GroupCard>
        <SettingsRow
          label="Show private folders"
          last
          right={
            <Switch
              value={settings.showPrivate}
              onValueChange={(v) => updateSettings({ showPrivate: v })}
              trackColor={{ true: roles.accent, false: roles.border }}
              thumbColor={roles.surfaceRaised}
            />
          }
        />
      </GroupCard>

      {/* Sync */}
      <GroupLabel label="Sync" />
      <GroupCard>
        <SettingsRow
          label="Auto-sync on Wi-Fi"
          right={
            <Switch
              value={settings.autoSyncWifi}
              onValueChange={(v) => updateSettings({ autoSyncWifi: v })}
              trackColor={{ true: roles.accent, false: roles.border }}
              thumbColor={roles.surfaceRaised}
            />
          }
        />
        <SettingsRow
          label="Sync settings →"
          last
          onPress={() => router.push('/settings/sync' as never)}
          right={<AppText tone="muted">›</AppText>}
        />
      </GroupCard>

      {/* AI */}
      <GroupLabel label="AI" />
      <GroupCard>
        <SettingsRow
          label="Models →"
          last
          onPress={() => router.push('/settings/models' as never)}
          right={<AppText tone="muted">›</AppText>}
        />
      </GroupCard>

      {/* About */}
      <GroupLabel label="About" />
      <GroupCard>
        <SettingsRow label="PrepVerse" right={<AppText tone="muted">v0.1.0</AppText>} last />
      </GroupCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: space[4], gap: space[2], paddingBottom: space[12] },
  heading: { marginBottom: space[2] },
  groupLabel: {
    marginTop: space[2],
    marginBottom: space[1],
    textTransform: 'uppercase',
    fontSize: 11,
  },
  group: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    minHeight: 48,
    gap: space[3],
  },
});
