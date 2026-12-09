import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { dueList } from './cadence';
import { getState } from './store';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Schedules one calm daily nudge. Returns false if notifications are unavailable or refused. */
export async function scheduleDailyNudge(hour: number): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;
    await Notifications.cancelAllScheduledNotificationsAsync();
    const due = dueList(getState().people);
    const names = due.slice(0, 2).map((p) => p.name.split(' ')[0]);
    const body = due.length
      ? `${names.join(' and ')}${due.length > 2 ? ` and ${due.length - 2} more` : ''} would love to hear from you. A message is ready.`
      : 'Who would you like to surprise today? Your orbit is waiting.';
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Close Orbit', body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelNudges() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}
