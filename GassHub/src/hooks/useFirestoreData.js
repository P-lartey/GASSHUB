import { useState, useEffect } from 'react';
import { collection, doc, query, where, orderBy, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';

// Hook for announcements data
export const useAnnouncements = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'announcements'),
      orderBy('timestamp', 'desc')
      // Note: Removed where('is_published', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const announcementsData = [];
        snapshot.forEach((doc) => {
          announcementsData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setAnnouncements(announcementsData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching announcements:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { announcements, loading, error };
};

// Hook for career center data
export const useCareerCenterData = () => {
  const [careerItems, setCareerItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'career-center'),
      orderBy('date', 'desc')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const careerData = [];
        snapshot.forEach((doc) => {
          careerData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setCareerItems(careerData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching career center data:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { careerItems, loading, error };
};

// Hook for job opportunities
export const useJobOpportunities = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'jobOpportunities'),
      orderBy('posted_date', 'desc')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const jobsData = [];
        snapshot.forEach((doc) => {
          jobsData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setJobs(jobsData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching job opportunities:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { jobs, loading, error };
};

// Hook for internship board
export const useInternships = () => {
  const [internships, setInternships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'internshipBoard'),
      orderBy('posted_date', 'desc')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const internshipsData = [];
        snapshot.forEach((doc) => {
          internshipsData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setInternships(internshipsData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching internships:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { internships, loading, error };
};

// Hook for skill development resources
export const useSkillDevelopment = () => {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'skillDevelopment'),
      orderBy('added_date', 'desc')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const skillsData = [];
        snapshot.forEach((doc) => {
          skillsData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setSkills(skillsData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching skill development resources:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { skills, loading, error };
};

// Hook for resume building resources
export const useResumeBuilding = () => {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'resumeBuilding')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const resourcesData = [];
        snapshot.forEach((doc) => {
          resourcesData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setResources(resourcesData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching resume building resources:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { resources, loading, error };
};

// Hook for career tips
export const useCareerTips = () => {
  const [tips, setTips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'careerTips')
      // Note: Removed where('is_active', '==', true) to avoid composite index requirement
    );

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        const tipsData = [];
        snapshot.forEach((doc) => {
          tipsData.push({
            id: doc.id,
            ...doc.data()
          });
        });
        setTips(tipsData);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching career tips:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { tips, loading, error };
};

// Hook for course materials
const LEGACY_DEPARTMENT_ID = 'statistics';

export const useCourseMaterials = (departmentId) => {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);

    // Optimized query: for non-legacy departments, filter server-side
    const useServerFilter =
      typeof departmentId === 'string' && departmentId.length > 0 && departmentId !== LEGACY_DEPARTMENT_ID;

    const qPrimary = useServerFilter
      ? query(collection(db, 'learning_materials'), where('departmentId', '==', departmentId))
      : query(collection(db, 'learning_materials'));

    const unsubPrimary = onSnapshot(
      qPrimary,
      async (snapshot) => {
        const rows = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            storagePath: data.storagePath || `${data.level}/${data.semester}/${data.courseCode}`,
          };
        });

        const effectiveDepartmentId = departmentId || LEGACY_DEPARTMENT_ID;
        const filtered =
          effectiveDepartmentId === LEGACY_DEPARTMENT_ID
            ? rows.filter((r) => !r.departmentId || r.departmentId === LEGACY_DEPARTMENT_ID)
            : rows.filter((r) => r.departmentId === effectiveDepartmentId);

        if (filtered.length > 0) {
          setMaterials(filtered);
          setLoading(false);
          setError(null);
          return;
        }

        // Fallback for legacy collection
        const qLegacy = useServerFilter
          ? query(collection(db, 'courseMaterials'), where('departmentId', '==', departmentId))
          : query(collection(db, 'courseMaterials'));
        const legacySnap = await getDocs(qLegacy);
        const legacyRows = legacySnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            storagePath: data.storagePath || `${data.level}/${data.semester}/${data.courseCode}`,
          };
        });
        const legacyFiltered =
          effectiveDepartmentId === LEGACY_DEPARTMENT_ID
            ? legacyRows.filter((r) => !r.departmentId || r.departmentId === LEGACY_DEPARTMENT_ID)
            : legacyRows.filter((r) => r.departmentId === effectiveDepartmentId);
        setMaterials(legacyFiltered);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error fetching learning materials:', err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubPrimary();
  }, [departmentId]);

  return { materials, loading, error };
};

// Hook for CEO MANAGE → Dashboard slideshow
export const useSlideshowItems = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'slideshow_items'), orderBy('order', 'asc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setItems(rows.filter((r) => r.activeStatus !== false && r.mediaUrl));
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  return { items, loading, error };
};

// Hook for CEO MANAGE → Departments (used in signup)
export const useDepartments = () => {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('departmentName', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setDepartments(rows.filter((r) => r.status !== 'inactive'));
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { departments, loading, error };
};

// Hook for CEO MANAGE → Image Control
export const useImageControlByCategory = (category) => {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!category) {
      setImage(null);
      setLoading(false);
      setError(null);
      return;
    }
    const q = query(collection(db, 'image_control'), where('category', '==', category));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const row = snap.docs[0] ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null;
        setImage(row);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [category]);

  return { image, loading, error };
};

// Hook for centrally managed access/secret codes
export const useAccessCodes = () => {
  const [codes, setCodes] = useState({
    levelCodes: { '100': 'numbers', '200': 'statistics', '300': 'data', '400': 'final' },
    moduleCodes: {
      learningMaterials: 'learn',
      internshipUpdate: 'intern',
      jobUpdate: 'job',
      announcements: 'news',
      skillDevelopment: 'skill',
      resumeBuilding: 'resume',
      ceoManage: 'ceo',
      signup: 'gasshub',
    },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'admin_access_codes'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const global = snap.docs.find((d) => d.id === 'global');
        if (global) {
          const data = global.data();
          setCodes((prev) => ({
            levelCodes: { ...prev.levelCodes, ...(data.levelCodes || {}) },
            moduleCodes: { ...prev.moduleCodes, ...(data.moduleCodes || {}) },
          }));
        }
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { codes, loading, error };
};

export const DEFAULT_ABOUT_PAGE = {
  heroTitle: 'About GASSHUB',
  heroDescription:
    'Empowering students with learning, opportunities, research, internships, and career development.',
  mission:
    'To connect statistics and allied students with the resources, community, and career pathways they need to thrive.',
  vision: 'A trusted, student-first platform that grows with every cohort — from coursework to career.',
  whatWeDo:
    'GASSHUB centralizes learning materials, announcements, internships, jobs, skill paths, and peer support in one modern experience.',
  platformStory:
    'Built for GASS at KNUST, GASSHUB evolves continuously through admin-managed content — so students always see what matters most.',
  statStudents: 1200,
  statResources: 450,
  statOpportunities: 85,
  statCommunity: 3200,
  contactEmail: 'gassknust26@gmail.com',
  contactWebsite: '',
  contactDepartment: 'Department of Statistics & Actuarial Science',
  contactFaculty: 'Faculty of Physical & Computational Sciences',
  contactCollege: 'College of Science',
  contactAddress: 'KNUST, PMB, Kumasi-Ghana',
  socialLinkedin: 'https://www.linkedin.com/company/ghana-association-of-statistics-students-knust/posts/?feedView=all',
  socialTiktok: 'https://www.tiktok.com/@knuststats_27',
  socialTwitter: '',
  socialInstagram: '',
  socialDiscord: '',
  footerOrganization: 'Ghana Association of Statistics Students',
  footerSubtitle: 'KNUST Chapter',
  footerCopyright: '© 2026 GASSHUB. All rights reserved.',
  footerTagline: 'Built with passion for students',
  valueItems: [
    { key: 'innovation', title: 'Innovation', description: 'Modern tools and workflows that meet students where they are.' },
    { key: 'learning', title: 'Learning', description: 'Structured materials and guidance across levels and programs.' },
    { key: 'community', title: 'Community', description: 'A supportive network of peers, mentors, and alumni.' },
    { key: 'career', title: 'Career Growth', description: 'Internships, jobs, and skill paths aligned to real outcomes.' },
    { key: 'research', title: 'Research', description: 'Exposure to ideas, projects, and academic excellence.' },
    { key: 'collaboration', title: 'Collaboration', description: 'Working together across departments and disciplines.' },
  ],
};

export const useAboutPage = () => {
  const [about, setAbout] = useState(DEFAULT_ABOUT_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'about_page', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const merged = { ...DEFAULT_ABOUT_PAGE, ...data };
          if (!Array.isArray(merged.valueItems) || merged.valueItems.length < 4) {
            merged.valueItems = DEFAULT_ABOUT_PAGE.valueItems;
          }
          setAbout(merged);
        } else {
          setAbout(DEFAULT_ABOUT_PAGE);
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error fetching about page:', err);
        setError(err);
        setAbout(DEFAULT_ABOUT_PAGE);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { about, loading, error };
};

export const useAboutTeamMembers = () => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'about_team_members'), orderBy('displayOrder', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error fetching team members:', err);
        setError(err);
        setMembers([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { members, loading, error };
};

export const DEFAULT_DASHBOARD_SETTINGS = {
  motivationQuote: 'Small progress is still progress.',
  motivationAuthor: 'GASSHUB',
  communityTitle: 'Your community',
  communitySubtitle: 'Learn together, grow together — GASSHUB keeps everyone connected.',
  continueLearningTitle: 'Continue learning',
  trendingTitle: 'Trending opps.',
  recentUpdatesTitle: 'Recent updates',
  quickAccessTitle: 'Quick access',
};

export const DEFAULT_QUICK_ACCESS_ITEMS = [
  {
    id: 'local-learning',
    title: 'Course Materials',
    subtitle: 'Notes, PDFs & media',
    iconKey: 'book-outline',
    targetScreen: 'learning',
    gradientFrom: '#161b22',
    gradientTo: '#161b22',
    displayOrder: 0,
    active: true,
  },
  {
    id: 'local-careers',
    title: 'Career Centre',
    subtitle: 'Internships & jobs',
    iconKey: 'briefcase-outline',
    targetScreen: 'careers',
    gradientFrom: '#161b22',
    gradientTo: '#161b22',
    displayOrder: 1,
    active: true,
  },
  {
    id: 'local-updates',
    title: 'Updates',
    subtitle: 'News & announcements',
    iconKey: 'notifications-outline',
    targetScreen: 'announcements',
    gradientFrom: '#161b22',
    gradientTo: '#161b22',
    displayOrder: 2,
    active: true,
  },
  {
    id: 'local-chat',
    title: 'Chat',
    subtitle: 'Ask & collaborate',
    iconKey: 'chatbubble-outline',
    targetScreen: 'chat',
    gradientFrom: '#161b22',
    gradientTo: '#161b22',
    displayOrder: 3,
    active: true,
  },
];

export const useDashboardSettings = () => {
  const [settings, setSettings] = useState(DEFAULT_DASHBOARD_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'dashboard_settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_DASHBOARD_SETTINGS, ...snap.data() });
        } else {
          setSettings(DEFAULT_DASHBOARD_SETTINGS);
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error fetching dashboard settings:', err);
        setError(err);
        setSettings(DEFAULT_DASHBOARD_SETTINGS);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { settings, loading, error };
};

export const useDashboardQuickAccess = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'dashboard_quick_access'), orderBy('displayOrder', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error fetching quick access:', err);
        setError(err);
        setItems([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { items, loading, error };
};