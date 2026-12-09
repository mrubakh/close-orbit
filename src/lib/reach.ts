import { Linking, Platform } from 'react-native';

import { logContact } from './store';
import type { Channel, Person } from './types';

function digits(phone: string) {
  return phone.replace(/[^\d+]/g, '');
}

export function available(p: Person): Channel[] {
  const out: Channel[] = [];
  if (p.phone) out.push('text', 'whatsapp', 'call');
  if (p.email) out.push('email');
  return out;
}

export const CHANNEL_META: Record<Channel, { label: string; icon: string }> = {
  text: { label: 'Text', icon: '💬' },
  whatsapp: { label: 'WhatsApp', icon: '🟢' },
  email: { label: 'Email', icon: '✉️' },
  call: { label: 'Call', icon: '📞' },
};

/** Opens the right app with the message filled in, and logs the reach-out. */
export async function reachOut(p: Person, channel: Channel, message: string) {
  const body = encodeURIComponent(message);
  let url = '';
  if (channel === 'text' && p.phone) url = `sms:${digits(p.phone)}${Platform.OS === 'ios' ? '&' : '?'}body=${body}`;
  if (channel === 'whatsapp' && p.phone) url = `https://wa.me/${digits(p.phone).replace('+', '')}?text=${body}`;
  if (channel === 'email' && p.email) url = `mailto:${p.email}?subject=${encodeURIComponent('Thinking of you')}&body=${body}`;
  if (channel === 'call' && p.phone) url = `tel:${digits(p.phone)}`;
  if (!url) return false;
  try {
    await Linking.openURL(url);
    logContact(p.id, channel);
    return true;
  } catch {
    return false;
  }
}
