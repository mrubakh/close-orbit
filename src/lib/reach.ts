import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

import { logContact } from './store';
import type { Channel, Person } from './types';

/**
 * Phone number in international form (+15551234567). Numbers typed without a
 * country code are assumed to be US/Canada, which is where most users are.
 */
export function intlPhone(phone: string): string {
  const plus = phone.trim().startsWith('+');
  const d = phone.replace(/\D/g, '');
  if (plus) return `+${d}`;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith('1')) return `+${d}`;
  return `+${d}`;
}

/** Accepts "jess.k", "@jess.k", "m.me/jess.k" or a full facebook.com/messenger link. */
export function messengerName(v: string): string {
  return v
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^(www\.)?(m\.me|facebook\.com|messenger\.com\/t)\//, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');
}

export const CHANNELS: Channel[] = ['text', 'whatsapp', 'messenger', 'signal', 'email', 'call'];

export const CHANNEL_META: Record<Channel, { label: string; icon: string; needs: 'phone' | 'email' | 'messenger'; prefills: boolean }> = {
  text: { label: 'Text', icon: '💬', needs: 'phone', prefills: true },
  whatsapp: { label: 'WhatsApp', icon: '🟢', needs: 'phone', prefills: true },
  messenger: { label: 'Messenger', icon: '🔵', needs: 'messenger', prefills: false },
  signal: { label: 'Signal', icon: '🔒', needs: 'phone', prefills: false },
  email: { label: 'Email', icon: '✉️', needs: 'email', prefills: true },
  call: { label: 'Call', icon: '📞', needs: 'phone', prefills: true },
};

export function canUse(p: Pick<Person, 'phone' | 'email' | 'messenger'>, c: Channel) {
  return !!p[CHANNEL_META[c].needs]?.trim();
}

export function available(p: Pick<Person, 'phone' | 'email' | 'messenger'>): Channel[] {
  return CHANNELS.filter((c) => canUse(p, c));
}

/** The one-tap channel for this person: their favorite if it works, else the first that does. */
export function bestChannel(p: Person): Channel | undefined {
  if (p.preferred && canUse(p, p.preferred)) return p.preferred;
  return available(p).filter((c) => c !== 'call')[0] ?? available(p)[0];
}

export type ReachResult = { ok: boolean; copied?: boolean };

/**
 * Opens the right app with the message ready, and logs the reach-out.
 * Text, WhatsApp and email open with the message filled in. Messenger and
 * Signal have no way to prefill a message for personal chats, so the message
 * is copied first and the chat opens ready to paste.
 */
export async function reachOut(p: Person, channel: Channel, message: string): Promise<ReachResult> {
  const body = encodeURIComponent(message);
  const phone = p.phone ? intlPhone(p.phone) : '';
  let url = '';
  if (channel === 'text' && phone) url = `sms:${phone}${Platform.OS === 'ios' ? '&' : '?'}body=${body}`;
  if (channel === 'whatsapp' && phone) url = `https://wa.me/${phone.slice(1)}?text=${body}`;
  if (channel === 'signal' && phone) url = `https://signal.me/#p/${phone}`;
  if (channel === 'messenger' && p.messenger) url = `https://m.me/${encodeURIComponent(messengerName(p.messenger))}`;
  if (channel === 'email' && p.email) url = `mailto:${p.email.trim()}?subject=${encodeURIComponent('Thinking of you')}&body=${body}`;
  if (channel === 'call' && phone) url = `tel:${phone}`;
  if (!url) return { ok: false };
  let copied = false;
  if (!CHANNEL_META[channel].prefills && message.trim()) {
    try {
      copied = await Clipboard.setStringAsync(message);
    } catch {
      copied = false;
    }
  }
  try {
    await Linking.openURL(url);
    logContact(p.id, channel);
    return { ok: true, copied };
  } catch {
    return { ok: false, copied };
  }
}

/** The short note shown after a tap. */
export function reachNote(channel: Channel, r: ReachResult) {
  if (!r.ok) return `Couldn't open ${CHANNEL_META[channel].label} on this device.`;
  if (r.copied) return `Message copied. Paste it in ${CHANNEL_META[channel].label} and send.`;
  return 'Opened. Logged as a catch-up.';
}
