import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import { GOAL_OPTIONS } from '../../src/game/goals';
import { fontSize, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, ScreenHeader } from '../../src/ui';
import { Chip } from '../../src/ui/Chip';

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

function SettingsRow({
  label,
  right,
  last,
}: {
  label: string;
  right?: React.ReactNode;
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

/** Settings › Gamification — sounds, haptics, animations and daily goal. */
export default function GamificationScreen() {
  const router = useRouter();
  const { roles } = useTheme();
  const settings = useSettings();

  return (
    <>
      <ScreenHeader title="Gamification" onBack={() => router.back()} />
      <ScrollView
        style={{ backgroundColor: roles.bg }}
        contentContainerStyle={styles.list}
      >
        <GroupLabel label="Feedback" />
        <GroupCard>
          <SettingsRow
            label="Sounds"
            right={
              <Switch
                value={settings.gameSounds}
                onValueChange={(v) => updateSettings({ gameSounds: v })}
                trackColor={{ true: roles.accent, false: roles.border }}
                thumbColor={roles.surfaceRaised}
              />
            }
          />
          <SettingsRow
            label="Haptics"
            right={
              <Switch
                value={settings.gameHaptics}
                onValueChange={(v) => updateSettings({ gameHaptics: v })}
                trackColor={{ true: roles.accent, false: roles.border }}
                thumbColor={roles.surfaceRaised}
              />
            }
          />
          <SettingsRow
            label="Animations"
            last
            right={
              <Switch
                value={settings.gameAnimations}
                onValueChange={(v) => updateSettings({ gameAnimations: v })}
                trackColor={{ true: roles.accent, false: roles.border }}
                thumbColor={roles.surfaceRaised}
              />
            }
          />
        </GroupCard>

        <GroupLabel label="Daily goal (XP)" />
        <GroupCard>
          <View style={styles.goalRow}>
            {GOAL_OPTIONS.map((g) => (
              <Chip
                key={g}
                label={`${g} XP`}
                active={settings.dailyGoal === g}
                onPress={() => updateSettings({ dailyGoal: g })}
              />
            ))}
          </View>
        </GroupCard>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: space[4], gap: space[2], paddingBottom: space[12] },
  groupLabel: {
    marginTop: space[2],
    marginBottom: space[1],
    textTransform: 'uppercase',
    fontSize: fontSize.tag,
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
  goalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    padding: space[3],
  },
});
