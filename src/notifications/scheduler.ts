import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';

// ─── Channel identifiers ───────────────────────────────────────────────────────

/** Android notification channel for the repeating daily reminder. */
export const DAILY_CHANNEL = 'prepverse.daily';

/** Android notification channel for one-off reminders. */
export const ONEOFF_CHANNEL = 'prepverse.oneoff';

// ─── Notification identifier prefixes ────────────────────────────────────────

/** Prefix for daily reminder notification IDs. */
export const DAILY_ID_PREFIX = 'prepverse.daily.';

/** Prefix for one-off reminder notification IDs. */
export const ONEOFF_ID_PREFIX = 'prepverse.oneoff.';

// ─── Pure helpers (no React Native I/O) ──────────────────────────────────────

/**
 * Builds the notification body from live metrics.
 * Never includes note text or private folder identifiers.
 */
export function notificationBody(dueCount: number, streakDays: number): string {
  const cards = dueCount === 1 ? '1 card due' : `${dueCount} cards due`;
  return `${cards} · ${streakDays}-day streak`;
}

/** IST offset in milliseconds (+5:30). */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Formats a UTC timestamp as a human-readable IST date and time string.
 * Example: "22 Dec, 20:30"
 */
export function formatISTDateTime(utcMs: number): string {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const day = ist.getUTCDate();
  const month = ist.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hh}:${mm}`;
}

/**
 * Maps a 0-based day index (0=Sun..6=Sat) to expo-notifications weekday (1=Sun..7=Sat).
 * Per the Java Calendar convention used by expo-notifications on Android.
 */
export function weekdayToExpo(day: number): number {
  return day + 1;
}

/**
 * Returns the notification identifier(s) to use for a daily reminder schedule.
 * When all 7 days are selected (or none specified), returns a single DAILY id.
 * For specific days, returns one WEEKLY id per day.
 */
export function buildDailyIds(days: number[]): string[] {
  const isAllDays = days.length === 0 || days.length === 7;
  if (isAllDays) return [`${DAILY_ID_PREFIX}all`];
  return days.map((d) => `${DAILY_ID_PREFIX}${weekdayToExpo(d)}`);
}

// ─── Channel setup ────────────────────────────────────────────────────────────

async function ensureDailyChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(DAILY_CHANNEL, {
    name: 'Daily reminder',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

async function ensureOneOffChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(ONEOFF_CHANNEL, {
    name: 'Reminders',
    importance: AndroidImportance.HIGH,
    sound: 'default',
  });
}

// ─── Daily reminder ───────────────────────────────────────────────────────────

/**
 * Schedule (or reschedule) the daily study reminder.
 * - days=[] or days with all 7 → single DAILY trigger.
 * - Specific days → one WEEKLY trigger per day.
 * Returns false when permissions are not granted.
 */
export async function scheduleDailyReminder(
  hour: number,
  minute: number,
  days: number[],
  dueCount: number,
  streakDays: number,
): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;

  await ensureDailyChannel();
  await cancelDailyReminder();

  const isAllDays = days.length === 0 || days.length === 7;
  const body = notificationBody(dueCount, streakDays);
  const content = {
    title: 'PrepVerse',
    body,
    sound: 'default',
    data: { action: 'review' },
  };

  if (isAllDays) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${DAILY_ID_PREFIX}all`,
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: DAILY_CHANNEL,
      },
    });
  } else {
    await Promise.all(
      days.map((d) =>
        Notifications.scheduleNotificationAsync({
          identifier: `${DAILY_ID_PREFIX}${weekdayToExpo(d)}`,
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: weekdayToExpo(d),
            hour,
            minute,
            channelId: DAILY_CHANNEL,
          },
        }),
      ),
    );
  }

  return true;
}

/** Cancel all daily reminder notifications. */
export async function cancelDailyReminder(): Promise<void> {
  // Cancel all 8 possible ids (one 'all' + 7 weekday variants)
  const ids = [
    `${DAILY_ID_PREFIX}all`,
    ...([1, 2, 3, 4, 5, 6, 7].map((w) => `${DAILY_ID_PREFIX}${w}`)),
  ];
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

// ─── One-off reminders ────────────────────────────────────────────────────────

/**
 * Schedule a one-off reminder at the given UTC timestamp.
 * Returns the notification identifier.
 */
export async function scheduleOneOff(
  utcMs: number,
  message: string,
): Promise<string | null> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return null;

  await ensureOneOffChannel();

  const id = `${ONEOFF_ID_PREFIX}${utcMs}`;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: 'PrepVerse',
      body: message,
      sound: 'default',
      data: { action: 'today' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(utcMs),
      channelId: ONEOFF_CHANNEL,
    },
  });

  return id;
}

/** Cancel a one-off reminder by its identifier. */
export async function cancelOneOff(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

// ─── Test notifications ───────────────────────────────────────────────────────

/** Send a test notification immediately. */
export async function sendTestNow(dueCount: number, streakDays: number): Promise<void> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;

  await ensureOneOffChannel();
  const body = notificationBody(dueCount, streakDays);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'PrepVerse · Test',
      body,
      sound: 'default',
      data: { action: 'today' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(),
      channelId: ONEOFF_CHANNEL,
    },
  });
}

/** Schedule a test notification 60 seconds from now. */
export async function sendTestIn1Minute(dueCount: number, streakDays: number): Promise<void> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;

  await ensureOneOffChannel();
  const body = notificationBody(dueCount, streakDays);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'PrepVerse · Test (1 min)',
      body,
      sound: 'default',
      data: { action: 'today' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + 60_000),
      channelId: ONEOFF_CHANNEL,
    },
  });
}

// ─── Upcoming list ────────────────────────────────────────────────────────────

/** Returns all currently scheduled notifications. */
export async function getAllUpcoming(): Promise<Notifications.NotificationRequest[]> {
  return Notifications.getAllScheduledNotificationsAsync();
}
