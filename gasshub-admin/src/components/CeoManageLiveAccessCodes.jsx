import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  LEVEL_ACCESS_ROWS,
  MODULE_ACCESS_ROWS,
  normalizeAccessCodes,
} from '../config/accessCodes';
import './CeoManageLiveAccessCodes.css';

function extraKeys(allKeys, knownKeys) {
  return allKeys.filter((k) => !knownKeys.has(k)).sort((a, b) => String(a).localeCompare(String(b)));
}

/**
 * Live read-only view of secret codes from Firestore (`admin_access_codes/global`).
 * Compact layout: pickers + optional full list in a disclosure.
 */
export default function CeoManageLiveAccessCodes({ darkMode }) {
  const [codes, setCodes] = useState(() => normalizeAccessCodes({}));
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [levelKey, setLevelKey] = useState('100');
  const [moduleKey, setModuleKey] = useState('learningMaterials');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'admin_access_codes', 'global'),
      (snap) => {
        setErr('');
        setCodes(normalizeAccessCodes(snap.exists() ? snap.data() : {}));
        setLoading(false);
      },
      (e) => {
        setErr(e?.message || 'Could not load access codes.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const levelKnown = useMemo(() => new Set(LEVEL_ACCESS_ROWS.map((r) => r.key)), []);
  const moduleKnown = useMemo(() => new Set(MODULE_ACCESS_ROWS.map((r) => r.key)), []);

  const extraLevels = useMemo(
    () => extraKeys(Object.keys(codes.levelCodes || {}), levelKnown),
    [codes.levelCodes, levelKnown]
  );
  const extraModules = useMemo(
    () => extraKeys(Object.keys(codes.moduleCodes || {}), moduleKnown),
    [codes.moduleCodes, moduleKnown]
  );

  const levelOptions = useMemo(() => {
    const base = LEVEL_ACCESS_ROWS.map((r) => ({ value: r.key, label: r.label }));
    const extras = extraLevels.map((key) => ({ value: key, label: `Level ${key} (extra)` }));
    return [...base, ...extras];
  }, [extraLevels]);

  const moduleOptions = useMemo(() => {
    const base = MODULE_ACCESS_ROWS.map((r) => ({ value: r.key, label: r.label }));
    const extras = extraModules.map((key) => ({ value: key, label: `${key} (extra)` }));
    return [...base, ...extras];
  }, [extraModules]);

  useEffect(() => {
    if (!levelOptions.some((o) => o.value === levelKey) && levelOptions.length) {
      setLevelKey(levelOptions[0].value);
    }
  }, [levelOptions, levelKey]);

  useEffect(() => {
    if (!moduleOptions.some((o) => o.value === moduleKey) && moduleOptions.length) {
      setModuleKey(moduleOptions[0].value);
    }
  }, [moduleOptions, moduleKey]);

  const levelCode = String(codes.levelCodes[levelKey] ?? '—');
  const moduleCode = String(codes.moduleCodes[moduleKey] ?? '—');

  const rootClass = `ceo-live-codes ${darkMode ? 'ceo-live-codes--dark' : 'ceo-live-codes--light'}`;

  return (
    <section className={rootClass} aria-labelledby="ceo-live-codes-title">
      <div className="ceo-live-codes__bar">
        <div className="ceo-live-codes__bar-main">
          <div className="ceo-live-codes__icon" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <div className="ceo-live-codes__bar-text">
            <h2 id="ceo-live-codes-title" className="ceo-live-codes__title">
              Live access codes
            </h2>
            <p className="ceo-live-codes__tagline">Firestore · syncs when Secret Code Manager saves</p>
          </div>
        </div>
        {loading ? (
          <span className="ceo-live-codes__pill">Syncing</span>
        ) : (
          <span className="ceo-live-codes__pill ceo-live-codes__pill--ok">Live</span>
        )}
      </div>

      <details className="ceo-live-codes__disclosure ceo-live-codes__disclosure--note">
        <summary className="ceo-live-codes__summary">Confidentiality</summary>
        <p className="ceo-live-codes__hint">
          For CEO and trusted admins only. Do not share codes or capture them in insecure channels. This panel is
          read-only; changes are made in <strong>Secret Code Manager</strong>.
        </p>
      </details>

      {err ? <div className="ceo-live-codes__error">{err}</div> : null}

      <div className="ceo-live-codes__pickers">
        <div className="ceo-live-codes__picker">
          <label className="ceo-live-codes__field-label" htmlFor="ceo-live-level-select">
            Course materials
          </label>
          <div className="ceo-live-codes__field-row">
            <select
              id="ceo-live-level-select"
              className="ceo-live-codes__select"
              value={levelKey}
              onChange={(e) => setLevelKey(e.target.value)}
            >
              {levelOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <code className="ceo-live-codes__value" title="Current secret code" aria-live="polite">
              {levelCode}
            </code>
          </div>
        </div>

        <div className="ceo-live-codes__picker">
          <label className="ceo-live-codes__field-label" htmlFor="ceo-live-module-select">
            Admin sections
          </label>
          <div className="ceo-live-codes__field-row">
            <select
              id="ceo-live-module-select"
              className="ceo-live-codes__select"
              value={moduleKey}
              onChange={(e) => setModuleKey(e.target.value)}
            >
              {moduleOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <code className="ceo-live-codes__value" title="Current secret code" aria-live="polite">
              {moduleCode}
            </code>
          </div>
        </div>
      </div>

      <details className="ceo-live-codes__disclosure ceo-live-codes__disclosure--full">
        <summary className="ceo-live-codes__summary">Full reference list</summary>
        <div className="ceo-live-codes__ref-grid">
          <div className="ceo-live-codes__ref-col">
            <h3 className="ceo-live-codes__ref-heading">Levels</h3>
            <ul className="ceo-live-codes__ref-list">
              {LEVEL_ACCESS_ROWS.map((row) => (
                <li key={row.key} className="ceo-live-codes__ref-row">
                  <span className="ceo-live-codes__ref-label">{row.label}</span>
                  <code className="ceo-live-codes__ref-code">{String(codes.levelCodes[row.key] ?? '—')}</code>
                </li>
              ))}
              {extraLevels.map((key) => (
                <li key={`x-l-${key}`} className="ceo-live-codes__ref-row ceo-live-codes__ref-row--extra">
                  <span className="ceo-live-codes__ref-label">Level {key} (extra)</span>
                  <code className="ceo-live-codes__ref-code">{String(codes.levelCodes[key] ?? '—')}</code>
                </li>
              ))}
            </ul>
          </div>
          <div className="ceo-live-codes__ref-col">
            <h3 className="ceo-live-codes__ref-heading">Admin</h3>
            <ul className="ceo-live-codes__ref-list">
              {MODULE_ACCESS_ROWS.map((row) => (
                <li key={row.key} className="ceo-live-codes__ref-row">
                  <span className="ceo-live-codes__ref-label">{row.label}</span>
                  <code className="ceo-live-codes__ref-code">{String(codes.moduleCodes[row.key] ?? '—')}</code>
                </li>
              ))}
              {extraModules.map((key) => (
                <li key={`x-m-${key}`} className="ceo-live-codes__ref-row ceo-live-codes__ref-row--extra">
                  <span className="ceo-live-codes__ref-label">{key} (extra)</span>
                  <code className="ceo-live-codes__ref-code">{String(codes.moduleCodes[key] ?? '—')}</code>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </section>
  );
}
