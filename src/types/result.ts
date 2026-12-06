export type TableSubjectId =
  | 'english'
  | 'economics'
  | 'ocm'
  | 'bk'
  | 'sp'
  | 'it';

export type ExamColumnKey =
  | 'ut1'
  | 'terminal'
  | 'ut2'
  | 'annual'
  | 'internal';

export type EditableExamColumnKey = 'ut1' | 'terminal' | 'ut2' | 'annual';

export interface LoggedInStudentProfile {
  name: string;
  rollNo: string;
  division: string;
  batch?: string;
  studentId?: string;
  email?: string;
}

export type TableMarksState = Record<
  TableSubjectId,
  Record<ExamColumnKey, string>
>;

export interface CellEvaluation {
  raw: string;
  numericValue: number;
  hasValue: boolean;
  valid: boolean;
  error?: string;
}

export interface SubjectRowComputation {
  id: TableSubjectId;
  label: string;
  cells: Record<ExamColumnKey, CellEvaluation>;
  total200: number | null;
  isPass: boolean;
  marksRequiredToPass: number;
  graceMarksApplied: number;
  hasError: boolean;
}

export interface ColumnTotalEntry {
  sum: number;
  hasAnyValue: boolean;
  hasError: boolean;
  maxPossible: number;
}

export interface ColumnTotalsComputation {
  columns: Record<ExamColumnKey, ColumnTotalEntry>;
  grandTotal: {
    sum: number;
    hasError: boolean;
  };
  columnPercentages: Record<EditableExamColumnKey, number | null>;
}

export interface OverallComputation {
  hasAnyError: boolean;
  anyStudentInput: boolean;
  grandTotal: number;
  percentage: number;
  graceSubjectsCount: number;
  totalGraceUsed: number;
  passedWithGrace: boolean;
}

export interface SavedTablePayload {
  student: LoggedInStudentProfile;
  marks: TableMarksState;
  savedAt: string;
}

export interface UpdateHistoryEntry {
  id: string;
  updateNumber: number;
  updatedBy: string;
  updatedAt: string;
  note: string;
  marksSnapshot: TableMarksState;
}

export interface StoredStudentRecord {
  id: string;
  student: LoggedInStudentProfile;
  marks: TableMarksState;
  updateCount: number;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
  history: UpdateHistoryEntry[];
}

export interface SupabaseResultRowPayload {
  student_key: string;
  student_id?: string;
  student_name: string;
  roll_no: string;
  division: string;
  subject_id: TableSubjectId;
  subject_label: string;
  ut1: number | null;
  terminal: number | null;
  ut2: number | null;
  annual: number | null;
  internal: number | null;
  total_200: number | null;
  is_pass: boolean;
  marks_required_to_pass: number;
}

export interface ResultUpdateNotification {
  id: string;
  studentKey: string;
  studentName: string;
  rollNo: string;
  division: string;
  batch?: string;
  examNames: string[];
  message: string;
  updatedAt: string;
  createdAtIso: string;
  read: boolean;
}
