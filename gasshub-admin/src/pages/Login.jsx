import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../config/firebase';
import './Login.css';
import './LoginEnhanced.css';

const Login = ({ onLogin }) => {
  const [adminId, setAdminId] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [textPhase, setTextPhase] = useState(1);

  // Background images array
  const backgroundImages = [
    '/show1.jpg',
    '/show2.jpg',
    '/show3.jpg',
    '/show4.jpg'
  ];

  // Auto-advance slideshow
  useEffect(() => {
    const slideInterval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % backgroundImages.length);
    }, 5000); // Change every 5 seconds

    return () => clearInterval(slideInterval);
  }, []);

  // Text animation phases — keep each message on screen long enough to read comfortably
  useEffect(() => {
    const PHASE1_VISIBLE_MS = 12_000;
    const PHASE2_VISIBLE_MS = 12_000;
    const BETWEEN_PHASES_MS = 1_000;
    const INITIAL_DELAY_MS = 600;

    let isMounted = true;
    let timeoutIds = [];

    const textTimeline = async () => {
      await new Promise((resolve) => {
        const id = setTimeout(resolve, INITIAL_DELAY_MS);
        timeoutIds.push(id);
      });

      while (isMounted) {
        setTextPhase(1);

        await new Promise((resolve) => {
          const id = setTimeout(resolve, PHASE1_VISIBLE_MS);
          timeoutIds.push(id);
        });

        if (!isMounted) break;

        setTextPhase(0);

        await new Promise((resolve) => {
          const id = setTimeout(resolve, BETWEEN_PHASES_MS);
          timeoutIds.push(id);
        });

        if (!isMounted) break;

        setTextPhase(2);

        await new Promise((resolve) => {
          const id = setTimeout(resolve, PHASE2_VISIBLE_MS);
          timeoutIds.push(id);
        });

        if (!isMounted) break;

        setTextPhase(0);

        await new Promise((resolve) => {
          const id = setTimeout(resolve, BETWEEN_PHASES_MS);
          timeoutIds.push(id);
        });
      }
    };

    textTimeline();

    return () => {
      isMounted = false;
      timeoutIds.forEach((id) => clearTimeout(id));
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // Expected credentials
    const expectedId = 'gassknust';
    const expectedPasscode = 'gassknust@2026';

    // Simulate network delay for better UX
    await new Promise(resolve => setTimeout(resolve, 800));

    if (adminId === expectedId && passcode === expectedPasscode) {
      const fbEmail = import.meta.env.VITE_ADMIN_FIREBASE_EMAIL;
      const fbPassword = import.meta.env.VITE_ADMIN_FIREBASE_PASSWORD;
      if (fbEmail && fbPassword) {
        try {
          await signInWithEmailAndPassword(auth, String(fbEmail).trim(), String(fbPassword).trim());
        } catch (authErr) {
          setError(
            `Portal login OK, but Firebase sign-in failed: ${authErr?.message || 'Unknown error'}. Check gasshub-admin .env (VITE_ADMIN_FIREBASE_EMAIL / PASSWORD) and that firestore.rules cmsAdminEmails() includes that email (lowercase).`
          );
          setIsLoading(false);
          return;
        }
      }
      localStorage.setItem('gassAdminLoggedIn', 'true');
      onLogin();
    } else {
      setError('Invalid Admin ID or Passcode');
    }
    
    setIsLoading(false);
  };

  return (
    <div className="login-container-enhanced">
      {/* Animated Background Slideshow */}
      <div className="background-slideshow">
        {backgroundImages.map((image, index) => (
          <div
            key={index}
            className={`slide ${index === currentSlide ? 'active' : ''}`}
            style={{ backgroundImage: `url(${image})` }}
          />
        ))}
      </div>

      {/* Dark Overlay Gradient */}
      <div className="background-overlay"></div>

      {/* Hero copy — serif display + staggered motion */}
      <div className="animated-text-container" aria-live="polite">
        <div className={`text-phase text-phase-1 ${textPhase === 1 ? 'visible' : 'hidden'}`}>
          <div className="hero-accent-line" aria-hidden="true" />
          <p className="hero-eyebrow">A quiet moment before you begin</p>
          <h1 className="hero-title">
            <span className="hero-title-line hero-title-line--brand">GassHub</span>
            <span className="hero-title-line hero-title-line--accent">Admin Portal</span>
          </h1>
          <p className="hero-lede">Curated controls for the experience your students see every day.</p>
        </div>

        <div className={`text-phase text-phase-2 ${textPhase === 2 ? 'visible' : 'hidden'}`}>
          <p className="hero-cta-label">When you are ready</p>
          <p className="hero-cta">Step into the console</p>
          <p className="hero-cta-note">Use your administrator credentials on the card — calm, deliberate, secure.</p>
        </div>
      </div>

      {/* Running Lady Animation */}
      <div className="running-lady-container">
        <div className="running-lady">
          <svg viewBox="0 0 120 180" className="lady-svg">
            {/* Head */}
            <ellipse cx="60" cy="25" rx="15" ry="18" className="lady-head" />
            
            {/* Hair - More realistic */}
            <path d="M 45 20 Q 50 5 60 3 Q 70 5 75 20" className="lady-hair" />
            <path d="M 45 20 Q 43 30 45 35" className="lady-hair" />
            <path d="M 75 20 Q 77 30 75 35" className="lady-hair" />
            
            {/* Neck */}
            <line x1="60" y1="43" x2="60" y2="50" className="lady-body" />
            
            {/* Shoulders and Torso */}
            <path d="M 45 55 Q 60 50 75 55 L 72 85 Q 60 90 48 85 Z" className="lady-dress" />
            
            {/* Arms with more natural pose */}
            <g className="lady-arms">
              {/* Left arm */}
              <path d="M 48 58 Q 35 65 30 75" className="lady-arm-left" />
              <circle cx="30" cy="75" r="3" className="lady-head" />
              
              {/* Right arm - pointing */}
              <path d="M 72 58 Q 85 62 95 55" className="lady-arm-right" />
              <line x1="95" y1="55" x2="102" y2="50" className="lady-finger" />
              <circle cx="95" cy="55" r="3" className="lady-head" />
            </g>
            
            {/* Legs - More realistic proportions */}
            <g className="lady-legs">
              {/* Left leg */}
              <path d="M 52 85 L 48 110 L 45 135" className="lady-leg-left" />
              <ellipse cx="44" cy="138" rx="6" ry="3" className="lady-shoe-left" />
              
              {/* Right leg */}
              <path d="M 68 85 L 72 110 L 75 135" className="lady-leg-right" />
              <ellipse cx="76" cy="138" rx="6" ry="3" className="lady-shoe-right" />
            </g>
            
            {/* Facial features */}
            <circle cx="55" cy="22" r="2" fill="#000" />
            <circle cx="65" cy="22" r="2" fill="#000" />
            <path d="M 56 30 Q 60 33 64 30" fill="none" stroke="#000" strokeWidth="1.5" />
          </svg>
        </div>
        <div className="running-dust">
          <div className="dust-particle dust-1"></div>
          <div className="dust-particle dust-2"></div>
          <div className="dust-particle dust-3"></div>
        </div>
      </div>

      {/* Login Card with Glassmorphism */}
      <div className="login-box glassmorphism">
        {/* Logo Section */}
        <div className="logo-section">
          <div className="animated-logo-wrapper">
            <div className="blazer-ring-animation"></div>
            <img 
              src="/gass-logo.png" 
              alt="GassHub Logo" 
              className="login-logo"
            />
          </div>
          <h1 className="app-title">GASSHUB</h1>
          <p className="app-subtitle">Admin Portal</p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="adminId">Admin ID</label>
            <div className="input-wrapper">
              <div className="blazer-ring-border"></div>
              <input
                type="text"
                id="adminId"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                placeholder="Enter Admin ID"
                required
                autoComplete="off"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="passcode">Passcode</label>
            <div className="input-wrapper">
              <div className="blazer-ring-border"></div>
              <input
                type="password"
                id="passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter Passcode"
                required
              />
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}

          <button type="submit" className="login-button" disabled={isLoading}>
            {isLoading ? (
              <>
                <span className="login-button__spinner" aria-hidden="true">
                  <span className="spinner" />
                </span>
                <span className="login-button__loading-text">Authenticating…</span>
              </>
            ) : (
              'Proceed to Dashboard'
            )}
          </button>
        </form>

        <div className="footer-text">
          <p>© 2026 GassHub. All rights reserved.</p>
        </div>
      </div>

      {/* Scrolling Marquee Message */}
      <div className="marquee-container">
        <div className="marquee-viewport">
          <div className="marquee-track">
            <div className="marquee-segment">
              <span className="marquee-serif">Course materials</span>
              <span className="marquee-dot"> · </span>
              <span className="marquee-serif">Internships & roles</span>
              <span className="marquee-dot"> · </span>
              <span className="marquee-serif">Announcements & growth</span>
              <span className="marquee-sep"> — </span>
              <span className="marquee-sans">
                Every change you publish reaches the app with clarity and care.
              </span>
              <span className="marquee-sep"> — </span>
              <span className="marquee-serif marquee-italic">Authorized access only.</span>
            </div>
            <div className="marquee-segment" aria-hidden="true">
              <span className="marquee-serif">Course materials</span>
              <span className="marquee-dot"> · </span>
              <span className="marquee-serif">Internships & roles</span>
              <span className="marquee-dot"> · </span>
              <span className="marquee-serif">Announcements & growth</span>
              <span className="marquee-sep"> — </span>
              <span className="marquee-sans">
                Every change you publish reaches the app with clarity and care.
              </span>
              <span className="marquee-sep"> — </span>
              <span className="marquee-serif marquee-italic">Authorized access only.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
