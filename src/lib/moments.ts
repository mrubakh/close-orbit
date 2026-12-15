import HOLIDAY_DATES from '../data/holidays.json';
import { nextBirthday } from './cadence';
import type { EventKind, LifeEvent, Person, Tradition } from './types';

const DAY = 86400000;

export const TRADITIONS: { id: Tradition; label: string; emoji: string }[] = [
  { id: 'jewish', label: 'Jewish holidays', emoji: '🕎' },
  { id: 'christian', label: 'Christmas & Easter', emoji: '🎄' },
  { id: 'orthodox', label: 'Orthodox Christmas & Easter', emoji: '☦️' },
  { id: 'muslim', label: 'Ramadan & Eid', emoji: '🌙' },
  { id: 'hindu', label: 'Diwali & Holi', emoji: '🪔' },
  { id: 'lunar', label: 'Lunar New Year', emoji: '🧧' },
];

type HolidayMeta = { name: string; emoji: string; tradition: Tradition; eve?: boolean; wish: (n: string) => string };

/** eve: starts at sundown the evening before, so the reminder comes that day. */
export const HOLIDAYS: Record<string, HolidayMeta> = {
  'rosh-hashanah': { name: 'Rosh Hashanah', emoji: '🍎', tradition: 'jewish', eve: true, wish: (n) => `Shana tova, ${n}! Wishing you a sweet new year 🍎🍯` },
  'yom-kippur': { name: 'Yom Kippur', emoji: '🙏', tradition: 'jewish', eve: true, wish: (n) => `Have an easy fast, ${n} 🙏` },
  sukkot: { name: 'Sukkot', emoji: '🌿', tradition: 'jewish', eve: true, wish: (n) => `Chag sameach, ${n}! Happy Sukkot 🌿` },
  hanukkah: { name: 'Hanukkah', emoji: '🕎', tradition: 'jewish', eve: true, wish: (n) => `Happy Hanukkah, ${n}! 🕎 Hope the latkes are crispy.` },
  purim: { name: 'Purim', emoji: '🎭', tradition: 'jewish', eve: true, wish: (n) => `Happy Purim, ${n}! 🎭` },
  passover: { name: 'Passover', emoji: '🍷', tradition: 'jewish', eve: true, wish: (n) => `Chag Pesach sameach, ${n}! Happy Passover 🍷` },
  christmas: { name: 'Christmas', emoji: '🎄', tradition: 'christian', wish: (n) => `Merry Christmas, ${n}! 🎄 Hope it's a cozy one.` },
  easter: { name: 'Easter', emoji: '🐣', tradition: 'christian', wish: (n) => `Happy Easter, ${n}! 🐣` },
  'orthodox-christmas': { name: 'Orthodox Christmas', emoji: '🎄', tradition: 'orthodox', wish: (n) => `Merry Christmas, ${n}! 🎄 Hope it's a warm one with family.` },
  'orthodox-easter': { name: 'Orthodox Easter', emoji: '🥚', tradition: 'orthodox', wish: (n) => `Happy Easter, ${n}! Christ is risen 🥚` },
  ramadan: { name: 'Ramadan', emoji: '🌙', tradition: 'muslim', eve: true, wish: (n) => `Ramadan Mubarak, ${n}! 🌙 Wishing you a peaceful month.` },
  'eid-al-fitr': { name: 'Eid al-Fitr', emoji: '🌙', tradition: 'muslim', wish: (n) => `Eid Mubarak, ${n}! 🌙 Hope it's a beautiful day.` },
  'eid-al-adha': { name: 'Eid al-Adha', emoji: '🌙', tradition: 'muslim', wish: (n) => `Eid Mubarak, ${n}! Hope it's a wonderful day with family.` },
  diwali: { name: 'Diwali', emoji: '🪔', tradition: 'hindu', wish: (n) => `Happy Diwali, ${n}! 🪔 Wishing you light and joy.` },
  holi: { name: 'Holi', emoji: '🎨', tradition: 'hindu', wish: (n) => `Happy Holi, ${n}! 🎨` },
  'lunar-new-year': { name: 'Lunar New Year', emoji: '🧧', tradition: 'lunar', wish: (n) => `Happy Lunar New Year, ${n}! 🧧 Wishing you a great year.` },
};

export const EVENT_KINDS: { id: EventKind; label: string; emoji: string }[] = [
  { id: 'wedding', label: 'Wedding', emoji: '💍' },
  { id: 'exam', label: 'Exam or interview', emoji: '📝' },
  { id: 'job', label: 'New job', emoji: '💼' },
  { id: 'trip', label: 'Trip', emoji: '✈️' },
  { id: 'baby', label: 'Baby', emoji: '👶' },
  { id: 'move', label: 'Moving', emoji: '🏠' },
  { id: 'grad', label: 'Graduation', emoji: '🎓' },
  { id: 'other', label: 'Something big', emoji: '⭐' },
];
export const eventEmoji = (k: EventKind) => EVENT_KINDS.find((e) => e.id === k)?.emoji ?? '⭐';

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const daysUntil = (s: string, now = new Date()) => Math.round((parseDay(s).getTime() - midnight(now).getTime()) / DAY);

export function firstName(name: string) {
  return name.replace(/\(.*\)/, '').trim().split(/\s+/)[0];
}

/** "MM/DD", "MM-DD", "MM/DD/YYYY" or "YYYY-MM-DD" to YYYY-MM-DD; a date without a year means the next one. */
export function parseEventDate(input: string, now = new Date()): string | undefined {
  const t = input.trim();
  let y: number | undefined, m: number, d: number;
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (r) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/))) {
    [m, d] = [+r[1], +r[2]];
    if (r[3]) y = r[3].length === 2 ? 2000 + +r[3] : +r[3];
  } else return;
  if (m < 1 || m > 12 || d < 1 || d > 31) return;
  if (y === undefined) {
    y = now.getFullYear();
    // Allow a recent past date (for "how did it go?"), otherwise roll to next year.
    if (new Date(y, m - 1, d).getTime() < midnight(now).getTime() - 7 * DAY) y += 1;
  }
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** The next dates of each holiday someone celebrates, from today on (the eve counts as today). */
export function holidaysFor(p: Person, now = new Date(), horizon = 30): { id: string; date: string; inDays: number }[] {
  if (!p.celebrates?.length) return [];
  return (HOLIDAY_DATES as { id: string; date: string }[])
    .filter((h) => HOLIDAYS[h.id] && p.celebrates!.includes(HOLIDAYS[h.id].tradition))
    .map((h) => ({ ...h, inDays: daysUntil(h.date, now) }))
    .filter((h) => h.inDays >= (HOLIDAYS[h.id].eve ? -0 : 0) && h.inDays <= horizon);
}

export type Moment = {
  key: string;
  kind: 'birthday' | 'holiday' | 'event' | 'followup';
  /** Days until the day to act on (for an eve holiday, the eve). */
  inDays: number;
  emoji: string;
  title: string;
  when: string;
  people: Person[];
  hint?: string;
};

function whenText(inDays: number, eve?: boolean) {
  if (eve) return inDays === 0 ? 'Starts tonight' : inDays === 1 ? 'Starts tomorrow night' : `Starts in ${inDays} days`;
  return inDays === 0 ? 'Today' : inDays === 1 ? 'Tomorrow' : `In ${inDays} days`;
}

/** Everything worth knowing about in the next few weeks, soonest first. */
export function upcoming(people: Person[], now = new Date(), horizon = 30): Moment[] {
  const out: Moment[] = [];
  for (const p of people) {
    const b = nextBirthday(p, now);
    if (b && b.inDays <= horizon) {
      const gift = p.gifts[0] ?? giftIdeas(p)[0];
      out.push({
        key: `b-${p.id}`,
        kind: 'birthday',
        inDays: b.inDays,
        emoji: '🎂',
        title: `${p.name}${b.turning ? ` turns ${b.turning}` : "'s birthday"}`,
        when: whenText(b.inDays),
        people: [p],
        hint: b.inDays >= 3 && b.inDays <= 21 ? `Time to pick a gift${gift ? `: ${gift}` : ''}` : gift && b.inDays > 0 ? `Gift idea: ${gift}` : undefined,
      });
    }
    for (const e of p.events ?? []) {
      const d = daysUntil(e.date, now);
      if (d >= 0 && d <= horizon)
        out.push({ key: `e-${p.id}-${e.id}`, kind: 'event', inDays: d, emoji: eventEmoji(e.kind), title: `${firstName(p.name)}: ${e.title}`, when: whenText(d), people: [p], hint: d <= 1 ? 'Wish them luck' : undefined });
      else if (d < 0 && d >= -7)
        out.push({ key: `f-${p.id}-${e.id}`, kind: 'followup', inDays: 0, emoji: eventEmoji(e.kind), title: `${firstName(p.name)}: ${e.title}`, when: d === -1 ? 'Was yesterday' : `Was ${-d} days ago`, people: [p], hint: 'Ask how it went' });
    }
  }
  // One row per holiday, with everyone who celebrates it.
  const byHoliday = new Map<string, Moment>();
  for (const p of people)
    for (const h of holidaysFor(p, now, Math.min(horizon, 21))) {
      const meta = HOLIDAYS[h.id];
      const eveDays = meta.eve ? h.inDays - 1 : h.inDays;
      if (eveDays < 0 && !meta.eve) continue;
      const k = `h-${h.id}-${h.date}`;
      const m = byHoliday.get(k) ?? { key: k, kind: 'holiday' as const, inDays: Math.max(0, eveDays), emoji: meta.emoji, title: meta.name, when: whenText(Math.max(0, eveDays), meta.eve), people: [] };
      m.people.push(p);
      byHoliday.set(k, m);
    }
  for (const m of byHoliday.values()) {
    const names = m.people.map((p) => firstName(p.name));
    m.hint = `Wish ${names.length <= 3 ? names.join(names.length === 2 ? ' and ' : ', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`}`;
    out.push(m);
  }
  const rank = { followup: 0, birthday: 1, holiday: 2, event: 3 };
  return out.sort((a, b) => a.inDays - b.inDays || rank[a.kind] - rank[b.kind]);
}

/** A ready message for whatever is happening with this person right now, if anything. */
export function momentDraft(p: Person, now = new Date()): string | undefined {
  const n = firstName(p.name);
  for (const h of holidaysFor(p, now, 2)) {
    const meta = HOLIDAYS[h.id];
    if (h.inDays === 0 || (meta.eve && h.inDays === 1)) return meta.wish(n);
  }
  for (const e of p.events ?? []) {
    const d = daysUntil(e.date, now);
    const t = e.title.charAt(0).toLowerCase() + e.title.slice(1);
    if (d === 0 || d === 1) {
      const when = d === 0 ? 'today' : 'tomorrow';
      if (e.kind === 'wedding') return `${n}! So excited for ${when} 💍 Enjoy every second.`;
      if (e.kind === 'trip') return `Have the best trip, ${n}! ✈️ Send pictures.`;
      if (e.kind === 'exam') return `Good luck ${when}, ${n}! You've got this 💪`;
      if (e.kind === 'move') return `Good luck with the move ${when}, ${n}! Need a hand?`;
      return `Thinking of you ${when}, ${n}! Good luck with ${t} ✨`;
    }
    if (d < 0 && d >= -7) {
      if (e.kind === 'wedding') return `${n}! How was the wedding?? I want to hear everything.`;
      if (e.kind === 'trip') return `Welcome back, ${n}! How was the trip?`;
      if (e.kind === 'exam') return `Hey ${n}, how did it go? Proud of you either way.`;
      if (e.kind === 'baby') return `${n}! Congratulations 🥹 How are you all doing?`;
      if (e.kind === 'job') return `Hey ${n}! How are the first days at the new job?`;
      return `Hey ${n}! How did ${t} go?`;
    }
  }
  return undefined;
}

const GIFT_HINTS: [RegExp, string][] = [
  [/\b(run|runs|running|marathon|race|ultra)\b/i, 'Nice running socks or a race entry'],
  [/\b(cycling|bike|biking|peloton)\b/i, 'Cycling gloves or a bike light'],
  [/\b(hik(e|ing)|trail)\b/i, 'A trail map or a good water bottle'],
  [/\b(ski|skiing|snowboard\w*)\b/i, 'Ski socks or hand warmers'],
  [/\b(tennis|pickleball|padel)\b/i, 'A can of good balls or an overgrip set'],
  [/\bgolf\b/i, 'Personalized golf balls'],
  [/\b(basketball|football|soccer|baseball)\b/i, 'Tickets to a game together'],
  [/\b(cook|cooking|recipe|chef)\b/i, 'A cookbook from a cuisine they love'],
  [/\b(bak(e|ing)|sourdough)\b/i, 'A nice baking set or a sourdough kit'],
  [/\bcoffee\b/i, 'Beans from a great local roaster'],
  [/\b(book|books|reading|novel)\b/i, 'A book you think they would love'],
  [/\b(moved|move|new (place|home|apartment|house))\b/i, 'A plant for the new place'],
  [/\b(baby|pregnan|newborn)\b/i, 'Dinner delivered for the new parents'],
  [/\b(dog|puppy|pup)\b/i, 'A treat or toy for their dog'],
  [/\b(cat|kitten)\b/i, 'A toy or treats for their cat'],
  [/\b(trip|travel|travell?ing)\b/i, 'A travel journal or packing cubes'],
  [/\b(music|concert|guitar|piano|sing|band)\b/i, 'Tickets to a show together'],
  [/\b(movies?|shows|netflix)\b/i, 'A movie night kit: popcorn and a gift card'],
  [/\bgaming\b/i, 'A game gift card'],
  [/\bboard games?\b/i, 'A new board game to play together'],
  [/\b(wine)\b/i, 'A bottle you think they would like'],
  [/\b(cocktails?|whiske?y|bourbon)\b/i, 'A nice cocktail kit'],
  [/\b(yoga|pilates)\b/i, 'A yoga mat strap or a class pass'],
  [/\b(gym|climb|climbing|fitness)\b/i, 'A class pass to try together'],
  [/\b(garden|gardening|plants?)\b/i, 'A plant or nice garden tools'],
  [/\bphotography\b/i, 'A photo book of their best shots'],
  [/\b(art|pottery|ceramics|museum)\b/i, 'Museum tickets or a pottery class together'],
  [/\bfashion\b/i, 'A gift card to their favorite shop'],
  [/\bchess\b/i, 'A travel chess set'],
  [/\btech\b/i, 'A useful gadget, like a nice charger'],
  [/\b(job|promot|work)\b/i, 'Something nice for their new desk'],
];

/** Gift ideas from what you've noted about them. */
export function giftIdeas(p: Person): string[] {
  const text = [...p.notes, ...(p.events ?? []).map((e) => `${e.kind} ${e.title}`)].join(' \n ');
  return [...new Set(GIFT_HINTS.filter(([re]) => re.test(text)).map(([, g]) => g))].slice(0, 4);
}
