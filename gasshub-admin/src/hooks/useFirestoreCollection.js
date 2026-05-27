import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';

const COURSE_LEVELS = ['100', '200', '300', '400'];

export function isValidCourseLevel(level) {
  return typeof level === 'string' && COURSE_LEVELS.includes(level);
}

function getRowMillis(row) {
  const t = row.timestamp ?? row.uploadedAt;
  if (t && typeof t.toMillis === 'function') return t.toMillis();
  if (row.posted_date) {
    const ms = Date.parse(row.posted_date);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (row.publish_date) {
    const ms = Date.parse(row.publish_date);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (row.added_date) {
    const ms = Date.parse(row.added_date);
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

export function formatFirestoreRowDate(row) {
  const t = row.timestamp ?? row.uploadedAt;
  if (t && typeof t.toDate === 'function') {
    return t.toDate().toLocaleString();
  }
  const ms = getRowMillis(row);
  if (ms) return new Date(ms).toLocaleString();
  return '—';
}

/**
 * Real-time list for a Firestore collection (client-sorted by timestamp-like fields).
 */
export function useFirestoreCollection(collectionName) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const col = collection(db, collectionName);
    const unsub = onSnapshot(
      col,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => getRowMillis(b) - getRowMillis(a));
        setItems(rows);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message || 'Failed to load data');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [collectionName]);

  return { items, loading, error };
}

/**
 * Real-time courseMaterials for a single academic level (matches passcode flow ?level=100|200|300|400).
 */
export function useCourseMaterialsByLevel(level, departmentId = '') {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isValidCourseLevel(level)) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    const q = departmentId
      ? query(collection(db, 'courseMaterials'), where('level', '==', level), where('departmentId', '==', departmentId))
      : query(collection(db, 'courseMaterials'), where('level', '==', level));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => getRowMillis(b) - getRowMillis(a));
        setItems(rows);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message || 'Failed to load data');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [level, departmentId]);

  return { items, loading, error };
}
