import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import CeoManageLiveAccessCodes from '../components/CeoManageLiveAccessCodes';
import './CeoManage.css';

function CeoManage() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const cards = [
    {
      id: 'dashboard-mgmt',
      title: 'Dashboard Management',
      description: 'Section titles, daily motivation, quick access tiles, and links to hero carousel controls.',
      path: '/ceo-manage/dashboard',
    },
    {
      id: 'slideshow',
      title: 'Dashboard Slideshow',
      description: 'Upload and control dashboard slides (images & videos) in real time.',
      path: '/ceo-manage/slideshow',
    },
    {
      id: 'departments',
      title: 'Add Department',
      description: 'Create, edit, activate/deactivate programs for the app signup and content filtering.',
      path: '/ceo-manage/departments',
    },
    {
      id: 'image-control',
      title: 'Image Control System',
      description: 'Centralize promotional and feature images used across the app.',
      path: '/ceo-manage/image-control',
    },
    {
      id: 'access-codes',
      title: 'Secret Code Manager',
      description: 'Update level and module secret codes securely using old-code verification.',
      path: '/ceo-manage/access-codes',
    },
    {
      id: 'about',
      title: 'About Page Management',
      description: 'Hero, mission, team, stats, values, and contact — synced live to the mobile app.',
      path: '/ceo-manage/about',
    },
    {
      id: 'concerns',
      title: 'User Concerns',
      description: 'Review and respond to feedback and support requests from app users.',
      path: '/concerns',
    },
    {
      id: 'camchat',
      title: 'camChat',
      description:
        'Group lock, notices, and message clearing; plus About Camchat (mission, founder, team with photo crop). Open the hub to choose.',
      path: '/ceo-manage/camchat',
    },
  ];

  return (
    <div className={`ceo-manage-page admin-subpage ${darkMode ? 'ceo-manage-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
        <h1 className="admin-subpage__title">CEO MANAGE</h1>
        <p className="admin-subpage__subtitle">
          Centralized controls that dynamically shape the GASSHUB app without code changes.
        </p>
      </header>

      <CeoManageLiveAccessCodes darkMode={darkMode} />

      <div className="ceo-manage-grid">
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            className="ceo-manage-card"
            onClick={() => navigate(c.path)}
          >
            <h3 className="ceo-manage-card__title">{c.title}</h3>
            <p className="ceo-manage-card__desc">{c.description}</p>
            <span className="ceo-manage-card__cta">Open</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default CeoManage;

