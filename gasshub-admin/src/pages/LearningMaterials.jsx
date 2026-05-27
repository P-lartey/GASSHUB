import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addDoc, collection, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../config/firebase';
import { useTheme } from '../contexts/ThemeContext';
import { LearningMaterialsRecords } from '../components/admin/AdminManagedRecords';
import { notifyAdminFeedPush, ADMIN_PUSH_REGION } from '../utils/adminPushApi';
import './LearningMaterials.css';

const DEFAULT_SEMESTERS = ['First Semester', 'Second Semester'];
const MATERIAL_TYPES = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'video', 'other'];

function LearningMaterials() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { darkMode } = useTheme();

  const [formData, setFormData] = useState({
    departmentId: '',
    level: '',
    semester: '',
    courseId: '',
    courseCode: '',
    courseName: '',
    materialType: 'pdf',
  });
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [levels, setLevels] = useState([]);
  const [semesters, setSemesters] = useState(DEFAULT_SEMESTERS);
  const [loadingCourses, setLoadingCourses] = useState(false);

  const levelFromUrl = searchParams.get('level');
  const departmentFromUrl = searchParams.get('departmentId');

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('departmentName', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setDepartments(rows.filter((d) => d.status !== 'inactive'));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      departmentId: departmentFromUrl || prev.departmentId,
      level: levelFromUrl || prev.level,
    }));
  }, [departmentFromUrl, levelFromUrl]);

  // Pull department-defined levels and semesters (with safe fallback)
  useEffect(() => {
    if (!formData.departmentId) {
      setLevels([]);
      setSemesters(DEFAULT_SEMESTERS);
      return;
    }
    const q = query(collection(db, 'department_levels'), where('departmentId', '==', formData.departmentId));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data());
        const uniqueLevels = [...new Set(docs.map((d) => d.level).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
        const uniqueSemesters = [...new Set(docs.map((d) => d.semester).filter(Boolean))];
        setLevels(uniqueLevels);
        setSemesters(uniqueSemesters.length ? uniqueSemesters : DEFAULT_SEMESTERS);
      },
      () => {
        setLevels([]);
        setSemesters(DEFAULT_SEMESTERS);
      }
    );
    return () => unsub();
  }, [formData.departmentId]);

  useEffect(() => {
    if (!formData.departmentId || !formData.level || !formData.semester) {
      setCourses([]);
      setFormData((prev) => ({ ...prev, courseId: '', courseCode: '', courseName: '' }));
      return;
    }
    setLoadingCourses(true);
    const q = query(
      collection(db, 'courses'),
      where('departmentId', '==', formData.departmentId),
      where('level', '==', formData.level),
      where('semester', '==', formData.semester)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setCourses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoadingCourses(false);
      },
      () => {
        setCourses([]);
        setLoadingCourses(false);
      }
    );
    return () => unsub();
  }, [formData.departmentId, formData.level, formData.semester]);

  const selectedDepartment = useMemo(
    () => departments.find((d) => (d.departmentId || d.id) === formData.departmentId),
    [departments, formData.departmentId]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'departmentId') {
        next.level = levelFromUrl || '';
        next.semester = '';
        next.courseId = '';
        next.courseCode = '';
        next.courseName = '';
      }
      if (name === 'level') {
        next.semester = '';
        next.courseId = '';
        next.courseCode = '';
        next.courseName = '';
      }
      if (name === 'semester') {
        next.courseId = '';
        next.courseCode = '';
        next.courseName = '';
      }
      if (name === 'courseId') {
        const selected = courses.find((c) => c.id === value);
        next.courseCode = selected?.courseCode || '';
        next.courseName = selected?.courseName || '';
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.departmentId || !formData.level || !formData.semester || !formData.courseId) {
      setError('Please select Program, Level, Semester, and Course');
      return;
    }
    if (!file) {
      setError('Please select a file to upload');
      return;
    }

    setIsUploading(true);
    setError('');
    setSuccess(false);

    try {
      const storagePath = `${formData.departmentId}/${formData.level}/${formData.semester}/${formData.courseCode}/${Date.now()}_${file.name}`;
      const fileRef = ref(storage, `courseMaterials/${storagePath}`);

      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => Math.min(prev + 10, 90));
      }, 200);

      await uploadBytes(fileRef, file);
      clearInterval(progressInterval);
      setUploadProgress(100);

      const downloadURL = await getDownloadURL(fileRef);
      const now = Timestamp.now();
      const baseDoc = {
        departmentId: formData.departmentId,
        departmentName: selectedDepartment?.departmentName || '',
        level: formData.level,
        semester: formData.semester,
        courseId: formData.courseId,
        courseCode: formData.courseCode,
        courseName: formData.courseName,
        materialType: formData.materialType,
        fileUrl: downloadURL,
        fileName: file.name,
        fileSize: file.size,
        storagePath,
        uploadedAt: now,
        timestamp: now,
        isPublished: true,
      };

      // Keep backward compatibility
      await addDoc(collection(db, 'courseMaterials'), baseDoc);
      // New normalized target
      await addDoc(collection(db, 'learning_materials'), { ...baseDoc, createdAt: now });

      notifyAdminFeedPush({
        region: ADMIN_PUSH_REGION.course_materials,
        title: formData.courseName || 'New material',
        body: `${formData.courseCode || ''} · ${file.name}`.trim(),
      });

      setSuccess(true);
      setTimeout(() => {
        setFormData((prev) => ({
          ...prev,
          semester: '',
          courseId: '',
          courseCode: '',
          courseName: '',
          materialType: 'pdf',
        }));
        setFile(null);
        setSuccess(false);
      }, 1800);
    } catch (err) {
      setError(err?.message || 'Failed to upload material');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className={`learning-page admin-subpage ${darkMode ? 'dark-mode' : 'light-mode'}`}>
      <div className="admin-subpage__head">
        <button type="button" className="admin-subpage__back" onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
        <h1 className="admin-subpage__title">Update learning materials</h1>
      </div>

      <div className="upload-container">
        {success && <div className="success-message">✅ Material uploaded successfully!</div>}

        <form onSubmit={handleSubmit} className="upload-form">
          <div className="form-section">
            <h3>Upload Flow</h3>

            <div className="form-row">
              <div className="form-group">
                <label>Program of Study *</label>
                <select name="departmentId" value={formData.departmentId} onChange={handleChange} required>
                  <option value="">Select Program</option>
                  {departments.map((d) => (
                    <option key={d.departmentId || d.id} value={d.departmentId || d.id}>
                      {d.departmentName} ({(d.departmentCode || '').toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Level *</label>
                <select
                  name="level"
                  value={formData.level}
                  onChange={handleChange}
                  required
                  disabled={!formData.departmentId || !!levelFromUrl}
                >
                  <option value="">Select Level</option>
                  {(levels.length ? levels : ['100', '200', '300', '400']).map((level) => (
                    <option key={level} value={level}>
                      Level {level}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Semester *</label>
                <select name="semester" value={formData.semester} onChange={handleChange} required disabled={!formData.level}>
                  <option value="">Select Semester</option>
                  {semesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Course *</label>
                <select
                  name="courseId"
                  value={formData.courseId}
                  onChange={handleChange}
                  required
                  disabled={!formData.semester || loadingCourses}
                >
                  <option value="">
                    {loadingCourses ? 'Loading courses…' : courses.length ? 'Select Course' : 'No courses configured yet'}
                  </option>
                  {courses
                    .slice()
                    .sort((a, b) => (a.courseCode || '').localeCompare(b.courseCode || ''))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.courseCode} - {c.courseName}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Material Type *</label>
              <select name="materialType" value={formData.materialType} onChange={handleChange} required>
                {MATERIAL_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>File Upload *</label>
              <div className="file-upload-wrapper">
                <input
                  type="file"
                  id="file-upload"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.mp4,.mov,.avi,.jpg,.jpeg,.png,.webp"
                  required
                />
                <label htmlFor="file-upload" className="file-upload-label">
                  📎 Choose File or Drop Here
                </label>
              </div>
              {file && (
                <div className="file-info">
                  Selected: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                </div>
              )}
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}
          {isUploading && (
            <div className="progress-container">
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p>Uploading... {uploadProgress}%</p>
            </div>
          )}

          <div className="form-actions">
            <button type="button" onClick={() => navigate('/dashboard')} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isUploading}>
              {isUploading ? 'Uploading...' : 'Upload Material'}
            </button>
          </div>
        </form>
      </div>

      <LearningMaterialsRecords level={levelFromUrl || ''} departmentId={departmentFromUrl || ''} />
    </div>
  );
}

export default LearningMaterials;

