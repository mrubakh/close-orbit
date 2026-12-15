export type Ring = 0 | 1 | 2;

export const RINGS: { name: string; short: string; days: number; help: string }[] = [
  { name: 'Inner circle', short: 'Inner', days: 7, help: 'Every week' },
  { name: 'Close', short: 'Close', days: 30, help: 'Every month' },
  { name: 'Keep in touch', short: 'Wider', days: 90, help: 'Every few months' },
];

export type Channel = 'text' | 'whatsapp' | 'messenger' | 'signal' | 'email' | 'call';
export type LogEntry = { at: string; channel: Channel | 'in-person' | 'imported'; note?: string };

export type Tradition = 'jewish' | 'christian' | 'orthodox' | 'muslim' | 'hindu' | 'lunar';
export type EventKind = 'wedding' | 'exam' | 'job' | 'trip' | 'baby' | 'move' | 'grad' | 'other';
export type LifeEvent = { id: string; title: string; date: string /* YYYY-MM-DD */; kind: EventKind };

export type Person = {
  id: string;
  name: string;
  ring: Ring;
  /** Optional custom cadence in days, overrides the ring default. */
  everyDays?: number;
  phone?: string;
  email?: string;
  /** Facebook Messenger username, as in m.me/<username>. */
  messenger?: string;
  preferred?: Channel;
  birthday?: string; // MM-DD or YYYY-MM-DD
  notes: string[];
  gifts: string[];
  log: LogEntry[];
  createdAt: string;
  snoozedUntil?: string;
  sample?: boolean;
  /** Holiday traditions they celebrate, so you can wish them well. */
  celebrates?: Tradition[];
  /** Big things coming up in their life: a wedding, an exam, a trip. */
  events?: LifeEvent[];
  /** kind|date of learned events you removed, so a re-import doesn't bring them back. */
  dismissed?: string[];
  /** Contact photo from the phone's contacts (an image address on this device). */
  photo?: string;
  /** Ring and reminder came from a Mac scan; a re-import may update them until you change them yourself. */
  fromScan?: boolean;
  color: string;
};

export type Settings = {
  onboarded: boolean;
  nudgeHour: number;
  nudgesOn: boolean;
  myName?: string;
  /** Phone numbers and emails (normalized) of people you removed, so a Mac import never brings them back. */
  hiddenKeys?: string[];
};
