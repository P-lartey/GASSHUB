import React, { useState } from 'react';
import { deleteDoc, doc, updateDoc, Timestamp } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../config/firebase';
import { uploadFeedHeaderImage } from '../../utils/feedHeaderUpload';
import {
  formatFirestoreRowDate,
  isValidCourseLevel,
  useCourseMaterialsByLevel,
  useFirestoreCollection,
} from '../../hooks/useFirestoreCollection';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../../utils/adminPushApi';
import './AdminManagedRecords.css';

function linesToArray(text) {
  return String(text || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function commaToArray(text) {
  return String(text || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function arrayToLines(val) {
  if (Array.isArray(val)) return val.join('\n');
  return val ? String(val) : '';
}

function arrayToComma(val) {
  if (Array.isArray(val)) return val.join(', ');
  return val ? String(val) : '';
}

async function safeDeleteStorageCourseMaterial(storagePath) {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, `courseMaterials/${storagePath}`));
  } catch (e) {
    if (e?.code !== 'storage/object-not-found') {
      console.warn('Storage delete:', e);
    }
  }
}

export function LearningMaterialsRecords({ level = '', departmentId = '' }) {
  const { items, loading, error } = useCourseMaterialsByLevel(level, departmentId);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});
  const [replaceFile, setReplaceFile] = useState(null);

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setReplaceFile(null);
    setForm({
      materialType: row.materialType || 'pdf',
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      const refDoc = doc(db, 'courseMaterials', editing.id);
      if (replaceFile) {
        const base = `${editing.level}/${editing.semester}/${editing.courseCode}`;
        const newPath = `${base}/${Date.now()}_${replaceFile.name}`;
        const fileRef = ref(storage, `courseMaterials/${newPath}`);
        await uploadBytes(fileRef, replaceFile);
        const fileUrl = await getDownloadURL(fileRef);
        await safeDeleteStorageCourseMaterial(editing.storagePath);
        await updateDoc(refDoc, {
          materialType: form.materialType,
          fileUrl,
          fileName: replaceFile.name,
          fileSize: replaceFile.size,
          storagePath: newPath,
          uploadedAt: Timestamp.now(),
          timestamp: Timestamp.now(),
        });
        notifyAdminFeedPush({
          region: ADMIN_PUSH_REGION.course_materials,
          title: 'New course file',
          body: `${editing.courseCode || ''} · ${replaceFile.name}`.trim() || 'Learning material updated',
        });
      } else {
        await updateDoc(refDoc, {
          materialType: form.materialType,
          timestamp: Timestamp.now(),
        });
        notifyAdminFeedPush({
          region: ADMIN_PUSH_REGION.course_materials,
          title: 'Course material updated',
          body: `${editing.courseCode || ''} · ${editing.fileName || 'Material'}`.trim(),
        });
      }
      setEditing(null);
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete “${row.title || row.fileName || 'this item'}”? This cannot be undone.`)) return;
    try {
      await safeDeleteStorageCourseMaterial(row.storagePath);
      await deleteDoc(doc(db, 'courseMaterials', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  const levelOk = isValidCourseLevel(level);

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Uploaded learning materials{levelOk ? ` — Level ${level}` : ''}</h2>
      <p className="admin-managed__hint">
        Firestore: <code>courseMaterials</code> · Files under Storage <code>courseMaterials/…</code>
        {levelOk
          ? ` · Showing level ${level}${departmentId ? ' within selected program.' : ' (from the passcode screen).'}` 
          : ' · Open this page from the dashboard with a level selected so the URL includes ?level=100|200|300|400.'}
      </p>
      {!levelOk && (
        <div className="admin-managed__banner">
          No level in the URL. Go back to the dashboard, choose Learning Materials, pick a level, enter the code — then this
          list will show only that level&apos;s files.
        </div>
      )}
      {error && <div className="admin-managed__banner">{error}</div>}
      {levelOk && loading && <p className="admin-managed__empty">Loading…</p>}
      {levelOk && !loading && items.length === 0 && <p className="admin-managed__empty">No materials for level {level} yet.</p>}
      {levelOk && !loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Course</th>
                <th>Type / file</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.fileName || '—'}</td>
                  <td className="admin-managed-table__cell-muted">
                    {[row.courseCode, row.level, row.semester].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="admin-managed-table__cell-muted">
                    {(row.materialType || '').toUpperCase()} · {row.fileName || '—'}
                  </td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && setEditing(null)}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit learning material</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              <div className="form-group">
                <label>Material type</label>
                <select
                  value={form.materialType}
                  onChange={(e) => setForm({ ...form, materialType: e.target.value })}
                >
                  {['pdf', 'doc', 'docx', 'ppt', 'pptx', 'video', 'other'].map((t) => (
                    <option key={t} value={t}>
                      {t.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Replace file (optional)</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.mp4,.mov,.avi"
                  onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                />
                <p className="admin-managed__hint" style={{ marginTop: '0.35rem' }}>
                  Current: {editing.fileName || '—'}
                </p>
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export function InternshipRecords() {
  const { items, loading, error } = useFirestoreCollection('internshipBoard');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});
  const [headerImageFile, setHeaderImageFile] = useState(null);

  const dismissEdit = () => {
    setEditing(null);
    setHeaderImageFile(null);
  };

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setHeaderImageFile(null);
    setForm({
      title: row.title || '',
      company: row.company || '',
      location: row.location || '',
      category: row.category || 'Data Science',
      description: row.description || '',
      requirements: arrayToLines(row.requirements),
      duration: row.duration || '',
      stipend: row.stipend || '',
      applyLink: row.applyLink || '',
      deadline: row.deadline || '',
      headerImage: row.headerImage || '',
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      let headerImage = form.headerImage || '';
      if (headerImageFile) {
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'internshipBoard');
      }
      await updateDoc(doc(db, 'internshipBoard', editing.id), {
        title: form.title,
        company: form.company,
        location: form.location,
        category: form.category,
        description: form.description,
        requirements: linesToArray(form.requirements),
        duration: form.duration,
        stipend: form.stipend,
        applyLink: form.applyLink,
        deadline: form.deadline,
        headerImage,
        timestamp: Timestamp.now(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.internship_board,
        title: form.title,
        body: [form.company, form.location].filter(Boolean).join(' · ') || 'Internship updated',
      });
      dismissEdit();
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete internship “${row.title || 'item'}”?`)) return;
    try {
      await deleteDoc(doc(db, 'internshipBoard', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Posted internships</h2>
      <p className="admin-managed__hint">Firestore: <code>internshipBoard</code></p>
      {error && <div className="admin-managed__banner">{error}</div>}
      {loading && <p className="admin-managed__empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="admin-managed__empty">No internships yet.</p>}
      {!loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Company</th>
                <th>Category</th>
                <th>Deadline</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.title || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.company || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.category || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.deadline || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && dismissEdit()}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit internship</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              {[
                ['title', 'Title'],
                ['company', 'Company'],
                ['location', 'Location'],
              ].map(([k, label]) => (
                <div className="form-group" key={k}>
                  <label>{label}</label>
                  <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required />
                </div>
              ))}
              <div className="form-group">
                <label>Category</label>
                <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Requirements (one per line)</label>
                <textarea value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
              </div>
              {[
                ['duration', 'Duration'],
                ['stipend', 'Stipend'],
                ['applyLink', 'Application link'],
                ['deadline', 'Deadline'],
              ].map(([k, label]) => (
                <div className="form-group" key={k}>
                  <label>{label}</label>
                  <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                </div>
              ))}
              <div className="form-group">
                <label>Header image (optional)</label>
                {form.headerImage ? (
                  <div style={{ marginBottom: 8 }}>
                    <img
                      src={form.headerImage}
                      alt=""
                      style={{ maxHeight: 72, borderRadius: 6, border: '1px solid #ccc' }}
                    />
                  </div>
                ) : null}
                <input type="file" accept="image/*" onChange={(e) => setHeaderImageFile(e.target.files?.[0] || null)} />
                {headerImageFile ? (
                  <p style={{ fontSize: 12, marginTop: 6 }}>New file: {headerImageFile.name}</p>
                ) : null}
                {form.headerImage ? (
                  <button
                    type="button"
                    className="admin-managed-btn"
                    style={{ marginTop: 8 }}
                    onClick={() => setForm({ ...form, headerImage: '' })}
                  >
                    Remove header image
                  </button>
                ) : null}
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={dismissEdit}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export function JobRecords() {
  const { items, loading, error } = useFirestoreCollection('jobOpportunities');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});
  const [headerImageFile, setHeaderImageFile] = useState(null);

  const dismissEdit = () => {
    setEditing(null);
    setHeaderImageFile(null);
  };

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setHeaderImageFile(null);
    setForm({
      title: row.title || '',
      company: row.company || '',
      location: row.location || '',
      job_type: row.job_type || 'full-time',
      experience_level: row.experience_level || 'entry',
      salary_range: row.salary_range || '',
      description: row.description || '',
      requirements: arrayToLines(row.requirements),
      benefits: arrayToLines(row.benefits),
      applyLink: row.applyLink || '',
      deadline: row.deadline || '',
      department_preference: arrayToComma(row.department_preference),
      headerImage: row.headerImage || '',
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      let headerImage = form.headerImage || '';
      if (headerImageFile) {
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'jobOpportunities');
      }
      await updateDoc(doc(db, 'jobOpportunities', editing.id), {
        title: form.title,
        company: form.company,
        location: form.location,
        job_type: form.job_type,
        experience_level: form.experience_level,
        salary_range: form.salary_range,
        description: form.description,
        requirements: linesToArray(form.requirements),
        benefits: linesToArray(form.benefits),
        applyLink: form.applyLink,
        deadline: form.deadline,
        department_preference: commaToArray(form.department_preference),
        headerImage,
        timestamp: Timestamp.now(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.job_opportunities,
        title: form.title,
        body: [form.company, form.location].filter(Boolean).join(' · ') || 'Job posting updated',
      });
      dismissEdit();
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete job “${row.title || 'item'}”?`)) return;
    try {
      await deleteDoc(doc(db, 'jobOpportunities', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Posted jobs</h2>
      <p className="admin-managed__hint">Firestore: <code>jobOpportunities</code></p>
      {error && <div className="admin-managed__banner">{error}</div>}
      {loading && <p className="admin-managed__empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="admin-managed__empty">No jobs yet.</p>}
      {!loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Company</th>
                <th>Type</th>
                <th>Deadline</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.title || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.company || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.job_type || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.deadline || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && dismissEdit()}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit job</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              {[
                ['title', 'Title'],
                ['company', 'Company'],
                ['location', 'Location'],
              ].map(([k, label]) => (
                <div className="form-group" key={k}>
                  <label>{label}</label>
                  <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required />
                </div>
              ))}
              <div className="form-group">
                <label>Job type</label>
                <select value={form.job_type} onChange={(e) => setForm({ ...form, job_type: e.target.value })}>
                  {['full-time', 'part-time', 'contract', 'internship'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Experience level</label>
                <select
                  value={form.experience_level}
                  onChange={(e) => setForm({ ...form, experience_level: e.target.value })}
                >
                  {['entry', 'mid', 'senior', 'executive'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Salary range</label>
                <input value={form.salary_range} onChange={(e) => setForm({ ...form, salary_range: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Requirements (one per line)</label>
                <textarea value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Benefits (one per line)</label>
                <textarea value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Application link</label>
                <input value={form.applyLink} onChange={(e) => setForm({ ...form, applyLink: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Deadline</label>
                <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Department preference (comma-separated)</label>
                <input
                  value={form.department_preference}
                  onChange={(e) => setForm({ ...form, department_preference: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Header image (optional)</label>
                {form.headerImage ? (
                  <div style={{ marginBottom: 8 }}>
                    <img
                      src={form.headerImage}
                      alt=""
                      style={{ maxHeight: 72, borderRadius: 6, border: '1px solid #ccc' }}
                    />
                  </div>
                ) : null}
                <input type="file" accept="image/*" onChange={(e) => setHeaderImageFile(e.target.files?.[0] || null)} />
                {headerImageFile ? (
                  <p style={{ fontSize: 12, marginTop: 6 }}>New file: {headerImageFile.name}</p>
                ) : null}
                {form.headerImage ? (
                  <button
                    type="button"
                    className="admin-managed-btn"
                    style={{ marginTop: 8 }}
                    onClick={() => setForm({ ...form, headerImage: '' })}
                  >
                    Remove header image
                  </button>
                ) : null}
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={dismissEdit}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export function AnnouncementRecords() {
  const { items, loading, error } = useFirestoreCollection('announcements');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});
  const [headerImageFile, setHeaderImageFile] = useState(null);

  const dismissEdit = () => {
    setEditing(null);
    setHeaderImageFile(null);
  };

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setHeaderImageFile(null);
    setForm({
      title: row.title || '',
      content: row.content || '',
      category: row.category || 'general',
      priority: row.priority || 'medium',
      author_name: row.author_name || '',
      target_audience: row.target_audience || 'all',
      headerImage: row.headerImage || '',
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      let headerImage = form.headerImage || '';
      if (headerImageFile) {
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'announcements');
      }
      await updateDoc(doc(db, 'announcements', editing.id), {
        title: form.title,
        content: form.content,
        category: form.category,
        priority: form.priority,
        author_name: form.author_name,
        target_audience: form.target_audience,
        is_pinned: form.priority === 'emergency',
        headerImage,
        timestamp: Timestamp.now(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.announcements,
        title: form.title,
        body: (form.content || '').slice(0, 160) || 'Announcement updated',
      });
      dismissEdit();
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete announcement “${row.title || 'item'}”?`)) return;
    try {
      await deleteDoc(doc(db, 'announcements', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Announcements</h2>
      <p className="admin-managed__hint">Firestore: <code>announcements</code></p>
      {error && <div className="admin-managed__banner">{error}</div>}
      {loading && <p className="admin-managed__empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="admin-managed__empty">No announcements yet.</p>}
      {!loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.title || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.category || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.priority || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && dismissEdit()}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit announcement</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              <div className="form-group">
                <label>Title</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Content</label>
                <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={6} required />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {['general', 'academic', 'urgent', 'event'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {['low', 'medium', 'high', 'emergency'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Author name</label>
                <input value={form.author_name} onChange={(e) => setForm({ ...form, author_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Target audience</label>
                <select value={form.target_audience} onChange={(e) => setForm({ ...form, target_audience: e.target.value })}>
                  {['all', 'students', 'lecturers'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Header image (optional)</label>
                {form.headerImage ? (
                  <div style={{ marginBottom: 8 }}>
                    <img
                      src={form.headerImage}
                      alt=""
                      style={{ maxHeight: 72, borderRadius: 6, border: '1px solid #ccc' }}
                    />
                  </div>
                ) : null}
                <input type="file" accept="image/*" onChange={(e) => setHeaderImageFile(e.target.files?.[0] || null)} />
                {headerImageFile ? (
                  <p style={{ fontSize: 12, marginTop: 6 }}>New file: {headerImageFile.name}</p>
                ) : null}
                {form.headerImage ? (
                  <button
                    type="button"
                    className="admin-managed-btn"
                    style={{ marginTop: 8 }}
                    onClick={() => setForm({ ...form, headerImage: '' })}
                  >
                    Remove header image
                  </button>
                ) : null}
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={dismissEdit}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export function SkillDevelopmentRecords() {
  const { items, loading, error } = useFirestoreCollection('skillDevelopment');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setForm({
      title: row.title || '',
      platform: row.platform || '',
      description: row.description || '',
      link: row.link || '',
      duration: row.duration || '',
      level: row.level || 'Beginner',
      is_free: !!row.is_free,
      cost: row.cost || '',
      added_date: row.added_date || new Date().toISOString().split('T')[0],
      is_active: row.is_active !== false,
      featured: !!row.featured,
      categoryText: arrayToComma(row.category),
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      const cats = commaToArray(form.categoryText);
      if (cats.length === 0) {
        setModalErr('Add at least one category (comma-separated).');
        setSaving(false);
        return;
      }
      await updateDoc(doc(db, 'skillDevelopment', editing.id), {
        title: form.title,
        platform: form.platform,
        category: cats,
        description: form.description,
        link: form.link,
        duration: form.duration,
        level: form.level,
        is_free: form.is_free,
        cost: form.cost,
        added_date: form.added_date,
        is_active: form.is_active,
        featured: form.featured,
        timestamp: Timestamp.now(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.skill_development,
        title: form.title,
        body: [form.platform, form.level].filter(Boolean).join(' · ') || 'Skill resource updated',
      });
      setEditing(null);
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete skill resource “${row.title || 'item'}”?`)) return;
    try {
      await deleteDoc(doc(db, 'skillDevelopment', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Skill development entries</h2>
      <p className="admin-managed__hint">Firestore: <code>skillDevelopment</code></p>
      {error && <div className="admin-managed__banner">{error}</div>}
      {loading && <p className="admin-managed__empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="admin-managed__empty">No entries yet.</p>}
      {!loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Platform</th>
                <th>Level</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.title || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.platform || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{row.level || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && setEditing(null)}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit skill development</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              <div className="form-group">
                <label>Title</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Platform</label>
                <input value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Categories (comma-separated)</label>
                <input value={form.categoryText} onChange={(e) => setForm({ ...form, categoryText: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Link</label>
                <input type="url" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Duration</label>
                <input value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Level</label>
                <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                  {['Beginner', 'Intermediate', 'Advanced'].map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Added date</label>
                <input type="date" value={form.added_date} onChange={(e) => setForm({ ...form, added_date: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Cost</label>
                <input value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} disabled={form.is_free} />
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={form.is_free}
                    onChange={(e) => setForm({ ...form, is_free: e.target.checked })}
                  />{' '}
                  Free
                </label>
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />{' '}
                  Active
                </label>
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />{' '}
                  Featured
                </label>
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export function ResumeBuildingRecords() {
  const { items, loading, error } = useFirestoreCollection('resumeBuilding');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [form, setForm] = useState({});

  const openEdit = (row) => {
    setEditing(row);
    setModalErr('');
    setForm({
      type: row.type || 'video',
      title: row.title || '',
      description: row.description || '',
      url: row.url || '',
      category: row.category || '',
      duration: row.duration || '',
      author: row.author || '',
      language: row.language || 'English',
      file_url: row.file_url || '',
      is_active: row.is_active !== false,
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setModalErr('');
    try {
      await updateDoc(doc(db, 'resumeBuilding', editing.id), {
        type: form.type,
        title: form.title,
        description: form.description,
        url: form.url,
        category: form.category,
        duration: form.duration,
        author: form.author,
        language: form.language,
        file_url: form.file_url,
        is_active: form.is_active,
        timestamp: Timestamp.now(),
      });
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.resume_building,
        title: form.title,
        body: `${form.type || 'resource'} · ${form.author || ''}`.trim(),
      });
      setEditing(null);
    } catch (err) {
      setModalErr(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete resume resource “${row.title || 'item'}”?`)) return;
    try {
      await deleteDoc(doc(db, 'resumeBuilding', row.id));
    } catch (err) {
      window.alert(err.message || 'Delete failed');
    }
  };

  const typeLabel = (row) => (row.type ? String(row.type).toUpperCase() : '—');

  return (
    <section className="admin-managed">
      <h2 className="admin-managed__title">Resume building resources</h2>
      <p className="admin-managed__hint">Firestore: <code>resumeBuilding</code></p>
      {error && <div className="admin-managed__banner">{error}</div>}
      {loading && <p className="admin-managed__empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="admin-managed__empty">No resources yet.</p>}
      {!loading && items.length > 0 && (
        <div className="admin-managed__scroll">
          <table className="admin-managed-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Link / file</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td className="admin-managed-table__cell-title">{row.title || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{typeLabel(row)}</td>
                  <td className="admin-managed-table__cell-muted">{row.url || row.file_url || '—'}</td>
                  <td className="admin-managed-table__cell-muted">{formatFirestoreRowDate(row)}</td>
                  <td>
                    <div className="admin-managed-table__actions">
                      <button type="button" className="admin-managed-btn" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                      <button type="button" className="admin-managed-btn admin-managed-btn--danger" onClick={() => remove(row)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="admin-managed-overlay" onClick={() => !saving && setEditing(null)}>
          <div className="admin-managed-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit resume resource</h3>
            {modalErr && <div className="admin-managed-modal__err">{modalErr}</div>}
            <form onSubmit={save}>
              <div className="form-group">
                <label>Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {['video', 'tool', 'template'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Title</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>URL</label>
                <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
              </div>
              <div className="form-group">
                <label>File URL</label>
                <input value={form.file_url} onChange={(e) => setForm({ ...form, file_url: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Category</label>
                <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Duration</label>
                <input value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Author</label>
                <input value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Language</label>
                <input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} />
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />{' '}
                  Active
                </label>
              </div>
              <div className="admin-managed-modal__actions">
                <button type="button" className="btn-cancel" disabled={saving} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
