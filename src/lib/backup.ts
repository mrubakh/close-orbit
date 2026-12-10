import * as DocumentPicker from 'expo-document-picker';
import { Platform, Share } from 'react-native';

import { addPerson, getState, logContact, updatePerson } from './store';
import type { Channel, Ring } from './types';

/** One row from the Mac scan (public/orbit-scan.sh). Only dates and counts, never message text. */
export type ScanRow = { handle: string; name?: string | null; last: string; count90: number; ring?: Ring | null; lastText?: string | null; lastCall?: string | null; lastWhatsApp?: string | null; calls90?: number };

/** Cumulative cut-offs for new people: inner circle, close, keep in touch. */
const MAX_NEW = [5, 15, 30] as const;

/** The catch-ups a scan row knows about, newest first, each tagged with how it happened. */
function scanEntries(r: ScanRow): { at: string; channel: Channel | 'imported' }[] {
  const out: { at: string; channel: Channel | 'imported' }[] = [];
  if (r.lastText) out.push({ at: r.lastText, channel: r.handle.includes('@') ? 'email' : 'text' });
  if (r.lastCall) out.push({ at: r.lastCall, channel: 'call' });
  if (r.lastWhatsApp) out.push({ at: r.lastWhatsApp, channel: 'whatsapp' });
  if (!out.length) out.push({ at: r.last, channel: 'imported' });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const norm = (h: string) => (h.includes('@') ? h.trim().toLowerCase() : h.replace(/\D/g, '').slice(-10));

async function pickText(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  if (Platform.OS === 'web' && a.file) return await a.file.text();
  return await (await fetch(a.uri)).text();
}

/** Imports either a Close Orbit backup or a Mac Messages scan. Returns a short summary. */
export async function importFile(): Promise<string | null> {
  const raw = await pickText();
  if (raw == null) return null;
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return "That file isn't something Close Orbit can read.";
  }
  if (data && Array.isArray(data.people)) {
    const have = new Set(getState().people.map((p) => p.id));
    let n = 0;
    for (const p of data.people) {
      if (!p?.name || have.has(p.id)) continue;
      addPerson(p);
      n++;
    }
    return `Restored ${n} ${n === 1 ? 'person' : 'people'} from your backup.`;
  }
  const rows: ScanRow[] = Array.isArray(data) ? data : Array.isArray(data?.contacts) ? data.contacts : [];
  if (!rows.length) return 'No contacts found in that file.';
  let updated = 0;
  const fresh: { r: ScanRow; entries: ReturnType<typeof scanEntries>; score: number }[] = [];
  for (const r of rows) {
    if (!r.handle || !r.last) continue;
    const key = norm(r.handle);
    const entries = scanEntries(r);
    const match = getState().people.find((p) => (p.phone && norm(p.phone) === key) || (p.email && norm(p.email) === key));
    if (match) {
      for (const e of entries) if (!match.log.some((l) => l.at === e.at)) logContact(match.id, e.channel, undefined, e.at);
      updated++;
    } else if (r.name && r.count90 > 0) {
      // Only people saved in Contacts: unnamed numbers are mostly businesses and codes.
      const calls = r.calls90 ?? 0;
      fresh.push({ r, entries, score: r.count90 - calls + 5 * calls });
    }
  }
  // Add only the people you talk to most, so the orbit starts focused instead of flooded:
  // top 5 inner circle, next 10 close, next 15 keep in touch. The rest can be added by hand.
  fresh.sort((a, b) => b.score - a.score);
  const picked = fresh.slice(0, MAX_NEW[2]);
  picked.forEach(({ r, entries }, i) => {
    const ring: Ring = i < MAX_NEW[0] ? 0 : i < MAX_NEW[1] ? 1 : 2;
    const isEmail = r.handle.includes('@');
    // Their favorite is however you reached them most recently (calls aside).
    const fav = entries.find((e) => e.channel !== 'call' && e.channel !== 'imported')?.channel as Channel | undefined;
    const p = addPerson({ name: r.name || r.handle, ring, phone: isEmail ? undefined : r.handle, email: isEmail ? r.handle : undefined, preferred: fav ?? (r.lastCall ? 'call' : isEmail ? 'email' : 'text') });
    updatePerson(p.id, { log: entries.map((e) => ({ at: e.at, channel: e.channel })) });
  });
  const added = picked.length;
  const parts = [added ? `Added your ${added} most-talked-to people` : '', updated ? `updated ${updated} already here` : ''].filter(Boolean);
  const msg = parts.join(' and ');
  return msg ? `${msg[0].toUpperCase()}${msg.slice(1)}. Move anyone between rings on their page.` : 'Nobody new to add from that file.';
}

export async function exportBackup(): Promise<void> {
  const json = JSON.stringify({ app: 'close-orbit', version: 1, exportedAt: new Date().toISOString(), people: getState().people.filter((p) => !p.sample) }, null, 2);
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `close-orbit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ message: json, title: 'Close Orbit backup' });
}
