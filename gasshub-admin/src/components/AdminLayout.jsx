import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { NAV_CODE_KEY_BY_PATH, normalizeAccessCodes } from '../config/accessCodes';
import {
  IconLayoutDashboard,
  IconBookOpen,
  IconIdBadge,
  IconBriefcase,
  IconMegaphone,
  IconSparkles,
  IconFileText,
  IconLogOut,
  IconCrown,
} from './AdminIcons';
import './AdminLayout.css';

const mainNav = [
  { to: '/dashboard', label: 'Dashboard', Icon: IconLayoutDashboard },
  { to: '/learning-materials', label: 'Learning Materials', Icon: IconBookOpen },
  { to: '/internship-update', label: 'Internship Updates', Icon: IconIdBadge },
  { to: '/job-update', label: 'Job Updates', Icon: IconBriefcase },
  { to: '/announcements', label: 'Announcements', Icon: IconMegaphone },
];

const ceoNav = [{ to: '/ceo-manage', label: 'CEO MANAGE', Icon: IconCrown }];

const moreNav = [
  { to: '/skill-development', label: 'Skill Development', Icon: IconSparkles },
  { to: '/resume-building', label: 'Resume Building', Icon: IconFileText },
];

function AdminLayout({ onLogout }) {
  const { darkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [selectedNavItem, setSelectedNavItem] = useState(null);
  const [secretCode, setSecretCode] = useState('');
  const [departments, setDepartments] = useState([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [error, setError] = useState('');
  const [accessCodes, setAccessCodes] = useState(normalizeAccessCodes());

  const requiresPasscode = (to) => {
    if (to === '/dashboard') return false;
    return true;
  };

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('departmentName', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setDepartments(rows.filter((r) => r.status !== 'inactive'));
      },
      () => {
        setDepartments([]);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'admin_access_codes', 'global'), (snap) => {
      setAccessCodes(normalizeAccessCodes(snap.exists() ? snap.data() : {}));
    });
    return () => unsub();
  }, []);

  const openNavGate = (navItem) => {
    setSelectedNavItem(navItem);
    setShowCodeModal(true);
    setSecretCode('');
    setError('');

    if (navItem.to === '/learning-materials') {
      setSelectedDepartmentId('');
      setSelectedLevel('');
    }
  };

  const handleNavClick = (e, navItem) => {
    if (!requiresPasscode(navItem.to)) return;
    if (location.pathname === navItem.to) return;

    e.preventDefault();
    openNavGate(navItem);
  };

  const handleVerifyCode = (e) => {
    e.preventDefault();

    if (!selectedNavItem) return;

    if (selectedNavItem.to === '/learning-materials') {
      if (!selectedDepartmentId) {
        setError('Select Program of Study');
        return;
      }
      const expectedCode = accessCodes.levelCodes[selectedLevel];
      if (secretCode.toLowerCase() === expectedCode?.toLowerCase()) {
        setShowCodeModal(false);
        navigate(`${selectedNavItem.to}?departmentId=${encodeURIComponent(selectedDepartmentId)}&level=${selectedLevel}`);
      } else {
        setError(`Incorrect secret code for Level ${selectedLevel}`);
      }
      return;
    }

    const key = NAV_CODE_KEY_BY_PATH[selectedNavItem.to];
    const expectedModuleCode = key ? accessCodes.moduleCodes[key] : selectedNavItem.code;
    if (secretCode.toLowerCase() === String(expectedModuleCode || '').toLowerCase()) {
      setShowCodeModal(false);
      navigate(selectedNavItem.to);
    } else {
      setError('Incorrect secret code');
    }
  };

  const gatedMainNav = useMemo(
    () =>
      mainNav.map((item) => {
        if (item.to === '/dashboard') return item;
        return {
          ...item,
          code: undefined,
        };
      }),
    []
  );

  const gatedCeoNav = useMemo(
    () =>
      ceoNav.map((item) => ({ ...item, code: undefined })),
    []
  );

  const gatedMoreNav = useMemo(
    () =>
      moreNav.map((item) => ({ ...item, code: undefined })),
    []
  );

  return (
    <div className={`admin-shell ${darkMode ? 'admin-shell--dark' : 'admin-shell--light'}`}>
      <aside className="admin-sidebar" aria-label="Main navigation">
        <div className="admin-sidebar__brand">
          <img src="/gass-logo.png" alt="" className="admin-sidebar__logo" width={36} height={36} />
          <span className="admin-sidebar__brand-text">GassHub</span>
        </div>

        <nav className="admin-sidebar__nav">
          {gatedMainNav.map((navItem) => {
            const { to, label, Icon } = navItem;
            return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `admin-nav-link${isActive ? ' admin-nav-link--active' : ''}`
              }
              end={to === '/dashboard'}
              onClick={(e) => handleNavClick(e, navItem)}
            >
              <Icon className="admin-nav-link__icon" />
              <span>{label}</span>
            </NavLink>
            );
          })}
        </nav>

        <p className="admin-sidebar__section-label">CEO Manage</p>
        <nav className="admin-sidebar__nav admin-sidebar__nav--sub">
          {gatedCeoNav.map((navItem) => {
            const { to, label, Icon } = navItem;
            return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `admin-nav-link${isActive ? ' admin-nav-link--active' : ''}`
              }
              onClick={(e) => handleNavClick(e, navItem)}
            >
              <Icon className="admin-nav-link__icon" />
              <span>{label}</span>
            </NavLink>
            );
          })}
        </nav>

        <p className="admin-sidebar__section-label">More</p>
        <nav className="admin-sidebar__nav admin-sidebar__nav--sub">
          {gatedMoreNav.map((navItem) => {
            const { to, label, Icon } = navItem;
            return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `admin-nav-link${isActive ? ' admin-nav-link--active' : ''}`
              }
              onClick={(e) => handleNavClick(e, navItem)}
            >
              <Icon className="admin-nav-link__icon" />
              <span>{label}</span>
            </NavLink>
            );
          })}
        </nav>
      </aside>

      <div className="admin-main-wrap">
        <header className="admin-topbar">
          <h1 className="admin-topbar__title">GASSHUB Admin Portal</h1>
          <div className="admin-topbar__actions">
            <button
              type="button"
              className="admin-icon-btn admin-icon-btn--theme"
              onClick={toggleTheme}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <span className="admin-theme-emoji" aria-hidden>
                {darkMode ? '☀️' : '🌙'}
              </span>
            </button>
            <div className="admin-profile" title="Signed in as admin">
              <span className="admin-profile__avatar" aria-hidden>
                A
              </span>
              <span className="admin-profile__label">Admin</span>
            </div>
            <button type="button" className="admin-btn-logout" onClick={onLogout}>
              <IconLogOut className="admin-btn-logout__icon" />
              Logout
            </button>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>

      {showCodeModal && selectedNavItem && (
        <div className="admin-code-modal-overlay" onClick={() => setShowCodeModal(false)}>
          <div className="admin-code-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-code-modal__head">
              <h2 className="admin-code-modal__title">{selectedNavItem.label}</h2>
              <p className="admin-code-modal__sub">Enter the secret code to continue.</p>
            </div>

            <form onSubmit={handleVerifyCode} className="admin-code-modal__form">
              {selectedNavItem.to === '/learning-materials' && (
                <>
                  <label htmlFor="adminDepartmentSelect">Program of Study</label>
                  <select
                    id="adminDepartmentSelect"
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

                  <label htmlFor="adminLevelSelect">Select level</label>
                  <select
                    id="adminLevelSelect"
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

              <label htmlFor="adminSecretCode">Secret code</label>
              <input
                type="password"
                id="adminSecretCode"
                value={secretCode}
                onChange={(e) => setSecretCode(e.target.value)}
                placeholder="Enter code"
                autoFocus
                required
              />

              {error && <div className="admin-code-modal__error">{error}</div>}

              <div className="admin-code-modal__actions">
                <button
                  type="button"
                  className="admin-code-modal__btn admin-code-modal__btn--secondary"
                  onClick={() => setShowCodeModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-code-modal__btn admin-code-modal__btn--primary">
                  Proceed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminLayout;
