import { Person, RINGS } from './types';

const DAY = 86400000;

export function cadenceDays(p: Person): number {
  return p.everyDays ?? RINGS[p.ring].days;
}

export function lastContact(p: Person): string | undefined {
  return p.log.length ? p.log.map((l) => l.at).sort().reverse()[0] : undefined;
}

export function daysSince(p: Person, now = Date.now()): number {
  const last = lastContact(p) ?? p.createdAt;
  return Math.max(0, (now - new Date(last).getTime()) / DAY);
}

/** 0 = just talked, 1 = due today, above 1 = overdue. */
export function drift(p: Person, now = Date.now()): number {
  if (p.snoozedUntil && new Date(p.snoozedUntil).getTime() > now) return 0;
  return daysSince(p, now) / cadenceDays(p);
}

export function health(p: Person): 'good' | 'due' | 'drifting' {
  const d = drift(p);
  if (d < 0.75) return 'good';
  if (d < 1.25) return 'due';
  return 'drifting';
}

export function dueList(people: Person[]): Person[] {
  return people.filter((p) => drift(p) >= 0.9).sort((a, b) => drift(b) - drift(a));
}

export function nextBirthday(p: Person, now = new Date()): { date: Date; inDays: number; turning?: number } | undefined {
  if (!p.birthday) return;
  const parts = p.birthday.split('-').map(Number);
  const [y, m, d] = parts.length === 3 ? parts : [undefined, parts[0], parts[1]];
  if (!m || !d) return;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  const inDays = Math.round((next.getTime() - today.getTime()) / DAY);
  return { date: next, inDays, turning: y ? next.getFullYear() - y : undefined };
}

export function humanDays(days: number): string {
  const d = Math.floor(days);
  if (d < 1) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  if (d < 365) return `${Math.round(d / 30)} months ago`;
  return 'over a year ago';
}
