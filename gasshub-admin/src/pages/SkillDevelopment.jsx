import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { SkillDevelopmentRecords } from '../components/admin/AdminManagedRecords';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './SkillDevelopment.css';

const SkillDevelopment = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [formData, setFormData] = useState({
    title: '',
    platform: '',
    category: [],
    description: '',
    link: '',
    duration: '',
    level: 'Beginner',
    is_free: false,
    cost: '',
    added_date: new Date().toISOString().split('T')[0],
    is_active: true,
    featured: false
  });
  const [categoryInput, setCategoryInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const levels = ['Beginner', 'Intermediate', 'Advanced'];

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  const handleAddCategory = () => {
    if (categoryInput.trim() && !formData.category.includes(categoryInput.trim())) {
      setFormData({
        ...formData,
        category: [...formData.category, categoryInput.trim()]
      });
      setCategoryInput('');
    }
  };

  const handleRemoveCategory = (categoryToRemove) => {
    setFormData({
      ...formData,
      category: formData.category.filter(cat => cat !== categoryToRemove)
    });
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCategory();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.title || !formData.platform || !formData.description || !formData.link) {
      setError('Please fill in all required fields');
      return;
    }

    if (formData.category.length === 0) {
      setError('Please add at least one category');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      await addDoc(collection(db, 'skillDevelopment'), {
        ...formData,
        timestamp: Timestamp.now()
      });

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.skill_development,
        title: formData.title,
        body: [formData.platform, formData.level].filter(Boolean).join(' · ') || 'New skill resource',
      });

      setSuccess(true);
      setFormData({
        title: '',
        platform: '',
        category: [],
        description: '',
        link: '',
        duration: '',
        level: 'Beginner',
        is_free: false,
        cost: '',
        added_date: new Date().toISOString().split('T')[0],
        is_active: true,
        featured: false
      });
      setCategoryInput('');

      setTimeout(() => {
        setSuccess(false);
      }, 3000);
    } catch (err) {
      console.error('Error adding course:', err);
      setError('Failed to add course. Please try again.');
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
        <h1 className="admin-subpage__title">Skill development resources</h1>
      </div>

      <div className="upload-container">
        {success && (
          <div className="success-message">
            ✅ Course added successfully! It will now appear in the app.
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Course Information</h3>
            
            <div className="form-group">
              <label>Course Title *</label>
              <input 
                type="text" 
                name="title" 
                value={formData.title} 
                onChange={handleChange} 
                placeholder="e.g., Data Science Specialization"
                required 
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Platform *</label>
                <input 
                  type="text" 
                  name="platform" 
                  value={formData.platform} 
                  onChange={handleChange} 
                  placeholder="e.g., Coursera, Udemy, edX"
                  required 
                />
              </div>
              <div className="form-group">
                <label>Level *</label>
                <select name="level" value={formData.level} onChange={handleChange}>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Categories *</label>
              <div className="category-input-wrapper">
                <input 
                  type="text" 
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Add category (e.g., Data Science, Python, ML)"
                />
                <button type="button" onClick={handleAddCategory} className="add-category-btn">
                  Add
                </button>
              </div>
              <div className="category-tags">
                {formData.category.map((cat, index) => (
                  <span key={index} className="category-tag">
                    {cat}
                    <button type="button" onClick={() => handleRemoveCategory(cat)}>×</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label>Description *</label>
              <textarea 
                name="description" 
                value={formData.description} 
                onChange={handleChange} 
                placeholder="Describe what this course covers..."
                rows="2"
                required 
              />
            </div>

            <div className="form-group">
              <label>Course Link *</label>
              <input 
                type="url" 
                name="link" 
                value={formData.link} 
                onChange={handleChange} 
                placeholder="https://..."
                required 
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Duration</label>
                <input 
                  type="text" 
                  name="duration" 
                  value={formData.duration} 
                  onChange={handleChange} 
                  placeholder="e.g., 8 months, 15 hours"
                />
              </div>
              <div className="form-group">
                <label>Cost</label>
                <input 
                  type="text" 
                  name="cost" 
                  value={formData.cost} 
                  onChange={handleChange} 
                  placeholder="e.g., $49/month, Free"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group checkbox-group">
                <label>
                  <input 
                    type="checkbox" 
                    name="is_free" 
                    checked={formData.is_free} 
                    onChange={handleChange} 
                  />
                  Is this course free?
                </label>
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input 
                    type="checkbox" 
                    name="featured" 
                    checked={formData.featured} 
                    onChange={handleChange} 
                  />
                  Feature this course?
                </label>
              </div>
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={() => navigate('/dashboard')}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Adding Course...' : 'Add Course to App'}
            </button>
          </div>
        </form>
      </div>
      <SkillDevelopmentRecords />
    </div>
  );
};

export default SkillDevelopment;
