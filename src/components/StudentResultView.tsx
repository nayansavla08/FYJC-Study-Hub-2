import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ResultTable } from './ResultTable';
import { EditableButtonControl } from './EditableButtonLabel';
import {
  fetchProfileFromSupabase,
  fetchSavedMarksFromSupabase,
  fetchStudentMarksFromServer,
  loadTableFromLocalStorage,
  resolveStudentProfile,
  saveTableResult,
} from '../lib/storage';
import {
  ExamColumnKey,
  LoggedInStudentProfile,
  TableMarksState,
  TableSubjectId,
} from '../types/result';
import {
  buildSupabaseRows,
  computeTableResult,
  createInitialTableMarks,
  getMaxMarksForColumn,
  normalizeMarksState,
  sanitizeIntegerMarkInput,
} from '../utils/calculator';

interface StudentResultViewProps {
  profileOverride?: LoggedInStudentProfile;
  embeddedInDashboard?: boolean;
  onBack?: () => void;
}

export default function StudentResultView({
  profileOverride,
  embeddedInDashboard = false,
  onBack,
}: StudentResultViewProps) {
  const [student, setStudent] = useState<LoggedInStudentProfile>(() =>
    resolveStudentProfile(profileOverride)
  );
  const [marks, setMarks] = useState<TableMarksState>(() =>
    createInitialTableMarks()
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [popupText, setPopupText] = useState<string | null>(null);
  const popupTimerRef = useRef<number | null>(null);

  // Sync immediate profile prop updates cleanly
  useEffect(() => {
    if (profileOverride) {
      setStudent(resolveStudentProfile(profileOverride));
    }
  }, [
    profileOverride?.name,
    profileOverride?.rollNo,
    profileOverride?.division,
    profileOverride?.studentId,
    profileOverride?.email,
  ]);

  // Sync Student Profile automatically on load, storage change, window focus, or custom update
  useEffect(() => {
    const syncProfile = () => {
      const next = resolveStudentProfile(profileOverride);
      setStudent(next);
      void fetchProfileFromSupabase(next.name).then((remoteProfile) => {
        if (remoteProfile) {
          setStudent(remoteProfile);
        }
      });
    };

    syncProfile();
    window.addEventListener('storage', syncProfile);
    window.addEventListener('student-profile-updated', syncProfile);

    return () => {
      window.removeEventListener('storage', syncProfile);
      window.removeEventListener('student-profile-updated', syncProfile);
    };
  }, [
    profileOverride?.name,
    profileOverride?.rollNo,
    profileOverride?.division,
    profileOverride?.studentId,
    profileOverride?.email,
  ]);

  // Load saved marks on initial load / profile change (LocalStorage + Server + Supabase)
  useEffect(() => {
    let active = true;
    const saved = loadTableFromLocalStorage(student);
    if (saved && saved.marks) {
      setMarks(normalizeMarksState(saved.marks));
    }

    void fetchStudentMarksFromServer(student).then((serverMarks) => {
      if (active && serverMarks) {
        setMarks(serverMarks);
      }
    });

    void fetchSavedMarksFromSupabase(student.name).then((remoteMarks) => {
      if (active && remoteMarks) {
        setMarks(remoteMarks);
      }
    });

    return () => {
      active = false;
    };
  }, [student.name, student.rollNo, student.division, student.studentId]);

  // Clear popup timer on unmount
  useEffect(() => {
    return () => {
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
      }
    };
  }, []);

  const { rows, totals, overall } = useMemo(
    () => computeTableResult(marks, { unlockAll: false }),
    [marks]
  );

  const triggerSuccessPopup = (text: string) => {
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
    }
    setPopupText(text);
    popupTimerRef.current = window.setTimeout(() => {
      setPopupText(null);
      popupTimerRef.current = null;
    }, 2000);
  };

  const handleCellChange = (
    subjectId: TableSubjectId,
    examKey: ExamColumnKey,
    value: string
  ) => {
    // Student can ONLY edit Unit Test 1 and Terminal columns
    if (examKey !== 'ut1' && examKey !== 'terminal') {
      return;
    }

    const sanitized = sanitizeIntegerMarkInput(value, getMaxMarksForColumn(examKey));
    if (sanitized === null) {
      return;
    }

    setMarks((prev) => ({
      ...prev,
      [subjectId]: {
        ...prev[subjectId],
        [examKey]: sanitized,
      },
    }));
    setErrorMessage(null);
  };

  const handleSave = async () => {
    if (overall.hasAnyError) {
      setErrorMessage(
        'Please fix the invalid marks highlighted in red before saving.'
      );
      return;
    }

    if (!overall.anyStudentInput) {
      setErrorMessage('Please enter your marks before saving.');
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);

    const savedAt = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const outcome = await saveTableResult(
      {
        student,
        marks,
        savedAt,
      },
      buildSupabaseRows(student, rows)
    );

    setIsSaving(false);

    if (outcome.localSaved) {
      if (outcome.marks) {
        setMarks(outcome.marks);
      }
      triggerSuccessPopup('Your Marks Are Saved');
    } else {
      setErrorMessage(outcome.message);
    }
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const returnUrl =
      params.get('returnUrl')?.trim() || params.get('backUrl')?.trim();

    if (returnUrl) {
      try {
        const resolved = new URL(returnUrl, window.location.origin);
        if (resolved.origin === window.location.origin) {
          window.location.assign(resolved.href);
          return;
        }
      } catch {
        // Ignore malformed returnUrl
      }
    }

    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'NAVIGATE_BACK', source: 'my-result' },
        '*'
      );
    }

    if (window.history.length > 1) {
      window.history.back();
      return;
    }

    if (document.referrer && document.referrer !== window.location.href) {
      window.location.assign(document.referrer);
      return;
    }

    window.location.assign('/');
  };

  return (
    <div
      className={
        embeddedInDashboard
          ? 'flex-1 min-h-0 min-w-0 w-full bg-[#0A1633] rounded-2xl overflow-y-auto overflow-x-hidden flex flex-col py-2 px-2 sm:px-3.5 lg:px-4'
          : 'min-h-screen w-full bg-[#0A1633] flex flex-col py-2.5 px-2.5 sm:px-5 overflow-x-hidden'
      }
    >
      <div
        className={`${
          embeddedInDashboard ? 'w-full' : 'max-w-[1280px] w-full'
        } mx-auto my-auto space-y-1.5 sm:space-y-2 min-w-0`}
      >
        {/* Clean Top Bar: Name, Roll No, Div fetched directly from Student Profile */}
        <section
          aria-label="Student Profile Details"
          className="bg-white rounded-xl px-3 sm:px-4 py-1.5 sm:py-2 shadow-[0_8px_24px_rgba(3,10,30,0.28)] border border-slate-200 flex items-center"
        >
          <p className="text-[12.5px] sm:text-[14px] font-bold text-slate-900 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>Name: {student.name}</span>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span>Roll No: {student.rollNo}</span>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span>Div: {student.division}</span>
          </p>
        </section>

        {/* Exact 8-Column Marks Table */}
        <main className="min-w-0 w-full">
          <ResultTable
            rows={rows}
            totals={totals}
            marks={marks}
            unlockAll={false}
            onChangeCell={handleCellChange}
          />
        </main>

        {/* Single Row Footer: Left = 2-Line Dark Blue Grace Marks Note, Right = Save My Result + Back */}
        <footer className="bg-white rounded-xl px-3 sm:px-3.5 py-2 shadow-[0_8px_24px_rgba(3,10,30,0.28)] border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="inline-block w-full sm:w-auto rounded-lg border-[1.5px] border-[#0A1633] bg-blue-50/90 px-2.5 sm:px-3 py-1 sm:py-1.5">
              <p className="text-[10.5px] sm:text-[11px] font-bold text-[#040D24] leading-snug">
                <span className="block xl:whitespace-nowrap">
                  Grace Marks: If a student falls short of the passing threshold
                  by a narrow margin, grace marks may be awarded
                </span>
                <span className="block xl:whitespace-nowrap">
                  strictly as per Maharashtra State Board (MSBSHSE) norms and
                  KJSAC examination committee rules.
                </span>
              </p>
            </div>

            {errorMessage && (
              <p role="alert" className="text-xs font-bold text-red-600 mt-1">
                {errorMessage}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 sm:gap-2.5 shrink-0">
            <EditableButtonControl
              buttonId="result_view__save_my_result"
              section="My Result"
              defaultLabel="Save My Result"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={isSaving}
                  className="h-8 sm:h-9 inline-flex items-center gap-1.5 rounded-lg bg-[#0A1633] hover:bg-[#132554] active:bg-[#081129] disabled:opacity-60 text-white text-xs sm:text-sm font-bold px-3.5 sm:px-5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                  {label}
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="result_view__back"
              section="My Result"
              defaultLabel="Back"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleBack}
                  className="h-8 sm:h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-900 text-xs sm:text-sm font-bold px-3.5 sm:px-5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                    aria-hidden="true"
                  />
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </footer>
      </div>

      {/* Centered Confirmation Popup (auto-closes after 2 seconds) */}
      {popupText && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4"
        >
          <div className="bg-white rounded-2xl px-7 py-6 shadow-2xl border border-slate-200 flex flex-col items-center text-center gap-3 max-w-sm w-full">
            <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center">
              <CheckCircle2
                className="w-7 h-7 text-emerald-600"
                aria-hidden="true"
              />
            </div>
            <p className="text-base font-extrabold text-slate-900">
              {popupText}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
