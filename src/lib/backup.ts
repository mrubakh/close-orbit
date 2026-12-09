import * as DocumentPicker from 'expo-document-picker';
import { Platform, Share } from 'react-native';

import { addPerson, getState, logContact, updatePerson } from './store';
import type { Ring } from './types';

/** One row from tools/imessage-scan.mjs. Only metadata, never message text. */
export type ScanRow = { handle: string; name?: string; last: string; count90: number; ring?: Ring };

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
  let added = 0;
  for (const r of rows) {
    if (!r.handle || !r.last) continue;
    const key = norm(r.handle);
    const match = getState().people.find((p) => (p.phone && norm(p.phone) === key) || (p.email && norm(p.email) === key));
    if (match) {
      if (!match.log.some((l) => l.at === r.last)) logContact(match.id, 'imported', undefined, r.last);
      updated++;
    } else if (r.ring !== undefined && r.count90 > 0) {
      const isEmail = r.handle.includes('@');
      const p = addPerson({ name: r.name || r.handle, ring: r.ring, phone: isEmail ? undefined : r.handle, email: isEmail ? r.handle : undefined, preferred: isEmail ? 'email' : 'text' });
      updatePerson(p.id, { log: [{ at: r.last, channel: 'imported' }] });
      added++;
    }
  }
  return `Updated ${updated} and added ${added} from your Messages scan.`;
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
