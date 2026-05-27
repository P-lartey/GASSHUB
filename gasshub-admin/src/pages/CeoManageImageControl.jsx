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
import './CeoManageImageControl.css';
import ImageCropperModal from '../components/ImageCropperModal';
import '../components/ImageCropperModal.css';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';

const MAX_IMAGE_MB = 6;
const CATEGORY_OPTIONS = [
  { key: 'dashboard.skill_development_card', label: 'Skill Development Card Image' },
  { key: 'career.page_hero', label: 'Career Page Image' },
  { key: 'dashboard.feature_card', label: 'Dashboard Feature Image' },
  { key: 'dashboard.feature_button', label: 'Feature Button Image' },
  { key: 'learning.banner', label: 'Learning Materials Banner' },
  { key: 'department.statistics', label: 'Statistics Department Image' },
  { key: 'department.actuarial_science', label: 'Actuarial Department Image' },
  { key: 'department.mathematics', label: 'Mathematics Department Image' },
  { key: 'level.image', label: 'Level Image' },
  { key: 'homepage.promo_banner', label: 'Homepage Promo Banner' },
  { key: 'homepage.advertisement_banner', label: 'Advertisement Banner' },
  { key: 'dashboard.course_materials_button', label: 'Feature Button Image - Course Materials' },
  { key: 'dashboard.career_button', label: 'Feature Button Image - Career' },
  { key: 'dashboard.updates_button', label: 'Feature Button Image - Updates' },
  { key: 'dashboard.chat_button', label: 'Feature Button Image - Chat' },
];

function validateImage(file) {
  if (!file) return 'Please choose an image.';
  if (!file.type?.startsWith('image/')) return 'File must be an image.';
  const mb = file.size / 1024 / 1024;
  if (mb > MAX_IMAGE_MB) return `Image is too large. Max ${MAX_IMAGE_MB}MB.`;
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

function CeoManageImageControl() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editing, setEditing] = useState(null);
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [croppedImage, setCroppedImage] = useState(null); // { blob, fileName }
  const [showCrop, setShowCrop] = useState(false);
  const fileInputRef = useRef(null);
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
    const q = query(collection(db, 'image_control'), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load images');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const reset = () => {
    setEditing(null);
    setCategory('');
    setTitle('');
    setFile(null);
    setCroppedImage(null);
    setShowCrop(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startEdit = (row) => {
    setEditing(row);
    setCategory(row.category || '');
    setTitle(row.title || '');
    setFile(null);
    setCroppedImage(null);
    setShowCrop(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError('');
    setSuccess('');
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

  const upsert = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!category.trim()) {
      setError('Please select a predefined category.');
      return;
    }
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!editing && !file) {
      setError('Please choose an image.');
      return;
    }
    if (file) {
      const validation = validateImage(file);
      if (validation) {
        setError(validation);
        return;
      }
    }

    setIsSaving(true);
    try {
      let id = editing?.id;
      let existingStoragePath = editing?.storagePath || '';
      let imageUrl = editing?.imageUrl || '';

      if (!id) {
        const docRef = await addDoc(collection(db, 'image_control'), {
          category: category.trim(),
          title: title.trim(),
          imageUrl: '',
          storagePath: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        id = docRef.id;
        await updateDoc(doc(db, 'image_control', id), { imageId: id, updatedAt: serverTimestamp() });
      } else {
        await updateDoc(doc(db, 'image_control', id), {
          category: category.trim(),
          title: title.trim(),
          updatedAt: serverTimestamp(),
        });
      }

      if (file) {
        const uploadFile = croppedImage?.blob
          ? new File([croppedImage.blob], croppedImage.fileName || 'image.jpg', { type: 'image/jpeg' })
          : file;
        const storagePath = `ceoManage/image_control/${id}/${Date.now()}_${uploadFile.name}`;
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, uploadFile);
        imageUrl = await getDownloadURL(fileRef);
        await updateDoc(doc(db, 'image_control', id), {
          imageUrl,
          storagePath,
          updatedAt: serverTimestamp(),
        });
        await safeDeleteStoragePath(existingStoragePath);
      }

      setSuccess(editing ? '✅ Image updated.' : '✅ Image saved.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.image_branding,
        title: title.trim() || 'App imagery',
        body: `${category || 'image_control'} updated`.slice(0, 160),
      });
      reset();
    } catch (err) {
      setError(err?.message || 'Failed to save image.');
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async (row) => {
    const ok = window.confirm(`Delete "${row.title || 'this image'}"? This cannot be undone.`);
    if (!ok) return;
    setError('');
    setSuccess('');
    try {
      await safeDeleteStoragePath(row.storagePath);
      await deleteDoc(doc(db, 'image_control', row.id));
      setSuccess('🗑️ Image deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete image.');
    }
  };

  return (
    <div className={`ceo-img-page admin-subpage ${darkMode ? 'ceo-img-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">Image Control System</h1>
        <p className="admin-subpage__subtitle">
          Upload images by category so the app can fetch them dynamically (feature buttons, level images, promos, etc.).
        </p>
      </header>

      <div className="ceo-img-grid">
        <section className="ceo-img-card">
          <h2 className="ceo-img-card__title">{editing ? 'Edit image record' : 'Upload image'}</h2>
          {error && <div className="ceo-alert ceo-alert--error">{error}</div>}
          {success && <div className="ceo-alert ceo-alert--success">{success}</div>}

          <form onSubmit={upsert} className="ceo-form">
            <label>
              Category *
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">Select category</option>
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="ceo-form__hint">Categories are predefined to prevent mistakes.</div>
            </label>
            <label>
              Title *
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Course Materials Button" />
            </label>
            <label>
              Image {editing ? '(optional replace)' : '*'}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              />
              <div className="ceo-form__hint">Images up to {MAX_IMAGE_MB}MB</div>
            </label>

            {previewUrl && (
              <div className="ceo-preview">
                <img src={previewUrl} alt="Preview" className="ceo-preview__media" />
              </div>
            )}

            <div className="ceo-form__actions">
              {editing ? (
                <button type="button" className="btn-secondary" onClick={reset} disabled={isSaving}>
                  Cancel edit
                </button>
              ) : (
                <button type="button" className="btn-secondary" onClick={reset} disabled={isSaving}>
                  Reset
                </button>
              )}
              <button type="submit" className="btn-primary" disabled={isSaving}>
                {isSaving ? 'Saving…' : editing ? 'Update' : 'Save'}
              </button>
            </div>
          </form>
        </section>

        <section className="ceo-img-card">
          <h2 className="ceo-img-card__title">Saved images</h2>
          {loading && <p className="ceo-muted">Loading…</p>}
          {!loading && items.length === 0 && <p className="ceo-muted">No images yet.</p>}

          {!loading && items.length > 0 && (
            <div className="ceo-table-wrap">
              <table className="ceo-table">
                <thead>
                  <tr>
                    <th>Preview</th>
                    <th>Category</th>
                    <th>Title</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        {row.imageUrl ? (
                          <img
                            src={row.imageUrl}
                            alt=""
                            className="ceo-thumb"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="ceo-muted">—</span>
                        )}
                      </td>
                      <td className="ceo-mono">
                        {CATEGORY_OPTIONS.find((c) => c.key === row.category)?.label || row.category || '—'}
                      </td>
                      <td>
                        <div className="ceo-title">{row.title || '—'}</div>
                        <div className="ceo-sub ceo-mono">{row.imageId || row.id}</div>
                      </td>
                      <td className="ceo-actions">
                        <button type="button" className="btn-secondary btn-xs" onClick={() => startEdit(row)}>
                          Edit
                        </button>
                        <button type="button" className="btn-danger btn-xs" onClick={() => remove(row)}>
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
        title="Crop image"
        aspect={1}
        onClose={() => setShowCrop(false)}
        onConfirm={({ blob, fileName }) => {
          setCroppedImage({ blob, fileName });
          setShowCrop(false);
        }}
      />
    </div>
  );
}

export default CeoManageImageControl;

