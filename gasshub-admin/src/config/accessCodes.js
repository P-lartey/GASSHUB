export const DEFAULT_ACCESS_CODES = {
  levelCodes: {
    '100': 'numbers',
    '200': 'statistics',
    '300': 'data',
    '400': 'final',
  },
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
};

/** Labels for CEO live password dashboard & Secret Code Manager (module keys must match Firestore). */
export const LEVEL_ACCESS_ROWS = [
  { key: '100', label: 'Course materials — Level 100' },
  { key: '200', label: 'Course materials — Level 200' },
  { key: '300', label: 'Course materials — Level 300' },
  { key: '400', label: 'Course materials — Level 400' },
];

export const MODULE_ACCESS_ROWS = [
  { key: 'learningMaterials', label: 'Learning Materials' },
  { key: 'internshipUpdate', label: 'Internship Updates' },
  { key: 'jobUpdate', label: 'Job Updates' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'skillDevelopment', label: 'Skill Development' },
  { key: 'resumeBuilding', label: 'Resume Building' },
  { key: 'ceoManage', label: 'CEO MANAGE' },
  { key: 'signup', label: 'Signup Code' },
];

export function normalizeAccessCodes(data) {
  return {
    levelCodes: {
      ...DEFAULT_ACCESS_CODES.levelCodes,
      ...(data?.levelCodes || {}),
    },
    moduleCodes: {
      ...DEFAULT_ACCESS_CODES.moduleCodes,
      ...(data?.moduleCodes || {}),
    },
  };
}

export const NAV_CODE_KEY_BY_PATH = {
  '/learning-materials': 'learningMaterials',
  '/internship-update': 'internshipUpdate',
  '/job-update': 'jobUpdate',
  '/announcements': 'announcements',
  '/skill-development': 'skillDevelopment',
  '/resume-building': 'resumeBuilding',
  '/ceo-manage': 'ceoManage',
};

