import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import admin from 'firebase-admin';
import {
  postPrivateDmNotification,
  postGroupNotification,
  postAdminFeedNotification,
} from './controllers/notificationController.js';

const PORT = Number(process.env.PORT || 8787);

function initFirebaseAdmin() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) {
    const cred = JSON.parse(json);
    admin.initializeApp({ credential: admin.credential.cert(cred) });
    return;
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp({ credential: admin.credential.applicationDefault() });
    return;
  }
  try {
    admin.initializeApp();
  } catch (e) {
    console.error('[firebase-admin] init failed — set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS', e);
    process.exit(1);
  }
}

initFirebaseAdmin();

const app = express();
const corsOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: corsOrigins.length ? corsOrigins : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '256kb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'gasshub-push-api' });
});

app.post('/api/notifications/private-dm', postPrivateDmNotification);
app.post('/api/notifications/group', postGroupNotification);
app.post('/api/notifications/admin-feed', postAdminFeedNotification);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: 'internal_error' });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`GassHub push API listening on :${PORT}`);
});
