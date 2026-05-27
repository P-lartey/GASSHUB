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
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import ImageCropperModal from '../components/ImageCropperModal';
import '../components/ImageCropperModal.css';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageAbout.css';

const ABOUT_DEFAULTS = {
  heroTitle: 'About GASSHUB',
  heroDescription:
    'Empowering students with learning, opportunities, research, internships, and career development.',
  mission:
    'To connect statistics and allied students with the resources, community, and career pathways they need to thrive.',
  vision: 'A trusted, student-first platform that grows with every cohort — from coursework to career.',
  whatWeDo:
    'GASSHUB centralizes learning materials, announcements, internships, jobs, skill paths, and peer support in one modern experience.',
  platformStory:
    'Built for GASS at KNUST, GASSHUB evolves continuously through admin-managed content — so students always see what matters most.',
  statStudents: 1200,
  statResources: 450,
  statOpportunities: 85,
  statCommunity: 3200,
  contactEmail: 'gassknust26@gmail.com',
  contactWebsite: '',
  contactDepartment: 'Department of Statistics & Actuarial Science',
  contactFaculty: 'Faculty of Physical & Computational Sciences',
  contactCollege: 'College of Science',
  contactAddress: 'KNUST, PMB, Kumasi-Ghana',
  socialLinkedin: '',
  socialTiktok: '',
  socialTwitter: '',
  socialInstagram: '',
  socialDiscord: '',
  footerOrganization: 'Ghana Association of Statistics Students',
  footerSubtitle: 'KNUST Chapter',
  footerCopyright: '© 2026 GASSHUB. All rights reserved.',
  footerTagline: 'Built with passion for students',
  valueItems: [
    { key: 'innovation', title: 'Innovation', description: 'Modern tools and workflows that meet students where they are.' },
    { key: 'learning', title: 'Learning', description: 'Structured materials and guidance across levels and programs.' },
    { key: 'community', title: 'Community', description: 'A supportive network of peers, mentors, and alumni.' },
    { key: 'career', title: 'Career Growth', description: 'Internships, jobs, and skill paths aligned to real outcomes.' },
    { key: 'research', title: 'Research', description: 'Exposure to ideas, projects, and academic excellence.' },
    { key: 'collaboration', title: 'Collaboration', description: 'Working together across departments and disciplines.' },
  ],
};

const MAX_TEAM_IMAGE_MB = 4;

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

function emptyMemberForm() {
  return {
    fullName: '',
    role: '',
    bio: '',
    displayOrder: 0,
    linkedIn: '',
    twitter: '',
    instagram: '',
    website: '',
    github: '',
  };
}

function CeoManageAbout() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [page, setPage] = useState(ABOUT_DEFAULTS);
  const [pageLoading, setPageLoading] = useState(true);
  const [team, setTeam] = useState([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingPage, setSavingPage] = useState(false);

  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState(emptyMemberForm());
  const [memberFile, setMemberFile] = useState(null);
  const [croppedMemberImage, setCroppedMemberImage] = useState(null);
  const [showCrop, setShowCrop] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'about_page', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setPage({
            ...ABOUT_DEFAULTS,
            ...data,
            valueItems: Array.isArray(data.valueItems) && data.valueItems.length ? data.valueItems : ABOUT_DEFAULTS.valueItems,
          });
        } else {
          setPage(ABOUT_DEFAULTS);
        }
        setPageLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load about page');
        setPageLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'about_team_members'), orderBy('displayOrder', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setTeam(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setTeamLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load team');
        setTeamLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const setField = (key, value) => {
    setPage((p) => ({ ...p, [key]: value }));
  };

  const setValueItem = (index, field, value) => {
    setPage((p) => {
      const items = [...(p.valueItems || [])];
      items[index] = { ...items[index], [field]: value };
      return { ...p, valueItems: items };
    });
  };

  const savePage = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingPage(true);
    try {
      await setDoc(
        doc(db, 'about_page', 'global'),
        {
          ...page,
          statStudents: Number(page.statStudents) || 0,
          statResources: Number(page.statResources) || 0,
          statOpportunities: Number(page.statOpportunities) || 0,
          statCommunity: Number(page.statCommunity) || 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSuccess('About page saved. The app will update in real time.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.about_campus,
        title: 'About GassHub',
        body: (page.heroTitle || 'About page').slice(0, 160),
      });
    } catch (err) {
      setError(err?.message || 'Failed to save about page');
    } finally {
      setSavingPage(false);
    }
  };

  const resetPageForm = () => {
    setPage(ABOUT_DEFAULTS);
    setSuccess('');
    setError('');
  };

  const startAddMember = () => {
    setEditingMember(null);
    setMemberForm({ ...emptyMemberForm(), displayOrder: team.length });
    setMemberFile(null);
    setCroppedMemberImage(null);
    setShowCrop(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startEditMember = (row) => {
    setEditingMember(row);
    setMemberForm({
      fullName: row.fullName || '',
      role: row.role || '',
      bio: row.bio || '',
      displayOrder: row.displayOrder ?? 0,
      linkedIn: row.linkedIn || '',
      twitter: row.twitter || '',
      instagram: row.instagram || '',
      website: row.website || '',
      github: row.github || '',
    });
    setMemberFile(null);
    setCroppedMemberImage(null);
    setShowCrop(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleMemberFile = (f) => {
    setMemberFile(f || null);
    setCroppedMemberImage(null);
    if (f && f.type?.startsWith('image/')) setShowCrop(true);
  };

  const saveMember = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!memberForm.fullName.trim() || !memberForm.role.trim()) {
      setError('Team member name and role are required.');
      return;
    }
    if (!editingMember && !croppedMemberImage?.blob && !memberFile) {
      setError('Please add a profile image for new members.');
      return;
    }

    setSavingMember(true);
    try {
      let id = editingMember?.id;
      let storagePathExisting = editingMember?.storagePath || '';

      if (!id) {
        const refDoc = await addDoc(collection(db, 'about_team_members'), {
          fullName: memberForm.fullName.trim(),
          role: memberForm.role.trim(),
          bio: memberForm.bio.trim(),
          displayOrder: Number(memberForm.displayOrder) || 0,
          linkedIn: memberForm.linkedIn.trim(),
          twitter: memberForm.twitter.trim(),
          instagram: memberForm.instagram.trim(),
          website: memberForm.website.trim(),
          github: memberForm.github.trim(),
          imageUrl: '',
          storagePath: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        id = refDoc.id;
      } else {
        await updateDoc(doc(db, 'about_team_members', id), {
          fullName: memberForm.fullName.trim(),
          role: memberForm.role.trim(),
          bio: memberForm.bio.trim(),
          displayOrder: Number(memberForm.displayOrder) || 0,
          linkedIn: memberForm.linkedIn.trim(),
          twitter: memberForm.twitter.trim(),
          instagram: memberForm.instagram.trim(),
          website: memberForm.website.trim(),
          github: memberForm.github.trim(),
          updatedAt: serverTimestamp(),
        });
      }

      const uploadSource =
        croppedMemberImage?.blob
          ? new File([croppedMemberImage.blob], croppedMemberImage.fileName || 'profile.jpg', { type: 'image/jpeg' })
          : memberFile;

      if (uploadSource) {
        const mb = uploadSource.size / 1024 / 1024;
        if (mb > MAX_TEAM_IMAGE_MB) {
          throw new Error(`Image too large (max ${MAX_TEAM_IMAGE_MB}MB)`);
        }
        const storagePath = `ceoManage/about_team_members/${id}/${Date.now()}_${uploadSource.name}`;
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, uploadSource);
        const imageUrl = await getDownloadURL(fileRef);
        await updateDoc(doc(db, 'about_team_members', id), {
          imageUrl,
          storagePath,
          updatedAt: serverTimestamp(),
        });
        await safeDeleteStoragePath(storagePathExisting);
      }

      setSuccess(editingMember ? 'Team member updated.' : 'Team member added.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.about_campus,
        title: editingMember ? 'Team profile updated' : 'New team member',
        body: `${memberForm.fullName.trim()} — ${memberForm.role.trim()}`.slice(0, 160),
      });
      startAddMember();
    } catch (err) {
      setError(err?.message || 'Failed to save team member');
    } finally {
      setSavingMember(false);
    }
  };

  const deleteMember = async (row) => {
    const ok = window.confirm(`Delete ${row.fullName || 'this member'}?`);
    if (!ok) return;
    setError('');
    setSuccess('');
    try {
      await safeDeleteStoragePath(row.storagePath);
      await deleteDoc(doc(db, 'about_team_members', row.id));
      setSuccess('Team member removed.');
      if (editingMember?.id === row.id) startAddMember();
    } catch (err) {
      setError(err?.message || 'Failed to delete');
    }
  };

  const moveMember = async (rowId, dir) => {
    const idx = team.findIndex((x) => x.id === rowId);
    if (idx < 0) return;
    const j = dir === 'up' ? idx - 1 : idx + 1;
    if (j < 0 || j >= team.length) return;
    const a = team[idx];
    const b = team[j];
    setError('');
    try {
      await Promise.all([
        updateDoc(doc(db, 'about_team_members', a.id), { displayOrder: b.displayOrder ?? j, updatedAt: serverTimestamp() }),
        updateDoc(doc(db, 'about_team_members', b.id), { displayOrder: a.displayOrder ?? idx, updatedAt: serverTimestamp() }),
      ]);
    } catch (err) {
      setError(err?.message || 'Failed to reorder');
    }
  };

  const memberPreviewUrl = useMemo(() => {
    if (croppedMemberImage?.blob) return URL.createObjectURL(croppedMemberImage.blob);
    if (memberFile) return URL.createObjectURL(memberFile);
    return '';
  }, [croppedMemberImage, memberFile]);

  useEffect(() => {
    return () => {
      if (memberPreviewUrl) URL.revokeObjectURL(memberPreviewUrl);
    };
  }, [memberPreviewUrl]);

  return (
    <div className={`ceo-about-page admin-subpage ${darkMode ? 'ceo-about-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">About Page Management</h1>
        <p className="admin-subpage__subtitle">
          Edit the mobile app About screen in real time — hero, story, stats, values, team, and contact links.
        </p>
      </header>

      {error && <div className="ceo-alert ceo-alert--error">{error}</div>}
      {success && <div className="ceo-alert ceo-alert--success">{success}</div>}

      <div className="ceo-about-grid">
        <section className="ceo-about-card">
          <h2 className="ceo-about-card__title">Page content</h2>
          {pageLoading ? (
            <p className="ceo-muted">Loading…</p>
          ) : (
            <form onSubmit={savePage} className="ceo-about-form">
              <label>
                Hero title
                <input value={page.heroTitle} onChange={(e) => setField('heroTitle', e.target.value)} />
              </label>
              <label>
                Hero description
                <textarea value={page.heroDescription} onChange={(e) => setField('heroDescription', e.target.value)} rows={3} />
              </label>
              <label>
                Mission
                <textarea value={page.mission} onChange={(e) => setField('mission', e.target.value)} rows={3} />
              </label>
              <label>
                Vision
                <textarea value={page.vision} onChange={(e) => setField('vision', e.target.value)} rows={3} />
              </label>
              <label>
                What GASSHUB does
                <textarea value={page.whatWeDo} onChange={(e) => setField('whatWeDo', e.target.value)} rows={3} />
              </label>
              <label>
                Platform story
                <textarea value={page.platformStory} onChange={(e) => setField('platformStory', e.target.value)} rows={3} />
              </label>

              <h3 className="ceo-about-card__title" style={{ marginTop: 8 }}>
                Impact stats (numbers)
              </h3>
              <div className="ceo-about-stats">
                <label>
                  Students impacted
                  <input
                    type="number"
                    min="0"
                    value={page.statStudents}
                    onChange={(e) => setField('statStudents', e.target.value)}
                  />
                </label>
                <label>
                  Resources shared
                  <input
                    type="number"
                    min="0"
                    value={page.statResources}
                    onChange={(e) => setField('statResources', e.target.value)}
                  />
                </label>
                <label>
                  Opportunities posted
                  <input
                    type="number"
                    min="0"
                    value={page.statOpportunities}
                    onChange={(e) => setField('statOpportunities', e.target.value)}
                  />
                </label>
                <label>
                  Community reach
                  <input
                    type="number"
                    min="0"
                    value={page.statCommunity}
                    onChange={(e) => setField('statCommunity', e.target.value)}
                  />
                </label>
              </div>

              <h3 className="ceo-about-card__title" style={{ marginTop: 8 }}>
                Values / features
              </h3>
              <div className="ceo-about-values">
                {(page.valueItems || []).map((item, i) => (
                  <div key={item.key || i} className="ceo-about-value-block">
                    <h4>{item.key}</h4>
                    <label>
                      Title
                      <input value={item.title} onChange={(e) => setValueItem(i, 'title', e.target.value)} />
                    </label>
                    <label>
                      Description
                      <textarea
                        value={item.description}
                        onChange={(e) => setValueItem(i, 'description', e.target.value)}
                        rows={2}
                      />
                    </label>
                  </div>
                ))}
              </div>

              <h3 className="ceo-about-card__title" style={{ marginTop: 8 }}>
                Contact & social
              </h3>
              <label>
                Email
                <input value={page.contactEmail} onChange={(e) => setField('contactEmail', e.target.value)} />
              </label>
              <label>
                Website
                <input value={page.contactWebsite} onChange={(e) => setField('contactWebsite', e.target.value)} placeholder="https://..." />
              </label>
              <label>
                Department
                <input value={page.contactDepartment} onChange={(e) => setField('contactDepartment', e.target.value)} />
              </label>
              <label>
                Faculty
                <input value={page.contactFaculty} onChange={(e) => setField('contactFaculty', e.target.value)} />
              </label>
              <label>
                College
                <input value={page.contactCollege} onChange={(e) => setField('contactCollege', e.target.value)} />
              </label>
              <label>
                Address
                <textarea value={page.contactAddress} onChange={(e) => setField('contactAddress', e.target.value)} rows={2} />
              </label>
              <label>
                LinkedIn URL
                <input value={page.socialLinkedin} onChange={(e) => setField('socialLinkedin', e.target.value)} />
              </label>
              <label>
                TikTok URL
                <input value={page.socialTiktok} onChange={(e) => setField('socialTiktok', e.target.value)} />
              </label>
              <label>
                X / Twitter URL
                <input value={page.socialTwitter} onChange={(e) => setField('socialTwitter', e.target.value)} />
              </label>
              <label>
                Instagram URL
                <input value={page.socialInstagram} onChange={(e) => setField('socialInstagram', e.target.value)} />
              </label>
              <label>
                Discord / community URL
                <input value={page.socialDiscord} onChange={(e) => setField('socialDiscord', e.target.value)} />
              </label>

              <h3 className="ceo-about-card__title" style={{ marginTop: 8 }}>
                Footer
              </h3>
              <label>
                Organization line
                <input value={page.footerOrganization} onChange={(e) => setField('footerOrganization', e.target.value)} />
              </label>
              <label>
                Subtitle
                <input value={page.footerSubtitle} onChange={(e) => setField('footerSubtitle', e.target.value)} />
              </label>
              <label>
                Copyright line
                <input value={page.footerCopyright} onChange={(e) => setField('footerCopyright', e.target.value)} />
              </label>
              <label>
                Tagline
                <input value={page.footerTagline} onChange={(e) => setField('footerTagline', e.target.value)} />
              </label>

              <div className="ceo-form__actions">
                <button type="button" className="btn-secondary" onClick={resetPageForm} disabled={savingPage}>
                  Reset form
                </button>
                <button type="submit" className="btn-primary" disabled={savingPage}>
                  {savingPage ? 'Saving…' : 'Save page content'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="ceo-about-card">
          <h2 className="ceo-about-card__title">Team & leadership</h2>
          {teamLoading ? (
            <p className="ceo-muted">Loading…</p>
          ) : (
            <>
              <form onSubmit={saveMember} className="ceo-about-form">
                <div className="ceo-team-form-grid">
                  <label>
                    Full name *
                    <input
                      value={memberForm.fullName}
                      onChange={(e) => setMemberForm((f) => ({ ...f, fullName: e.target.value }))}
                    />
                  </label>
                  <label>
                    Role *
                    <input
                      value={memberForm.role}
                      onChange={(e) => setMemberForm((f) => ({ ...f, role: e.target.value }))}
                    />
                  </label>
                </div>
                <label>
                  Short bio
                  <textarea
                    value={memberForm.bio}
                    onChange={(e) => setMemberForm((f) => ({ ...f, bio: e.target.value }))}
                    rows={3}
                  />
                </label>
                <label>
                  Display order
                  <input
                    type="number"
                    value={memberForm.displayOrder}
                    onChange={(e) => setMemberForm((f) => ({ ...f, displayOrder: e.target.value }))}
                  />
                </label>
                <label>
                  Profile image {editingMember ? '(optional replace)' : '*'}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleMemberFile(e.target.files?.[0] || null)}
                  />
                  <div className="ceo-form__hint">Max {MAX_TEAM_IMAGE_MB}MB · crop is circular preview</div>
                </label>
                {(memberPreviewUrl || editingMember?.imageUrl) && (
                  <div className="ceo-preview">
                    <img
                      src={memberPreviewUrl || editingMember?.imageUrl}
                      alt=""
                      className="ceo-preview__media"
                      style={{ maxWidth: 120, borderRadius: '50%', aspectRatio: '1' }}
                    />
                  </div>
                )}
                <div className="ceo-team-form-grid">
                  <label>
                    LinkedIn
                    <input
                      value={memberForm.linkedIn}
                      onChange={(e) => setMemberForm((f) => ({ ...f, linkedIn: e.target.value }))}
                    />
                  </label>
                  <label>
                    Twitter / X
                    <input
                      value={memberForm.twitter}
                      onChange={(e) => setMemberForm((f) => ({ ...f, twitter: e.target.value }))}
                    />
                  </label>
                  <label>
                    Instagram
                    <input
                      value={memberForm.instagram}
                      onChange={(e) => setMemberForm((f) => ({ ...f, instagram: e.target.value }))}
                    />
                  </label>
                  <label>
                    Website
                    <input
                      value={memberForm.website}
                      onChange={(e) => setMemberForm((f) => ({ ...f, website: e.target.value }))}
                    />
                  </label>
                  <label>
                    GitHub
                    <input
                      value={memberForm.github}
                      onChange={(e) => setMemberForm((f) => ({ ...f, github: e.target.value }))}
                    />
                  </label>
                </div>
                <div className="ceo-form__actions">
                  <button type="button" className="btn-secondary" onClick={startAddMember} disabled={savingMember}>
                    New member
                  </button>
                  <button type="submit" className="btn-primary" disabled={savingMember}>
                    {savingMember ? 'Saving…' : editingMember ? 'Update member' : 'Add member'}
                  </button>
                </div>
              </form>

              <div className="ceo-table-wrap" style={{ marginTop: 16 }}>
                <table className="ceo-table ceo-team-table">
                  <thead>
                    <tr>
                      <th />
                      <th>Name</th>
                      <th>Role</th>
                      <th>Order</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.map((row, i) => (
                      <tr key={row.id}>
                        <td>
                          {row.imageUrl ? <img src={row.imageUrl} alt="" referrerPolicy="no-referrer" /> : '—'}
                        </td>
                        <td>{row.fullName}</td>
                        <td>{row.role}</td>
                        <td className="ceo-mono">{row.displayOrder ?? i}</td>
                        <td className="ceo-actions">
                          <button type="button" className="btn-secondary btn-xs" onClick={() => moveMember(row.id, 'up')} disabled={i === 0}>
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-xs"
                            onClick={() => moveMember(row.id, 'down')}
                            disabled={i === team.length - 1}
                          >
                            ↓
                          </button>
                          <button type="button" className="btn-secondary btn-xs" onClick={() => startEditMember(row)}>
                            Edit
                          </button>
                          <button type="button" className="btn-danger btn-xs" onClick={() => deleteMember(row)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {team.length === 0 && <p className="ceo-muted">No team members yet.</p>}
              </div>
            </>
          )}
        </section>
      </div>

      <ImageCropperModal
        open={showCrop}
        file={memberFile}
        title="Crop profile photo"
        aspect={1}
        circularMask
        onClose={() => setShowCrop(false)}
        onConfirm={({ blob, fileName }) => {
          setCroppedMemberImage({ blob, fileName });
          setShowCrop(false);
        }}
      />
    </div>
  );
}

export default CeoManageAbout;
