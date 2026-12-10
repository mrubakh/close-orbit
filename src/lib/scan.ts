import { addPerson, getState, updatePerson } from './store';
import type { Channel, LogEntry, Person, Ring } from './types';
import { RINGS } from './types';

/** One row from the Mac scan (public/orbit-scan.sh). Only dates and counts, never message text. */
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
};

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

/** Remind once a gap runs clearly longer than usual. */
const cadenceFor = (gap: number) => CADENCES.find((c) => c >= Math.max(7, gap * 1.5)) ?? 180;
const ringFor = (gap: number): Ring => (gap <= 7 ? 0 : gap <= 30 ? 1 : 2);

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

function settingsFrom(r: ScanRow, fallbackRing: Ring): { ring: Ring; everyDays?: number } {
  const gap = rhythm((r.days ?? []).map(([d]) => d));
  if (gap === undefined) return { ring: fallbackRing };
  const ring = ringFor(gap);
  const every = cadenceFor(gap);
  return { ring, everyDays: every === RINGS[ring].days ? undefined : every };
}

const score = (r: ScanRow) => r.count90 - (r.calls90 ?? 0) + 5 * (r.calls90 ?? 0);
/** Talked a lot 3 to 12 months ago, much less in the last 3. */
const driftedFrom = (r: ScanRow) => (r.before ?? 0) >= 8 && r.count90 / 90 < (r.before ?? 0) / 275 / 3;

/** Merges a Mac scan into the orbit and returns a one-line summary. */
export function importScan(rows: ScanRow[]): string {
  const people = getState().people.filter((p) => !p.sample);
  const byKey = new Map<string, Person>();
  for (const p of people) {
    if (p.phone) byKey.set(norm(p.phone), p);
    if (p.email) byKey.set(norm(p.email), p);
  }

  let updated = 0;
  const fresh: ScanRow[] = [];
  for (const r of rows) {
    if (!r.handle || !r.last) continue;
    const match = byKey.get(norm(r.handle));
    if (!match) {
      if (r.name) fresh.push(r); // Unnamed numbers are mostly businesses and codes.
      continue;
    }
    const have = new Set(match.log.map((l) => `${dayOf(l.at)}|${l.channel}`));
    const add = entriesFor(r).filter((e) => !have.has(`${dayOf(e.at)}|${e.channel}`));
    const patch: Partial<Person> = {};
    if (add.length) patch.log = [...match.log, ...add].sort((a, b) => b.at.localeCompare(a.at));
    if (!match.birthday && r.birthday) patch.birthday = r.birthday;
    if (match.everyDays === undefined) {
      const s = settingsFrom(r, match.ring);
      if (s.everyDays !== undefined || s.ring !== match.ring) Object.assign(patch, s);
    }
    if (Object.keys(patch).length) {
      updatePerson(match.id, patch);
      updated++;
    }
  }

  const active = fresh.filter((r) => r.count90 > 0).sort((a, b) => score(b) - score(a)).slice(0, MAX_ACTIVE);
  const drifting = fresh
    .filter((r) => !active.includes(r) && driftedFrom(r))
    .sort((a, b) => (b.before ?? 0) - (a.before ?? 0))
    .slice(0, MAX_DRIFTING);

  const add = (r: ScanRow, fallbackRing: Ring) => {
    const isEmail = r.handle.includes('@');
    const log = entriesFor(r);
    // Their favorite is however you reached them most recently (calls aside).
    const fav = log.find((e) => e.channel !== 'call' && e.channel !== 'imported')?.channel as Channel | undefined;
    addPerson({
      name: r.name || r.handle,
      ...settingsFrom(r, fallbackRing),
      phone: isEmail ? undefined : r.handle,
      email: isEmail ? r.handle : undefined,
      birthday: r.birthday ?? undefined,
      preferred: fav ?? (r.lastCall ? 'call' : isEmail ? 'email' : 'text'),
      log,
    });
  };
  active.forEach((r, i) => add(r, i < 5 ? 0 : i < 15 ? 1 : 2));
  drifting.forEach((r) => add(r, 2));

  const parts = [
    active.length ? `added the ${active.length} people you talk to most` : '',
    drifting.length ? `${drifting.length} you've drifted from` : '',
    updated ? `updated ${updated} already here` : '',
  ].filter(Boolean);
  if (!parts.length) return 'Everyone in that file is already up to date.';
  const msg = parts.join(', ');
  return `${msg[0].toUpperCase()}${msg.slice(1)}.`;
}
