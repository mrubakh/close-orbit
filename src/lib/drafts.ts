import { daysSince, nextBirthday } from './cadence';
import { momentDraft } from './moments';
import type { Person } from './types';

const TITLES = ['uncle', 'aunt', 'auntie', 'grandma', 'grandpa', 'coach', 'cousin', 'dr', 'dr.', 'tia', 'tio'];

function first(name: string) {
  const words = name.replace(/\(.*\)/, '').trim().split(/\s+/);
  return TITLES.includes(words[0].toLowerCase()) && words[1] ? `${words[0]} ${words[1]}` : words[0];
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

const TOPIC_ASK: Record<string, string> = {
  'their dog': "How's the pup?",
  'their cat': "How's the cat?",
  travel: 'Any trips coming up?',
  books: 'Read anything good lately?',
  'movies and shows': 'Watched anything good lately?',
  music: 'Heard any good music lately?',
  coffee: 'Found any good coffee spots lately?',
  wine: 'Had any good wine lately?',
  cocktails: 'Tried any good cocktail spots lately?',
  basketball: 'Did you catch the game?',
  football: 'Did you catch the game?',
  soccer: 'Did you catch the game?',
  baseball: 'Did you catch the game?',
  tech: 'Building anything fun lately?',
};

/** Turns a free-text note into a natural question, or undefined if we can't do it well. */
function askAbout(note: string): string | undefined {
  if (note.startsWith('Talks about: ')) {
    const t = note.slice('Talks about: '.length).split(', ')[0];
    return t ? TOPIC_ASK[t] ?? `How's the ${t} going?` : undefined;
  }
  const t = note.trim().replace(/[.!]+$/, '');
  const lower = t.charAt(0).toLowerCase() + t.slice(1);
  const firstWord = lower.split(/\s+/)[0];
  if (/^new\b/.test(lower)) return `How's the ${lower} going?`;
  if (/ing$/.test(firstWord)) return `How's ${lower} going?`;
  if (/ed$/.test(firstWord) || ['had', 'got', 'began', 'ran', 'won', 'took', 'went', 'bought', 'built'].includes(firstWord)) return `How's everything since you ${lower}?`;
  return undefined;
}

/** A few ready-to-send messages, personalized from what you know. */
export function draftsFor(p: Person, seed = 0): string[] {
  const n = first(p.name);
  const days = daysSince(p);
  const ask = p.notes.map(askAbout).find(Boolean);
  const bday = nextBirthday(p);
  const out: string[] = [];
  const moment = momentDraft(p);
  if (moment) out.push(moment);

  if (bday && bday.inDays === 0) out.push(`Happy birthday, ${n}! 🎉 Hope today is amazing. Let's celebrate soon.`);
  else if (bday && bday.inDays <= 7) out.push(`Hey ${n}! Your birthday is coming up. Any plans? I'd love to celebrate with you.`);

  if (ask) {
    out.push(
      pick(
        [`Hey ${n}! Been thinking about you. ${ask}`, `${n}! You popped into my head today. ${ask}`, `Hi ${n}, how are things? ${ask}`],
        seed,
      ),
    );
  }

  if (days > 60) {
    out.push(
      pick(
        [
          `${n}! It's been way too long. Coffee or a call soon? I miss catching up.`,
          `Hey ${n}, I realized we haven't talked in ages and that needs fixing. Free this week?`,
        ],
        seed + 1,
      ),
    );
  } else {
    out.push(
      pick(
        [
          `Hey ${n}! Just checking in. How's your week going?`,
          `Thinking of you, ${n}. What's new?`,
          `Hi ${n}! Anything fun coming up this weekend?`,
        ],
        seed + 2,
      ),
    );
  }

  if (p.ring === 0) out.push(`Hi ${n} ❤️ Want to catch up this week? Call or dinner, your pick.`);
  return [...new Set(out)].slice(0, 3);
}

export const GIFT_STARTERS = [
  'A handwritten card with a favorite memory together',
  'Dinner or coffee, your treat',
  'A framed photo of the two of you',
  'Something tied to what they are into right now',
  'A book you think they would love',
];
