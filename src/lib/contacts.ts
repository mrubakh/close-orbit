import * as Contacts from 'expo-contacts/legacy';

import { getState, updatePerson } from './store';

export type PhoneContact = { id: string; name: string; phone?: string; phones: string[]; email?: string; emails: string[]; birthday?: string; photo?: string };

const digits = (s: string) => s.replace(/\D/g, '').slice(-10);
const nameKey = (s: string) => s.toLowerCase().replace(/[^a-zÀ-ɏЀ-ӿ ]/g, '').replace(/\s+/g, ' ').trim();

/** Reads the phone's contacts and folds duplicate cards (same name, or a shared number or
 * email) into one person, keeping every number, email, the birthday and the photo. */
export async function readContacts(): Promise<PhoneContact[] | 'denied'> {
  const perm = await Contacts.requestPermissionsAsync();
  if (perm.status !== 'granted') return 'denied';
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails, Contacts.Fields.Birthday, Contacts.Fields.Image],
    sort: Contacts.SortTypes.FirstName,
  });
  const out: PhoneContact[] = [];
  const byKey = new Map<string, PhoneContact>();
  for (const c of data) {
    if (!c.name?.trim()) continue;
    // Mobile numbers first, so the one we text is the right one.
    const nums = [...(c.phoneNumbers ?? [])].sort((a, b) => Number(/mobile|iphone|cell/i.test(b.label ?? '')) - Number(/mobile|iphone|cell/i.test(a.label ?? '')));
    const phones = nums.map((n) => n.number).filter((n): n is string => !!n && digits(n).length >= 7);
    const emails = (c.emails ?? []).map((e) => e.email?.trim()).filter((e): e is string => !!e);
    const birthday = c.birthday?.month !== undefined && c.birthday?.day ? `${c.birthday.year ? `${c.birthday.year}-` : ''}${String(c.birthday.month + 1).padStart(2, '0')}-${String(c.birthday.day).padStart(2, '0')}` : undefined;
    const photo = c.imageAvailable ? c.image?.uri : undefined;
    const keys = [`n:${nameKey(c.name)}`, ...phones.map((p) => `p:${digits(p)}`), ...emails.map((e) => `e:${e.toLowerCase()}`)];
    const same = keys.map((k) => byKey.get(k)).find(Boolean);
    if (same) {
      for (const p of phones) if (!same.phones.some((x) => digits(x) === digits(p))) same.phones.push(p);
      for (const e of emails) if (!same.emails.some((x) => x.toLowerCase() === e.toLowerCase())) same.emails.push(e);
      same.birthday ??= birthday;
      same.photo ??= photo;
      if (c.name.length > same.name.length) same.name = c.name.trim(); // keep the fuller name
    } else {
      const entry: PhoneContact = { id: c.id ?? c.name, name: c.name.trim(), phones, emails, birthday, photo };
      out.push(entry);
      keys.forEach((k) => byKey.set(k, entry));
    }
    const target = same ?? out[out.length - 1];
    keys.forEach((k) => byKey.set(k, target));
  }
  for (const c of out) {
    c.phone = c.phones[0];
    c.email = c.emails[0];
  }
  return out;
}

/** Fills in photos, birthdays and missing numbers or emails for people already in your orbit. */
export async function matchContacts(): Promise<{ matched: number; photos: number; birthdays: number } | 'denied'> {
  const list = await readContacts();
  if (list === 'denied') return 'denied';
  const byKey = new Map<string, PhoneContact>();
  for (const c of list) {
    byKey.set(`n:${nameKey(c.name)}`, c);
    c.phones.forEach((p) => byKey.set(`p:${digits(p)}`, c));
    c.emails.forEach((e) => byKey.set(`e:${e.toLowerCase()}`, c));
  }
  let matched = 0, photos = 0, birthdays = 0;
  for (const p of getState().people) {
    if (p.sample) continue;
    const c = [p.phone && `p:${digits(p.phone)}`, p.email && `e:${p.email.toLowerCase()}`, `n:${nameKey(p.name)}`].filter(Boolean).map((k) => byKey.get(k as string)).find(Boolean);
    if (!c) continue;
    matched++;
    const patch: Parameters<typeof updatePerson>[1] = {};
    if (c.photo && c.photo !== p.photo) {
      patch.photo = c.photo;
      if (!p.photo) photos++;
    }
    if (!p.birthday && c.birthday) {
      patch.birthday = c.birthday;
      birthdays++;
    }
    if (!p.phone && c.phone) patch.phone = c.phone;
    if (!p.email && c.email) patch.email = c.email;
    if (Object.keys(patch).length) updatePerson(p.id, patch);
  }
  return { matched, photos, birthdays };
}
