import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import ImageCropperModal from '../components/ImageCropperModal';
import '../components/ImageCropperModal.css';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageCamChat.css';

const CAM_CHAT_ABOUT_COLLECTION = 'camChatAbout';
const CAM_CHAT_ABOUT_DOC_ID = 'global';

function newMemberId() {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function emptyAbout() {
  return {
    mission: '',
    vision: '',
    founderName: '',
    founderTitle: '',
    founderBio: '',
    founderPhotoUrl: '',
    teamMembers: [],
  };
}

function mapSnapToAbout(data) {
  const raw = { ...emptyAbout(), ...(data || {}) };
  const team = Array.isArray(raw.teamMembers) ? raw.teamMembers : [];
  return {
    mission: String(raw.mission || ''),
    vision: String(raw.vision || ''),
    founderName: String(raw.founderName || ''),
    founderTitle: String(raw.founderTitle || ''),
    founderBio: String(raw.founderBio || ''),
    founderPhotoUrl: String(raw.founderPhotoUrl || ''),
    teamMembers: team.map((m, idx) => ({
      id: String(m?.id || '').trim() || newMemberId(),
      name: String(m?.name || '').trim(),
      role: String(m?.role || '').trim(),
      bio: String(m?.bio || '').trim(),
      photoUrl: String(m?.photoUrl || '').trim(),
      sortOrder: Number.isFinite(Number(m?.sortOrder)) ? Number(m.sortOrder) : idx,
    })),
  };
}

function teamMembersForFirestore(state) {
  return state.teamMembers.map((m, idx) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    bio: m.bio,
    photoUrl: m.photoUrl,
    sortOrder: idx,
  }));
}

async function uploadCamChatAboutImage(file) {
  const safe = String(file.name || 'photo.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `ceoManage/camChatAbout/${Date.now()}_${safe}`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, file, { contentType: file.type || 'image/jpeg' });
  return getDownloadURL(fileRef);
}

function CeoManageCamChatAbout() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [firebaseUser, setFirebaseUser] = useState(auth.currentUser);
  const [aboutState, setAboutState] = useState(emptyAbout);
  const [aboutLoaded, setAboutLoaded] = useState(false);
  const [aboutError, setAboutError] = useState('');
  const [aboutSuccess, setAboutSuccess] = useState('');
  const [busyAbout, setBusyAbout] = useState('');

  const [cropOpen, setCropOpen] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const [cropMode, setCropMode] = useState(null);
  const [cropTeamId, setCropTeamId] = useState(null);

  const founderFileRef = useRef(null);
  const teamFileRef = useRef(null);
  const teamPickIdRef = useRef(null);
  const aboutStateRef = useRef(aboutState);
  aboutStateRef.current = aboutState;
  /** Survives async crop export — React state can clear before `onConfirm` runs. */
  const cropIntentRef = useRef({ mode: null, teamId: null });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setFirebaseUser);
    return () => unsub();
  }, []);

  const loadAbout = useCallback(async () => {
    setAboutError('');
    setAboutLoaded(false);
    try {
      const snap = await getDoc(doc(db, CAM_CHAT_ABOUT_COLLECTION, CAM_CHAT_ABOUT_DOC_ID));
      setAboutState(mapSnapToAbout(snap.exists() ? snap.data() : {}));
    } catch (e) {
      setAboutError(e?.message || 'Could not load CamChat About.');
    } finally {
      setAboutLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadAbout();
  }, [loadAbout]);

  const envHint = (() => {
    const e = import.meta.env.VITE_ADMIN_FIREBASE_EMAIL;
    const p = import.meta.env.VITE_ADMIN_FIREBASE_PASSWORD;
    if (e && p) return null;
    return 'Set VITE_ADMIN_FIREBASE_EMAIL and VITE_ADMIN_FIREBASE_PASSWORD in a .env file (Vite), then restart dev. That email must be listed in firestore.rules → cmsAdminEmails() (lowercase).';
  })();

  const saveCamChatAbout = async () => {
    setAboutError('');
    setAboutSuccess('');
    if (!firebaseUser) {
      setAboutError('Not signed in to Firebase. Check admin env credentials.');
      return;
    }
    setBusyAbout('save');
    try {
      await setDoc(
        doc(db, CAM_CHAT_ABOUT_COLLECTION, CAM_CHAT_ABOUT_DOC_ID),
        {
          mission: aboutState.mission.trim(),
          vision: aboutState.vision.trim(),
          founderName: aboutState.founderName.trim(),
          founderTitle: aboutState.founderTitle.trim(),
          founderBio: aboutState.founderBio.trim(),
          founderPhotoUrl: aboutState.founderPhotoUrl.trim(),
          teamMembers: teamMembersForFirestore(aboutState),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await loadAbout();
      setAboutSuccess('Saved. The app About Camchat screen updates live for signed-in users.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.cam_chat_settings,
        title: 'About Camchat',
        body: 'Mission, founder, or team details were updated.',
      });
      setTimeout(() => setAboutSuccess(''), 3500);
    } catch (e) {
      setAboutError(e?.message || 'Save failed');
    } finally {
      setBusyAbout('');
    }
  };

  const onFounderFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !f.type.startsWith('image/')) return;
    setCropMode('founder');
    setCropTeamId(null);
    cropIntentRef.current = { mode: 'founder', teamId: null };
    setCropFile(f);
    setCropOpen(true);
  };

  const onTeamFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    const id = teamPickIdRef.current;
    teamPickIdRef.current = null;
    if (!f || !id || !f.type.startsWith('image/')) return;
    setCropMode('team');
    setCropTeamId(id);
    cropIntentRef.current = { mode: 'team', teamId: id };
    setCropFile(f);
    setCropOpen(true);
  };

  const handleCropConfirm = async ({ blob, fileName }) => {
    const { mode, teamId } = cropIntentRef.current;
    cropIntentRef.current = { mode: null, teamId: null };
    setCropOpen(false);
    setCropFile(null);
    setCropMode(null);
    setCropTeamId(null);

    if (!firebaseUser || !blob) return;
    if (!mode || (mode === 'team' && !teamId)) return;
    const file = new File([blob], fileName || 'profile.jpg', { type: 'image/jpeg' });
    setAboutError('');
    try {
      if (mode === 'founder') {
        setBusyAbout('upload-founder');
        const url = await uploadCamChatAboutImage(file);
        await setDoc(
          doc(db, CAM_CHAT_ABOUT_COLLECTION, CAM_CHAT_ABOUT_DOC_ID),
          { founderPhotoUrl: url, updatedAt: serverTimestamp() },
          { merge: true }
        );
        setAboutState((s) => ({ ...s, founderPhotoUrl: url }));
      } else if (mode === 'team' && teamId) {
        setBusyAbout(`upload-${teamId}`);
        const url = await uploadCamChatAboutImage(file);
        const base = aboutStateRef.current;
        const nextMembers = base.teamMembers.map((m) => (m.id === teamId ? { ...m, photoUrl: url } : m));
        await setDoc(
          doc(db, CAM_CHAT_ABOUT_COLLECTION, CAM_CHAT_ABOUT_DOC_ID),
          {
            teamMembers: teamMembersForFirestore({ ...base, teamMembers: nextMembers }),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        setAboutState((s) => ({
          ...s,
          teamMembers: s.teamMembers.map((m) => (m.id === teamId ? { ...m, photoUrl: url } : m)),
        }));
      }
    } catch (e) {
      setAboutError(e?.message || 'Upload failed (check Storage rules and that you are signed in).');
    } finally {
      setBusyAbout('');
    }
  };

  const addTeamMember = () => {
    setAboutState((s) => ({
      ...s,
      teamMembers: [
        ...s.teamMembers,
        { id: newMemberId(), name: '', role: '', bio: '', photoUrl: '', sortOrder: s.teamMembers.length },
      ],
    }));
  };

  const removeTeamMember = (id) => {
    setAboutState((s) => ({ ...s, teamMembers: s.teamMembers.filter((m) => m.id !== id) }));
  };

  const updateTeamMember = (id, patch) => {
    setAboutState((s) => ({
      ...s,
      teamMembers: s.teamMembers.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const cropTitle = cropIntentRef.current.mode === 'team' ? 'Team member photo' : 'Founder photo';

  return (
    <div className={`camchat-page admin-subpage ${darkMode ? 'camchat-page--dark' : ''}`}>
      <input ref={founderFileRef} type="file" accept="image/*" className="camchat-hiddenFile" onChange={onFounderFile} />
      <input ref={teamFileRef} type="file" accept="image/*" className="camchat-hiddenFile" onChange={onTeamFile} />

      <ImageCropperModal
        open={cropOpen && !!cropFile}
        file={cropFile}
        aspect={1}
        circularMask
        title={cropTitle}
        onClose={() => {
          setCropOpen(false);
          setCropFile(null);
          setCropMode(null);
          setCropTeamId(null);
          cropIntentRef.current = { mode: null, teamId: null };
        }}
        onConfirm={handleCropConfirm}
      />

      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage/camchat')}>
          ← camChat
        </button>
        <h1 className="admin-subpage__title">About Camchat</h1>
        <p className="admin-subpage__subtitle">
          Edit the in-app <strong>About Camchat</strong> screen. Founder and team photos are saved to Firestore right after upload.
          Use <strong>Save About page</strong> for mission, vision, names, and bios.
        </p>
      </header>

      {envHint ? <div className="camchat-alert camchat-alert--warn">{envHint}</div> : null}
      {!envHint && !firebaseUser ? (
        <div className="camchat-alert camchat-alert--warn">
          <strong>Firebase is not signed in yet.</strong> Restart dev after changing <code>.env</code>, and ensure this account can
          write <code>camChatAbout</code> (cmsAdminEmails) and <code>ceoManage/**</code> in Storage (same list or{' '}
          <code>users/&lt;uid&gt;.isAdmin</code>).
        </div>
      ) : null}
      {firebaseUser ? (
        <p className="camchat-signed">
          Signed in as <strong>{firebaseUser.email || firebaseUser.uid}</strong>
        </p>
      ) : null}

      {aboutError ? <div className="camchat-alert camchat-alert--error">{aboutError}</div> : null}
      {aboutSuccess ? <div className="camchat-alert camchat-alert--ok">{aboutSuccess}</div> : null}

      <section className="camchat-card">
        <h2 className="camchat-card__title">Mission &amp; vision</h2>
        <label className="camchat-label" htmlFor="cc-mission">
          Mission
        </label>
        <textarea
          id="cc-mission"
          className="camchat-textarea"
          rows={4}
          value={aboutState.mission}
          onChange={(e) => setAboutState((s) => ({ ...s, mission: e.target.value }))}
          disabled={!aboutLoaded}
        />
        <label className="camchat-label" htmlFor="cc-vision">
          Vision
        </label>
        <textarea
          id="cc-vision"
          className="camchat-textarea"
          rows={3}
          value={aboutState.vision}
          onChange={(e) => setAboutState((s) => ({ ...s, vision: e.target.value }))}
          disabled={!aboutLoaded}
        />
      </section>

      <section className="camchat-card">
        <h2 className="camchat-card__title">Founder</h2>
        <div className="camchat-founderRow">
          <div className="camchat-founderPhoto">
            {aboutState.founderPhotoUrl ? (
              <img className="camchat-founderPhotoImg" src={aboutState.founderPhotoUrl} alt="" />
            ) : (
              <div className="camchat-founderPhotoPlaceholder">No photo</div>
            )}
            <button
              type="button"
              className="camchat-btn camchat-btn--secondary camchat-btn--small"
              disabled={!firebaseUser || !!busyAbout || !aboutLoaded}
              onClick={() => founderFileRef.current?.click()}
            >
              {busyAbout === 'upload-founder' ? 'Uploading…' : 'Choose & crop photo'}
            </button>
          </div>
          <div className="camchat-founderFields">
            <label className="camchat-label" htmlFor="cc-fn">
              Name
            </label>
            <input
              id="cc-fn"
              className="camchat-input"
              value={aboutState.founderName}
              onChange={(e) => setAboutState((s) => ({ ...s, founderName: e.target.value }))}
              disabled={!aboutLoaded}
            />
            <label className="camchat-label" htmlFor="cc-ft">
              Title
            </label>
            <input
              id="cc-ft"
              className="camchat-input"
              value={aboutState.founderTitle}
              onChange={(e) => setAboutState((s) => ({ ...s, founderTitle: e.target.value }))}
              disabled={!aboutLoaded}
            />
            <label className="camchat-label" htmlFor="cc-fb">
              Bio
            </label>
            <textarea
              id="cc-fb"
              className="camchat-textarea"
              rows={4}
              value={aboutState.founderBio}
              onChange={(e) => setAboutState((s) => ({ ...s, founderBio: e.target.value }))}
              disabled={!aboutLoaded}
            />
          </div>
        </div>
      </section>

      <section className="camchat-card">
        <div className="camchat-teamCardTop">
          <span className="camchat-teamCardTitle">Team members</span>
          <div className="camchat-teamCardActions">
            <button type="button" className="camchat-btn camchat-btn--secondary camchat-btn--small" onClick={addTeamMember} disabled={!aboutLoaded}>
              Add member
            </button>
          </div>
        </div>
        {aboutState.teamMembers.length === 0 ? (
          <p className="camchat-card__desc" style={{ marginBottom: 0 }}>
            No team rows yet. Add a member, then save.
          </p>
        ) : null}
        {aboutState.teamMembers.map((m) => (
          <div key={m.id} className="camchat-teamCard">
            <div className="camchat-teamPhotoRow">
              {m.photoUrl ? (
                <img className="camchat-teamThumb" src={m.photoUrl} alt="" />
              ) : (
                <div className="camchat-teamThumb camchat-teamThumb--empty">Photo</div>
              )}
              <div>
                <button
                  type="button"
                  className="camchat-btn camchat-btn--secondary camchat-btn--small"
                  disabled={!firebaseUser || !!busyAbout || !aboutLoaded}
                  onClick={() => {
                    teamPickIdRef.current = m.id;
                    teamFileRef.current?.click();
                  }}
                >
                  {busyAbout === `upload-${m.id}` ? 'Uploading…' : 'Choose & crop'}
                </button>
              </div>
            </div>
            <label className="camchat-label">Name</label>
            <input
              className="camchat-input"
              value={m.name}
              onChange={(e) => updateTeamMember(m.id, { name: e.target.value })}
              disabled={!aboutLoaded}
            />
            <label className="camchat-label">Role</label>
            <input
              className="camchat-input"
              value={m.role}
              onChange={(e) => updateTeamMember(m.id, { role: e.target.value })}
              disabled={!aboutLoaded}
            />
            <label className="camchat-label">Bio</label>
            <textarea
              className="camchat-textarea"
              rows={3}
              value={m.bio}
              onChange={(e) => updateTeamMember(m.id, { bio: e.target.value })}
              disabled={!aboutLoaded}
            />
            <button
              type="button"
              className="camchat-btn camchat-btn--ghost camchat-btn--small"
              onClick={() => removeTeamMember(m.id)}
              disabled={!aboutLoaded}
            >
              Remove member
            </button>
          </div>
        ))}
        <div className="camchat-aboutSaveRow">
          <button
            type="button"
            className="camchat-btn camchat-btn--primary"
            disabled={!firebaseUser || !!busyAbout || !aboutLoaded}
            onClick={saveCamChatAbout}
          >
            {busyAbout === 'save' ? 'Saving…' : 'Save About page'}
          </button>
        </div>
      </section>
    </div>
  );
}

export default CeoManageCamChatAbout;
