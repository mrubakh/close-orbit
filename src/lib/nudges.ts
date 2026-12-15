import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { dueList, nextBirthday } from './cadence';
import { daysUntil, eventEmoji, firstName, giftIdeas, HOLIDAYS, holidaysFor } from './moments';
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
    for (const n of momentNotes(hour)) {
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at },
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function cancelNudges() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

type Note = { at: Date; title: string; body: string };

/** One-off reminders for the next 60 days: birthdays (and a gift heads-up two weeks before),
 * holidays people celebrate, and life events (good luck the day before, how did it go after).
 * iPhone keeps at most 64 scheduled, so this keeps the soonest 50. */
export function momentNotes(hour: number, now = new Date()): Note[] {
  const at = (inDays: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + inDays, hour, 0, 0);
  const notes: Note[] = [];
  const holidays = new Map<string, { inDays: number; id: string; names: string[] }>();
  for (const p of getState().people) {
    const n = firstName(p.name);
    const b = nextBirthday(p, now);
    if (b) {
      notes.push({ at: at(b.inDays), title: `🎂 ${n}'s birthday is today`, body: 'A message is ready. Tap to wish them well.' });
      const gift = p.gifts[0] ?? giftIdeas(p)[0];
      if (b.inDays >= 14) notes.push({ at: at(b.inDays - 14), title: `🎁 ${n}'s birthday is in 2 weeks`, body: gift ? `Gift idea: ${gift}` : 'Time to think about a gift.' });
    }
    for (const e of p.events ?? []) {
      const d = daysUntil(e.date, now);
      if (d >= 1) notes.push({ at: at(d - 1), title: `${eventEmoji(e.kind)} ${n}: ${e.title} is tomorrow`, body: 'Wish them luck. A message is ready.' });
      if (d >= -1) notes.push({ at: at(d + 1), title: `${eventEmoji(e.kind)} How did ${e.title.toLowerCase()} go?`, body: `Check in with ${n}.` });
    }
    for (const h of holidaysFor(p, now, 60)) {
      const day = HOLIDAYS[h.id].eve ? h.inDays - 1 : h.inDays;
      const k = `${h.id}-${h.date}`;
      const g = holidays.get(k) ?? { inDays: day, id: h.id, names: [] };
      g.names.push(n);
      holidays.set(k, g);
    }
  }
  for (const g of holidays.values()) {
    const meta = HOLIDAYS[g.id];
    const who = g.names.length <= 3 ? g.names.join(g.names.length === 2 ? ' and ' : ', ') : `${g.names.slice(0, 2).join(', ')} and ${g.names.length - 2} more`;
    notes.push({ at: at(g.inDays), title: `${meta.emoji} ${meta.name}${meta.eve ? ' starts tonight' : ' is today'}`, body: `Wish ${who}. Messages are ready.` });
  }
  return notes.filter((x) => x.at.getTime() > now.getTime() && x.at.getTime() < now.getTime() + 60 * 86400000).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 50);
}
