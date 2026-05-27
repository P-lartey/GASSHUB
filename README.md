# GASSHUB

Campus platform: **GassHub** mobile app (Expo), **gasshub-admin** CMS, and **gasshub-backend** push API — backed by Firebase (Firestore, Storage, Auth).

## Repository structure

| Folder | Purpose |
|--------|---------|
| [`GassHub/`](GassHub/) | React Native / Expo mobile app |
| [`gasshub-admin/`](gasshub-admin/) | Admin web portal (Vite + React) |
| [`gasshub-backend/`](gasshub-backend/) | Node push notification service |
| [`firestore.rules`](firestore.rules) | Firestore security rules |
| [`storage.rules`](storage.rules) | Firebase Storage security rules |

## Quick start

### Mobile (GassHub)

```bash
cd GassHub
cp .env.example .env
# Fill .env from Firebase Console
npm install
npx expo start
```

**iOS on Mac:** see [`GassHub/IOS_BUILD.md`](GassHub/IOS_BUILD.md).

### Admin

```bash
cd gasshub-admin
cp .env.example .env
npm install
npm run dev
```

### Backend (push API)

```bash
cd gasshub-backend
cp .env.example .env
npm install
npm start
```

## Security

- **Do not commit** `.env`, service account JSON, or real `GoogleService-Info.plist` / `google-services.json`.
- Use `.env.example` files as templates.
- Restrict Firebase API keys in [Google Cloud Console](https://console.cloud.google.com/) (app bundle ID / SHA-1).

## License

See project owner for licensing terms.
