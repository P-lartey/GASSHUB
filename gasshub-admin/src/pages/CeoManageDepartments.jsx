import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './CeoManageDepartments.css';

const MAX_ICON_MB = 2;
const DEFAULT_SEMESTERS = ['First Semester', 'Second Semester'];
const STATISTICS_SEED = {
  100: {
    'First Semester': [
      ['BIOL 181', 'BIOLOGY FOR MATHEMATICIANS'],
      ['ECON 151', 'ELEMENTS OF ECONOMICS I'],
      ['ENGL 157', 'COMMUNICATION SKILLS I'],
      ['MATH 171', 'CALCULUS I'],
      ['MATH 173', 'LOGIC AND SET THEORY'],
      ['MATH 177', 'COMPUTING FOR MATHEMATICS'],
      ['STAT 155', 'PROBABILITY AND STATISTICS'],
    ],
    'Second Semester': [
      ['ECON 152', 'Element of Economics II'],
      ['ENGL 158', 'Communication skills II'],
      ['MATH 172', 'Calculus II'],
      ['MATH 174', 'Discrete Mathematics'],
      ['MATH 176', 'Linear Algebra I'],
      ['MATH 178', 'Computing for Maths II'],
      ['STAT 152', 'Probability & Statistics'],
    ],
  },
  200: {
    'First Semester': [
      ['ENGL 263', 'LITERATURE IN ENGLISH I'],
      ['MATH 265', 'MATHEMATICAL METHODS I'],
      ['MATH 275', 'LINEAR ALGEBRA II'],
      ['MATH 277', 'REAL ANALYSIS I'],
      ['MATH 279', 'MATHEMATICAL PROGRAMMING'],
      ['STAT 269', 'PROBABILITY DISTRIBUTIONS'],
      ['STAT 277', 'STATISTICAL INFERENCE I'],
    ],
    'Second Semester': [
      ['ENGL 264', 'LITERATURE IN ENGLISH II'],
      ['MATH 266', 'MATHEMATICAL METHODS II'],
      ['MATH 276', 'NUMERICAL ANALYSIS I'],
      ['MATH 278', 'REAL ANALYSIS II'],
      ['MATH 286', 'DIFFERENTIAL EQUATIONS I'],
      ['STAT 276', 'STATISTICAL REASONING'],
      ['STAT 278', 'STATISTICAL INFERENCE II'],
    ],
  },
};

function validateIcon(file) {
  if (!file) return null;
  if (!file.type?.startsWith('image/')) return 'Department icon must be an image.';
  const mb = file.size / 1024 / 1024;
  if (mb > MAX_ICON_MB) return `Icon is too large. Max ${MAX_ICON_MB}MB.`;
  return null;
}

async function safeDeleteStoragePath(storagePath) {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (e) {
    if (e?.code !== 'storage/object-not-found') console.warn('Storage delete:', e);
  }
}

function CeoManageDepartments() {
  const navigate = useNavigate();
  const { darkMode } = useTheme();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingDeptId, setDeletingDeptId] = useState(null);

  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('active');
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);

  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [departmentLevels, setDepartmentLevels] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [courses, setCourses] = useState([]);
  const [newLevel, setNewLevel] = useState('');
  const [newSemester, setNewSemester] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Failed to load departments');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selectedDepartmentId) {
      setDepartmentLevels([]);
      setSelectedLevel('');
      setSelectedSemester('');
      return;
    }
    const q = query(collection(db, 'department_levels'), where('departmentId', '==', selectedDepartmentId));
    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setDepartmentLevels(rows);
    });
    return () => unsub();
  }, [selectedDepartmentId]);

  useEffect(() => {
    if (!selectedDepartmentId || !selectedLevel || !selectedSemester) {
      setCourses([]);
      return;
    }
    const q = query(
      collection(db, 'courses'),
      where('departmentId', '==', selectedDepartmentId),
      where('level', '==', selectedLevel),
      where('semester', '==', selectedSemester)
    );
    const unsub = onSnapshot(q, (snap) => {
      setCourses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [selectedDepartmentId, selectedLevel, selectedSemester]);

  const levelsForSelectedDepartment = useMemo(
    () =>
      [...new Set(departmentLevels.map((r) => r.level).filter(Boolean))]
        .sort((a, b) => Number(a) - Number(b))
        .map(String),
    [departmentLevels]
  );
  const semestersForSelectedLevel = useMemo(
    () => [...new Set(departmentLevels.filter((r) => r.level === selectedLevel).map((r) => r.semester).filter(Boolean))],
    [departmentLevels, selectedLevel]
  );

  const resetDepartmentForm = () => {
    setEditing(null);
    setName('');
    setCode('');
    setStatus('active');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startEdit = (row) => {
    setEditing(row);
    setName(row.departmentName || '');
    setCode(row.departmentCode || '');
    setStatus(row.status || 'active');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError('');
    setSuccess('');
  };

  const upsertDepartment = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim() || !code.trim()) {
      setError('Department name and code are required.');
      return;
    }
    const iconValidation = validateIcon(file);
    if (iconValidation) return setError(iconValidation);

    setIsSaving(true);
    try {
      let id = editing?.id;
      const existingStoragePath = editing?.storagePath || '';
      if (!id) {
        const docRef = await addDoc(collection(db, 'departments'), {
          departmentName: name.trim(),
          departmentCode: code.trim().toUpperCase(),
          imageUrl: '',
          storagePath: '',
          status: status === 'inactive' ? 'inactive' : 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        id = docRef.id;
        await updateDoc(doc(db, 'departments', id), { departmentId: id, updatedAt: serverTimestamp() });
      } else {
        await updateDoc(doc(db, 'departments', id), {
          departmentName: name.trim(),
          departmentCode: code.trim().toUpperCase(),
          status: status === 'inactive' ? 'inactive' : 'active',
          updatedAt: serverTimestamp(),
        });
      }

      if (file) {
        const storagePath = `ceoManage/departments/${id}/${Date.now()}_${file.name}`;
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, file);
        const imageUrl = await getDownloadURL(fileRef);
        await updateDoc(doc(db, 'departments', id), { imageUrl, storagePath, updatedAt: serverTimestamp() });
        await safeDeleteStoragePath(existingStoragePath);
      }

      setSuccess(editing ? '✅ Department updated.' : '✅ Department created.');
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.departments,
        title: name.trim(),
        body: editing ? 'Program details were updated in the app.' : 'A new program was added to learning.',
      });
      resetDepartmentForm();
    } catch (err) {
      setError(err?.message || 'Failed to save department.');
    } finally {
      setIsSaving(false);
    }
  };

  const addLevelSemester = async () => {
    setError('');
    setSuccess('');
    if (!selectedDepartmentId) return setError('Select a department first.');
    if (!newLevel.trim()) return setError('Enter level value (e.g., 100, 500, 600).');
    const semester = newSemester.trim() || DEFAULT_SEMESTERS[0];

    const exists = departmentLevels.some((r) => r.level === newLevel.trim() && r.semester === semester);
    if (exists) return setError('This level/semester already exists.');

    await addDoc(collection(db, 'department_levels'), {
      departmentId: selectedDepartmentId,
      level: newLevel.trim(),
      semester,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSuccess('✅ Level/Semester added.');
    notifyAdminFeedPush({
      region: ADMIN_PUSH_REGION.learning_paths,
      title: `Level ${newLevel.trim()}`,
      body: `${semester} added for your program structure.`,
    });
    setNewLevel('');
    setNewSemester('');
  };

  const removeLevelSemester = async (row) => {
    if (!window.confirm(`Remove ${row.level} - ${row.semester}?`)) return;
    await deleteDoc(doc(db, 'department_levels', row.id));
  };

  const addCourse = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!selectedDepartmentId || !selectedLevel || !selectedSemester) return setError('Select Department, Level and Semester.');
    if (!courseCode.trim() || !courseName.trim()) return setError('Course code and course name are required.');

    await addDoc(collection(db, 'courses'), {
      departmentId: selectedDepartmentId,
      level: selectedLevel,
      semester: selectedSemester,
      courseCode: courseCode.trim().toUpperCase(),
      courseName: courseName.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSuccess('✅ Course added.');
    notifyAdminFeedPush({
      region: ADMIN_PUSH_REGION.learning_paths,
      title: courseCode.trim().toUpperCase(),
      body: courseName.trim().slice(0, 160),
    });
    setCourseCode('');
    setCourseName('');
  };

  const deleteCourse = async (courseId) => {
    if (!window.confirm('Delete this course?')) return;
    await deleteDoc(doc(db, 'courses', courseId));
  };

  /** Removes department + levels + courses + learning files so the app Learning section updates. */
  const deleteDepartment = async (row) => {
    const id = row.departmentId || row.id;
    const label = row.departmentName || row.departmentCode || id;
    if (
      !window.confirm(
        `Delete program "${label}"?\n\nThis permanently removes:\n• the department\n• all levels/semesters\n• all courses\n• uploaded learning materials (Firestore + Storage files)\n\nUsers on this program will lose materials in the app.`
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    setDeletingDeptId(id);
    try {
      const levelSnap = await getDocs(query(collection(db, 'department_levels'), where('departmentId', '==', id)));
      for (const d of levelSnap.docs) {
        await deleteDoc(d.ref);
      }

      const courseSnap = await getDocs(query(collection(db, 'courses'), where('departmentId', '==', id)));
      for (const d of courseSnap.docs) {
        await deleteDoc(d.ref);
      }

      const cmSnap = await getDocs(query(collection(db, 'courseMaterials'), where('departmentId', '==', id)));
      for (const d of cmSnap.docs) {
        const data = d.data() || {};
        await safeDeleteStoragePath(data.storagePath);
        await deleteDoc(d.ref);
      }

      const lmSnap = await getDocs(query(collection(db, 'learning_materials'), where('departmentId', '==', id)));
      for (const d of lmSnap.docs) {
        const data = d.data() || {};
        await safeDeleteStoragePath(data.storagePath);
        await deleteDoc(d.ref);
      }

      await safeDeleteStoragePath(row.storagePath);
      await deleteDoc(doc(db, 'departments', row.id));

      if (selectedDepartmentId === id) {
        setSelectedDepartmentId('');
        setSelectedLevel('');
        setSelectedSemester('');
      }
      setSuccess(`✅ Program "${label}" and linked learning data were removed.`);
      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.departments,
        title: 'Program removed',
        body: `${label} and its materials were deleted from the app.`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to delete department.');
    } finally {
      setDeletingDeptId(null);
    }
  };

  const seedStatistics = async () => {
    setError('');
    setSuccess('');
    const statDept = items.find((d) => (d.departmentCode || '').toUpperCase() === 'STAT' || (d.departmentName || '').toLowerCase().includes('statistics'));
    if (!statDept) return setError('Create a Statistics department first.');
    const departmentId = statDept.departmentId || statDept.id;

    for (const [level, sems] of Object.entries(STATISTICS_SEED)) {
      for (const [semester, list] of Object.entries(sems)) {
        const exists = departmentLevels.some((r) => r.level === String(level) && r.semester === semester && r.departmentId === departmentId);
        if (!exists) {
          await addDoc(collection(db, 'department_levels'), {
            departmentId,
            level: String(level),
            semester,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const [code, nameValue] of list) {
          await addDoc(collection(db, 'courses'), {
            departmentId,
            level: String(level),
            semester,
            courseCode: code,
            courseName: nameValue,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    setSuccess('✅ Statistics structure seeded into dynamic collections.');
    notifyAdminFeedPush({
      region: ADMIN_PUSH_REGION.learning_paths,
      title: 'Courses updated',
      body: 'Statistics program structure was seeded — check Learning in the app.',
    });
  };

  return (
    <div className={`ceo-dept-page admin-subpage ${darkMode ? 'ceo-dept-page--dark' : ''}`}>
      <header className="admin-subpage__header">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/ceo-manage')}>
          ← CEO MANAGE
        </button>
        <h1 className="admin-subpage__title">Add Department</h1>
      </header>

      {(error || success) && <div className={error ? 'ceo-alert ceo-alert--error' : 'ceo-alert ceo-alert--success'}>{error || success}</div>}

      <div className="ceo-dept-grid">
        <section className="ceo-dept-card">
          <h2 className="ceo-dept-card__title">{editing ? 'Edit department' : 'Create department'}</h2>
          <form onSubmit={upsertDepartment} className="ceo-form">
            <label>Department / Program name *<input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>Department code *<input value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              Optional icon/image
              <input ref={fileInputRef} type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            {previewUrl && (
              <div className="ceo-preview">
                <img src={previewUrl} alt="preview" className="ceo-preview__media" />
              </div>
            )}
            <div className="ceo-form__actions">
              <button type="button" className="btn-secondary" onClick={resetDepartmentForm}>Reset</button>
              <button type="submit" className="btn-primary" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save department'}</button>
            </div>
          </form>
        </section>

        <section className="ceo-dept-card">
          <h2 className="ceo-dept-card__title">Department list</h2>
          {loading && <p className="ceo-muted">Loading…</p>}
          {!loading && (
            <div className="ceo-table-wrap">
              <table className="ceo-table">
                <thead><tr><th>Name</th><th>Code</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td>{row.departmentName}</td>
                      <td className="ceo-mono">{row.departmentCode}</td>
                      <td>{row.status === 'inactive' ? 'Inactive' : 'Active'}</td>
                      <td className="ceo-actions">
                        <button type="button" className="btn-secondary btn-xs" onClick={() => startEdit(row)}>Edit</button>
                        <button
                          type="button"
                          className="btn-secondary btn-xs"
                          onClick={() => setSelectedDepartmentId(row.departmentId || row.id)}
                        >
                          Manage Structure
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-xs"
                          disabled={deletingDeptId === (row.departmentId || row.id)}
                          onClick={() => deleteDepartment(row)}
                        >
                          {deletingDeptId === (row.departmentId || row.id) ? 'Deleting…' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn-secondary" onClick={seedStatistics}>Migrate/Seed Statistics Courses</button>
          </div>
        </section>
      </div>

      <section className="ceo-dept-card" style={{ marginTop: 16 }}>
        <h2 className="ceo-dept-card__title">Academic Structure Manager</h2>
        <div className="form-row">
          <div className="form-group">
            <label>Program</label>
            <select value={selectedDepartmentId} onChange={(e) => setSelectedDepartmentId(e.target.value)}>
              <option value="">Select Program</option>
              {items.map((d) => (
                <option key={d.departmentId || d.id} value={d.departmentId || d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>New Level</label>
            <input value={newLevel} onChange={(e) => setNewLevel(e.target.value)} placeholder="e.g. 100 / 500 / 600" />
          </div>
          <div className="form-group">
            <label>New Semester</label>
            <input value={newSemester} onChange={(e) => setNewSemester(e.target.value)} placeholder="e.g. First Semester" />
          </div>
          <div className="form-group" style={{ alignSelf: 'end' }}>
            <button type="button" className="btn-primary" onClick={addLevelSemester}>Add Level/Semester</button>
          </div>
        </div>

        {selectedDepartmentId && departmentLevels.length === 0 && <p className="ceo-muted">No levels/semesters configured yet.</p>}
        {selectedDepartmentId && departmentLevels.length > 0 && (
          <div className="ceo-table-wrap">
            <table className="ceo-table">
              <thead><tr><th>Level</th><th>Semester</th><th>Actions</th></tr></thead>
              <tbody>
                {departmentLevels.map((r) => (
                  <tr key={r.id}>
                    <td>{r.level}</td>
                    <td>{r.semester}</td>
                    <td className="ceo-actions">
                      <button type="button" className="btn-secondary btn-xs" onClick={() => { setSelectedLevel(r.level); setSelectedSemester(r.semester); }}>
                        Manage Courses
                      </button>
                      <button type="button" className="btn-danger btn-xs" onClick={() => removeLevelSemester(r)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="form-row" style={{ marginTop: 14 }}>
          <div className="form-group">
            <label>Level</label>
            <select value={selectedLevel} onChange={(e) => { setSelectedLevel(e.target.value); setSelectedSemester(''); }}>
              <option value="">Select Level</option>
              {levelsForSelectedDepartment.map((lv) => <option key={lv} value={lv}>{lv}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Semester</label>
            <select value={selectedSemester} onChange={(e) => setSelectedSemester(e.target.value)}>
              <option value="">Select Semester</option>
              {semestersForSelectedLevel.map((sem) => <option key={sem} value={sem}>{sem}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Course Code</label>
            <input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="STA 101" />
          </div>
          <div className="form-group">
            <label>Course Name</label>
            <input value={courseName} onChange={(e) => setCourseName(e.target.value)} placeholder="Introduction to Statistics" />
          </div>
          <div className="form-group" style={{ alignSelf: 'end' }}>
            <button type="button" className="btn-primary" onClick={addCourse}>Add Course</button>
          </div>
        </div>

        {!selectedLevel || !selectedSemester ? (
          <p className="ceo-muted">Select a level and semester to manage courses.</p>
        ) : courses.length === 0 ? (
          <p className="ceo-muted">No courses configured yet.</p>
        ) : (
          <div className="ceo-table-wrap">
            <table className="ceo-table">
              <thead><tr><th>Code</th><th>Name</th><th>Actions</th></tr></thead>
              <tbody>
                {courses
                  .slice()
                  .sort((a, b) => (a.courseCode || '').localeCompare(b.courseCode || ''))
                  .map((c) => (
                    <tr key={c.id}>
                      <td className="ceo-mono">{c.courseCode}</td>
                      <td>{c.courseName}</td>
                      <td className="ceo-actions">
                        <button type="button" className="btn-danger btn-xs" onClick={() => deleteCourse(c.id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default CeoManageDepartments;

