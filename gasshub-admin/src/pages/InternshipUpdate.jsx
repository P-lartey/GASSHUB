import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { InternshipRecords } from '../components/admin/AdminManagedRecords';
import { uploadFeedHeaderImage } from '../utils/feedHeaderUpload';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './InternshipUpdate.css';

const InternshipUpdate = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [formData, setFormData] = useState({
    title: '',
    company: '',
    location: '',
    description: '',
    requirements: '',
    duration: '',
    stipend: '',
    applyLink: '',
    deadline: '',
    category: 'Data Science'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [headerImageFile, setHeaderImageFile] = useState(null);

  const categories = ['Data Science', 'Research', 'Analytics', 'Government', 'Software Engineering'];

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      let headerImage = '';
      if (headerImageFile) {
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'internshipBoard');
      }
      const payload = {
        ...formData,
        requirements: formData.requirements.split('\n').filter(r => r.trim()),
        is_active: true,
        is_featured: false,
        posted_date: new Date().toISOString(),
        timestamp: Timestamp.now(),
      };
      if (headerImage) payload.headerImage = headerImage;

      await addDoc(collection(db, 'internshipBoard'), payload);

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.internship_board,
        title: formData.title,
        body: [formData.company, formData.location].filter(Boolean).join(' · ') || 'New internship posted',
      });

      setSuccess(true);
      setHeaderImageFile(null);
      setTimeout(() => {
        setFormData({
          title: '', company: '', location: '', description: '',
          requirements: '', duration: '', stipend: '',
          applyLink: '', deadline: '', category: 'Data Science'
        });
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err?.message || 'Failed to post internship');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`update-page admin-subpage ${darkMode ? 'dark-mode' : 'light-mode'}`}>
      <div className="admin-subpage__head">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
        <h1 className="admin-subpage__title">Update internship opportunities</h1>
      </div>

      <div className="upload-container">
        {success && <div className="success-message">✅ Internship posted successfully!</div>}
        
        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Internship Details</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label>Title *</label>
                <input type="text" name="title" value={formData.title} onChange={handleChange} required />
              </div>
              <div className="form-group">
                <label>Company *</label>
                <input type="text" name="company" value={formData.company} onChange={handleChange} required />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Location *</label>
                <input type="text" name="location" value={formData.location} onChange={handleChange} required />
              </div>
              <div className="form-group">
                <label>Category *</label>
                <select name="category" value={formData.category} onChange={handleChange} required>
                  {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Description *</label>
              <textarea name="description" value={formData.description} onChange={handleChange} rows="4" required />
            </div>

            <div className="form-group">
              <label>Requirements (one per line)</label>
              <textarea name="requirements" value={formData.requirements} onChange={handleChange} rows="4" />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Duration</label>
                <input type="text" name="duration" value={formData.duration} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label>Stipend</label>
                <input type="text" name="stipend" value={formData.stipend} onChange={handleChange} />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Application Link</label>
                <input type="url" name="applyLink" value={formData.applyLink} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label>Deadline</label>
                <input type="date" name="deadline" value={formData.deadline} onChange={handleChange} />
              </div>
            </div>

            <div className="form-group">
              <label>Header image (optional)</label>
              <p className="form-hint" style={{ fontSize: 13, opacity: 0.85, margin: '0 0 8px' }}>
                Shown at the top of this card in the app. Leave empty to use the default banner.
              </p>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setHeaderImageFile(e.target.files?.[0] || null)}
              />
              {headerImageFile && (
                <p style={{ marginTop: 8, fontSize: 13 }}>Selected: {headerImageFile.name}</p>
              )}
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}

          <div className="form-actions">
            <button type="button" onClick={() => navigate('/dashboard')} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Posting...' : 'Post Internship'}
            </button>
          </div>
        </form>
      </div>
      <InternshipRecords />
    </div>
  );
};

export default InternshipUpdate;
