import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import type { NotificationRequest } from 'expo-notifications';
import { useSettings, updateSettings } from '../../src/settings/settingsStore';
import {
  scheduleDailyReminder,
  cancelDailyReminder,
  scheduleOneOff,
  cancelOneOff,
  sendTestNow,
  sendTestIn1Minute,
  getAllUpcoming,
  formatISTDateTime,
  ONEOFF_ID_PREFIX,
} from '../../src/notifications/scheduler';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, ScreenHeader } from '../../src/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { activityRepo } from '../../src/db/repositories/activity';
import { computeStreak, toISTDate } from '../../src/review/streak';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SavedOneOff {
  id: string;
  utcMs: number;
  message: string;
}

// ─── Day chip labels ──────────────────────────────────────────────────────────

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_FULL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── Screen ───────────────────────────────────────────────────────────────────

/** Settings › Notifications screen. */
export default function NotificationsScreen() {
  const router = useRouter();
  const { roles } = useTheme();
  const insets = useSafeAreaInsets();
  const dbState = useDbState();
  const settings = useSettings();

  const [upcoming, setUpcoming] = useState<NotificationRequest[]>([]);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showOneOffTimePicker, setShowOneOffTimePicker] = useState(false);
  const [oneOffDate, setOneOffDate] = useState<Date>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 60);
    return d;
  });
  const [oneOffMessage] = useState('Mock interview prep');
  const [oneOffs, setOneOffs] = useState<SavedOneOff[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [streakDays, setStreakDays] = useState(0);

  // Load live counts for notification body preview
  useEffect(() => {
    if (dbState.status !== 'ready') return;
    void (async () => {
      try {
        const now = new Date();
        const due = await activityRepo.dueCount(dbState.db, now);
        setDueCount(due);
        // Compute streak from recent 400 days of activity
        const days = await activityRepo.activeDays(dbState.db);
        const { current } = computeStreak(days, toISTDate(now));
        setStreakDays(current);
      } catch {
        // non-fatal
      }
    })();
  }, [dbState]);

  // Load upcoming notifications
  useEffect(() => {
    void refreshUpcoming();
  }, []);

  async function refreshUpcoming() {
    try {
      const all = await getAllUpcoming();
      setUpcoming(all);
      setOneOffs(
        all
          .filter((n) => n.identifier.startsWith(ONEOFF_ID_PREFIX))
          .map((n) => ({
            id: n.identifier,
            utcMs: parseInt(n.identifier.replace(ONEOFF_ID_PREFIX, ''), 10),
            message: (n.content.body as string | null) ?? '',
          })),
      );
    } catch {
      // non-fatal
    }
  }

  async function toggleReminder(enabled: boolean) {
    updateSettings({ reminderEnabled: enabled });
    if (enabled) {
      const ok = await scheduleDailyReminder(
        settings.reminderHour,
        settings.reminderMinute,
        settings.reminderDays,
        dueCount,
        streakDays,
      );
      if (!ok) {
        updateSettings({ reminderEnabled: false });
        Alert.alert(
          'Permission needed',
          'PrepVerse needs notification permission to send reminders. Enable it in system settings.',
        );
        return;
      }
    } else {
      await cancelDailyReminder();
    }
    await refreshUpcoming();
  }

  async function applyTimeChange(hour: number, minute: number) {
    updateSettings({ reminderHour: hour, reminderMinute: minute });
    if (settings.reminderEnabled) {
      await scheduleDailyReminder(hour, minute, settings.reminderDays, dueCount, streakDays);
      await refreshUpcoming();
    }
  }

  async function toggleDay(d: number) {
    const current = settings.reminderDays;
    const next = current.includes(d) ? current.filter((x) => x !== d) : [...current, d].sort();
    updateSettings({ reminderDays: next });
    if (settings.reminderEnabled) {
      await scheduleDailyReminder(
        settings.reminderHour,
        settings.reminderMinute,
        next,
        dueCount,
        streakDays,
      );
      await refreshUpcoming();
    }
  }

  async function addOneOff() {
    const id = await scheduleOneOff(oneOffDate.getTime(), oneOffMessage.trim() || 'PrepVerse reminder');
    if (id) {
      await refreshUpcoming();
    } else {
      Alert.alert(
        'Permission needed',
        'Allow notifications in system settings to schedule reminders.',
      );
    }
  }

  async function deleteOneOff(id: string) {
    await cancelOneOff(id);
    await refreshUpcoming();
  }

  async function handleTestNow() {
    await sendTestNow(dueCount, streakDays);
  }

  async function handleTestIn1Minute() {
    await sendTestIn1Minute(dueCount, streakDays);
  }

  // ─── time picker handler ───────────────────────────────────────────────────

  function onTimeChange(_event: DateTimePickerEvent, date?: Date) {
    setShowTimePicker(false);
    if (date) {
      void applyTimeChange(date.getHours(), date.getMinutes());
    }
  }

  function onDateChange(_event: DateTimePickerEvent, date?: Date) {
    setShowDatePicker(false);
    if (date) {
      const updated = new Date(oneOffDate);
      updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      setOneOffDate(updated);
      setShowOneOffTimePicker(true);
    }
  }

  function onOneOffTimeChange(_event: DateTimePickerEvent, date?: Date) {
    setShowOneOffTimePicker(false);
    if (date) {
      const updated = new Date(oneOffDate);
      updated.setHours(date.getHours(), date.getMinutes(), 0, 0);
      setOneOffDate(updated);
    }
  }

  // ─── Derived display values ────────────────────────────────────────────────

  const reminderTimeStr = `${String(settings.reminderHour).padStart(2, '0')}:${String(settings.reminderMinute).padStart(2, '0')}`;
  const activeDays = settings.reminderDays;
  const daysLabel = activeDays.length === 0 || activeDays.length === 7
    ? 'Every day'
    : activeDays.map((d) => DAY_FULL[d]).join(', ');

  const dailyReminderTime = (() => {
    const d = new Date();
    d.setHours(settings.reminderHour, settings.reminderMinute, 0, 0);
    return d;
  })();

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <ScreenHeader title="Notifications" onBack={() => router.back()} />
      <ScrollView
        style={{ backgroundColor: roles.bg }}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space[6] }]}
      >
        {/* ── Daily reminder ────────────────────────── */}
        <GroupLabel label="Daily reminder" />
        <GroupCard roles={roles}>
          <Row>
            <AppText style={styles.rowLabel}>Enabled</AppText>
            <Switch
              value={settings.reminderEnabled}
              onValueChange={(v) => { void toggleReminder(v); }}
              trackColor={{ true: roles.accent, false: roles.border }}
              thumbColor={roles.surfaceRaised}
            />
          </Row>

          {settings.reminderEnabled && (
            <>
              <Divider roles={roles} />
              <Row>
                <AppText style={styles.rowLabel}>Time</AppText>
                <Button
                  label={reminderTimeStr}
                  variant="ghost"
                  onPress={() => setShowTimePicker(true)}
                />
              </Row>

              <Divider roles={roles} />
              <View style={styles.daysRow}>
                {DAY_LABELS.map((lbl, i) => {
                  const active = activeDays.length === 0 || activeDays.includes(i);
                  return (
                    <Button
                      key={i}
                      label={lbl}
                      variant={active ? 'primary' : 'ghost'}
                      onPress={() => { void toggleDay(i); }}
                      style={styles.dayChip}
                    />
                  );
                })}
              </View>

              <Divider roles={roles} />
              <AppText variant="sm" tone="muted" style={styles.preview}>
                {daysLabel} at {reminderTimeStr} IST
              </AppText>
            </>
          )}
        </GroupCard>

        {/* ── One-off reminders ────────────────────── */}
        <GroupLabel label="One-off reminder" />
        <GroupCard roles={roles}>
          <Row>
            <AppText style={styles.rowLabel}>Date &amp; time</AppText>
            <Button
              label={formatISTDateTime(oneOffDate.getTime())}
              variant="ghost"
              onPress={() => setShowDatePicker(true)}
            />
          </Row>
          <Divider roles={roles} />
          <Row>
            <AppText style={styles.rowLabel}>Message</AppText>
            <AppText tone="muted">{oneOffMessage}</AppText>
          </Row>
          <Divider roles={roles} />
          <Button
            label="Add reminder"
            variant="primary"
            onPress={() => { void addOneOff(); }}
            style={styles.addBtn}
          />
        </GroupCard>

        {/* ── Scheduled one-offs ────────────────────── */}
        {oneOffs.length > 0 && (
          <>
            <GroupLabel label="Scheduled" />
            <GroupCard roles={roles}>
              {oneOffs.map((o, i) => (
                <View key={o.id}>
                  {i > 0 && <Divider roles={roles} />}
                  <Row>
                    <View style={styles.oneOffInfo}>
                      <AppText variant="sm">{o.message}</AppText>
                      <AppText variant="sm" tone="muted">{formatISTDateTime(o.utcMs)} IST</AppText>
                    </View>
                    <Button
                      label="Delete"
                      variant="ghost"
                      onPress={() => { void deleteOneOff(o.id); }}
                    />
                  </Row>
                </View>
              ))}
            </GroupCard>
          </>
        )}

        {/* ── Test controls ────────────────────────── */}
        <GroupLabel label="Test" />
        <GroupCard roles={roles}>
          <Row>
            <Button
              label="Test now"
              variant="ghost"
              onPress={() => { void handleTestNow(); }}
              style={styles.testBtn}
            />
            <Button
              label="Test in 1 min"
              variant="ghost"
              onPress={() => { void handleTestIn1Minute(); }}
              style={styles.testBtn}
            />
          </Row>
        </GroupCard>

        {/* ── Upcoming ────────────────────────────── */}
        {upcoming.length > 0 && (
          <>
            <GroupLabel label={`Upcoming (${upcoming.length})`} />
            <GroupCard roles={roles}>
              {upcoming.map((n, i) => (
                <View key={n.identifier}>
                  {i > 0 && <Divider roles={roles} />}
                  <View style={styles.upcomingRow}>
                    <AppText variant="sm" numberOfLines={1} style={styles.upcomingTitle}>
                      {(n.content.body as string | null) ?? n.identifier}
                    </AppText>
                  </View>
                </View>
              ))}
            </GroupCard>
          </>
        )}
      </ScrollView>

      {/* ── Native pickers (Android: shown as dialogs) ── */}
      {showTimePicker && (
        <DateTimePicker
          value={dailyReminderTime}
          mode="time"
          is24Hour
          display="clock"
          onChange={onTimeChange}
        />
      )}
      {showDatePicker && (
        <DateTimePicker
          value={oneOffDate}
          mode="date"
          display="calendar"
          minimumDate={new Date()}
          onChange={onDateChange}
        />
      )}
      {showOneOffTimePicker && (
        <DateTimePicker
          value={oneOffDate}
          mode="time"
          is24Hour
          display="clock"
          onChange={onOneOffTimeChange}
        />
      )}
    </>
  );
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function GroupLabel({ label }: { label: string }) {
  const { roles } = useTheme();
  return (
    <AppText variant="sm" tone="muted" style={[styles.groupLabel, { color: roles.textSoft }]}>
      {label.toUpperCase()}
    </AppText>
  );
}

interface Roles { surface: string; border: string }
function GroupCard({ roles, children }: { roles: Roles; children: React.ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
      {children}
    </View>
  );
}

function Divider({ roles }: { roles: Roles }) {
  return <View style={[styles.divider, { backgroundColor: roles.border }]} />;
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: space[2], paddingTop: space[4] },
  groupLabel: { marginTop: space[2], marginBottom: space[1] },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[3],
    minHeight: 48,
  },
  rowLabel: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  dayChip: { minWidth: 40 },
  preview: { paddingHorizontal: space[3], paddingBottom: space[2] },
  addBtn: { margin: space[3] },
  testBtn: { flex: 1 },
  oneOffInfo: { flex: 1, gap: 2 },
  upcomingRow: { paddingHorizontal: space[3], paddingVertical: space[2] },
  upcomingTitle: { flex: 1 },
});
