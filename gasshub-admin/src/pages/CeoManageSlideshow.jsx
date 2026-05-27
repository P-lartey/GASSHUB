import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageSlideshow.css';
import ImageCropperModal from '../components/ImageCropperModal';
import '../components/ImageCropperModal.css';

const MAX_IMAGE_MB = 8;
const MAX_VIDEO_MB = 50;

function getMediaType(file) {
  if (!file) return null;
  if (file.type?.startsWith('video/')) return 'video';
  if (file.type?.startsWith('image/')) return 'image';
  return null;
}

function validateMedia(file) {
  const type = getMediaType(file);
  if (!type) return 'Please choose an image or video file.';

  const sizeMb = file.size / 1024 / 1024;
  if (type === 'image' && sizeMb > MAX_IMAGE_MB) {
    return `Image is too large. Max ${MAX_IMAGE_MB}MB.`;
  }
  if (type === 'video' && sizeMb > MAX_VIDEO_MB) {
    return `Video is too large. Max ${MAX_VIDEO_MB}MB.`;
  }
  return null;
}

async function safeDeleteStoragePath(storagePath) {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (e) {
    if (e?.code !== 'storage/object-not-found') {
      // eslint-disable-next-line no-console
      console.warn('Storage delete:', e);
    }
  }
}

function CeoManageSlideshow() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [activeStatus, setActiveStatus] = useState(true);
  const [file, setFile] = useState(null);
  const [croppedImage, setCroppedImage] = useState(null); // { blob, fileName }
  const [showCrop, setShowCrop] = useState(false);
  const fileInputRef = useRef(null);
  const saveLockRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const previewUrl = useMemo(() => {
    if (croppedImage?.blob) return URL.createObjectURL(croppedImage.blob);
    return file ? URL.createObjectURL(file) : '';
  }, [file, croppedImage]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    const q = query(collection(db, 'slideshow_items'), orderBy('order', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError('');
      },
      (err) => {
        setError(err.message || 'Failed to load slideshow items');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCtaLabel('');
    setCtaUrl('');
    setActiveStatus(true);
    setFile(null);
    setCroppedImage(null);
    setShowCrop(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilePick = (picked) => {
    setError('');
    setSuccess('');
    setCroppedImage(null);
    setFile(picked || null);
    if (picked && picked.type?.startsWith('image/')) {
      setShowCrop(true);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (saveLockRef.current || isSaving) return;
    setError('');
    setSuccess('');

    const fileToValidate = file;
    const validation = validateMedia(fileToValidate);
    if (validation) {
      setError(validation);
      return;
    }
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }

    saveLockRef.current = true;
    setIsSaving(true);
    try {
      const mediaType = getMediaType(fileToValidate);
      const nextOrder = items.length ? (items[items.length - 1].order ?? items.length - 1) + 1 : 0;

      const docRef = await addDoc(collection(db, 'slideshow_items'), {
        mediaUrl: '',
        mediaType,
        title: title.trim(),
        description: description.trim(),
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
        activeStatus: Boolean(activeStatus),
        order: nextOrder,
        storagePath: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const uploadFile =
        mediaType === 'image' && croppedImage?.blob
          ? new File([croppedImage.blob], croppedImage.fileName || 'slide.jpg', { type: 'image/jpeg' })
          : fileToValidate;

      const storagePath = `ceoManage/slideshow_items/${docRef.id}/${Date.now()}_${uploadFile.name}`;
      const fileRef = ref(storage, storagePath);
      await uploadBytes(fileRef, uploadFile);
      const mediaUrl = await getDownloadURL(fileRef);

      await updateDoc(doc(db, 'slideshow_items', docRef.id), {
        mediaUrl,
        storagePath,
        updatedAt: serverTimestamp(),
      });

      setSuccess('✅ Slide created successfully.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.slideshow,
        title: title.trim(),
        body: 'A new home banner or slide was published.',
      });
      resetForm();
    } catch (err) {
      setError(err?.message || 'Failed to create slide.');
    } finally {
      saveLockRef.current = false;
      setIsSaving(false);
    }
  };

  const toggleActive = async (row) => {
    setError('');
    setSuccess('');
    try {
      await updateDoc(doc(db, 'slideshow_items', row.id), {
        activeStatus: !row.activeStatus,
        updatedAt: serverTimestamp(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.slideshow,
        title: row.title || 'Slideshow',
        body: `Slide ${!row.activeStatus ? 'enabled' : 'disabled'} on the home carousel.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to update slide.');
    }
  };

  const deleteRow = async (row) => {
    const ok = window.confirm(`Delete "${row.title || 'this slide'}"? This cannot be undone.`);
    if (!ok) return;

    setError('');
    setSuccess('');
    try {
      await safeDeleteStoragePath(row.storagePath);
      await deleteDoc(doc(db, 'slideshow_items', row.id));
      setSuccess('🗑️ Slide deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete slide.');
    }
  };

  const move = async (rowId, dir) => {
    const idx = items.findIndex((x) => x.id === rowId);
    if (idx < 0) return;
    const swapWith = dir === 'up' ? idx - 1 : idx + 1;
    if (swapWith < 0 || swapWith >= items.length) return;

    const a = items[idx];
    const b = items[swapWith];

    setError('');
    setSuccess('');
    try {
      await Promise.all([
        updateDoc(doc(db, 'slideshow_items', a.id), { order: b.order ?? swapWith, updatedAt: serverTimestamp() }),
        updateDoc(doc(db, 'slideshow_items', b.id), { order: a.order ?? idx, updatedAt: serverTimestamp() }),
      ]);
    } catch (err) {
      setError(err?.message || 'Failed to reorder.');
    }
  };

  const activeCount = useMemo(() => items.filter((x) => x.activeStatus !== false).length, [items]);
  const activeQueryNote = useMemo(
    () =>
      activeCount === 0
        ? 'No active slides — the app will show an empty state.'
        : `${activeCount} active slide${activeCount === 1 ? '' : 's'} will display in the app.`,
    [activeCount]
  );

  return (
    <div className={`ceo-slideshow-page admin-subpage ${darkMode ? 'ceo-slideshow-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">Dashboard Slideshow</h1>
        <p className="admin-subpage__subtitle">{activeQueryNote}</p>
      </header>

      <div className="ceo-slideshow-grid">
        <section className="ceo-slideshow-card">
          <h2 className="ceo-slideshow-card__title">Upload new slide</h2>
          {error && <div className="ceo-alert ceo-alert--error">{error}</div>}
          {success && <div className="ceo-alert ceo-alert--success">{success}</div>}

          <form onSubmit={handleCreate} className="ceo-form">
            <label>
              Title *
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Welcome Banner" />
            </label>
            <label>
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional short description"
                rows={3}
              />
            </label>
            <label>
              CTA button label (optional)
              <input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g., Explore" />
            </label>
            <label>
              CTA link (optional)
              <input value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="https://… or app deep link" />
            </label>

            <label className="ceo-form__row">
              <input
                type="checkbox"
                checked={activeStatus}
                onChange={(e) => setActiveStatus(e.target.checked)}
              />
              <span>Active (visible in app)</span>
            </label>

            <label>
              Media (image/video) *
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              />
              <div className="ceo-form__hint">
                Images up to {MAX_IMAGE_MB}MB · Videos up to {MAX_VIDEO_MB}MB
              </div>
            </label>

            {previewUrl && (
              <div className="ceo-preview">
                {getMediaType(file) === 'video' ? (
                  <video src={previewUrl} controls className="ceo-preview__media" />
                ) : (
                  <img src={previewUrl} alt="Preview" className="ceo-preview__media" />
                )}
              </div>
            )}

            <div className="ceo-form__actions">
              <button type="button" className="btn-secondary" onClick={resetForm} disabled={isSaving}>
                Reset
              </button>
              <button type="submit" className="btn-primary" disabled={isSaving}>
                {isSaving ? 'Uploading…' : 'Create slide'}
              </button>
            </div>
          </form>
        </section>

        <section className="ceo-slideshow-card">
          <h2 className="ceo-slideshow-card__title">Current slides</h2>
          {loading && <p className="ceo-muted">Loading…</p>}
          {!loading && items.length === 0 && <p className="ceo-muted">No slides yet. Upload the first one.</p>}

          {!loading && items.length > 0 && (
            <div className="ceo-table-wrap">
              <table className="ceo-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Preview</th>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row, i) => (
                    <tr key={row.id}>
                      <td className="ceo-mono">{row.order ?? i}</td>
                      <td>
                        {row.mediaType === 'video' ? (
                          <span className="ceo-pill">VIDEO</span>
                        ) : (
                          <img
                            src={row.mediaUrl}
                            alt=""
                            className="ceo-thumb"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        )}
                      </td>
                      <td>
                        <div className="ceo-title">{row.title || '—'}</div>
                        {row.description && <div className="ceo-sub">{row.description}</div>}
                        {row.ctaLabel && <div className="ceo-sub">CTA: {row.ctaLabel}</div>}
                      </td>
                      <td className="ceo-mono">{row.mediaType || '—'}</td>
                      <td>{row.activeStatus === false ? 'Disabled' : 'Enabled'}</td>
                      <td className="ceo-actions">
                        <button
                          type="button"
                          className="btn-secondary btn-xs"
                          onClick={() => move(row.id, 'up')}
                          disabled={i === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-xs"
                          onClick={() => move(row.id, 'down')}
                          disabled={i === items.length - 1}
                        >
                          ↓
                        </button>
                        <button type="button" className="btn-secondary btn-xs" onClick={() => toggleActive(row)}>
                          {row.activeStatus === false ? 'Enable' : 'Disable'}
                        </button>
                        <button type="button" className="btn-danger btn-xs" onClick={() => deleteRow(row)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ImageCropperModal
        open={showCrop}
        file={file}
        title="Crop slideshow image"
        aspect={16 / 9}
        onClose={() => setShowCrop(false)}
        onConfirm={({ blob, fileName }) => {
          setCroppedImage({ blob, fileName });
          setShowCrop(false);
        }}
      />
    </div>
  );
}

export default CeoManageSlideshow;

