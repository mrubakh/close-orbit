<img src="assets/icon.png" alt="Orbit app icon" width="88">

# Orbit

**Keep your people close.** Orbit shows your family and friends as a living orbit around you. People you haven't talked to in a while drift outward, and each one comes with a message that's ready to send.

**[Try it in your browser](https://close-orbit.vercel.app)** (sample people included, no account) · iPhone beta on TestFlight · iOS, Android, and web from one codebase

`TypeScript` `React Native` `Expo` `React 19` `SVG animation` `SQLite` `Shell and Perl` `GitHub Actions`

| See who's drifting | Reach out in one tap | Remember what matters |
| :---: | :---: | :---: |
| <img src="docs/screenshots/orbit.png" alt="The orbit, with drifting people glowing further out" width="240"> | <img src="docs/screenshots/reach-out.png" alt="Reach out today, a list of people with a draft message for each" width="240"> | <img src="docs/screenshots/person.png" alt="A person page with a draft message, channels, and reminder settings" width="240"> |

<sub>Everyone in these screenshots is made up.</sub>

## Why it exists

Losing touch is rarely a decision. Contact apps tend to feel like sales software, and a reminder alone still leaves the hard part, knowing what to say. Orbit makes the drift visible and writes the first line for you. The idea came from my friend Adam.

## What it does

- **Shows your relationships as an orbit.** Three rings, from Inner circle to Keep in touch, each with its own rhythm. Reach out, and that person moves back in.
- **Writes the first message.** Drafts come from your notes, birthdays, holidays, and life events, such as "How did the exam go?"
- **Opens the right app.** Text, WhatsApp, email, or a call in one tap. Messenger and Signal don't allow prefilled personal messages, so Orbit copies the draft and opens the chat.
- **Remembers big moments.** Birthdays with a gift reminder two weeks ahead, the holidays each person celebrates, weddings, exams, and trips.
- **Nudges gently.** One daily reminder at a time you pick, plus those big moments.
- **Learns from your Mac, privately.** An optional script turns your message and call history into a ready-made orbit without exporting any message text.

## Private by design

- No account and no app server. Your people are stored on your device.
- The Mac script works on temporary copies of the Messages, call history, WhatsApp, and Contacts databases, and deletes them when it finishes.
- It reads recent one-on-one messages on the Mac to pick out topics ("running") and dated events ("wedding, 6/14"). The file it writes also holds names, phone numbers or emails, birthdays, and contact dates, but **never message text**.
- Nothing is uploaded. You choose the file to import, and `ORBIT_COUNTS_ONLY=1` skips reading message text entirely.

## How it works

```mermaid
flowchart LR
  subgraph Mac[On your Mac, optional]
    DB[Messages, calls, WhatsApp, Contacts] --> Scan[orbit-scan.sh]
  end
  Scan -->|Dates and topics, no message text| Import[Import and ranking]
  Phone[Phone contacts] --> Store[On-device store]
  Import --> Store
  Store --> Drift[Drift score]
  Store --> Drafts[Message drafts]
  Drift --> Orbit[Orbit view]
  Drift --> Nudges
  Drafts --> Reach[Text, WhatsApp, Email, Call]
```

A few problems that were interesting to solve:

| Problem | Approach | Code |
| --- | --- | --- |
| "Too long" means something different for each person | Drift is days since contact divided by that person's rhythm, so 1.0 means due for anyone | [`cadence.ts`](src/lib/cadence.ts) |
| Nobody wants to set up 40 people by hand | Rank people by recent contact, count a call as 10 texts, and set each reminder from the median gap between catch-ups | [`scan.ts`](src/lib/scan.ts) |
| Importing twice could undo your edits | Imports merge by phone or email, keep rings and reminders you set yourself, and never bring back people you removed | [`scan.ts`](src/lib/scan.ts) |
| iPhone apps can't read message history | Read it on the Mac instead, with only the tools that ship with macOS, including decoding Apple's binary message format | [`orbit-scan.sh`](public/orbit-scan.sh) |
| iPhone keeps at most 64 scheduled notifications | Look 60 days ahead and schedule the soonest 50 moments | [`nudges.ts`](src/lib/nudges.ts) |

## Tech stack

| Area | Tools |
| --- | --- |
| App | TypeScript, React Native, Expo SDK 58, Expo Router, react-native-svg |
| Device features | expo-contacts, expo-notifications, deep links to messaging apps |
| Mac import | POSIX shell, SQLite, and Perl, with nothing to install |
| Delivery | GitHub Actions and Expo Application Services to TestFlight, Vercel for web |

## Run it

```bash
npm install
npx expo start        # phone (Expo Go) or simulator
npx expo start --web  # browser
npm run typecheck
```

## Code map

- `src/app`: screens (home orbit, welcome, add, person, settings)
- `src/components/Orbit.tsx`: the animated orbit
- `src/lib`: drift math, drafts, moments, reach-out links, notifications, import, and backup
- `public/orbit-scan.sh`: the Mac import script

## Status

Orbit is a personal project in beta. The App Store name is Close Orbit, which is why the repo is called that.

More: [build plan and the risks that shaped it](docs/PLAN.md) · [Mac import, deployment, and phone builds](docs/SETUP.md)

---

Made by [Mark Rubakh](https://markrubakh.com). Also see [Arielle](https://github.com/mrubakh/arielle), a running app that tells you the stories of the places you pass.
