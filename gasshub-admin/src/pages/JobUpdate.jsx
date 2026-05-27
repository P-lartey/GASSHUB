import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { JobRecords } from '../components/admin/AdminManagedRecords';
import { uploadFeedHeaderImage } from '../utils/feedHeaderUpload';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './JobUpdate.css';

const JobUpdate = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [formData, setFormData] = useState({
    title: '',
    company: '',
    location: '',
    job_type: 'full-time',
    experience_level: 'entry',
    salary_range: '',
    description: '',
    requirements: '',
    benefits: '',
    applyLink: '',
    deadline: '',
    department_preference: ''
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
        headerImage = await uploadFeedHeaderImage(headerImageFile, 'jobOpportunities');
      }
      const payload = {
        ...formData,
        requirements: formData.requirements.split('\n').filter(r => r.trim()),
        benefits: formData.benefits.split('\n').filter(b => b.trim()),
        department_preference: formData.department_preference.split(',').filter(d => d.trim()),
        is_active: true,
        is_urgent: false,
        posted_date: new Date().toISOString(),
        timestamp: Timestamp.now(),
      };
      if (headerImage) payload.headerImage = headerImage;

      await addDoc(collection(db, 'jobOpportunities'), payload);

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.job_opportunities,
        title: formData.title,
        body: [formData.company, formData.location].filter(Boolean).join(' · ') || 'New job posted',
      });

      setSuccess(true);
      setHeaderImageFile(null);
      setTimeout(() => {
        setFormData({
          title: '', company: '', location: '', job_type: 'full-time',
          experience_level: 'entry', salary_range: '', description: '',
          requirements: '', benefits: '', applyLink: '', deadline: '',
          department_preference: ''
        });
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err?.message || 'Failed to post job');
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
        <h1 className="admin-subpage__title">Update job opportunities</h1>
      </div>

      <div className="upload-container" style={{ maxWidth: '900px' }}>
        {success && <div className="success-message">✅ Job posted successfully!</div>}
        
        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Job Information</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label>Job Title *</label>
                <input type="text" name="title" value={formData.title} onChange={(e) => setFormData({...formData, title: e.target.value})} required />
              </div>
              <div className="form-group">
                <label>Company *</label>
                <input type="text" name="company" value={formData.company} onChange={(e) => setFormData({...formData, company: e.target.value})} required />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Location *</label>
                <input type="text" name="location" value={formData.location} onChange={(e) => setFormData({...formData, location: e.target.value})} required />
              </div>
              <div className="form-group">
                <label>Job Type *</label>
                <select name="job_type" value={formData.job_type} onChange={(e) => setFormData({...formData, job_type: e.target.value})}>
                  <option value="full-time">Full Time</option>
                  <option value="part-time">Part Time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Description *</label>
              <textarea name="description" value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} rows="4" required />
            </div>

            <div className="form-group">
              <label>Requirements (one per line)</label>
              <textarea name="requirements" value={formData.requirements} onChange={(e) => setFormData({...formData, requirements: e.target.value})} rows="4" />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Salary Range</label>
                <input type="text" name="salary_range" value={formData.salary_range} onChange={(e) => setFormData({...formData, salary_range: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Experience Level</label>
                <select name="experience_level" value={formData.experience_level} onChange={(e) => setFormData({...formData, experience_level: e.target.value})}>
                  <option value="entry">Entry Level</option>
                  <option value="mid">Mid Level</option>
                  <option value="senior">Senior</option>
                  <option value="executive">Executive</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Application Link</label>
                <input type="url" name="applyLink" value={formData.applyLink} onChange={(e) => setFormData({...formData, applyLink: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Deadline</label>
                <input type="date" name="deadline" value={formData.deadline} onChange={(e) => setFormData({...formData, deadline: e.target.value})} />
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
              {isSubmitting ? 'Posting...' : 'Post Job'}
            </button>
          </div>
        </form>
      </div>
      <JobRecords />
    </div>
  );
};

export default JobUpdate;
