// Builds src/data/holidays.json: holiday dates people celebrate, 2026-2035.
// Hebrew and Islamic (Umm al-Qura) dates come from the calendars built into Node (ICU);
// Easter is computed. Diwali, Holi and Lunar New Year are listed by hand: ICU has no Hindu
// calendar, and its Chinese calendar is off by a day in some years (2027, 2030).
// Islamic dates depend on the moon sighting, so they can be a day off locally.
// Run: node scripts/holidays.mjs
import { writeFileSync } from 'node:fs';

const FROM = 2026, TO = 2035;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parts = (cal, d) => Object.fromEntries(new Intl.DateTimeFormat(`en-u-ca-${cal}`, { month: 'long', day: 'numeric', year: 'numeric' }).formatToParts(d).map((p) => [p.type, p.value]));

const out = [];
const add = (id, date) => out.push({ id, date });

// Walk every day once and match calendar dates.
const hebrew = { 'Tishri 1': 'rosh-hashanah', 'Tishri 10': 'yom-kippur', 'Tishri 15': 'sukkot', 'Kislev 25': 'hanukkah', 'Nisan 15': 'passover', 'Adar 14': 'purim', 'Adar II 14': 'purim' };
const islamic = { 'Ramadan 1': 'ramadan', 'Shawwal 1': 'eid-al-fitr', 'Dhuʻl-Hijjah 10': 'eid-al-adha' };
for (let d = new Date(FROM, 0, 1); d.getFullYear() <= TO; d.setDate(d.getDate() + 1)) {
  const h = parts('hebrew', d), i = parts('islamic-umalqura', d);
  if (hebrew[`${h.month} ${h.day}`]) add(hebrew[`${h.month} ${h.day}`], iso(d));
  if (islamic[`${i.month} ${i.day}`]) add(islamic[`${i.month} ${i.day}`], iso(d));
}

// Easter: Western (Gregorian) and Orthodox (Julian, shown as a Gregorian date).
function westernEaster(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function orthodoxEaster(y) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
  return new Date(y, month - 1, day + 13); // Julian to Gregorian (1900-2099)
}
for (let y = FROM; y <= TO; y++) {
  add('easter', iso(westernEaster(y)));
  add('christmas', `${y}-12-25`);
  add('orthodox-easter', iso(orthodoxEaster(y)));
  add('orthodox-christmas', `${y}-01-07`);
}

const DIWALI = ['2026-11-08', '2027-10-29', '2028-10-17', '2029-11-05', '2030-10-26', '2031-11-14', '2032-11-02', '2033-10-22', '2034-11-10', '2035-10-30'];
const HOLI = ['2026-03-04', '2027-03-22', '2028-03-11', '2029-03-01'];
const LUNAR_NEW_YEAR = ['2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11', '2033-01-31', '2034-02-19', '2035-02-08'];
LUNAR_NEW_YEAR.forEach((d) => add('lunar-new-year', d));
DIWALI.forEach((d) => add('diwali', d));
HOLI.forEach((d) => add('holi', d));

out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
writeFileSync(new URL('../src/data/holidays.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${out.length} holiday dates written`);
