import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import './CeoManageCamChat.css';

/**
 * Hub: choose Group (lock / notices / clear) or About (mission, founder, team).
 */
function CeoManageCamChat() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  return (
    <div className={`camchat-page admin-subpage ${darkMode ? 'camchat-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">camChat</h1>
        <p className="admin-subpage__subtitle">
          Choose <strong>Group</strong> for campus chat lock, notice, and clearing messages, or <strong>About</strong> for the
          in-app About Camchat page (mission, founder, team).
        </p>
      </header>

      <div className="camchat-hub-grid">
        <button type="button" className="camchat-hub-card" onClick={() => navigate('/ceo-manage/camchat/group')}>
          <span className="camchat-hub-card__kicker">Campus chat</span>
          <span className="camchat-hub-card__title">Group &amp; lock</span>
          <span className="camchat-hub-card__desc">Lock sending, notice when locked, clear messages</span>
          <span className="camchat-hub-card__cta">Open →</span>
        </button>
        <button type="button" className="camchat-hub-card" onClick={() => navigate('/ceo-manage/camchat/about')}>
          <span className="camchat-hub-card__kicker">In the app</span>
          <span className="camchat-hub-card__title">About management</span>
          <span className="camchat-hub-card__desc">Mission, vision, founder, team — photos with crop before upload</span>
          <span className="camchat-hub-card__cta">Open →</span>
        </button>
      </div>
    </div>
  );
}

export default CeoManageCamChat;
