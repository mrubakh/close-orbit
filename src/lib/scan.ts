import { addPerson, getState, updatePerson } from './store';
import type { Channel, EventKind, LifeEvent, LogEntry, Person, Ring } from './types';
import { RINGS } from './types';

/** One row from the Mac scan (public/orbit-scan.sh). Dates, counts and learned topic words; never message text. */
export type ScanRow = {
  handle: string;
  name?: string | null;
  last: string;
  count90: number;
  calls90?: number;
  /** Catch-ups 3 to 12 months ago. */
  before?: number;
  ring?: Ring | null;
  lastText?: string | null;
  lastCall?: string | null;
  lastWhatsApp?: string | null;
  birthday?: string | null;
  /** Days you were in touch over the past year, newest first: [YYYY-MM-DD, text | call | whatsapp]. */
  days?: [string, string][];
  /** Learned on the Mac from recent messages (scan v4): what they talk about, and dates they mentioned. */
  learned?: { topics?: string[]; events?: { kind: EventKind; title: string; date: string }[] } | null;
};

export const TALKS_ABOUT = 'Talks about: ';

/** Notes and life events to add from what the scan learned. Re-imports replace the topics note
 * and add only events you don't already have (or removed by hand: those stay gone). */
function learnedPatch(r: ScanRow, p?: Person): Partial<Person> {
  const out: Partial<Person> = {};
  const topics = r.learned?.topics?.filter(Boolean) ?? [];
  const notes = p?.notes ?? [];
  if (topics.length) {
    const line = TALKS_ABOUT + topics.join(', ');
    if (!notes.includes(line)) out.notes = [...notes.filter((n) => !n.startsWith(TALKS_ABOUT)), line];
  }
  const have = new Set([...(p?.events ?? []).map((e) => `${e.kind}|${e.date}`), ...(p?.dismissed ?? [])]);
  const fresh: LifeEvent[] = (r.learned?.events ?? [])
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && !have.has(`${e.kind}|${e.date}`))
    .map((e, i) => ({ id: `s-${e.kind}-${e.date}-${i}`, kind: e.kind, title: e.title || 'Something big', date: e.date }));
  if (fresh.length) out.events = [...(p?.events ?? []), ...fresh];
  return out;
}

const CADENCES = [7, 14, 30, 60, 90, 180];
/** How many new people one import adds: the ones you talk to most, and the ones you've drifted from. */
const MAX_ACTIVE = 30;
const MAX_DRIFTING = 10;

export const norm = (h: string) => (h.includes('@') ? h.trim().toLowerCase() : h.replace(/\D/g, '').slice(-10));

/** Local calendar day of a timestamp, YYYY-MM-DD. */
export function dayOf(at: string) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Typical number of days between catch-ups, or undefined when there's too little to tell. */
export function rhythm(days: string[]): number | undefined {
  const uniq = [...new Set(days)].sort();
  if (uniq.length < 4) return;
  const gaps: number[] = [];
  for (let i = 1; i < uniq.length; i++) gaps.push((Date.parse(uniq[i]) - Date.parse(uniq[i - 1])) / 86400000);
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/** Shortest reminder per ring, so a daily texter in an outer ring doesn't nag every week. */
const MIN_EVERY = [7, 14, 30];
/** Remind once a gap runs clearly longer than usual. */
const cadenceFor = (gap: number, ring: Ring) => CADENCES.find((c) => c >= Math.max(MIN_EVERY[ring], gap * 1.5)) ?? 180;
/** Rank among the people you talk to most: top 5 inner circle, next 10 close, the rest keep in touch. */
const ringForRank = (i: number): Ring => (i < 5 ? 0 : i < 15 ? 1 : 2);

function entriesFor(r: ScanRow): LogEntry[] {
  const email = r.handle.includes('@');
  const chan = (k: string): Channel => (k === 'call' ? 'call' : k === 'whatsapp' ? 'whatsapp' : email ? 'email' : 'text');
  const out: LogEntry[] = [];
  if (r.lastText) out.push({ at: r.lastText, channel: chan('text') });
  if (r.lastCall) out.push({ at: r.lastCall, channel: 'call' });
  if (r.lastWhatsApp) out.push({ at: r.lastWhatsApp, channel: 'whatsapp' });
  const seen = new Set(out.map((e) => `${dayOf(e.at)}|${e.channel}`));
  for (const [d, k] of r.days ?? []) {
    const e = { at: new Date(`${d}T12:00:00`).toISOString(), channel: chan(k) };
    const key = `${d}|${e.channel}`;
    if (!seen.has(key)) out.push(e), seen.add(key);
  }
  if (!out.length) out.push({ at: r.last, channel: 'imported' });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

function settingsFrom(r: ScanRow, ring: Ring): { ring: Ring; everyDays?: number; fromScan: true } {
  const gap = rhythm((r.days ?? []).map(([d]) => d));
  const every = gap === undefined ? undefined : cadenceFor(gap, ring);
  return { ring, everyDays: every === RINGS[ring].days ? undefined : every, fromScan: true };
}

// A call counts like 10 texts: calls with family are rare but close.
const score = (r: ScanRow) => r.count90 - (r.calls90 ?? 0) + 10 * (r.calls90 ?? 0);
/** Talked a lot 3 to 12 months ago, much less in the last 3. */
const driftedFrom = (r: ScanRow) => (r.before ?? 0) >= 8 && r.count90 / 90 < (r.before ?? 0) / 275 / 3;

/** Merges a Mac scan into the orbit and returns a one-line summary. Safe to run again with a newer scan. */
export function importScan(rows: ScanRow[]): string {
  const people = getState().people.filter((p) => !p.sample);
  const byKey = new Map<string, Person>();
  for (const p of people) {
    if (p.phone) byKey.set(norm(p.phone), p);
    if (p.email) byKey.set(norm(p.email), p);
  }
  // Unnamed numbers are mostly businesses and codes; people you removed stay removed.
  const hidden = new Set(getState().settings.hiddenKeys ?? []);
  const named = rows.filter((r) => r.handle && r.last && r.name && !hidden.has(norm(r.handle)));
  // Your orbit's core is the people you talk to most right now, whether or not they're already in it.
  const core = named.filter((r) => r.count90 > 0).sort((a, b) => score(b) - score(a)).slice(0, MAX_ACTIVE);
  const drifting = named
    .filter((r) => !core.includes(r) && driftedFrom(r))
    .sort((a, b) => (b.before ?? 0) - (a.before ?? 0))
    .slice(0, MAX_DRIFTING);
  const ringOf = new Map<ScanRow, Ring>([...core.map((r, i) => [r, ringForRank(i)] as const), ...drifting.map((r) => [r, 2 as Ring] as const)]);

  let added = 0;
  let addedDrifting = 0;
  let updated = 0;
  for (const r of rows) {
    if (!r.handle || !r.last) continue;
    const match = byKey.get(norm(r.handle));
    const ring = ringOf.get(r);
    if (match) {
      const have = new Set(match.log.map((l) => `${dayOf(l.at)}|${l.channel}`));
      const add = entriesFor(r).filter((e) => !have.has(`${dayOf(e.at)}|${e.channel}`));
      const patch: Partial<Person> = {};
      if (add.length) patch.log = [...match.log, ...add].sort((a, b) => b.at.localeCompare(a.at));
      if (!match.birthday && r.birthday) patch.birthday = r.birthday;
      Object.assign(patch, learnedPatch(r, match));
      // Keep rings and reminders you set yourself; refresh the ones a scan picked.
      if (ring !== undefined && (match.fromScan || match.everyDays === undefined)) Object.assign(patch, settingsFrom(r, ring));
      if (Object.keys(patch).length) {
        updatePerson(match.id, patch);
        updated++;
      }
      continue;
    }
    if (ring === undefined) continue;
    const isEmail = r.handle.includes('@');
    const log = entriesFor(r);
    // Their favorite is however you reached them most recently (calls aside).
    const fav = log.find((e) => e.channel !== 'call' && e.channel !== 'imported')?.channel as Channel | undefined;
    addPerson({
      name: r.name || r.handle,
      ...settingsFrom(r, ring),
      phone: isEmail ? undefined : r.handle,
      email: isEmail ? r.handle : undefined,
      birthday: r.birthday ?? undefined,
      preferred: fav ?? (r.lastCall ? 'call' : isEmail ? 'email' : 'text'),
      log,
      ...learnedPatch(r),
    });
    if (drifting.includes(r)) addedDrifting++;
    else added++;
  }

  const parts = [
    added ? `added ${added} of the people you talk to most` : '',
    addedDrifting ? `${addedDrifting} you've drifted from` : '',
    updated ? `updated ${updated} already here` : '',
  ].filter(Boolean);
  if (!parts.length) return 'Everyone in that file is already up to date.';
  const msg = parts.join(', ');
  return `${msg[0].toUpperCase()}${msg.slice(1)}.`;
}
