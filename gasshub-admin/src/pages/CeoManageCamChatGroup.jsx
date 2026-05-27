import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';
import { auth, db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageCamChat.css';

const GLOBAL_CHAT_COLLECTION = 'globalChatMessages';
const CAM_CHAT_SETTINGS_PATH = ['camChatSettings', 'settings'];
const BATCH = 450;

function monthAgoTimestamp() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return Timestamp.fromDate(d);
}

function collectAttachmentUrls(data) {
  const urls = [];
  const atts = data?.attachments;
  if (!Array.isArray(atts)) return urls;
  for (const a of atts) {
    const u = a?.url;
    if (typeof u === 'string' && u.includes('firebasestorage.googleapis.com')) urls.push(u);
  }
  return urls;
}

async function tryDeleteStorageUrl(url) {
  if (!url || typeof url !== 'string') return;
  try {
    await deleteObject(ref(storage, url));
  } catch (e) {
    if (e?.code !== 'storage/object-not-found') {
      // eslint-disable-next-line no-console
      console.warn('Storage delete skipped:', e?.code || e?.message);
    }
  }
}

function CeoManageCamChatGroup() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [firebaseUser, setFirebaseUser] = useState(auth.currentUser);
  const [settings, setSettings] = useState({ groupLocked: false, lockNotice: '' });
  const [draftNotice, setDraftNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setFirebaseUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    const dref = doc(db, CAM_CHAT_SETTINGS_PATH[0], CAM_CHAT_SETTINGS_PATH[1]);
    const unsub = onSnapshot(
      dref,
      (snap) => {
        const d = snap.data() || {};
        const next = {
          groupLocked: Boolean(d.groupLocked),
          lockNotice: String(d.lockNotice || ''),
        };
        setSettings(next);
        setDraftNotice(next.lockNotice);
      },
      (e) => setError(e?.message || 'Could not load CamChat settings.')
    );
    return () => unsub();
  }, []);

  const envHint = useMemo(() => {
    const e = import.meta.env.VITE_ADMIN_FIREBASE_EMAIL;
    const p = import.meta.env.VITE_ADMIN_FIREBASE_PASSWORD;
    if (e && p) return null;
    return 'Set VITE_ADMIN_FIREBASE_EMAIL and VITE_ADMIN_FIREBASE_PASSWORD in a .env file (Vite), then restart dev. That email must be listed in firestore.rules → cmsAdminEmails() (lowercase).';
  }, []);

  const saveSettings = useCallback(
    async (patch) => {
      setError('');
      setSuccess('');
      if (!firebaseUser) {
        setError('Not signed in to Firebase. Check admin env credentials.');
        return;
      }
      setBusy('saving');
      try {
        await setDoc(
          doc(db, CAM_CHAT_SETTINGS_PATH[0], CAM_CHAT_SETTINGS_PATH[1]),
          {
            ...patch,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        setSuccess('Saved.');
        notifyAdminFeedPush({
          region: ADMIN_PUSH_REGION.cam_chat_settings,
          title: 'Campus chat',
          body: 'Chat settings were updated by an admin.',
        });
        setTimeout(() => setSuccess(''), 2500);
      } catch (e) {
        setError(e?.message || 'Save failed');
      } finally {
        setBusy('');
      }
    },
    [firebaseUser]
  );

  const onToggleLock = () => saveSettings({ groupLocked: !settings.groupLocked });

  const onSaveNotice = () => saveSettings({ lockNotice: draftNotice.trim() });

  const deleteMessagesLoop = useCallback(
    async (firestoreQuery) => {
      if (!firebaseUser) throw new Error('Firebase not signed in');
      let total = 0;
      for (;;) {
        const snap = await getDocs(firestoreQuery);
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          const urls = collectAttachmentUrls(d.data());
          for (const u of urls) {
            // eslint-disable-next-line no-await-in-loop
            await tryDeleteStorageUrl(u);
          }
          batch.delete(d.ref);
        }
        await batch.commit();
        total += snap.size;
        if (snap.size < BATCH) break;
      }
      return { total };
    },
    [firebaseUser]
  );

  const onClearAll = async () => {
    if (!window.confirm('Delete ALL campus chat messages and linked media from Storage? This cannot be undone.')) return;
    setError('');
    setSuccess('');
    setBusy('clear-all');
    try {
      const qy = query(collection(db, GLOBAL_CHAT_COLLECTION), limit(BATCH));
      const { total } = await deleteMessagesLoop(qy);
      setSuccess(total === 0 ? 'Campus chat was already empty.' : `Removed ${total} message(s).`);
    } catch (e) {
      setError(e?.message || 'Clear all failed');
    } finally {
      setBusy('');
    }
  };

  const onClearOlderThanMonth = async () => {
    if (
      !window.confirm(
        'Delete only messages (and their media) older than 30 days? Everything from the last 30 days stays.'
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    setBusy('clear-month');
    try {
      const cutoff = monthAgoTimestamp();
      const qy = query(
        collection(db, GLOBAL_CHAT_COLLECTION),
        where('createdAt', '<', cutoff),
        orderBy('createdAt', 'asc'),
        limit(BATCH)
      );
      const { total } = await deleteMessagesLoop(qy);
      if (total === 0) {
        setSuccess('Nothing older than 30 days to delete.');
      } else {
        setSuccess(`Removed ${total} older message(s).`);
      }
    } catch (e) {
      const msg = e?.message || 'Purge failed';
      setError(
        msg.includes('index')
          ? `${msg} — Create the suggested composite index in the Firebase console if prompted.`
          : msg
      );
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={`camchat-page admin-subpage ${darkMode ? 'camchat-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage/camchat')}>
          ← camChat
        </button>
        <h1 className="admin-subpage__title">Group &amp; lock</h1>
        <p className="admin-subpage__subtitle">
          Control the app <strong>Campus chat</strong> (group): lock sending, post a notice, or clear messages — optionally only
          those older than one month.
        </p>
      </header>

      {envHint ? <div className="camchat-alert camchat-alert--warn">{envHint}</div> : null}
      {!envHint && !firebaseUser ? (
        <div className="camchat-alert camchat-alert--warn">
          <strong>Firebase is not signed in yet.</strong> The portal tries to sign in automatically when you open the admin
          app (or after portal login). Wait a moment, then refresh this page.
          <p className="camchat-hintList">
            If it still fails: (1) Stop and restart <code>npm run dev</code> — Vite only reads <code>.env</code> at startup. (2) In
            Firebase Authentication, confirm this email uses <strong>Email / password</strong> and the password matches{' '}
            <code>.env</code>. (3) In Firestore, under <code>users</code>, the document for that account UID must include{' '}
            <code>isAdmin: true</code> for Storage uploads, or match <code>cmsAdminEmails</code> in rules. (4) Check the browser
            console for <code>auth/wrong-password</code> or similar.
          </p>
        </div>
      ) : null}
      {firebaseUser ? (
        <p className="camchat-signed">
          Signed in as <strong>{firebaseUser.email || firebaseUser.uid}</strong>
        </p>
      ) : null}

      {error ? <div className="camchat-alert camchat-alert--error">{error}</div> : null}
      {success ? <div className="camchat-alert camchat-alert--ok">{success}</div> : null}

      <section className="camchat-card">
        <h2 className="camchat-card__title">Lock campus chat</h2>
        <p className="camchat-card__desc">When locked, members can read messages but cannot send new ones, attachments, or voice notes.</p>
        <div className="camchat-row">
          <span className="camchat-status">
            Status: <strong>{settings.groupLocked ? 'Locked' : 'Unlocked'}</strong>
          </span>
          <button type="button" className="camchat-btn camchat-btn--primary" disabled={!firebaseUser || busy} onClick={onToggleLock}>
            {settings.groupLocked ? 'Unlock group chat' : 'Lock group chat'}
          </button>
        </div>
      </section>

      <section className="camchat-card">
        <h2 className="camchat-card__title">Notice when locked</h2>
        <p className="camchat-card__desc">Shown as a banner on the Campus chat screen (e.g. maintenance or important info).</p>
        <textarea
          className="camchat-textarea"
          rows={4}
          value={draftNotice}
          onChange={(e) => setDraftNotice(e.target.value)}
          placeholder="e.g. CamChat: brief maintenance today from 2–3pm. Thank you for your patience."
          disabled={!firebaseUser || !!busy}
        />
        <button type="button" className="camchat-btn camchat-btn--secondary" disabled={!firebaseUser || busy} onClick={onSaveNotice}>
          Save notice
        </button>
      </section>

      <section className="camchat-card">
        <h2 className="camchat-card__title">Clear messages</h2>
        <p className="camchat-card__desc">
          <strong>Clear everything</strong> removes all campus chat documents and tries to delete linked files in Storage.
        </p>
        <p className="camchat-card__desc">
          <strong>Older than ~1 month (30 days)</strong> only deletes messages whose <code>createdAt</code> is before the last 30 days.
          Newer messages are never removed.
        </p>
        <div className="camchat-actions">
          <button type="button" className="camchat-btn camchat-btn--danger" disabled={!firebaseUser || !!busy} onClick={onClearAll}>
            {busy === 'clear-all' ? 'Working…' : 'Clear entire campus chat'}
          </button>
          <button
            type="button"
            className="camchat-btn camchat-btn--dangerOutline"
            disabled={!firebaseUser || !!busy}
            onClick={onClearOlderThanMonth}
          >
            {busy === 'clear-month' ? 'Working…' : 'Clear messages & media older than 30 days'}
          </button>
        </div>
      </section>
    </div>
  );
}

export default CeoManageCamChatGroup;
