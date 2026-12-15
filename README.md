# Close Orbit

**Live:** https://close-orbit.vercel.app

Stay close to the people who matter. Close Orbit shows your family and close friends on a living orbit around you. People you haven't reached in a while drift outward, and each one comes with a message that's ready to send.

## What it does
- **The orbit.** You in the middle, three rings (Inner circle, Close, Keep in touch). Drifting people float outward and glow. Reach out and they move back in.
- **Reach out today.** A short list of who's due, each with a personal draft built from your notes and their birthday, plus one-tap Text, WhatsApp, Email, or Call. Tapping logs the catch-up for you.
- **Person pages.** Ring and custom cadence, notes ("things to remember"), gift ideas with starters, birthday, contact details and preferred channel, full history, snooze.
- **Coming up.** Birthdays in the next 30 days, with your saved gift ideas.
- **One gentle daily nudge** at a time you pick (phone app).
- **Add people fast.** From phone contacts (tap to cycle rings), by name, or try it with sample people.
- **Reach out anywhere.** One tap opens Text, WhatsApp or Email with the draft filled in; Messenger and Signal copy the draft and open the chat (neither allows prefilled text for personal chats).
- **Mac history import.** `public/orbit-scan.sh` reads Messages, the iPhone call history synced to the Mac, WhatsApp for Mac and Contacts, and writes dates and counts per person. Since v4 it also reads the last 4 months of one-on-one messages on the Mac (a small Perl step) and keeps only topic words (running, coffee...) and dated life events they mentioned (wedding 6/14). Never message text. `ORBIT_COUNTS_ONLY=1` skips that. Import the file in Settings and your orbit fills in.
- **Private by design.** No account, no server. Everything is stored on the device. Backups are a JSON file you save yourself.

Idea credit: Adam. Plan and challenge: [docs/PLAN.md](docs/PLAN.md).

## Run it
```bash
npm install
npx expo start        # phone (Expo Go) or simulator
npx expo start --web  # browser
npm run typecheck
```

## Mac import
```bash
curl -fsSL https://close-orbit.vercel.app/orbit-scan.sh | sh   # writes ~/Desktop/close-orbit-scan.json
```
Needs only what ships with macOS (sh + sqlite3). If macOS blocks access, turn on Full Disk Access for Terminal in System Settings > Privacy & Security, reopen Terminal and run it again. Calls show up only if "Calls from iPhone" is on (iPhone: Settings > Phone > Calls on Other Devices). Signal and Messenger can't be read: Signal Desktop encrypts its database and Messenger keeps history on Meta's servers.

## Deploy the website (free)
Import the repo in Vercel. `vercel.json` already builds the web version (`expo export --platform web`) into `dist`. Domain to buy later: closeorbit.app.

## Code map
- `src/app`: screens (home orbit, welcome, add, person, settings)
- `src/components/Orbit.tsx`: the animated orbit (react-native-svg)
- `src/lib`: storage, cadence and drift math, drafts, reach-out links, notifications, backup and import

## Phone apps (iPhone and Android)
Builds run on Expo's servers (EAS), so no Mac build tools are needed.
- One-time: add an `EXPO_TOKEN` repository secret (expo.dev > Account settings > Access tokens).
- Android: Actions > "Phone app build" > Run workflow > `android-apk`. The finished build on expo.dev has an install link and QR code.
- iPhone (TestFlight): needs an Apple Developer account. Run `npx eas-cli@latest build -p ios --profile production --auto-submit` once on a Mac to sign in to Apple and create the certificates; after that, `ios-testflight` in the workflow works on its own.
