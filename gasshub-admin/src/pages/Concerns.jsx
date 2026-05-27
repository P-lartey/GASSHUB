import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, query, orderBy, onSnapshot, updateDoc, doc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../config/firebase';
import './Concerns.css';

const Concerns = () => {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [concerns, setConcerns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, new, reviewing, resolved
  const [selectedConcern, setSelectedConcern] = useState(null);

  useEffect(() => {
    const concernsRef = collection(db, 'concerns');
    const q = query(concernsRef, orderBy('submittedAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const concernsData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setConcerns(concernsData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleStatusChange = async (id, newStatus) => {
    try {
      const concernRef = doc(db, 'concerns', id);
      await updateDoc(concernRef, {
        status: newStatus,
        read: true,
      });
      
      // Update local state
      setConcerns(prev => 
        prev.map(concern => 
          concern.id === id ? { ...concern, status: newStatus, read: true } : concern
        )
      );
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  const handleClearAllConcerns = async () => {
    if (window.confirm('Are you sure you want to clear ALL concerns? This action cannot be undone!')) {
      try {
        setLoading(true);
        const batch = writeBatch(db);
        concerns.forEach(concern => {
          const concernRef = doc(db, 'concerns', concern.id);
          batch.delete(concernRef);
        });
        await batch.commit();
        alert('All concerns have been cleared successfully!');
      } catch (error) {
        console.error('Error clearing concerns:', error);
        alert('Failed to clear concerns. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  const filteredConcerns = concerns.filter(concern => {
    if (filter === 'all') return true;
    return concern.status === filter;
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'new': return '#4CAF50';
      case 'reviewing': return '#FF9800';
      case 'resolved': return '#2196F3';
      default: return '#999';
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'Unknown date';
    const date = timestamp.toDate();
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  const getIssueTypeBadgeColor = (index) => {
    const colors = ['#E3F2FD', '#FFF3E0', '#F3E5F5', '#E8F5E9', '#FFEBEE'];
    return colors[index % colors.length];
  };

  return (
    <div className={`concerns-page admin-subpage ${darkMode ? 'dark-mode' : 'light-mode'}`}>
      <div className="admin-subpage__head admin-subpage__head--spread">
        <div className="admin-subpage__head-main">
          <button type="button" className="admin-subpage__back" onClick={() => navigate('/dashboard')}>
            ← Dashboard
          </button>
          <h1 className="admin-subpage__title">User concerns</h1>
        </div>
        <button type="button" onClick={handleClearAllConcerns} className="clear-all-button">
          Clear all
        </button>
      </div>

      <div className="concerns-container">
        {/* Stats Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-number">{concerns.length}</div>
            <div className="stat-label">Total Concerns</div>
          </div>
          <div className="stat-card new">
            <div className="stat-number">{concerns.filter(c => c.status === 'new').length}</div>
            <div className="stat-label">New</div>
          </div>
          <div className="stat-card reviewing">
            <div className="stat-number">{concerns.filter(c => c.status === 'reviewing').length}</div>
            <div className="stat-label">Reviewing</div>
          </div>
          <div className="stat-card resolved">
            <div className="stat-number">{concerns.filter(c => c.status === 'resolved').length}</div>
            <div className="stat-label">Resolved</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="filter-tabs">
          <button 
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({concerns.length})
          </button>
          <button 
            className={`filter-tab ${filter === 'new' ? 'active' : ''}`}
            onClick={() => setFilter('new')}
          >
            New ({concerns.filter(c => c.status === 'new').length})
          </button>
          <button 
            className={`filter-tab ${filter === 'reviewing' ? 'active' : ''}`}
            onClick={() => setFilter('reviewing')}
          >
            Reviewing ({concerns.filter(c => c.status === 'reviewing').length})
          </button>
          <button 
            className={`filter-tab ${filter === 'resolved' ? 'active' : ''}`}
            onClick={() => setFilter('resolved')}
          >
            Resolved ({concerns.filter(c => c.status === 'resolved').length})
          </button>
        </div>

        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading concerns...</p>
          </div>
        ) : filteredConcerns.length === 0 ? (
          <div className="empty-state">
            <p>No concerns found</p>
          </div>
        ) : (
          <div className="concerns-list">
            {filteredConcerns.map((concern) => (
              <div key={concern.id} className="concern-card">
                <div className="concern-header">
                  <div className="concern-meta">
                    <span className="membership-badge">{concern.membership}</span>
                    <span className="device-badge">{concern.device}</span>
                    <span className="rating-badge">⭐ {concern.rating}/10</span>
                  </div>
                  <div className="concern-actions">
                    <select
                      value={concern.status}
                      onChange={(e) => handleStatusChange(concern.id, e.target.value)}
                      className="status-select"
                      style={{ borderColor: getStatusColor(concern.status) }}
                    >
                      <option value="new">New</option>
                      <option value="reviewing">Reviewing</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div className="concern-body">
                  <div className="issue-types">
                    {concern.issueTypes.map((type, index) => (
                      <span 
                        key={index} 
                        className="issue-type-badge"
                        style={{ backgroundColor: getIssueTypeBadgeColor(index) }}
                      >
                        {type}
                      </span>
                    ))}
                  </div>
                  
                  <div className="concern-description">
                    <strong>Description:</strong>
                    <p>{concern.description}</p>
                  </div>

                  <div className="concern-footer">
                    <span className="timestamp">
                      🕒 Submitted: {formatDate(concern.submittedAt)}
                    </span>
                    {!concern.read && (
                      <span className="unread-badge">Unread</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Concerns;
