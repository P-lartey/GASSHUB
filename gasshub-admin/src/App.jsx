import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { auth } from './config/firebase';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import LearningMaterials from './pages/LearningMaterials';
import InternshipUpdate from './pages/InternshipUpdate';
import JobUpdate from './pages/JobUpdate';
import Announcements from './pages/Announcements';
import SkillDevelopment from './pages/SkillDevelopment';
import ResumeBuilding from './pages/ResumeBuilding';
import Concerns from './pages/Concerns';
import CeoManage from './pages/CeoManage';
import CeoManageSlideshow from './pages/CeoManageSlideshow';
import CeoManageDepartments from './pages/CeoManageDepartments';
import CeoManageImageControl from './pages/CeoManageImageControl';
import CeoManageAccessCodes from './pages/CeoManageAccessCodes';
import CeoManageAbout from './pages/CeoManageAbout';
import CeoManageDashboard from './pages/CeoManageDashboard';
import CeoManageCamChat from './pages/CeoManageCamChat';
import CeoManageCamChatGroup from './pages/CeoManageCamChatGroup';
import CeoManageCamChatAbout from './pages/CeoManageCamChatAbout';
import './App.css';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const isLoggedIn = localStorage.getItem('gassAdminLoggedIn');
    if (isLoggedIn === 'true') {
      setIsAuthenticated(true);
    }
    setIsLoading(false);
  }, []);

  /** Portal can be "logged in" via localStorage without going through Login.jsx — still sign into Firebase for CamChat / Firestore CMS rules. */
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    const email = import.meta.env.VITE_ADMIN_FIREBASE_EMAIL;
    const password = import.meta.env.VITE_ADMIN_FIREBASE_PASSWORD;
    if (!email || !password) return;
    if (auth.currentUser) return;
    let cancelled = false;
    (async () => {
      try {
        await signInWithEmailAndPassword(auth, String(email).trim(), String(password).trim());
      } catch (e) {
        if (!cancelled) {
          // eslint-disable-next-line no-console
          console.warn('[GassHub Admin] Firebase sign-in:', e?.code, e?.message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoading, isAuthenticated]);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      /* ignore */
    }
    localStorage.removeItem('gassAdminLoggedIn');
    setIsAuthenticated(false);
  };

  if (isLoading) {
    return (
      <div className="loading-screen">
        <div className="loader-wrapper">
          <div className="logo-container">
            <div className="blazer-ring"></div>
            <img src="/gass-logo.png" alt="GassHub Logo" className="center-logo" />
          </div>
          <p className="loading-text">Loading GassHub Admin...</p>
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <Router>
        <div className="App">
          <Routes>
            <Route
              path="/login"
              element={
                !isAuthenticated ? <Login onLogin={handleLogin} /> : <Navigate to="/dashboard" replace />
              }
            />
            <Route
              element={
                isAuthenticated ? <AdminLayout onLogout={handleLogout} /> : <Navigate to="/login" replace />
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/learning-materials" element={<LearningMaterials />} />
              <Route path="/internship-update" element={<InternshipUpdate />} />
              <Route path="/job-update" element={<JobUpdate />} />
              <Route path="/announcements" element={<Announcements />} />
              <Route path="/skill-development" element={<SkillDevelopment />} />
              <Route path="/resume-building" element={<ResumeBuilding />} />
              <Route path="/concerns" element={<Concerns />} />
              <Route path="/ceo-manage" element={<CeoManage />} />
              <Route path="/ceo-manage/dashboard" element={<CeoManageDashboard />} />
              <Route path="/ceo-manage/slideshow" element={<CeoManageSlideshow />} />
              <Route path="/ceo-manage/departments" element={<CeoManageDepartments />} />
              <Route path="/ceo-manage/image-control" element={<CeoManageImageControl />} />
              <Route path="/ceo-manage/access-codes" element={<CeoManageAccessCodes />} />
              <Route path="/ceo-manage/about" element={<CeoManageAbout />} />
              <Route path="/ceo-manage/camchat" element={<CeoManageCamChat />} />
              <Route path="/ceo-manage/camchat/group" element={<CeoManageCamChatGroup />} />
              <Route path="/ceo-manage/camchat/about" element={<CeoManageCamChatAbout />} />
            </Route>
            <Route path="/" element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />} />
          </Routes>
        </div>
      </Router>
    </ThemeProvider>
  );
}

export default App;
