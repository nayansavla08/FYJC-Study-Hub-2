import type {
  AdminTestConfig,
  ExamAnswersMap,
  SavedExamProgress,
  StudentProfile,
} from '../types/exam.ts';

export {
  evaluateExamSubmission,
  isFillBlankAnswerCorrect,
  isSubQuestionAnswered,
} from './examEvaluator.ts';

const PROGRESS_STORAGE_KEY = 'fyjc_exam_saved_progress_v1';
const PROFILE_STORAGE_KEY = 'fyjc_student_profile_v1';
const ADMIN_CONFIG_STORAGE_KEY = 'fyjc_admin_test_config_v1';

export function formatSeatNoFromRoll(rollNumber: string): string {
  const digits = rollNumber.replace(/\D/g, '');
  const threeDigits = (digits || '001').slice(-3).padStart(3, '0');
  return `FYJC_${threeDigits}`.toUpperCase();
}

export function getStudentProfile(): StudentProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudentProfile>;
      return {
        fullName: parsed.fullName || 'Student',
        rollNumber: parsed.rollNumber || '001',
      };
    }
  } catch {
    // ignore
  }
  return { fullName: 'Student', rollNumber: '001' };
}

export function saveStudentProfile(profile: StudentProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function getAdminTestConfig(): AdminTestConfig {
  try {
    const raw = localStorage.getItem(ADMIN_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminTestConfig>;
      return {
        invigilatorCode: parsed.invigilatorCode || 'INV2026',
        finishPassword: parsed.finishPassword || '1234',
        durationMinutes: Number(parsed.durationMinutes) || 180,
      };
    }
  } catch {
    // ignore
  }
  return {
    invigilatorCode: 'INV2026',
    finishPassword: '1234',
    durationMinutes: 180,
  };
}

export function saveAdminTestConfig(config: AdminTestConfig): void {
  try {
    localStorage.setItem(ADMIN_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function calculateAnswerByteSize(answers: ExamAnswersMap): number {
  const serialized = JSON.stringify(answers || {});
  return new TextEncoder().encode(serialized).length + 229;
}

export function formatTimeHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function getAllSavedProgress(): Record<string, SavedExamProgress> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getSavedProgress(
  paperId: string,
  seatNo: string
): SavedExamProgress | null {
  const all = getAllSavedProgress();
  const key = `${paperId}::${seatNo.trim().toUpperCase()}`;
  return all[key] || null;
}

export function saveExamProgress(progress: SavedExamProgress): void {
  try {
    const all = getAllSavedProgress();
    const key = `${progress.paperId}::${progress.session.seatNo
      .trim()
      .toUpperCase()}`;
    all[key] = progress;
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function clearExamProgress(paperId: string, seatNo: string): void {
  try {
    const all = getAllSavedProgress();
    const key = `${paperId}::${seatNo.trim().toUpperCase()}`;
    delete all[key];
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
