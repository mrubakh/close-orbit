#!/usr/bin/env node
// Close Orbit Messages scan (macOS).
// Reads ~/Library/Messages/chat.db with the built-in sqlite3 tool and writes
// close-orbit-scan.json: for each person, only the date you last messaged and
// how many messages in the last 90 days. Never message text.
//
// Run:  node imessage-scan.mjs
// If macOS says "authorization denied", give your Terminal app Full Disk Access
// (System Settings > Privacy & Security > Full Disk Access) and run it again.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const HOME = homedir();
const CHAT = join(HOME, 'Library/Messages/chat.db');
const APPLE_EPOCH = 978307200; // 2001-01-01 in Unix seconds

function sql(db, q) {
  const out = execFileSync('sqlite3', ['-readonly', '-separator', '\t', db, q], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.trim() ? out.trim().split('\n').map((l) => l.split('\t')) : [];
}

const norm = (h) => (h.includes('@') ? h.trim().toLowerCase() : h.replace(/\D/g, '').slice(-10));

if (process.platform !== 'darwin' || !existsSync(CHAT)) {
  console.error('This helper runs on a Mac that has Messages set up.');
  process.exit(1);
}

// Optional: names from the Contacts database, so people show up by name.
const names = new Map();
try {
  const src = join(HOME, 'Library/Application Support/AddressBook/Sources');
  const dbs = existsSync(src) ? readdirSync(src).map((d) => join(src, d, 'AddressBook-v22.abcddb')).filter(existsSync) : [];
  for (const db of dbs) {
    const q = (t, col) =>
      sql(db, `SELECT TRIM(COALESCE(r.ZFIRSTNAME,'') || ' ' || COALESCE(r.ZLASTNAME,'')), x.${col} FROM ${t} x JOIN ZABCDRECORD r ON x.ZOWNER = r.Z_PK;`);
    for (const [n, h] of [...q('ZABCDPHONENUMBER', 'ZFULLNUMBER'), ...q('ZABCDEMAILADDRESS', 'ZADDRESS')]) if (n && h) names.set(norm(h), n);
  }
} catch {
  // Contacts are optional.
}

const since = Math.floor(Date.now() / 1000) - 90 * 86400 - APPLE_EPOCH;
let rows;
try {
  rows = sql(
    CHAT,
    `SELECT h.id,
            MAX(CASE WHEN m.date > 100000000000 THEN m.date / 1000000000 ELSE m.date END) AS last,
            SUM(CASE WHEN (CASE WHEN m.date > 100000000000 THEN m.date / 1000000000 ELSE m.date END) > ${since} THEN 1 ELSE 0 END) AS c90
     FROM message m JOIN handle h ON m.handle_id = h.ROWID
     GROUP BY h.id;`,
  );
} catch (e) {
  console.error('Could not read Messages. Give your Terminal app Full Disk Access, then run this again.');
  process.exit(1);
}

const byPerson = new Map();
for (const [handle, last, c90] of rows) {
  const key = norm(handle);
  if (!key) continue;
  const prev = byPerson.get(key);
  const lastSec = Number(last) + APPLE_EPOCH;
  const count90 = Number(c90) || 0;
  if (!prev) byPerson.set(key, { handle, lastSec, count90 });
  else byPerson.set(key, { handle: prev.handle, lastSec: Math.max(prev.lastSec, lastSec), count90: prev.count90 + count90 });
}

const contacts = [...byPerson.entries()]
  .map(([key, r]) => ({
    handle: r.handle,
    name: names.get(key),
    last: new Date(r.lastSec * 1000).toISOString(),
    count90: r.count90,
    ring: r.count90 >= 60 ? 0 : r.count90 >= 10 ? 1 : r.count90 > 0 ? 2 : undefined,
  }))
  .filter((c) => c.name || c.count90 > 0) // skip unknown, inactive numbers (often businesses)
  .sort((a, b) => b.count90 - a.count90);

const file = join(process.cwd(), 'close-orbit-scan.json');
writeFileSync(file, JSON.stringify({ app: 'close-orbit-scan', createdAt: new Date().toISOString(), contacts }, null, 2));
console.log(`Saved ${contacts.length} people to ${file}`);
console.log('Open Close Orbit > Settings > Import a file, and pick it. Only dates and counts are in the file.');
