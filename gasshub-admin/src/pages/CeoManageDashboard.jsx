import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageDashboard.css';

const SETTINGS_DEFAULTS = {
  motivationQuote: 'Small progress is still progress.',
  motivationAuthor: 'GASSHUB',
  communityTitle: 'Your community',
  communitySubtitle: 'Learn together, grow together — GASSHUB keeps everyone connected.',
  continueLearningTitle: 'Continue learning',
  trendingTitle: 'Trending opportunities',
  recentUpdatesTitle: 'Recent updates',
  quickAccessTitle: 'Quick access',
};

const TARGET_OPTIONS = [
  { value: 'learning', label: 'Course Materials (learning)' },
  { value: 'careers', label: 'Career Centre' },
  { value: 'announcements', label: 'Updates / Announcements' },
  { value: 'chat', label: 'Chat' },
];

const DEFAULT_ICON_FOR_TARGET = {
  learning: 'book-outline',
  careers: 'briefcase-outline',
  announcements: 'megaphone-outline',
  chat: 'chatbubbles-outline',
};

function resolveIconKeyForRow(row) {
  const k = row.iconKey && String(row.iconKey).trim();
  if (k) return k;
  return DEFAULT_ICON_FOR_TARGET[row.targetScreen] || 'apps-outline';
}

const SEED_CARDS = [
  { title: 'Course Materials', subtitle: 'Notes, PDFs & media', iconKey: 'book-outline', targetScreen: 'learning', gradientFrom: '#161b22', gradientTo: '#161b22', displayOrder: 0, active: true },
  { title: 'Career Centre', subtitle: 'Internships & jobs', iconKey: 'briefcase-outline', targetScreen: 'careers', gradientFrom: '#161b22', gradientTo: '#161b22', displayOrder: 1, active: true },
  { title: 'Updates', subtitle: 'News & announcements', iconKey: 'megaphone-outline', targetScreen: 'announcements', gradientFrom: '#161b22', gradientTo: '#161b22', displayOrder: 2, active: true },
  { title: 'Chat', subtitle: 'Ask & collaborate', iconKey: 'chatbubbles-outline', targetScreen: 'chat', gradientFrom: '#161b22', gradientTo: '#161b22', displayOrder: 3, active: true },
];

function emptyQuickForm() {
  return {
    title: '',
    subtitle: '',
    iconKey: 'book-outline',
    targetScreen: 'learning',
    gradientFrom: '#161b22',
    gradientTo: '#161b22',
    displayOrder: 0,
    active: true,
  };
}

function CeoManageDashboard() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [settings, setSettings] = useState(SETTINGS_DEFAULTS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [quick, setQuick] = useState([]);
  const [quickLoading, setQuickLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyQuickForm());
  const [savingQuick, setSavingQuick] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'dashboard_settings', 'global'),
      (snap) => {
        if (snap.exists()) setSettings({ ...SETTINGS_DEFAULTS, ...snap.data() });
        else setSettings(SETTINGS_DEFAULTS);
        setSettingsLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load settings');
        setSettingsLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'dashboard_quick_access'), orderBy('displayOrder', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setQuick(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setQuickLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load quick access');
        setQuickLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const saveSettings = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'dashboard_settings', 'global'), { ...settings, updatedAt: serverTimestamp() }, { merge: true });
      setSuccess('Dashboard copy & section titles saved.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.dashboard,
        title: 'Home screen updated',
        body: 'Dashboard text or sections changed — open the app to see what’s new.',
      });
    } catch (err) {
      setError(err?.message || 'Save failed');
    } finally {
      setSavingSettings(false);
    }
  };

  const seedQuickAccess = async () => {
    setError('');
    setSuccess('');
    try {
      const existing = await getDocs(collection(db, 'dashboard_quick_access'));
      if (!existing.empty) {
        setError('Quick access already has items. Delete them first if you want to re-seed.');
        return;
      }
      for (const row of SEED_CARDS) {
        await addDoc(collection(db, 'dashboard_quick_access'), {
          ...row,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSuccess('Default quick access cards created.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.dashboard,
        title: 'Quick access',
        body: 'Default dashboard shortcuts were added.',
      });
    } catch (err) {
      setError(err?.message || 'Seed failed');
    }
  };

  const startEdit = (row) => {
    setEditingId(row.id);
    setForm({
      title: row.title || '',
      subtitle: row.subtitle || '',
      iconKey: resolveIconKeyForRow(row),
      targetScreen: row.targetScreen || 'learning',
      gradientFrom: row.gradientFrom || '#161b22',
      gradientTo: row.gradientTo || '#161b22',
      displayOrder: row.displayOrder ?? 0,
      active: row.active !== false,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyQuickForm());
  };

  const saveQuick = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }
    setSavingQuick(true);
    try {
      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        iconKey: (form.iconKey || '').trim() || DEFAULT_ICON_FOR_TARGET[form.targetScreen] || 'apps-outline',
        targetScreen: form.targetScreen,
        gradientFrom: form.gradientFrom,
        gradientTo: form.gradientTo,
        displayOrder: Number(form.displayOrder) || 0,
        active: Boolean(form.active),
        updatedAt: serverTimestamp(),
      };
      if (editingId) {
        await updateDoc(doc(db, 'dashboard_quick_access', editingId), payload);
        setSuccess('Quick access card updated.');
      } else {
        await addDoc(collection(db, 'dashboard_quick_access'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setSuccess('Quick access card added.');
      }
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.dashboard,
        title: form.title.trim() || 'Quick access',
        body: editingId ? 'A home screen shortcut was updated.' : 'A new shortcut was added to the home screen.',
      });
      resetForm();
    } catch (err) {
      setError(err?.message || 'Save failed');
    } finally {
      setSavingQuick(false);
    }
  };

  const removeQuick = async (row) => {
    if (!window.confirm(`Delete “${row.title}”?`)) return;
    setError('');
    try {
      await deleteDoc(doc(db, 'dashboard_quick_access', row.id));
      setSuccess('Card deleted.');
      if (editingId === row.id) resetForm();
    } catch (err) {
      setError(err?.message || 'Delete failed');
    }
  };

  const moveQuick = async (rowId, dir) => {
    const idx = quick.findIndex((x) => x.id === rowId);
    if (idx < 0) return;
    const j = dir === 'up' ? idx - 1 : idx + 1;
    if (j < 0 || j >= quick.length) return;
    const a = quick[idx];
    const b = quick[j];
    try {
      await Promise.all([
        updateDoc(doc(db, 'dashboard_quick_access', a.id), { displayOrder: b.displayOrder ?? j, updatedAt: serverTimestamp() }),
        updateDoc(doc(db, 'dashboard_quick_access', b.id), { displayOrder: a.displayOrder ?? idx, updatedAt: serverTimestamp() }),
      ]);
    } catch (err) {
      setError(err?.message || 'Reorder failed');
    }
  };

  return (
    <div className={`ceo-dash-page admin-subpage ${darkMode ? 'ceo-dash-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">Dashboard Management</h1>
        <p className="admin-subpage__subtitle">
          Home screen copy, quick access tiles, and motivational sections. Hero carousel media is managed in Dashboard Slideshow (with CTA fields).
        </p>
      </header>

      <p className="ceo-dash-link-note">
        <strong>Hero banners:</strong> upload, crop, reorder, and set CTA buttons in{' '}
        <Link to="/ceo-manage/slideshow">Dashboard Slideshow</Link>
        — the app reads the same <code>slideshow_items</code> collection.
      </p>

      {error && <div className="ceo-alert ceo-alert--error">{error}</div>}
      {success && <div className="ceo-alert ceo-alert--success">{success}</div>}

      <div className="ceo-dash-grid">
        <section className="ceo-dash-card">
          <h2 className="ceo-dash-card__title">Section titles & motivation</h2>
          {settingsLoading ? (
            <p className="ceo-muted">Loading…</p>
          ) : (
            <form onSubmit={saveSettings} className="ceo-dash-form">
              <label>
                Daily motivation quote
                <textarea value={settings.motivationQuote} onChange={(e) => setSettings((s) => ({ ...s, motivationQuote: e.target.value }))} rows={2} />
              </label>
              <label>
                Quote attribution
                <input value={settings.motivationAuthor} onChange={(e) => setSettings((s) => ({ ...s, motivationAuthor: e.target.value }))} />
              </label>
              <label>
                Community section title
                <input value={settings.communityTitle} onChange={(e) => setSettings((s) => ({ ...s, communityTitle: e.target.value }))} />
              </label>
              <label>
                Community section subtitle
                <textarea value={settings.communitySubtitle} onChange={(e) => setSettings((s) => ({ ...s, communitySubtitle: e.target.value }))} rows={2} />
              </label>
              <div className="ceo-quick-grid">
                <label>
                  “Continue learning” title
                  <input value={settings.continueLearningTitle} onChange={(e) => setSettings((s) => ({ ...s, continueLearningTitle: e.target.value }))} />
                </label>
                <label>
                  “Trending” title
                  <input value={settings.trendingTitle} onChange={(e) => setSettings((s) => ({ ...s, trendingTitle: e.target.value }))} />
                </label>
                <label>
                  “Recent updates” title
                  <input value={settings.recentUpdatesTitle} onChange={(e) => setSettings((s) => ({ ...s, recentUpdatesTitle: e.target.value }))} />
                </label>
                <label>
                  “Quick access” title
                  <input value={settings.quickAccessTitle} onChange={(e) => setSettings((s) => ({ ...s, quickAccessTitle: e.target.value }))} />
                </label>
              </div>
              <div className="ceo-form__actions">
                <button type="submit" className="btn-primary" disabled={savingSettings}>
                  {savingSettings ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="ceo-dash-card">
          <h2 className="ceo-dash-card__title">Quick access cards</h2>
          <p className="ceo-form__hint" style={{ marginBottom: 12 }}>
            Tiles use the app’s dark professional style. Set an{' '}
            <a href="https://icons.expo.fyi/" target="_blank" rel="noreferrer">
              Ionicons
            </a>{' '}
            name (e.g. book-outline). Target screen must match app navigation keys.
          </p>
          <button type="button" className="btn-secondary" onClick={seedQuickAccess} style={{ marginBottom: 14 }}>
            Seed default 4 cards (only if empty)
          </button>

          {quickLoading ? (
            <p className="ceo-muted">Loading…</p>
          ) : (
            <>
              <form onSubmit={saveQuick} className="ceo-dash-form">
                <div className="ceo-quick-grid">
                  <label>
                    Title *
                    <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
                  </label>
                  <label>
                    Subtitle
                    <input value={form.subtitle} onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))} />
                  </label>
                </div>
                <div className="ceo-quick-grid">
                  <label>
                    Icon (Ionicons name)
                    <input
                      value={form.iconKey}
                      onChange={(e) => setForm((f) => ({ ...f, iconKey: e.target.value }))}
                      placeholder="book-outline"
                    />
                  </label>
                  <label>
                    Target screen *
                    <select value={form.targetScreen} onChange={(e) => setForm((f) => ({ ...f, targetScreen: e.target.value }))}>
                      {TARGET_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="ceo-quick-grid">
                  <label>
                    Accent from (hex, optional legacy)
                    <input value={form.gradientFrom} onChange={(e) => setForm((f) => ({ ...f, gradientFrom: e.target.value }))} />
                  </label>
                  <label>
                    Accent to (hex, optional legacy)
                    <input value={form.gradientTo} onChange={(e) => setForm((f) => ({ ...f, gradientTo: e.target.value }))} />
                  </label>
                </div>
                <label>
                  Display order
                  <input type="number" value={form.displayOrder} onChange={(e) => setForm((f) => ({ ...f, displayOrder: e.target.value }))} />
                </label>
                <label className="ceo-form__row">
                  <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
                  <span>Active</span>
                </label>
                <div className="ceo-form__actions">
                  <button type="button" className="btn-secondary" onClick={resetForm} disabled={savingQuick}>
                    Clear
                  </button>
                  <button type="submit" className="btn-primary" disabled={savingQuick}>
                    {savingQuick ? 'Saving…' : editingId ? 'Update card' : 'Add card'}
                  </button>
                </div>
              </form>

              <div className="ceo-table-wrap" style={{ marginTop: 16 }}>
                <table className="ceo-table">
                  <thead>
                    <tr>
                      <th>Ionicons</th>
                      <th>Title</th>
                      <th>Target</th>
                      <th>Order</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quick.map((row, i) => (
                      <tr key={row.id}>
                        <td className="ceo-mono">{resolveIconKeyForRow(row)}</td>
                        <td>
                          <div className="ceo-title">{row.title}</div>
                          <div className="ceo-sub">{row.subtitle}</div>
                        </td>
                        <td className="ceo-mono">{row.targetScreen}</td>
                        <td className="ceo-mono">{row.displayOrder ?? i}</td>
                        <td className="ceo-actions">
                          <button type="button" className="btn-secondary btn-xs" onClick={() => moveQuick(row.id, 'up')} disabled={i === 0}>
                            ↑
                          </button>
                          <button type="button" className="btn-secondary btn-xs" onClick={() => moveQuick(row.id, 'down')} disabled={i === quick.length - 1}>
                            ↓
                          </button>
                          <button type="button" className="btn-secondary btn-xs" onClick={() => startEdit(row)}>
                            Edit
                          </button>
                          <button type="button" className="btn-danger btn-xs" onClick={() => removeQuick(row)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {quick.length === 0 && <p className="ceo-muted">No cards yet — seed defaults or add manually.</p>}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default CeoManageDashboard;
