# GassHub — iOS build on Mac

This guide is for building and running the **GassHub** mobile app on macOS (iPhone simulator or device).

## Prerequisites

- macOS with **Xcode** installed (from the Mac App Store)
- **Node.js 18+** ([nodejs.org](https://nodejs.org))
- **CocoaPods** (`sudo gem install cocoapods`) if you build a native `ios/` project locally
- A Firebase project with iOS and Android apps registered

## 1. Clone and install

```bash
git clone https://github.com/P-lartey/GASSHUB.git
cd GASSHUB/GassHub
npm install
```

## 2. Firebase configuration (required)

Secrets are **not** stored in git. On your Mac:

1. Copy the env template:

   ```bash
   cp .env.example .env
   ```

2. In [Firebase Console](https://console.firebase.google.com) → **Project settings** → your **iOS** and **Android** apps, copy API keys and app IDs into `.env`.

3. For native iOS builds, also add Apple config files:

   ```bash
   cp GoogleService-Info.plist.example GoogleService-Info.plist
   cp google-services.json.example google-services.json
   ```

   Replace placeholders in those files with values from Firebase (or download the real files from Firebase and place them in `GassHub/`).

## 3. Run in development (Expo Go)

```bash
npx expo start
```

Scan the QR code with **Expo Go** on a physical iPhone, or press `i` for the iOS simulator.

## 4. Native iOS project (Xcode)

Expo does not commit the `ios/` folder by default. Generate it once on the Mac:

```bash
npx expo prebuild --platform ios
```

Then open in Xcode:

```bash
open ios/GassHub.xcworkspace
```

Select a simulator or your device, then **Product → Run**.

## 5. Cloud build with EAS (optional)

If `eas.json` is present:

```bash
npm install -g eas-cli
eas login
eas build --platform ios --profile preview
```

Follow [Expo EAS Build](https://docs.expo.dev/build/introduction/) for Apple credentials and App Store submission.

## Troubleshooting

| Issue | Fix |
|--------|-----|
| `Missing EXPO_PUBLIC_FIREBASE_*` | Create `GassHub/.env` from `.env.example` |
| Pod install fails | `cd ios && pod install --repo-update` |
| Bundle ID mismatch | Match `app.json` → `ios.bundleIdentifier` with Firebase iOS app |
| Phone auth on iOS | Use iOS `apiKey` / `appId` in `.env`, not Android values |

## Repo layout

- `GassHub/` — Expo React Native app (this folder)
- `gasshub-admin/` — CEO / CMS web admin
- `gasshub-backend/` — Push notification API
- `firestore.rules` / `storage.rules` — Firebase security rules
