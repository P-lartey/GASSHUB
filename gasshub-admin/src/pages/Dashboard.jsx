import React, { useEffect, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { DashboardCard } from '../components/DashboardCard';
import { useNavigate } from 'react-router-dom';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { NAV_CODE_KEY_BY_PATH, normalizeAccessCodes } from '../config/accessCodes';
import {
  IconBookOpen,
  IconIdBadge,
  IconBriefcase,
  IconMegaphone,
  IconSparkles,
  IconFileText,
  IconCrown,
} from '../components/AdminIcons';
import './Dashboard.css';

const Dashboard = () => {
  const { darkMode } = useTheme();
  const navigate = useNavigate();
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [secretCode, setSecretCode] = useState('');
  const [error, setError] = useState('');
  const [departments, setDepartments] = useState([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [accessCodes, setAccessCodes] = useState(normalizeAccessCodes());

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('departmentName', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setDepartments(rows.filter((d) => d.status !== 'inactive'));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'admin_access_codes', 'global'), (snap) => {
      setAccessCodes(normalizeAccessCodes(snap.exists() ? snap.data() : {}));
    });
    return () => unsub();
  }, []);

  const categories = [
    {
      id: 'learning',
      title: 'Learning Materials',
      description: 'Upload and organize course PDFs, slides, and media by level and semester.',
      Icon: IconBookOpen,
      code: 'learn',
      path: '/learning-materials',
    },
    {
      id: 'internship',
      title: 'Internship Updates',
      description: 'Post new internship opportunities and keep listings current for students.',
      Icon: IconIdBadge,
      code: 'intern',
      path: '/internship-update',
    },
    {
      id: 'job',
      title: 'Job Updates',
      description: 'Share job openings, requirements, and application details in one place.',
      Icon: IconBriefcase,
      code: 'job',
      path: '/job-update',
    },
    {
      id: 'announcements',
      title: 'Announcements',
      description: 'Publish university-wide notices, deadlines, and important reminders.',
      Icon: IconMegaphone,
      code: 'news',
      path: '/announcements',
    },
    {
      id: 'skill-development',
      title: 'Skill Development',
      description: 'Add workshops and resources that help students grow professional skills.',
      Icon: IconSparkles,
      code: 'skill',
      path: '/skill-development',
    },
    {
      id: 'resume',
      title: 'Resume Building',
      description: 'Manage resume tips, templates, and guidance for career readiness.',
      Icon: IconFileText,
      code: 'resume',
      path: '/resume-building',
    },
    {
      id: 'ceo-manage',
      title: 'CEO MANAGE',
      description: 'Centralized management for slideshow, departments, and app image control.',
      Icon: IconCrown,
      code: 'ceo',
      path: '/ceo-manage',
    },
  ];

  const handleCategoryClick = (category) => {
    setSelectedCategory(category);
    setShowCodeModal(true);
    setSecretCode('');
    setError('');

    if (category.id === 'learning') {
      setSelectedDepartmentId('');
      setSelectedLevel('');
    }
  };

  const handleVerifyCode = (e) => {
    e.preventDefault();

    if (selectedCategory?.id === 'learning') {
      if (!selectedDepartmentId) {
        setError('Select Program of Study');
        return;
      }
      const expectedCode = accessCodes.levelCodes[selectedLevel];
      if (secretCode.toLowerCase() === String(expectedCode || '').toLowerCase()) {
        navigate(`${selectedCategory.path}?departmentId=${encodeURIComponent(selectedDepartmentId)}&level=${selectedLevel}`);
      } else {
        setError(`Incorrect secret code for Level ${selectedLevel}`);
      }
    } else {
      const codeKey = NAV_CODE_KEY_BY_PATH[selectedCategory.path];
      const expectedModuleCode = codeKey ? accessCodes.moduleCodes[codeKey] : selectedCategory.code;
      if (secretCode.toLowerCase() === String(expectedModuleCode || '').toLowerCase()) {
        navigate(selectedCategory.path);
      } else {
        setError('Incorrect secret code');
      }
    }
  };

  const IconComponent = selectedCategory?.Icon;

  return (
    <div className={`dashboard-page ${darkMode ? 'dashboard-page--dark' : ''}`}>
      <header className="dashboard-page__intro">
        <h2 className="dashboard-page__heading">Welcome back</h2>
        <p className="dashboard-page__sub">
          Choose a module below to manage content. Secret codes still apply where they did before.
        </p>
      </header>

      <div className="dashboard-page__grid">
        {categories.map((category) => {
          const CardIcon = category.Icon;
          return (
            <DashboardCard
              key={category.id}
              icon={<CardIcon />}
              title={category.title}
              description={category.description}
              onClick={() => handleCategoryClick(category)}
            />
          );
        })}
      </div>

      {showCodeModal && IconComponent && (
        <div className="dashboard-modal-overlay" onClick={() => setShowCodeModal(false)}>
          <div className="dashboard-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dashboard-modal__header">
              <span className="dashboard-modal__icon-wrap">
                <IconComponent />
              </span>
              <h2 className="dashboard-modal__title">{selectedCategory.title}</h2>
            </div>

            <form onSubmit={handleVerifyCode} className="dashboard-modal__form">
              {selectedCategory?.id === 'learning' && (
                <>
                  <label htmlFor="programSelect">Program of Study</label>
                  <select
                    id="programSelect"
                    value={selectedDepartmentId}
                    onChange={(e) => setSelectedDepartmentId(e.target.value)}
                    required
                  >
                    <option value="">— Choose a program —</option>
                    {departments.map((d) => (
                      <option key={d.departmentId || d.id} value={d.departmentId || d.id}>
                        {d.departmentName} ({(d.departmentCode || '').toUpperCase()})
                      </option>
                    ))}
                  </select>

                  <label htmlFor="levelSelect">Select level</label>
                  <select
                    id="levelSelect"
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(e.target.value)}
                    required
                  >
                    <option value="">— Choose a level —</option>
                    {Object.keys(accessCodes.levelCodes)
                      .sort((a, b) => Number(a) - Number(b))
                      .map((level) => (
                        <option key={level} value={level}>
                          Level {level}
                        </option>
                      ))}
                  </select>
                </>
              )}

              <label htmlFor="secretCode">Secret code</label>
              <input
                type="password"
                id="secretCode"
                value={secretCode}
                onChange={(e) => setSecretCode(e.target.value)}
                placeholder="Enter code to proceed"
                autoFocus
                required
              />

              {error && <div className="dashboard-modal__error">{error}</div>}

              <div className="dashboard-modal__actions">
                <button
                  type="button"
                  className="dashboard-modal__btn dashboard-modal__btn--secondary"
                  onClick={() => setShowCodeModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="dashboard-modal__btn dashboard-modal__btn--primary">
                  Proceed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="dashboard-page__footer">
        <p>© 2026 GassHub. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default Dashboard;
