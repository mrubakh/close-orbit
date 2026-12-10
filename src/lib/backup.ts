import * as DocumentPicker from 'expo-document-picker';
import { Platform, Share } from 'react-native';

import { importScan, type ScanRow } from './scan';
import { addPerson, getState } from './store';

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
  return importScan(rows);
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
