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
- **Mac Messages import.** `tools/imessage-scan.mjs` reads your local Messages database and writes only dates and counts per person (never message text). Import the file in Settings and your orbit fills in.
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
node tools/imessage-scan.mjs   # writes close-orbit-scan.json in the current folder
```
If macOS says access is denied, give your Terminal app Full Disk Access in System Settings > Privacy & Security, then run it again.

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
