import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { normalizeAccessCodes, MODULE_ACCESS_ROWS } from '../config/accessCodes';
import { useTheme } from '../contexts/ThemeContext';
import './CeoManageAccessCodes.css';

function CeoManageAccessCodes() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [codes, setCodes] = useState(normalizeAccessCodes());
  const [scope, setScope] = useState('level');
  const [levelKey, setLevelKey] = useState('100');
  const [moduleKey, setModuleKey] = useState('learningMaterials');
  const [oldCode, setOldCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'admin_access_codes', 'global'), (snap) => {
      setCodes(normalizeAccessCodes(snap.exists() ? snap.data() : {}));
    });
    return () => unsub();
  }, []);

  const expectedCode = useMemo(() => {
    return scope === 'level' ? codes.levelCodes[levelKey] : codes.moduleCodes[moduleKey];
  }, [scope, levelKey, moduleKey, codes]);

  const updateCode = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!newCode.trim()) return setError('Enter new secret code.');
    if (String(oldCode).trim().toLowerCase() !== String(expectedCode || '').trim().toLowerCase()) {
      return setError('Old secret code is incorrect.');
    }
    setSaving(true);
    try {
      const updated = normalizeAccessCodes(codes);
      if (scope === 'level') updated.levelCodes[levelKey] = newCode.trim();
      else updated.moduleCodes[moduleKey] = newCode.trim();

      await setDoc(
        doc(db, 'admin_access_codes', 'global'),
        {
          ...updated,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setOldCode('');
      setNewCode('');
      setSuccess('✅ Secret code updated successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to update secret code.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`admin-subpage access-codes-page ${darkMode ? 'access-codes-page--dark' : 'access-codes-page--light'}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">Secret Code Manager</h1>
      </header>

      <div className="upload-container">
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <form onSubmit={updateCode} className="upload-form">
          <div className="form-section">
            <h3>Update Secret Code</h3>
            <div className="form-row">
              <div className="form-group">
                <label>Code Type</label>
                <select value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="level">Level Secret Code</option>
                  <option value="module">Module/Button Secret Code</option>
                </select>
              </div>
              {scope === 'level' ? (
                <div className="form-group">
                  <label>Level</label>
                  <select value={levelKey} onChange={(e) => setLevelKey(e.target.value)}>
                    {Object.keys(codes.levelCodes)
                      .sort((a, b) => Number(a) - Number(b))
                      .map((lv) => (
                        <option key={lv} value={lv}>
                          Level {lv}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="form-group">
                  <label>Module/Button</label>
                  <select value={moduleKey} onChange={(e) => setModuleKey(e.target.value)}>
                    {MODULE_ACCESS_ROWS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Old Secret Code</label>
                <input type="password" value={oldCode} onChange={(e) => setOldCode(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>New Secret Code</label>
                <input type="password" value={newCode} onChange={(e) => setNewCode(e.target.value)} required />
              </div>
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Updating...' : 'Update Secret Code'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CeoManageAccessCodes;

