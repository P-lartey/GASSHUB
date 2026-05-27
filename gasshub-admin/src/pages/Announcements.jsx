import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { AnnouncementRecords } from '../components/admin/AdminManagedRecords';
import { uploadFeedHeaderImage } from '../utils/feedHeaderUpload';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './Announcements.css';

const Announcements = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    category: 'general',
    priority: 'medium',
    author_name: '',
    target_audience: 'all'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [headerImageFile, setHeaderImageFile] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      let headerImage = '';
      if (headerImageFile) {
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'announcements');
      }
      const payload = {
        ...formData,
        is_published: true,
        is_pinned: formData.priority === 'emergency',
        publish_date: new Date().toISOString(),
        timestamp: Timestamp.now(),
      };
      if (headerImage) payload.headerImage = headerImage;

      await addDoc(collection(db, 'announcements'), payload);

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.announcements,
        title: formData.title,
        body: (formData.content || '').slice(0, 160) || 'New announcement',
      });

      setSuccess(true);
      setHeaderImageFile(null);
      setTimeout(() => {
        setFormData({
          title: '', content: '', category: 'general',
          priority: 'medium', author_name: '', target_audience: 'all'
        });
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err?.message || 'Failed to post announcement');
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
        <h1 className="admin-subpage__title">Post announcements</h1>
      </div>

      <div className="upload-container">
        {success && <div className="success-message">✅ Announcement posted successfully!</div>}
        
        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Announcement Details</h3>
            
            <div className="form-group">
              <label>Title *</label>
              <input type="text" name="title" value={formData.title} onChange={(e) => setFormData({...formData, title: e.target.value})} required />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Category</label>
                <select name="category" value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})}>
                  <option value="general">General</option>
                  <option value="academic">Academic</option>
                  <option value="urgent">Urgent</option>
                  <option value="event">Event</option>
                </select>
              </div>
              <div className="form-group">
                <label>Priority</label>
                <select name="priority" value={formData.priority} onChange={(e) => setFormData({...formData, priority: e.target.value})}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Content *</label>
              <textarea name="content" value={formData.content} onChange={(e) => setFormData({...formData, content: e.target.value})} rows="8" required />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Author Name</label>
                <input type="text" name="author_name" value={formData.author_name} onChange={(e) => setFormData({...formData, author_name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Target Audience</label>
                <select name="target_audience" value={formData.target_audience} onChange={(e) => setFormData({...formData, target_audience: e.target.value})}>
                  <option value="all">All</option>
                  <option value="students">Students</option>
                  <option value="lecturers">Lecturers</option>
                </select>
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
              {isSubmitting ? 'Posting...' : 'Post Announcement'}
            </button>
          </div>
        </form>
      </div>
      <AnnouncementRecords />
    </div>
  );
};

export default Announcements;
