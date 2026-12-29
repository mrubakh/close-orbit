# Setup

## Mac import
```bash
curl -fsSL https://close-orbit.vercel.app/orbit-scan.sh | sh   # writes ~/Desktop/close-orbit-scan.json
```
Then import the file in Orbit's Settings. To skip reading message text and keep only dates and counts, end the command with `| ORBIT_COUNTS_ONLY=1 sh`.

It needs only what ships with macOS. If macOS blocks access, turn on Full Disk Access for Terminal in System Settings > Privacy & Security, reopen Terminal, and run it again. Calls show up only if "Calls from iPhone" is on (iPhone: Settings > Phone > Calls on Other Devices). Signal and Messenger can't be read: Signal Desktop encrypts its database, and Messenger keeps history on Meta's servers.

## Website
Import the repo in Vercel. `vercel.json` already builds the web version (`expo export --platform web`) into `dist`.

## Phone apps (iPhone and Android)
Builds run on Expo's servers (EAS), so no Mac build tools are needed.
- One-time: add an `EXPO_TOKEN` repository secret (expo.dev > Account settings > Access tokens).
- Android: Actions > "Phone app build" > Run workflow > `android-apk`. The finished build on expo.dev has an install link and QR code.
- iPhone (TestFlight): needs an Apple Developer account and an App Store Connect API key. Save the key's text as the `ASC_API_KEY_P8` repository secret, set the key and team IDs in `.github/workflows/app-build.yml`, and run the workflow with `ios-testflight`.
