import type {
  CellEvaluation,
  ColumnTotalEntry,
  ColumnTotalsComputation,
  EditableExamColumnKey,
  ExamColumnKey,
  LoggedInStudentProfile,
  OverallComputation,
  SubjectRowComputation,
  SupabaseResultRowPayload,
  TableMarksState,
  TableSubjectId,
} from '../types/result';

export const DEFAULT_INTERNAL_MARKS = 15;
export const PASSING_MARKS_PER_SUBJECT = 70; // 35% of 200 (MSBSHSE FYJC Commerce norm)
export const MAX_TOTAL_PER_SUBJECT = 200;
export const MAX_GRAND_TOTAL = 1200; // 6 subjects x 200
export const MAX_MSBSHSE_GRACE_TOTAL = 15;
export const MAX_MSBSHSE_GRACE_PER_SUBJECT = 10;
export const MAX_MSBSHSE_GRACE_SUBJECTS = 3;

export interface ExamColumnConfig {
  key: ExamColumnKey;
  title: string;
  subtitle: string;
  maxMarks: number;
  locked: boolean;
}

export const EXAM_COLUMNS: readonly ExamColumnConfig[] = [
  {
    key: 'ut1',
    title: 'Unit Test 1',
    subtitle: 'Out of 25',
    maxMarks: 25,
    locked: false,
  },
  {
    key: 'terminal',
    title: 'Terminal',
    subtitle: 'Out of 50',
    maxMarks: 50,
    locked: false,
  },
  {
    key: 'ut2',
    title: 'Unit Test 2',
    subtitle: 'Out of 25',
    maxMarks: 25,
    locked: true,
  },
  {
    key: 'annual',
    title: 'Annual',
    subtitle: 'Out of 80',
    maxMarks: 80,
    locked: true,
  },
  {
    key: 'internal',
    title: 'Internal',
    subtitle: 'Out of 20',
    maxMarks: 20,
    locked: true,
  },
] as const;

export const RESULT_TABLE_SUBJECTS: readonly {
  id: TableSubjectId;
  label: string;
}[] = [
  { id: 'english', label: 'English' },
  { id: 'economics', label: 'Economics' },
  { id: 'ocm', label: 'Organisation of Commerce and Management' },
  { id: 'bk', label: 'Book Keeping & Accountancy' },
  { id: 'sp', label: 'S.P. / Maths' },
  { id: 'it', label: 'Information Technology' },
] as const;

export function createInitialTableMarks(): TableMarksState {
  const initial = {} as TableMarksState;
  for (const subj of RESULT_TABLE_SUBJECTS) {
    initial[subj.id] = {
      ut1: '',
      terminal: '',
      ut2: '',
      annual: '',
      internal: String(DEFAULT_INTERNAL_MARKS),
    };
  }
  return initial;
}

function stripMarkToIntegerString(raw: unknown, maxMarks?: number): string {
  if (raw === null || raw === undefined) return '';
  const trimmed = String(raw).trim();
  if (trimmed === '') return '';
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return trimmed;
  const rounded = Math.round(num);
  if (typeof maxMarks === 'number' && rounded > maxMarks) {
    return String(rounded);
  }
  return String(rounded);
}

export function getMaxMarksForColumn(examKey: ExamColumnKey): number {
  return EXAM_COLUMNS.find((c) => c.key === examKey)?.maxMarks ?? 100;
}

export function sanitizeIntegerMarkInput(
  rawValue: string,
  maxMarks: number
): string | null {
  if (rawValue === '') return '';
  if (!/^\d+$/.test(rawValue)) return null;
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxMarks) {
    return null;
  }
  return String(parsed);
}

export function normalizeMarksState(raw: unknown): TableMarksState {
  const base = createInitialTableMarks();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const record = raw as Record<string, unknown>;
  for (const subj of RESULT_TABLE_SUBJECTS) {
    const subjRaw = record[subj.id];
    if (!subjRaw || typeof subjRaw !== 'object') {
      continue;
    }
    const subjObj = subjRaw as Record<string, unknown>;
    for (const col of EXAM_COLUMNS) {
      const val = subjObj[col.key];
      if (typeof val === 'string') {
        const cleaned = stripMarkToIntegerString(val, col.maxMarks);
        if (col.key === 'internal') {
          const num = Number(cleaned);
          if (cleaned === '' || (Number.isFinite(num) && num > DEFAULT_INTERNAL_MARKS)) {
            base[subj.id][col.key] = String(DEFAULT_INTERNAL_MARKS);
          } else {
            base[subj.id][col.key] = cleaned;
          }
        } else {
          base[subj.id][col.key] = cleaned;
        }
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        const rounded = Math.round(val);
        if (col.key === 'internal' && rounded > DEFAULT_INTERNAL_MARKS) {
          base[subj.id][col.key] = String(DEFAULT_INTERNAL_MARKS);
        } else {
          base[subj.id][col.key] = String(rounded);
        }
      }
    }
  }

  return base;
}

export function formatNum(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return String(Math.round(value));
}

export function formatPct1Decimal(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return `${value.toFixed(1)}%`;
}

function evaluateCell(
  rawInput: string,
  maxMarks: number,
  isLockedDefaultInternal: boolean
): CellEvaluation {
  const trimmed = (rawInput ?? '').trim();

  if (trimmed === '') {
    if (isLockedDefaultInternal) {
      return {
        raw: String(DEFAULT_INTERNAL_MARKS),
        numericValue: DEFAULT_INTERNAL_MARKS,
        hasValue: true,
        valid: true,
      };
    }
    return {
      raw: '',
      numericValue: 0,
      hasValue: false,
      valid: true,
    };
  }

  if (!/^\d+$/.test(trimmed)) {
    return {
      raw: rawInput,
      numericValue: 0,
      hasValue: true,
      valid: false,
      error: 'Whole numbers only',
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      raw: rawInput,
      numericValue: 0,
      hasValue: true,
      valid: false,
      error: 'Invalid',
    };
  }

  if (parsed < 0) {
    return {
      raw: rawInput,
      numericValue: 0,
      hasValue: true,
      valid: false,
      error: 'Min 0',
    };
  }

  if (parsed > maxMarks) {
    return {
      raw: rawInput,
      numericValue: 0,
      hasValue: true,
      valid: false,
      error: `Max ${maxMarks}`,
    };
  }

  return {
    raw: rawInput,
    numericValue: Math.round(parsed),
    hasValue: true,
    valid: true,
  };
}

export function computeTableResult(
  marks: TableMarksState,
  options?: { unlockAll?: boolean }
): {
  rows: SubjectRowComputation[];
  totals: ColumnTotalsComputation;
  overall: OverallComputation;
} {
  const unlockAll = Boolean(options?.unlockAll);
  const rows: SubjectRowComputation[] = [];

  const columnSums: Record<ExamColumnKey, number> = {
    ut1: 0,
    terminal: 0,
    ut2: 0,
    annual: 0,
    internal: 0,
  };
  const columnHasAny: Record<ExamColumnKey, boolean> = {
    ut1: false,
    terminal: false,
    ut2: false,
    annual: false,
    internal: false,
  };
  const columnErrors: Record<ExamColumnKey, boolean> = {
    ut1: false,
    terminal: false,
    ut2: false,
    annual: false,
    internal: false,
  };

  let grandTotalSum = 0;
  let hasAnyError = false;
  let anyStudentInput = false;

  for (const subj of RESULT_TABLE_SUBJECTS) {
    const subjMarks = marks[subj.id] ?? {
      ut1: '',
      terminal: '',
      ut2: '',
      annual: '',
      internal: String(DEFAULT_INTERNAL_MARKS),
    };

    const cells = {} as Record<ExamColumnKey, CellEvaluation>;
    let rowHasError = false;

    for (const col of EXAM_COLUMNS) {
      const raw = subjMarks[col.key] ?? '';
      const isLockedInternal = !unlockAll && col.key === 'internal';
      const effectiveRaw =
        isLockedInternal && raw.trim() !== '' && Number(raw) > col.maxMarks
          ? String(DEFAULT_INTERNAL_MARKS)
          : raw;
      const cell = evaluateCell(effectiveRaw, col.maxMarks, isLockedInternal);
      cells[col.key] = cell;

      if (!cell.valid) {
        rowHasError = true;
        hasAnyError = true;
        columnErrors[col.key] = true;
      } else {
        if (cell.hasValue && (col.key !== 'internal' || raw.trim() !== '')) {
          columnHasAny[col.key] = true;
        }
        if (cell.hasValue) {
          columnSums[col.key] = Math.round((columnSums[col.key] + cell.numericValue) * 100) / 100;
        }
      }

      if (
        (col.key === 'ut1' || col.key === 'terminal') &&
        raw.trim() !== ''
      ) {
        anyStudentInput = true;
      } else if (
        unlockAll &&
        (col.key === 'ut2' || col.key === 'annual') &&
        raw.trim() !== ''
      ) {
        anyStudentInput = true;
      }
    }

    const hasRowExamMarks =
      cells.ut1.hasValue ||
      cells.terminal.hasValue ||
      cells.ut2.hasValue ||
      cells.annual.hasValue ||
      (unlockAll &&
        cells.internal.hasValue &&
        (subjMarks.internal ?? '').trim() !== '' &&
        cells.internal.numericValue !== DEFAULT_INTERNAL_MARKS);

    let total200: number | null = null;
    if (!rowHasError && hasRowExamMarks) {
      const effectiveInternal = cells.internal.hasValue
        ? cells.internal.numericValue
        : DEFAULT_INTERNAL_MARKS;
      total200 =
        Math.round(
          (cells.ut1.numericValue +
            cells.terminal.numericValue +
            cells.ut2.numericValue +
            cells.annual.numericValue +
            effectiveInternal) *
            100
        ) / 100;
      grandTotalSum = Math.round((grandTotalSum + total200) * 100) / 100;
    }

    const isPass =
      total200 !== null && total200 >= PASSING_MARKS_PER_SUBJECT;
    const marksRequiredToPass =
      total200 === null
        ? PASSING_MARKS_PER_SUBJECT
        : Math.max(
            0,
            Math.round((PASSING_MARKS_PER_SUBJECT - total200) * 100) / 100
          );

    rows.push({
      id: subj.id,
      label: subj.label,
      cells,
      total200,
      isPass,
      marksRequiredToPass,
      graceMarksApplied: 0,
      hasError: rowHasError,
    });
  }

  // MSBSHSE Grace Marks evaluation across rows that have marks entered:
  // If failing subjects <= 3, each shortfall <= 10, and total shortfall <= 15
  const failingRowsWithMarks = rows.filter(
    (r) =>
      !r.hasError &&
      r.total200 !== null &&
      !r.isPass &&
      r.marksRequiredToPass > 0
  );
  const totalShortfall = failingRowsWithMarks.reduce(
    (acc, r) => acc + r.marksRequiredToPass,
    0
  );
  const canApplyGrace =
    failingRowsWithMarks.length > 0 &&
    failingRowsWithMarks.length <= MAX_MSBSHSE_GRACE_SUBJECTS &&
    failingRowsWithMarks.every(
      (r) => r.marksRequiredToPass <= MAX_MSBSHSE_GRACE_PER_SUBJECT
    ) &&
    totalShortfall <= MAX_MSBSHSE_GRACE_TOTAL;

  if (canApplyGrace) {
    for (const r of failingRowsWithMarks) {
      r.graceMarksApplied = r.marksRequiredToPass;
    }
  }

  const columns = {} as Record<ExamColumnKey, ColumnTotalEntry>;
  for (const col of EXAM_COLUMNS) {
    columns[col.key] = {
      sum: columnSums[col.key],
      hasAnyValue: columnHasAny[col.key],
      hasError: columnErrors[col.key],
      maxPossible: RESULT_TABLE_SUBJECTS.length * col.maxMarks,
    };
  }

  const editableKeys: EditableExamColumnKey[] = [
    'ut1',
    'terminal',
    'ut2',
    'annual',
  ];
  const columnPercentages = {} as Record<EditableExamColumnKey, number | null>;
  for (const key of editableKeys) {
    const colInfo = columns[key];
    if (!colInfo.hasAnyValue || colInfo.hasError || colInfo.maxPossible <= 0) {
      columnPercentages[key] = null;
    } else {
      columnPercentages[key] =
        Math.round(((colInfo.sum / colInfo.maxPossible) * 100) * 10) / 10;
    }
  }

  const overallPercentage =
    Math.round(((grandTotalSum / MAX_GRAND_TOTAL) * 100) * 100) / 100;

  return {
    rows,
    totals: {
      columns,
      grandTotal: {
        sum: grandTotalSum,
        hasError: hasAnyError,
      },
      columnPercentages,
    },
    overall: {
      hasAnyError,
      anyStudentInput,
      grandTotal: grandTotalSum,
      percentage: overallPercentage,
      graceSubjectsCount: canApplyGrace ? failingRowsWithMarks.length : 0,
      totalGraceUsed: canApplyGrace ? totalShortfall : 0,
      passedWithGrace: canApplyGrace,
    },
  };
}

export function makeStudentKey(student: LoggedInStudentProfile): string {
  if (student.studentId && student.studentId.trim() !== '') {
    return `uid:${student.studentId.trim()}`;
  }
  const slug = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'na';
  return `${slug(student.name)}__${slug(student.rollNo)}__${slug(
    student.division
  )}`;
}

export function buildSupabaseRows(
  student: LoggedInStudentProfile,
  rows: SubjectRowComputation[]
): SupabaseResultRowPayload[] {
  const studentKey = makeStudentKey(student);
  return rows.map((row) => ({
    student_key: studentKey,
    student_id: student.studentId,
    student_name: student.name,
    roll_no: student.rollNo,
    division: student.division,
    subject_id: row.id,
    subject_label: row.label,
    ut1: row.cells.ut1.hasValue ? row.cells.ut1.numericValue : null,
    terminal: row.cells.terminal.hasValue ? row.cells.terminal.numericValue : null,
    ut2: row.cells.ut2.hasValue ? row.cells.ut2.numericValue : null,
    annual: row.cells.annual.hasValue ? row.cells.annual.numericValue : null,
    internal: row.cells.internal.hasValue
      ? row.cells.internal.numericValue
      : DEFAULT_INTERNAL_MARKS,
    total_200: row.total200,
    is_pass: row.isPass,
    marks_required_to_pass: row.marksRequiredToPass,
  }));
}
