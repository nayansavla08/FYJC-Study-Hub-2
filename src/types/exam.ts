export type StreamOption = 'Science' | 'Arts' | 'Commerce';

export type QuestionSectionType =
  | 'fill-blank'
  | 'true-false'
  | 'mcq-single'
  | 'mcq-two'
  | 'mcq-three'
  | 'match'
  | 'short-answer'
  | 'long-answer'
  | 'program';

export interface QuestionMarkingScheme {
  marksPerCorrect: number;
  wrongMarks: number;
  negativeMarkingEnabled: boolean;
  negativeMarks: number;
}

export interface MatchPairLeft {
  key: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface MatchPairRight {
  num: string;
  text: string;
}

export interface SubQuestion {
  id: string;
  label: string; // e.g., 'Q1', 'Q2', ...
  prompt: string;
  options?: string[];
  // Correct answers for auto-grading:
  correctText?: string[]; // accepted case-insensitive values for fill-blank
  correctBoolean?: 'True' | 'False';
  correctOptionIndex?: number; // for mcq-single
  correctOptionIndices?: number[]; // for mcq-two & mcq-three
  matchLeft?: MatchPairLeft[];
  matchRight?: MatchPairRight[];
  correctMatches?: Record<string, string>; // e.g., { A: '4', B: '2', C: '1', D: '3' }
  modelAnswer?: string; // for short-answer, long-answer and program review
}

export interface ExamSection {
  id: string; // 'Q1' .. 'Q8'
  title: string; // e.g., 'Question No 1. FILL IN THE BLANKS'
  shortLabel: string; // e.g., 'Q1'
  type: QuestionSectionType;
  marksPerQuestion: number;
  questionCount: number;
  totalMarks: number;
  marksFormula: string; // e.g., '10 x 1 = 10 Marks'
  markingScheme?: QuestionMarkingScheme;
  questions: SubQuestion[];
}

export interface ExamPaper {
  paperId: string;
  title: string;
  subtitle: string;
  boardTitle: string;
  examHeading: string;
  board?: string;
  className?: string;
  subject?: string;
  subjectCode: string;
  collegeIndexNo: string;
  batch: string;
  batchPrefix?: string;
  placementSection?: string;
  durationMinutes: number;
  totalMarks: number;
  passPercentage?: number;
  invigilatorCode?: string;
  invigilatorPassword: string;
  status?: 'draft' | 'published';
  isPublished?: boolean;
  isActive?: boolean;
  visibleToStudents?: boolean;
  createdAt?: string;
  updatedAt?: string;
  sections: ExamSection[];
}

// Stored answers keyed by sectionId -> subQuestionId -> value
export type AnswerValue = string | string[] | Record<string, string>;

export type ExamAnswersMap = Record<string, SectionAnswers>;

export type SectionAnswers = Record<string, AnswerValue>;

export interface StudentSession {
  seatNo: string;
  studentName?: string;
  rollNumber?: string;
  division?: string;
  stream: StreamOption;
  invigilatorSignature: string;
  collegeIndexNo: string;
  hcCode: string;
  loginTimestamp: string;
}

export interface SavedExamProgress {
  paperId: string;
  session: StudentSession;
  answers: ExamAnswersMap;
  submittedSections: string[]; // sections where Submit was clicked
  remainingSeconds: number;
  lastSavedAt: string;
}

export interface QuestionEvaluationRow {
  sectionId: string;
  sectionTitle: string;
  questionNumber: string; // e.g., 'Q1 - Q1' or 'Q6 (A)'
  questionText: string;
  studentResponse: string;
  correctAnswer: string;
  resultStatus: 'Correct' | 'Wrong' | 'Not Attempted' | 'Pending Review';
  marksAwarded: number;
  maxMarks: number;
}

export interface ExamAttemptResult {
  attemptId: string;
  paperId: string;
  paperTitle: string;
  subject?: string;
  subjectCode?: string;
  collegeIndexNo?: string;
  batch?: string;
  studentId?: string;
  studentName?: string;
  division?: string;
  rollNumber?: string;
  seatNo: string;
  stream: StreamOption;
  completedAt: string;
  timeTakenSeconds: number;
  autoGradedScore: number;
  autoGradedMax: number;
  subjectiveMax: number;
  totalPaperMarks: number;
  percentage: number;
  passed: boolean;
  passPercentage: number;
  answers: ExamAnswersMap;
  sectionBreakdown: {
    sectionId: string;
    title: string;
    earned: number | null; // null for subjective sections Q7/Q8
    max: number;
    answeredCount: number;
    totalCount: number;
  }[];
  questionEvaluations: QuestionEvaluationRow[];
}

export interface AdminNotification {
  id: string;
  message: string;
  studentName: string;
  seatNo: string;
  paperId: string;
  score: number;
  maxScore: number;
  percentage: number;
  createdAt: string;
  read: boolean;
}

export interface StudentProfile {
  fullName: string;
  rollNumber: string; // 3-digit roll number e.g. '001' or '021'
}

export interface AdminTestConfig {
  invigilatorCode: string; // Required on Login screen
  finishPassword: string; // Required on Finish Exam
  durationMinutes: number;
}
