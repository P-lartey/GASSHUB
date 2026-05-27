import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { ResumeBuildingRecords } from '../components/admin/AdminManagedRecords';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './ResumeBuilding.css';

const ResumeBuilding = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [formData, setFormData] = useState({
    type: 'video',
    title: '',
    description: '',
    url: '',
    category: '',
    duration: '',
    author: '',
    language: 'English',
    file_url: '',
    is_active: true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const resourceTypes = ['video', 'tool', 'template'];
  const categories = ['Technical', 'Design Tools', 'Templates', 'Technical Resume', 'General', 'Career Services'];
  const languages = ['English', 'Multiple', 'Spanish', 'French', 'German', 'Chinese'];

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.title || !formData.description || !formData.author) {
      setError('Please fill in Title, Description, and Author/Creator');
      return;
    }

    if (formData.type === 'video' && !formData.url) {
      setError('Please provide video URL for video resources');
      return;
    }

    if ((formData.type === 'tool' || formData.type === 'template') && !formData.url && !formData.file_url) {
      setError('Please provide URL or File URL for tools/templates');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      await addDoc(collection(db, 'resumeBuilding'), {
        ...formData,
        timestamp: Timestamp.now()
      });

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.resume_building,
        title: formData.title,
        body: `${formData.type || 'resource'} · ${formData.author || ''}`.trim(),
      });

      setSuccess(true);
      setFormData({
        type: 'video',
        title: '',
        description: '',
        url: '',
        category: '',
        duration: '',
        author: '',
        language: 'English',
        file_url: '',
        is_active: true
      });

      setTimeout(() => {
        setSuccess(false);
      }, 3000);
    } catch (err) {
      console.error('Error adding resource:', err);
      setError('Failed to add resource. Please try again.');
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
        <h1 className="admin-subpage__title">Resume building resources</h1>
      </div>

      <div className="upload-container">
        {success && (
          <div className="success-message">
            ✅ Resource added successfully! It will now appear in the app.
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Resource Information</h3>
            
            <div className="form-row">
              <div className="form-group">
                <label>Resource Type *</label>
                <select name="type" value={formData.type} onChange={handleChange}>
                  {resourceTypes.map(type => (
                    <option key={type} value={type}>
                      {type === 'video' ? '🎥 Video Tutorial' : type === 'tool' ? '🛠️ Tool/Builder' : '📄 Template'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Category *</label>
                <select name="category" value={formData.category} onChange={handleChange} required>
                  <option value="">Select Category</option>
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Title *</label>
              <input 
                type="text" 
                name="title" 
                value={formData.title} 
                onChange={handleChange} 
                placeholder="e.g., Resume Writing for Tech Jobs"
                required 
              />
            </div>

            <div className="form-group">
              <label>Description *</label>
              <textarea 
                name="description" 
                value={formData.description} 
                onChange={handleChange} 
                placeholder="Describe this resource..."
                rows="2"
                required 
              />
            </div>

            <div className="form-group">
              <label>Author/Creator *</label>
              <input 
                type="text" 
                name="author" 
                value={formData.author} 
                onChange={handleChange} 
                placeholder="e.g., Tech Recruiter Pro, Canva, Department Career Office"
                required 
              />
            </div>

            {formData.type === 'video' && (
              <>
                <div className="form-group">
                  <label>Video URL *</label>
                  <input 
                    type="url" 
                    name="url" 
                    value={formData.url} 
                    onChange={handleChange} 
                    placeholder="https://youtube.com/watch?v=..."
                    required 
                  />
                </div>
                <div className="form-group">
                  <label>Duration (optional)</label>
                  <input 
                    type="text" 
                    name="duration" 
                    value={formData.duration} 
                    onChange={handleChange} 
                    placeholder="e.g., 15:22"
                  />
                </div>
              </>
            )}

            {(formData.type === 'tool' || formData.type === 'template') && (
              <>
                <div className="form-group">
                  <label>Tool/Template URL (if web-based)</label>
                  <input 
                    type="url" 
                    name="url" 
                    value={formData.url} 
                    onChange={handleChange} 
                    placeholder="https://www.canva.com/resumes/"
                  />
                </div>
                <div className="form-group">
                  <label>File Download URL (if downloadable)</label>
                  <input 
                    type="url" 
                    name="file_url" 
                    value={formData.file_url} 
                    onChange={handleChange} 
                    placeholder="Direct link to .docx, .pdf, etc."
                  />
                </div>
              </>
            )}

            <div className="form-row">
              <div className="form-group">
                <label>Language</label>
                <select name="language" value={formData.language} onChange={handleChange}>
                  {languages.map(lang => (
                    <option key={lang} value={lang}>{lang}</option>
                  ))}
                </select>
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input 
                    type="checkbox" 
                    name="is_active" 
                    checked={formData.is_active} 
                    onChange={handleChange} 
                  />
                  Is active?
                </label>
              </div>
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={() => navigate('/dashboard')}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Adding Resource...' : 'Add Resource to App'}
            </button>
          </div>
        </form>
      </div>
      <ResumeBuildingRecords />
    </div>
  );
};

export default ResumeBuilding;
