export interface SubjectChapter {
  id: string;
  title: string;
}

export interface SubjectItem {
  id: string;
  name: string;
  iconKey:
    | 'bookkeeping'
    | 'economics'
    | 'ocm'
    | 'sp'
    | 'mathematics'
    | 'english'
    | 'it'
    | 'pe';
  gradient: string;
  chapters: SubjectChapter[];
}

export const SUBJECTS: SubjectItem[] = [
  {
    id: 'book-keeping',
    name: 'Book Keeping',
    iconKey: 'bookkeeping',
    gradient: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
    chapters: [
      { id: 'bk-ch-1', title: 'Introduction to Book-Keeping and Accountancy' },
      { id: 'bk-ch-2', title: 'Meaning and Fundamentals of Double Entry Book-Keeping' },
      { id: 'bk-ch-3', title: 'Journal & Subsidiary Books' },
    ],
  },
  {
    id: 'economics',
    name: 'Economics',
    iconKey: 'economics',
    gradient: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
    chapters: [
      { id: 'eco-ch-1', title: 'Basic Concepts in Economics' },
      { id: 'eco-ch-2', title: 'Money & Partition Values' },
      { id: 'eco-ch-3', title: 'Economic Policy of India & Rural Development' },
    ],
  },
  {
    id: 'ocm',
    name: 'OCM',
    iconKey: 'ocm',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)',
    chapters: [
      { id: 'ocm-ch-1', title: 'Introduction of Commerce and Business' },
      { id: 'ocm-ch-2', title: 'Trade & Small Scale Industry' },
      { id: 'ocm-ch-3', title: 'Forms of Business Organisation & Management' },
    ],
  },
  {
    id: 'sp',
    name: 'Secretarial Practice',
    iconKey: 'sp',
    gradient: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
    chapters: [
      { id: 'sp-ch-1', title: 'Secretary & Joint Stock Company' },
      { id: 'sp-ch-2', title: 'Formation of a Company & Documents' },
      { id: 'sp-ch-3', title: 'Correspondence with Directors, Banks & Authorities' },
    ],
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    iconKey: 'mathematics',
    gradient: 'linear-gradient(135deg, #0891B2 0%, #0E7490 100%)',
    chapters: [
      { id: 'math-ch-1', title: 'Sets, Relations and Functions' },
      { id: 'math-ch-2', title: 'Complex Numbers, Sequences & Series' },
      { id: 'math-ch-3', title: 'Permutations, Combinations & Commercial Maths' },
    ],
  },
  {
    id: 'english',
    name: 'English',
    iconKey: 'english',
    gradient: 'linear-gradient(135deg, #DB2777 0%, #BE185D 100%)',
    chapters: [
      { id: 'eng-ch-1', title: 'Prose & Reading Comprehension' },
      { id: 'eng-ch-2', title: 'Poetry Appreciation & Poetic Devices' },
      { id: 'eng-ch-3', title: 'Writing Skills, Drama & Grammar' },
    ],
  },
  {
    id: 'it',
    name: 'Information Technology',
    iconKey: 'it',
    gradient: 'linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)',
    chapters: [
      { id: 'it-ch-1', title: 'Basics of Information Technology & DBMS' },
      { id: 'it-ch-2', title: 'Impressive Web Designing (HTML5)' },
      { id: 'it-ch-3', title: 'Client-Side Scripting (JavaScript) & Cyber Law' },
    ],
  },
  {
    id: 'physical-education',
    name: 'Physical Education',
    iconKey: 'pe',
    gradient: 'linear-gradient(135deg, #FACC15 0%, #EAB308 100%)',
    chapters: [
      { id: 'pe-ch-1', title: 'Physical Fitness & Balanced Nutrition' },
      { id: 'pe-ch-2', title: 'Yoga, Pranayama & Wellness' },
      { id: 'pe-ch-3', title: 'Sportsmanship, First Aid & Athletics' },
    ],
  },
];
