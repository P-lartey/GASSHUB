import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../services/FirebaseConfig';

/**
 * Tracks per-section "unread since last visit" counts for the dashboard quick tiles.
 *
 * Strategy
 *  - For each section we subscribe to the most recent N items in its Firestore
 *    collection ordered by creation time (limit avoids loading huge collections).
 *  - We persist a "lastSeenAt" timestamp per (uid + section) in AsyncStorage.
 *  - Unread count = how many of the recent items have createdAt > lastSeenAt.
 *  - When the user opens a section, call `markSeen(section)` to set lastSeenAt
 *    to "now"; the counts then recompute to 0 for that section.
 *
 * Sections: 'chat' | 'learning' | 'announcements' | 'careers'.
 */

const STORAGE_KEY_PREFIX = '@gasshub:lastSeen:';
/** How many recent docs we look at per section (small + cheap to subscribe to). */
const PEEK_LIMIT = 50;

const SECTIONS = {
  chat: {
    sources: [{ collection: 'globalChatMessages', orderField: 'createdAt' }],
  },
  learning: {
    sources: [{ collection: 'learning_materials', orderField: 'createdAt' }],
  },
  announcements: {
    sources: [{ collection: 'announcements', orderField: 'timestamp' }],
  },
  careers: {
    sources: [
      { collection: 'internshipBoard', orderField: 'posted_date' },
      { collection: 'jobOpportunities', orderField: 'posted_date' },
      { collection: 'skillDevelopment', orderField: 'added_date' },
    ],
  },
};

const SECTION_KEYS = Object.keys(SECTIONS);

const ZERO_COUNTS = SECTION_KEYS.reduce((acc, k) => {
  acc[k] = 0;
  return acc;
}, {});

function toMillis(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof value?.toMillis === 'function') {
    try {
      return value.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  return 0;
}

function storageKeyFor(uid, section) {
  return `${STORAGE_KEY_PREFIX}${uid || 'anon'}:${section}`;
}

/**
 * Subscribe to the most-recent docs of a single source. Returns a cleanup fn.
 * `onItems` receives an array of { id, ts } where ts = millis.
 */
function subscribeRecent(source, ownItems, onChange) {
  let unsub = () => {};
  try {
    const q = query(
      collection(db, source.collection),
      orderBy(source.orderField, 'desc'),
      limit(PEEK_LIMIT)
    );
    unsub = onSnapshot(
      q,
      (snap) => {
        const items = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          const ts =
            toMillis(data[source.orderField]) ||
            toMillis(data.createdAt) ||
            toMillis(data.timestamp) ||
            toMillis(data.uploadedAt);
          items.push({ id: d.id, ts, uid: data.uid || null });
        });
        ownItems.length = 0;
        for (const it of items) ownItems.push(it);
        onChange();
      },
      // eslint-disable-next-line no-unused-vars
      (_err) => {
        // Silently ignore source errors — section count just stays at last known value.
      }
    );
  } catch {
    // ignore subscription setup errors
  }
  return () => {
    try {
      unsub();
    } catch {
      /* ignore */
    }
  };
}

export function useUnreadCounts(currentUser) {
  const uid = currentUser?.uid || null;

  const [lastSeen, setLastSeen] = useState({});
  // Per-section recent items (mutable refs to avoid re-render storms).
  const recentRef = useRef({});
  if (!recentRef.current || Object.keys(recentRef.current).length === 0) {
    recentRef.current = SECTION_KEYS.reduce((acc, k) => {
      acc[k] = [];
      return acc;
    }, {});
  }

  const [tick, setTick] = useState(0);
  const triggerRecompute = useCallback(() => setTick((t) => t + 1), []);

  // Hydrate lastSeen from AsyncStorage when user changes.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const entries = await Promise.all(
          SECTION_KEYS.map(async (section) => {
            const v = await AsyncStorage.getItem(storageKeyFor(uid, section));
            return [section, v ? Number(v) || 0 : 0];
          })
        );
        if (!alive) return;
        const next = {};
        entries.forEach(([k, v]) => {
          next[k] = v;
        });
        setLastSeen(next);
      } catch {
        if (alive) setLastSeen({});
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid]);

  // Subscribe to each source for each section.
  useEffect(() => {
    if (!uid) {
      recentRef.current = SECTION_KEYS.reduce((acc, k) => {
        acc[k] = [];
        return acc;
      }, {});
      triggerRecompute();
      return undefined;
    }

    // Per-section: an array of "slots", one per source, each holding its latest items.
    const slotsBySection = {};
    SECTION_KEYS.forEach((section) => {
      slotsBySection[section] = SECTIONS[section].sources.map(() => []);
    });

    const unsubs = [];
    SECTION_KEYS.forEach((section) => {
      const cfg = SECTIONS[section];
      cfg.sources.forEach((source, i) => {
        const slot = slotsBySection[section][i];
        unsubs.push(
          subscribeRecent(source, slot, () => {
            // Recombine all source slots for this section into recentRef.
            const combined = [];
            slotsBySection[section].forEach((owner) => {
              for (const it of owner) combined.push(it);
            });
            recentRef.current[section] = combined;
            triggerRecompute();
          })
        );
      });
    });

    return () => {
      unsubs.forEach((u) => {
        try {
          u && u();
        } catch {
          /* ignore */
        }
      });
    };
  }, [uid, triggerRecompute]);

  const counts = useMemo(() => {
    void tick; // recompute when subscriptions update
    if (!uid) return ZERO_COUNTS;
    const out = { ...ZERO_COUNTS };
    SECTION_KEYS.forEach((section) => {
      const seen = lastSeen[section] || 0;
      const items = recentRef.current[section] || [];
      let c = 0;
      for (const it of items) {
        // Don't count my own posts as "unread".
        if (it.uid && it.uid === uid) continue;
        if (it.ts && it.ts > seen) c += 1;
      }
      out[section] = c;
    });
    return out;
  }, [uid, lastSeen, tick]);

  const markSeen = useCallback(
    async (section) => {
      if (!section || !SECTIONS[section]) return;
      const now = Date.now();
      try {
        await AsyncStorage.setItem(storageKeyFor(uid, section), String(now));
      } catch {
        /* ignore storage errors; in-memory still updates */
      }
      setLastSeen((prev) => ({ ...prev, [section]: now }));
    },
    [uid]
  );

  return useMemo(() => ({ counts, markSeen }), [counts, markSeen]);
}

export const UNREAD_TARGET_TO_SECTION = {
  learning: 'learning',
  careers: 'careers',
  announcements: 'announcements',
  chat: 'chat',
};
