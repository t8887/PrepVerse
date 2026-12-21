import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';

/** Stable identifier used to cancel and replace the daily reminder. */
export const REMINDER_ID = 'prepverse.daily.reminder';

/** Channel ID required by Android ≥ 8. */
const CHANNEL_ID = 'prepverse.reminder';

async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminder',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

/**
 * Schedule (or reschedule) the daily study reminder.
 * Skips scheduling when permissions are not granted.
 */
export async function scheduleReminder(
  hour: number,
  minute: number,
  dueCount: number,
): Promise<void> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;

  await ensureChannel();

  // Cancel any existing reminder first so there is exactly one scheduled.
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);

  const body = dueCount === 1 ? '1 card due' : `${dueCount} cards due`;

  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'PrepVerse',
      body,
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL_ID,
    },
  });
}

/** Cancel the daily reminder if one is scheduled. */
export async function cancelReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}
