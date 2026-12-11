import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { Channel, LogEntry, Person, Ring, Settings } from './types';

const KEY = 'orbit.v1';
type State = { people: Person[]; settings: Settings };

const PALETTE = ['#FF8A65', '#8E7CFF', '#4FC3F7', '#FFB547', '#18B47B', '#F06292', '#7986CB', '#4DB6AC', '#BA68C8', '#FFD54F'];

let state: State = { people: [], settings: { onboarded: false, nudgeHour: 18, nudgesOn: false } };
let loaded = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export function load(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) state = { ...state, ...JSON.parse(raw) };
    } catch {}
    loaded = true;
    listeners.forEach((l) => l());
  })();
  return loadPromise;
}

export function useStore(): State & { loaded: boolean } {
  const [, force] = useState(0);
  useEffect(() => {
    load();
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { ...state, loaded };
}

export function getState() {
  return state;
}

function colorFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function addPerson(input: Partial<Person> & { name: string; ring: Ring }): Person {
  const p: Person = {
    id: `p-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
    notes: [],
    gifts: [],
    log: [],
    createdAt: new Date().toISOString(),
    color: colorFor(input.name),
    ...input,
  };
  // The sample people are only for looking around: the first real person replaces them.
  const keep = p.sample ? state.people : state.people.filter((x) => !x.sample);
  state = { ...state, people: [...keep, p] };
  emit();
  return p;
}

export function updatePerson(id: string, patch: Partial<Person>) {
  state = { ...state, people: state.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) };
  emit();
}

const keyOf = (h: string) => (h.includes('@') ? h.trim().toLowerCase() : h.replace(/\D/g, '').slice(-10));

export function removePerson(id: string) {
  const gone = state.people.find((p) => p.id === id);
  const keys = gone && !gone.sample ? [gone.phone, gone.email].filter((h): h is string => !!h).map(keyOf) : [];
  const hiddenKeys = keys.length ? [...new Set([...(state.settings.hiddenKeys ?? []), ...keys])] : state.settings.hiddenKeys;
  state = { ...state, settings: { ...state.settings, hiddenKeys }, people: state.people.filter((p) => p.id !== id) };
  emit();
}

export function logContact(id: string, channel: LogEntry['channel'], note?: string, at = new Date().toISOString()) {
  state = {
    ...state,
    people: state.people.map((p) => (p.id === id ? { ...p, snoozedUntil: undefined, log: [{ at, channel, note }, ...p.log].sort((a, b) => b.at.localeCompare(a.at)) } : p)),
  };
  emit();
}

export function snooze(id: string, days: number) {
  updatePerson(id, { snoozedUntil: new Date(Date.now() + days * 86400000).toISOString() });
}

export function updateSettings(patch: Partial<Settings>) {
  state = { ...state, settings: { ...state.settings, ...patch } };
  emit();
}

export function removeSamples() {
  state = { ...state, people: state.people.filter((p) => !p.sample) };
  emit();
}

export function addSamples() {
  const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  const bday = (inDays: number) => {
    const d = new Date(Date.now() + inDays * 86400000);
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const samples: (Partial<Person> & { name: string; ring: Ring; log: LogEntry[] })[] = [
    { name: 'Mom', ring: 0, phone: '+1 555 0101', preferred: 'call', notes: ['Started pottery classes', 'Garden tomatoes this summer'], gifts: ['Pottery glaze set'], log: [{ at: ago(9), channel: 'call' }] },
    { name: 'Babushka', ring: 0, phone: '+1 555 0102', preferred: 'call', notes: ['Making a family recipe book', 'Loves hearing about races'], gifts: ['Framed family photo'], birthday: bday(12), log: [{ at: ago(4), channel: 'call' }] },
    { name: 'Adam', ring: 0, phone: '+1 555 0103', preferred: 'text', notes: ['Training for a half marathon', 'Had the idea for this app'], log: [{ at: ago(11), channel: 'text' }] },
    { name: 'Jess', ring: 1, phone: '+1 555 0104', preferred: 'whatsapp', notes: ['New job at a design studio', 'Moved to Brooklyn'], gifts: ['Plant for the new place'], birthday: bday(26), log: [{ at: ago(48), channel: 'whatsapp' }] },
    { name: 'Sam (college a cappella)', ring: 1, phone: '+1 555 0105', preferred: 'text', notes: ['New puppy named Biscuit', 'Still sings in a choir'], log: [{ at: ago(21), channel: 'text' }] },
    { name: 'Uncle Dima', ring: 1, phone: '+1 555 0106', preferred: 'call', notes: ['Had back surgery in the fall'], log: [{ at: ago(37), channel: 'call' }] },
    { name: 'Priya', ring: 2, email: 'priya@example.com', preferred: 'email', notes: ['Moved to London', 'Writing a book'], log: [{ at: ago(130), channel: 'email' }] },
    { name: 'Coach Mike', ring: 2, phone: '+1 555 0108', preferred: 'text', notes: ['Ran Western States'], log: [{ at: ago(40), channel: 'text' }] },
    { name: 'Lena', ring: 2, phone: '+1 555 0109', preferred: 'whatsapp', notes: ['Had a baby girl'], gifts: ['Board book set'], log: [{ at: ago(75), channel: 'whatsapp' }] },
  ];
  for (const s of samples) addPerson({ ...s, sample: true, createdAt: ago(200) });
}
