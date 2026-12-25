import { Suspense, useState, useEffect, useRef, useMemo, type FormEvent } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  Pencil,
  Trash2,
  Lock,
  Home,
  Eye,
  Users,
  AlertTriangle,
  Award,
  RotateCcw,
  ShieldCheck,
  Download,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import type { ExamAttemptResult, ExamPaper } from '../types/exam';
import {
  fetchStudentItExamPapers,
  fetchAdminItExamPapers,
  fetchAdminAllItExamSubmissions,
  fetchMyItExamSubmissions,
  getItExamVisibilityStatus,
  isItExamVisibleToStudents,
  matchesItSubjectFilter,
  resetAllItExamSubmissions,
  resetSingleItExamSubmission,
  subscribeItExamPapers,
  toggleItExamPaperActive,
} from '../lib/itExamPortal';
import {
  downloadItMcqResultsExcel,
  formatItTestDateTime,
} from '../utils/itTestResultExcelExport';
import type {
  UniversalPublishPreview,
  UniversalPublishActionResult,
} from './UniversalPublishModal';
const UniversalPublishModal = lazyWithRetry(() => import('./UniversalPublishModal'));
import { saveContentDraft } from '../lib/drafts';
import { supabase } from '../lib/supabase';
import {
  type McqTest,
  type McqQuestion,
  type McqDifficulty,
  type McqSavedProgress,
  type McqSubmissionResult,
  type McqResultRecord,
  type StudentMcqLockRecord,
  type McqTestInstructionsConfig,
  MCQ_SUBJECT_OPTIONS,
  getMcqSubjectLabel,
  normalizeMcqSubjectKey,
  normalizeMcqDifficulty,
  computeMcqDifficultyBreakdown,
  fetchMcqTests,
  fetchAllMcqTests,
  fetchMyMcqAttempts,
  checkStudentMcqAttempt,
  submitMcqTest,
  createMcqTest,
  updateMcqTest,
  toggleMcqTestActive,
  deleteMcqTest,
  subscribeMcqTests,
  fetchAllMcqResults,
  resetStudentMcqAttempt,
  saveMcqProgress,
  fetchMcqProgress,
  clearMcqProgress,
  writeLocalMcqProgress,
  readLocalMcqTestInstructions,
  fetchMcqTestInstructions,
  subscribeMcqTestInstructions,
  interpolateMcqInstructionText,
} from '../lib/subjectResources';
import { createApprovedAnnouncement } from '../lib/announcements';
import { EditableButtonControl } from './EditableButtonLabel';

interface McqTestSectionProps {
  mode: 'all' | 'subject';
  subjectId?: string;
  subjectName?: string;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  studentId?: string;
  studentName?: string;
  onBackToDashboard?: () => void;
  onActivity?: () => void;
  onStartBoardExam?: (paper: ExamPaper) => void;
  onViewBoardExamResult?: (paper: ExamPaper, result: ExamAttemptResult) => void;
  onOpenExamAdmin?: () => void;
  onGuidedTestModeChange?: (active: boolean) => void;
}

const GUIDED_MCQ_SUBJECT_KEYS = new Set(['economics', 'ocm', 'sp', 'book-keeping']);

function isGuidedChapterSubject(
  testSubjectId?: string,
  propSubjectId?: string,
  propSubjectName?: string
): boolean {
  return [testSubjectId, propSubjectId, propSubjectName].some((val) =>
    GUIDED_MCQ_SUBJECT_KEYS.has(normalizeMcqSubjectKey(val || ''))
  );
}

interface ChapterDisplayInfo {
  displayTitle: string;
  chapterNumber: string | null;
  chapterName: string;
}

function formatMcqChapterDisplay(rawTitle: string): ChapterDisplayInfo {
  const stripped = (rawTitle || '')
    .trim()
    .replace(
      /^(?:OCM|O\.C\.M\.?|Economics|SP|S\.P\.?|BK|B\.K\.?|Book[- ]Keeping(?: (?:&|and) Accountancy)?|Secretarial Practice|Organisation of Commerce(?: and Management)?)\s*[-–—:]\s*/i,
      ''
    )
    .replace(/\s*\((?:MCQ\s*Test|Test)\)\s*$/i, '')
    .trim();

  const chMatch = /^chapter\s+(\d+)\s*[:\-–—]?\s*(.+)$/i.exec(stripped);
  if (chMatch) {
    const chNum = chMatch[1].trim();
    const chName = chMatch[2].trim();
    return {
      chapterNumber: chNum,
      chapterName: chName,
      displayTitle: `Chapter ${chNum}: ${chName}`,
    };
  }

  return {
    chapterNumber: null,
    chapterName: stripped || rawTitle || 'Chapter Test',
    displayTitle: stripped || rawTitle || 'Chapter Test',
  };
}

function formatBkStudentCardTitle(rawTitle: string, testId?: string): string {
  const idClean = (testId || '').trim().toLowerCase();
  if (idClean === 'book-keeping-ch7-mcq') {
    return 'Chapter No. 7 - Depreciation';
  }
  if (idClean === 'book-keeping-ch8-mcq') {
    return 'Chapter No. 8 - Rectification of Errors';
  }

  const trimmed = (rawTitle || '').trim();
  if (
    /\b(?:chapter\s*(?:no\.?\s*)?(?:7|seven)|ch\.?\s*7)\b/i.test(trimmed) ||
    /\bdepreciation\b/i.test(trimmed)
  ) {
    return 'Chapter No. 7 - Depreciation';
  }
  if (
    /\b(?:chapter\s*(?:no\.?\s*)?(?:8|eight)|ch\.?\s*8)\b/i.test(trimmed) ||
    /\brectification\s+of\s+errors\b/i.test(trimmed)
  ) {
    return 'Chapter No. 8 - Rectification of Errors';
  }

  const info = formatMcqChapterDisplay(trimmed);
  const cleanedName = info.chapterName
    .replace(/\s*\((?:only\s+)?straight\s+line\s+method\)\s*/gi, '')
    .replace(/\s*straight\s+line\s+method\s*/gi, '')
    .replace(/\s*\(?(?:mcq\s*test|online\s*mcq\s*test)\)?\s*/gi, '')
    .replace(/^[-–—:\s]+|[-–—:\s]+$/g, '')
    .trim();

  if (info.chapterNumber) {
    return `Chapter No. ${info.chapterNumber} - ${cleanedName || info.chapterName}`;
  }
  return cleanedName || info.displayTitle;
}

function createEmptyQuestion(): McqQuestion {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    difficulty: 'Medium',
    explanation: '',
  };
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationWords(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

export default function McqTestSection({
  mode,
  subjectId,
  subjectName,
  isAdmin,
  isSuperAdmin = false,
  studentId,
  studentName,
  onBackToDashboard,
  onActivity,
  onStartBoardExam,
  onViewBoardExamResult,
  onOpenExamAdmin,
  onGuidedTestModeChange,
}: McqTestSectionProps) {
  const canManage = isAdmin;

  // Resolve student identity gracefully even if opened standalone without props
  const [fallbackStudentIdentity, setFallbackStudentIdentity] = useState<{
    id: string;
    name: string;
  }>({ id: '', name: '' });

  useEffect(() => {
    if (canManage || (studentId && studentName)) return;
    let active = true;
    const resolveStudent = async () => {
      if (!supabase) return;
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes?.user?.id || '';
      if (!uid || !active) return;
      const { data: prof } = await supabase
        .from('profiles')
        .select('first_name, surname, full_name, email')
        .eq('id', uid)
        .maybeSingle();
      if (!active) return;
      const resolvedName =
        [prof?.first_name, prof?.surname].filter(Boolean).join(' ').trim() ||
        prof?.full_name ||
        prof?.email ||
        'Student';
      setFallbackStudentIdentity({ id: uid, name: resolvedName });
    };
    void resolveStudent();
    return () => {
      active = false;
    };
  }, [canManage, studentId, studentName]);

  const resolvedStudentId = studentId || fallbackStudentIdentity.id || 'student';
  const resolvedStudentName =
    (studentName && studentName.trim()) ||
    fallbackStudentIdentity.name ||
    'Student';

  // Data state
  const [mcqTests, setMcqTests] = useState<McqTest[]>([]);
  const [boardExams, setBoardExams] = useState<ExamPaper[]>([]);
  const [myBoardExamAttempts, setMyBoardExamAttempts] = useState<
    Record<string, ExamAttemptResult>
  >({});
  const [boardExamsLoading, setBoardExamsLoading] = useState(false);
  const [selectedBoardPlacement, setSelectedBoardPlacement] = useState<string>('All');
  const [mcqLoading, setMcqLoading] = useState(true);
  const [mcqError, setMcqError] = useState<string | null>(null);
  const [mcqSuccess, setMcqSuccess] = useState<string | null>(null);

  // Filter / Admin sub-tab state
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [adminViewTab, setAdminViewTab] = useState<'tests' | 'results'>('tests');
  const [previewStudentView, setPreviewStudentView] = useState(false);
  const [allResults, setAllResults] = useState<McqResultRecord[]>([]);
  const [itExamResults, setItExamResults] = useState<ExamAttemptResult[]>([]);
  const [pendingItResetRow, setPendingItResetRow] =
    useState<ExamAttemptResult | null>(null);
  const [pendingItResetAll, setPendingItResetAll] = useState(false);
  const [itResetBusy, setItResetBusy] = useState(false);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [selectedExcelTestKey, setSelectedExcelTestKey] = useState<string>('ALL');
  const [resultsSearch, setResultsSearch] = useState('');

  // Admin Test & Question Builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingTest, setEditingTest] = useState<McqTest | null>(null);
  const [formTestTitle, setFormTestTitle] = useState('');
  const [formSubjectId, setFormSubjectId] = useState<string>(
    subjectId ? normalizeMcqSubjectKey(subjectId) : 'english'
  );
  const [formTimeLimit, setFormTimeLimit] = useState('15');
  const [formQuestionCount, setFormQuestionCount] = useState('2');
  const [formQuestions, setFormQuestions] = useState<McqQuestion[]>([
    createEmptyQuestion(),
    createEmptyQuestion(),
  ]);
  const [savingTest, setSavingTest] = useState(false);
  const [deletingTestId, setDeletingTestId] = useState<string | null>(null);
  const [togglingTestId, setTogglingTestId] = useState<string | null>(null);
  const [togglingBoardExamId, setTogglingBoardExamId] = useState<string | null>(null);
  const [resettingAttemptKey, setResettingAttemptKey] = useState<string | null>(null);
  const [confirmResetRowId, setConfirmResetRowId] = useState<string | null>(null);

  // Universal Pre-Publish Confirmation & Draft Modal on new test creation
  const [pendingPublish, setPendingPublish] = useState<{
    subjectId: string;
    subjectLabel: string;
    title: string;
    timeLimitMinutes: number;
    questions: McqQuestion[];
    preview: UniversalPublishPreview;
    defaultAnnouncementMessage: string;
  } | null>(null);

  // Active Test Player & Guided Flow state
  const [instructionsConfig, setInstructionsConfig] =
    useState<McqTestInstructionsConfig>(() => readLocalMcqTestInstructions());
  const [myAttempts, setMyAttempts] = useState<Record<string, StudentMcqLockRecord>>({});
  const [checkingTestId, setCheckingTestId] = useState<string | null>(null);
  const [startPopup, setStartPopup] = useState<{
    test: McqTest;
    savedProgress: McqSavedProgress | null;
  } | null>(null);
  const [activeTest, setActiveTest] = useState<McqTest | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [showUnansweredWarning, setShowUnansweredWarning] = useState(false);
  const [submittingTest, setSubmittingTest] = useState(false);
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<McqSubmissionResult | null>(null);
  const [showDetailResultList, setShowDetailResultList] = useState(false);
  const [lastSavedFeedback, setLastSavedFeedback] = useState<string | null>(null);
  const [copyWarningVisible, setCopyWarningVisible] = useState(false);
  const submitInFlightRef = useRef(false);
  const savedFeedbackTimerRef = useRef<number | null>(null);
  const copyWarningTimerRef = useRef<number | null>(null);
  const latestProgressRef = useRef<{
    activeTest: McqTest | null;
    selectedAnswers: Record<string, number>;
    activeQuestionIdx: number;
    remainingSeconds: number;
    isResultView: boolean;
  }>({
    activeTest: null,
    selectedAnswers: {},
    activeQuestionIdx: 0,
    remainingSeconds: 0,
    isResultView: false,
  });

  const loadTests = async (showSpinner = true) => {
    if (showSpinner) setMcqLoading(true);
    setMcqError(null);
    const [res, attemptsRes] = await Promise.all([
      mode === 'subject' && subjectId
        ? fetchMcqTests(subjectId, { isAdmin: canManage })
        : fetchAllMcqTests({ isAdmin: canManage }),
      !canManage ? fetchMyMcqAttempts() : Promise.resolve(null),
    ]);

    if (res.ok) {
      setMcqTests(res.tests);
    } else if (res.error) {
      setMcqError(res.error);
    }
    if (attemptsRes && attemptsRes.ok) {
      setMyAttempts(attemptsRes.attemptsByTestKey);
    }
    setMcqLoading(false);
  };

  const loadResults = async () => {
    if (!canManage) return;
    setResultsLoading(true);
    const isItMode =
      mode === 'all' ||
      normalizeMcqSubjectKey(subjectId || '') === 'it' ||
      normalizeMcqSubjectKey(subjectName || '') === 'it';
    const [res, itSubs] = await Promise.all([
      fetchAllMcqResults(),
      isItMode
        ? fetchAdminAllItExamSubmissions()
        : Promise.resolve<ExamAttemptResult[]>([]),
    ]);
    if (res.ok) {
      const filtered =
        mode === 'subject' && subjectId
          ? res.results.filter(
              (r) =>
                normalizeMcqSubjectKey(r.subjectId) ===
                normalizeMcqSubjectKey(subjectId)
            )
          : res.results;
      setAllResults(filtered);
    }
    if (isItMode) {
      setItExamResults(itSubs);
    }
    setResultsLoading(false);
  };

  useEffect(() => {
    setStartPopup(null);
    setActiveTest(null);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setShowDetailResultList(false);
    setLastSavedFeedback(null);
    setSubmittingTest(false);
    setShowUnansweredWarning(false);
    submitInFlightRef.current = false;
    setShowBuilder(false);
    setEditingTest(null);
    setPreviewStudentView(false);
    setFormSubjectId(subjectId ? normalizeMcqSubjectKey(subjectId) : 'english');
    setMcqError(null);
    setMcqSuccess(null);
    void loadTests(true);
    if (canManage) {
      void loadResults();
    }

    const unsubscribe = subscribeMcqTests(() => {
      void loadTests(false);
      if (canManage) {
        void loadResults();
      }
    });
    return unsubscribe;
  }, [mode, subjectId, canManage]);

  // Fetch IT Online Board Exam Papers (Admin gets ALL papers to toggle Active/Deactivate; Students get ONLY Active+Published)
  useEffect(() => {
    const isItView =
      mode === 'all' ||
      (mode === 'subject' &&
        (normalizeMcqSubjectKey(subjectId || '') === 'it' ||
          normalizeMcqSubjectKey(subjectName || '') === 'it'));
    if (!isItView) {
      setBoardExams([]);
      return;
    }

    let active = true;
    const loadBoardExams = async (showSpinner: boolean) => {
      if (showSpinner && active) setBoardExamsLoading(true);
      try {
        const [list, attempts] = await Promise.all([
          canManage ? fetchAdminItExamPapers() : fetchStudentItExamPapers(),
          canManage
            ? Promise.resolve<Record<string, ExamAttemptResult>>({})
            : fetchMyItExamSubmissions(),
        ]);
        if (active) {
          setBoardExams(list);
          setMyBoardExamAttempts(attempts);
        }
      } catch {
        // ignore network errors gracefully
      } finally {
        if (active) setBoardExamsLoading(false);
      }
    };

    void loadBoardExams(true);

    const handleUpdated = () => {
      void loadBoardExams(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadBoardExams(false);
      }
    };
    const unsubRealtime = subscribeItExamPapers(() => {
      void loadBoardExams(false);
    });
    window.addEventListener('fyjc-exam-papers-updated', handleUpdated);
    window.addEventListener('focus', handleUpdated);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      unsubRealtime();
      window.removeEventListener('fyjc-exam-papers-updated', handleUpdated);
      window.removeEventListener('focus', handleUpdated);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mode, subjectId, subjectName, canManage]);

  // Fetch & subscribe to Admin-managed Start Test instructions
  useEffect(() => {
    let active = true;
    const syncInstructions = async () => {
      const res = await fetchMcqTestInstructions();
      if (active) {
        setInstructionsConfig(res.config);
      }
    };
    void syncInstructions();
    const unsub = subscribeMcqTestInstructions(() => {
      void syncInstructions();
    });
    const handleFocus = () => {
      void syncInstructions();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncInstructions();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      unsub();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Notify parent layout (SubjectDetailView -> Dashboard) during active test AND result view until [Back to MCQ Test]
  const isGuidedTestRunning = Boolean(
    activeTest &&
      isGuidedChapterSubject(activeTest.subjectId, subjectId, subjectName) &&
      !testSubmitted &&
      !(!canManage && myAttempts[activeTest.id])
  );

  const isGuidedFullShell = Boolean(
    activeTest &&
      isGuidedChapterSubject(activeTest.subjectId, subjectId, subjectName)
  );

  useEffect(() => {
    onGuidedTestModeChange?.(isGuidedFullShell);
  }, [isGuidedFullShell, onGuidedTestModeChange]);

  useEffect(() => {
    return () => {
      onGuidedTestModeChange?.(false);
    };
  }, [onGuidedTestModeChange]);

  // Block browser Back navigation while an active guided test is in progress (No Exit until Finish Test)
  useEffect(() => {
    if (!isGuidedTestRunning) return;
    window.history.pushState({ mcqFullTest: true }, '');
    const handleActivePopState = () => {
      window.history.pushState({ mcqFullTest: true }, '');
    };
    window.addEventListener('popstate', handleActivePopState);
    return () => window.removeEventListener('popstate', handleActivePopState);
  }, [isGuidedTestRunning]);

  // Strict Anti-Copy / Anti-Cheat protection ONLY during active test screen
  useEffect(() => {
    if (!isGuidedTestRunning) {
      setCopyWarningVisible(false);
      return;
    }

    const showCopyWarning = () => {
      setCopyWarningVisible(true);
      if (copyWarningTimerRef.current !== null) {
        window.clearTimeout(copyWarningTimerRef.current);
      }
      copyWarningTimerRef.current = window.setTimeout(() => {
        copyWarningTimerRef.current = null;
        setCopyWarningVisible(false);
      }, 3000);
    };

    const clearAnySelection = () => {
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // Ignore selection API errors
      }
    };

    const blockClipboardAndWarn = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      clearAnySelection();
      showCopyWarning();
    };

    const blockSelection = (e: Event) => {
      e.preventDefault();
      clearAnySelection();
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const lowerKey = (e.key || '').toLowerCase();
      const isModifier = e.ctrlKey || e.metaKey;
      const isBlockedShortcut =
        isModifier &&
        (lowerKey === 'c' ||
          lowerKey === 'x' ||
          lowerKey === 'a' ||
          lowerKey === 'v' ||
          lowerKey === 'p' ||
          lowerKey === 's' ||
          lowerKey === 'u');
      const isPrintScreen =
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        e.keyCode === 44;
      const isScreenshotChord =
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (lowerKey === '3' ||
          lowerKey === '4' ||
          lowerKey === '5' ||
          lowerKey === 's');

      if (isBlockedShortcut || isPrintScreen || isScreenshotChord) {
        e.preventDefault();
        e.stopPropagation();
        clearAnySelection();
        if (isPrintScreen && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        showCopyWarning();
      }
    };

    document.body.classList.add('select-none');
    clearAnySelection();

    document.addEventListener('contextmenu', blockClipboardAndWarn, true);
    document.addEventListener('copy', blockClipboardAndWarn, true);
    document.addEventListener('cut', blockClipboardAndWarn, true);
    document.addEventListener('paste', blockClipboardAndWarn, true);
    document.addEventListener('selectstart', blockSelection, true);
    document.addEventListener('dragstart', blockSelection, true);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);

    return () => {
      document.body.classList.remove('select-none');
      if (copyWarningTimerRef.current !== null) {
        window.clearTimeout(copyWarningTimerRef.current);
        copyWarningTimerRef.current = null;
      }
      document.removeEventListener('contextmenu', blockClipboardAndWarn, true);
      document.removeEventListener('copy', blockClipboardAndWarn, true);
      document.removeEventListener('cut', blockClipboardAndWarn, true);
      document.removeEventListener('paste', blockClipboardAndWarn, true);
      document.removeEventListener('selectstart', blockSelection, true);
      document.removeEventListener('dragstart', blockSelection, true);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
    };
  }, [isGuidedTestRunning]);

  // Guard browser Back button after submitting a test so student cannot return to questions
  useEffect(() => {
    if (!activeTest || !testSubmitted || canManage) return;
    const handlePopState = () => {
      setActiveTest(null);
      setSelectedAnswers({});
      setShowUnansweredWarning(false);
      if (onBackToDashboard) {
        onBackToDashboard();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeTest, testSubmitted, canManage, onBackToDashboard]);

  // Countdown timer when student is taking a test
  useEffect(() => {
    if (!activeTest || testSubmitted || submittingTest) return;
    if (!canManage && myAttempts[activeTest.id]) return;
    if (remainingSeconds <= 0) {
      void executeSubmitTest(true);
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTest, testSubmitted, submittingTest, remainingSeconds, canManage, myAttempts]);

  // Keep latest progress ref synced for exit / beforeunload / unmount auto-save
  useEffect(() => {
    const dbLocked = Boolean(
      activeTest && !canManage && myAttempts[activeTest.id]
    );
    latestProgressRef.current = {
      activeTest,
      selectedAnswers,
      activeQuestionIdx,
      remainingSeconds,
      isResultView: testSubmitted || dbLocked,
    };
  }, [
    activeTest,
    selectedAnswers,
    activeQuestionIdx,
    remainingSeconds,
    testSubmitted,
    canManage,
    myAttempts,
  ]);

  const persistCurrentProgress = (
    overrideAnswers?: Record<string, number>,
    overrideQuestionIdx?: number,
    overrideRemaining?: number,
    feedbackLabel?: string
  ) => {
    const t = latestProgressRef.current.activeTest;
    if (
      !t ||
      canManage ||
      latestProgressRef.current.isResultView ||
      !isGuidedChapterSubject(t.subjectId, subjectId, subjectName)
    ) {
      return;
    }
    const nextAnswers = overrideAnswers ?? latestProgressRef.current.selectedAnswers;
    const nextIdx = overrideQuestionIdx ?? latestProgressRef.current.activeQuestionIdx;
    const nextSecs = overrideRemaining ?? latestProgressRef.current.remainingSeconds;
    void saveMcqProgress({
      studentScope: resolvedStudentId,
      subjectId: t.subjectId,
      testId: t.id,
      answers: nextAnswers,
      currentQuestionIndex: nextIdx,
      remainingSeconds: nextSecs,
    });
    if (feedbackLabel) {
      setLastSavedFeedback(feedbackLabel);
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
      savedFeedbackTimerRef.current = window.setTimeout(() => {
        savedFeedbackTimerRef.current = null;
        setLastSavedFeedback(null);
      }, 2200);
    }
  };

  // Auto-save periodically every 10s, on beforeunload, and on unmount during active guided test
  useEffect(() => {
    if (
      !activeTest ||
      testSubmitted ||
      canManage ||
      myAttempts[activeTest.id] ||
      !isGuidedChapterSubject(activeTest.subjectId, subjectId, subjectName)
    ) {
      return;
    }

    let lastSyncedSignature = '';
    let lastSyncedAt = 0;

    const syncSave = (forceIfDirty = false) => {
      const cur = latestProgressRef.current;
      if (!cur.activeTest || cur.isResultView) return;
      writeLocalMcqProgress(resolvedStudentId, cur.activeTest.id, {
        answers: cur.selectedAnswers,
        currentQuestionIndex: cur.activeQuestionIdx,
        remainingSeconds: cur.remainingSeconds,
        savedAt: new Date().toISOString(),
      });
      const signature = JSON.stringify({
        q: cur.activeQuestionIdx,
        a: cur.selectedAnswers,
      });
      const isDirty = signature !== lastSyncedSignature;
      const elapsed = Date.now() - lastSyncedAt;
      if (!isDirty && (!forceIfDirty || elapsed < 60_000)) return;
      if (isDirty && !forceIfDirty && elapsed < 10_000) return;
      lastSyncedSignature = signature;
      lastSyncedAt = Date.now();
      void saveMcqProgress({
        studentScope: resolvedStudentId,
        subjectId: cur.activeTest.subjectId,
        testId: cur.activeTest.id,
        answers: cur.selectedAnswers,
        currentQuestionIndex: cur.activeQuestionIdx,
        remainingSeconds: cur.remainingSeconds,
      });
    };

    const intervalId = window.setInterval(() => syncSave(false), 10_000);
    const onUnload = () => syncSave(true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', onUnload);
      syncSave(true);
    };
  }, [activeTest, testSubmitted, canManage, myAttempts, resolvedStudentId]);

  const toSubmissionResultFromLock = (
    lockRec: StudentMcqLockRecord,
    testForBreakdown?: McqTest | null
  ): McqSubmissionResult => ({
    correct: lockRec.correctCount,
    wrong: lockRec.wrongCount,
    attempted: lockRec.attemptedCount,
    total: lockRec.totalQuestions,
    percent: lockRec.scorePercent,
    passed: lockRec.passed,
    timeTakenSeconds: lockRec.timeTakenSeconds,
    attemptedAt: lockRec.attemptedAt,
    alreadyAttempted: true,
    duplicateSuppressed: true,
    difficultyBreakdown: computeMcqDifficultyBreakdown(
      testForBreakdown?.questions || [],
      lockRec.questionResults,
      lockRec.difficultyBreakdown
    ),
    questionResults: lockRec.questionResults,
  });

  const executeSubmitTest = async (_isAutoSubmit = false) => {
    if (!activeTest || testSubmitted || submitInFlightRef.current) return;

    setShowUnansweredWarning(false);
    submitInFlightRef.current = true;
    setSubmittingTest(true);
    setMcqError(null);

    const totalAllowedSeconds = Math.max(1, activeTest.timeLimitMinutes) * 60;
    const elapsedSeconds = Math.max(
      1,
      Math.min(totalAllowedSeconds, totalAllowedSeconds - remainingSeconds)
    );

    const res = await submitMcqTest({
      subjectId: activeTest.subjectId,
      test: activeTest,
      selectedAnswers,
      timeTakenSeconds: elapsedSeconds,
    });

    submitInFlightRef.current = false;
    setSubmittingTest(false);

    if (!res.ok || !res.result) {
      setMcqError(res.error || 'Unable to submit test right now. Please try again.');
      return;
    }

    if (!canManage) {
      void clearMcqProgress(activeTest.id, resolvedStudentId);
      const savedLock: StudentMcqLockRecord = {
        testKey: activeTest.id,
        subjectId: activeTest.subjectId,
        testTitle: activeTest.title,
        totalQuestions: res.result.total,
        attemptedCount: res.result.attempted,
        correctCount: res.result.correct,
        wrongCount: res.result.wrong,
        scorePercent: res.result.percent,
        passed: res.result.passed,
        timeTakenSeconds: res.result.timeTakenSeconds,
        difficultyBreakdown: res.result.difficultyBreakdown,
        questionResults: res.result.questionResults,
        attempted: true,
        attemptedAt: res.result.attemptedAt || new Date().toISOString(),
      };
      setMyAttempts((prev) => ({
        ...prev,
        [activeTest.id]: savedLock,
      }));
    }

    setSubmittedResult(res.result);
    setShowDetailResultList(false);
    setTestSubmitted(true);
    if (canManage) {
      void loadResults();
    }
  };

  const handleClickSubmitTest = () => {
    if (!activeTest || testSubmitted || submittingTest) return;
    const answeredCount = activeTest.questions.filter(
      (q) => typeof selectedAnswers[q.id] === 'number'
    ).length;

    if (answeredCount < activeTest.questions.length) {
      setShowUnansweredWarning(true);
      return;
    }
    void executeSubmitTest(false);
  };

  const beginGuidedTestSession = (
    test: McqTest,
    savedProgress: McqSavedProgress | null
  ) => {
    const defaultSeconds = Math.max(1, test.timeLimitMinutes) * 60;
    const maxQuestionIdx = Math.max(0, test.questions.length - 1);
    const validIds = new Set(test.questions.map((q) => q.id));
    const resumedAnswers: Record<string, number> = {};
    if (savedProgress) {
      for (const [qId, optIdx] of Object.entries(savedProgress.answers)) {
        if (validIds.has(qId)) {
          resumedAnswers[qId] = optIdx;
        }
      }
    }
    const resumedIdx = savedProgress
      ? Math.min(maxQuestionIdx, Math.max(0, savedProgress.currentQuestionIndex))
      : 0;
    const resumedSeconds =
      savedProgress && savedProgress.remainingSeconds > 0
        ? Math.min(defaultSeconds, savedProgress.remainingSeconds)
        : defaultSeconds;

    setStartPopup(null);
    setActiveTest(test);
    setSelectedAnswers(resumedAnswers);
    setActiveQuestionIdx(resumedIdx);
    setRemainingSeconds(resumedSeconds);
    setShowUnansweredWarning(false);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setShowDetailResultList(false);
    setLastSavedFeedback(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    onActivity?.();
  };

  const startTest = async (test: McqTest, openDetailDirectly = false) => {
    setMcqError(null);
    const useGuidedFlow = isGuidedChapterSubject(
      test.subjectId,
      subjectId,
      subjectName
    );

    if (!canManage) {
      setCheckingTestId(test.id);
      const checkRes = await checkStudentMcqAttempt(test.id, test.subjectId);

      if (!checkRes.ok) {
        setCheckingTestId(null);
        setMcqError(
          checkRes.error || 'Unable to verify your test status. Please try again.'
        );
        return;
      }

      if (checkRes.attempted && checkRes.record) {
        setCheckingTestId(null);
        const existingRec = checkRes.record;
        setMyAttempts((prev) => ({
          ...prev,
          [test.id]: existingRec,
        }));
        setStartPopup(null);
        setActiveTest(test);
        setSelectedAnswers({});
        setActiveQuestionIdx(0);
        setRemainingSeconds(0);
        setShowUnansweredWarning(false);
        setSubmittedResult(toSubmissionResultFromLock(existingRec, test));
        setShowDetailResultList(useGuidedFlow ? true : openDetailDirectly);
        setTestSubmitted(true);
        setSubmittingTest(false);
        submitInFlightRef.current = false;
        return;
      }

      if (useGuidedFlow) {
        const [savedProgress, instRes] = await Promise.all([
          fetchMcqProgress(test.id, resolvedStudentId),
          fetchMcqTestInstructions(),
        ]);
        setInstructionsConfig(instRes.config);
        setCheckingTestId(null);
        setStartPopup({ test, savedProgress });
        return;
      }

      setCheckingTestId(null);
    } else if (useGuidedFlow) {
      setCheckingTestId(test.id);
      const instRes = await fetchMcqTestInstructions();
      setInstructionsConfig(instRes.config);
      setCheckingTestId(null);
      setStartPopup({ test, savedProgress: null });
      return;
    }

    setActiveTest(test);
    setSelectedAnswers({});
    setActiveQuestionIdx(0);
    setRemainingSeconds(Math.max(1, test.timeLimitMinutes) * 60);
    setShowUnansweredWarning(false);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setShowDetailResultList(false);
    setLastSavedFeedback(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    onActivity?.();
  };

  const exitTestToList = () => {
    persistCurrentProgress();
    setStartPopup(null);
    setActiveTest(null);
    setSelectedAnswers({});
    setActiveQuestionIdx(0);
    setShowUnansweredWarning(false);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setShowDetailResultList(false);
    setLastSavedFeedback(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    setMcqError(null);
  };

  const handleGoToDashboard = () => {
    persistCurrentProgress();
    setStartPopup(null);
    setActiveTest(null);
    setSelectedAnswers({});
    setActiveQuestionIdx(0);
    setShowUnansweredWarning(false);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setShowDetailResultList(false);
    setLastSavedFeedback(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    setMcqError(null);
    onBackToDashboard?.();
  };

  // Builder helpers
  const resetBuilder = (defaultSubj?: string) => {
    setEditingTest(null);
    setFormTestTitle('');
    setFormSubjectId(
      defaultSubj || (subjectId ? normalizeMcqSubjectKey(subjectId) : 'english')
    );
    setFormTimeLimit('15');
    setFormQuestionCount('2');
    setFormQuestions([createEmptyQuestion(), createEmptyQuestion()]);
  };

  const handleQuestionCountChange = (rawCount: string) => {
    setFormQuestionCount(rawCount);
    const parsed = Number(rawCount);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) return;
    setFormQuestions((prev) => {
      if (parsed === prev.length) return prev;
      if (parsed < prev.length) return prev.slice(0, parsed);
      const next = [...prev];
      while (next.length < parsed) {
        next.push(createEmptyQuestion());
      }
      return next;
    });
  };

  const updateBuilderQuestion = (
    index: number,
    updater: (prev: McqQuestion) => McqQuestion
  ) => {
    setFormQuestions((prev) => prev.map((q, idx) => (idx === index ? updater(q) : q)));
  };

  const handleSaveTestForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setMcqError(null);
    setMcqSuccess(null);

    if (!formTestTitle.trim()) {
      setMcqError('Please enter a Test Name.');
      return;
    }
    const parsedTime = Number(formTimeLimit);
    if (!Number.isFinite(parsedTime) || parsedTime <= 0) {
      setMcqError('Please enter a valid Total Time in minutes.');
      return;
    }
    if (formQuestions.length === 0) {
      setMcqError('Please add at least one question.');
      return;
    }
    for (let i = 0; i < formQuestions.length; i++) {
      const q = formQuestions[i];
      if (!q.question.trim()) {
        setMcqError(`Question ${i + 1} text cannot be empty.`);
        return;
      }
      if (q.options.some((opt) => !opt.trim())) {
        setMcqError(`All 4 options (A, B, C, D) for Question ${i + 1} are required.`);
        return;
      }
    }

    const mappedQuestions: McqQuestion[] = formQuestions.map((q) => ({
      ...q,
      question: q.question.trim(),
      options: [
        q.options[0].trim(),
        q.options[1].trim(),
        q.options[2].trim(),
        q.options[3].trim(),
      ],
      explanation: (q.explanation || '').trim(),
    }));

    const targetSubject =
      mode === 'subject' && subjectId
        ? normalizeMcqSubjectKey(subjectId)
        : formSubjectId;

    if (editingTest) {
      setSavingTest(true);
      const res = await updateMcqTest({
        existingTest: editingTest,
        subjectId: targetSubject,
        title: formTestTitle,
        timeLimitMinutes: parsedTime,
        questions: mappedQuestions,
      });
      setSavingTest(false);

      if (!res.ok) {
        setMcqError(res.error || 'Unable to update MCQ test.');
        return;
      }

      resetBuilder();
      setShowBuilder(false);
      setMcqSuccess('MCQ Test updated successfully.');
      await loadTests(false);
      return;
    }

    const subjLabel = getMcqSubjectLabel(targetSubject);
    setPendingPublish({
      subjectId: targetSubject,
      subjectLabel: subjLabel,
      title: formTestTitle.trim(),
      timeLimitMinutes: parsedTime,
      questions: mappedQuestions,
      preview: {
        sectionName: 'Online MCQ Test',
        subjectName: subjLabel,
        contentTitle: formTestTitle.trim(),
        textPreview: `${mappedQuestions.length} Questions • ${parsedTime} Minutes`,
      },
      defaultAnnouncementMessage: `New Online MCQ Test Added (${subjLabel}): ${formTestTitle.trim()} - Try Now!`,
    });
  };

  const handleStartEditTest = (test: McqTest) => {
    setMcqError(null);
    setMcqSuccess(null);
    setEditingTest(test);
    setFormTestTitle(test.title);
    setFormSubjectId(normalizeMcqSubjectKey(test.subjectId) || 'english');
    setFormTimeLimit(String(test.timeLimitMinutes || 15));
    const mapped =
      test.questions.length > 0
        ? test.questions.map((q, qIdx) => ({
            id: q.id,
            question: q.question,
            options: [...q.options] as [string, string, string, string],
            correctIndex: q.correctIndex ?? 0,
            difficulty: normalizeMcqDifficulty(q.difficulty, qIdx + 1),
            explanation: q.explanation || '',
          }))
        : [createEmptyQuestion()];
    setFormQuestionCount(String(mapped.length));
    setFormQuestions(mapped);
    setShowBuilder(true);
  };

  const handleToggleTestActive = async (test: McqTest) => {
    if (!canManage) return;
    setMcqError(null);
    setMcqSuccess(null);
    setTogglingTestId(test.id);
    const nextActive = !test.isActive;
    const res = await toggleMcqTestActive(test, nextActive);
    setTogglingTestId(null);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to update test status.');
      return;
    }
    setMcqSuccess(nextActive ? 'MCQ Test activated.' : 'MCQ Test deactivated.');
    await loadTests(false);
  };

  const handleToggleBoardExamActive = async (paper: ExamPaper) => {
    if (!canManage) return;
    setMcqError(null);
    setMcqSuccess(null);
    const currentlyActive = isItExamVisibleToStudents(paper);
    const nextActive = !currentlyActive;
    setTogglingBoardExamId(paper.paperId);
    const res = await toggleItExamPaperActive(paper, nextActive);
    setTogglingBoardExamId(null);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to update IT test status.');
      return;
    }
    setBoardExams((prev) =>
      prev.map((item) =>
        item.paperId === paper.paperId
          ? {
              ...item,
              status: nextActive ? 'published' : 'draft',
              isPublished: nextActive,
              isActive: nextActive,
              visibleToStudents: nextActive,
            }
          : item
      )
    );
    setMcqSuccess(
      nextActive
        ? `${paper.title} is now Active and visible to all Students.`
        : `${paper.title} has been Deactivated and hidden from Students.`
    );
  };

  const handleDeleteTest = async (test: McqTest) => {
    if (!canManage) return;
    setMcqError(null);
    setMcqSuccess(null);
    setDeletingTestId(test.id);
    const res = await deleteMcqTest(test);
    setDeletingTestId(null);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to delete MCQ test.');
      return;
    }
    if (editingTest?.id === test.id) {
      setEditingTest(null);
      setShowBuilder(false);
    }
    setMcqSuccess('MCQ Test deleted successfully.');
    await loadTests(false);
  };

  const executePublishPendingTest = async (
    announcementMessage: string | null
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'No test selected.' };
    setSavingTest(true);
    const res = await createMcqTest({
      subjectId: pendingPublish.subjectId,
      title: pendingPublish.title,
      timeLimitMinutes: pendingPublish.timeLimitMinutes,
      questions: pendingPublish.questions,
    });
    setSavingTest(false);

    if (!res.ok) {
      return { ok: false, error: res.error || 'Unable to publish MCQ test.' };
    }

    resetBuilder();
    setShowBuilder(false);
    await loadTests(false);

    if (announcementMessage) {
      const annRes = await createApprovedAnnouncement({
        section_name: 'MCQ Test',
        subject_name: pendingPublish.subjectLabel,
        title: pendingPublish.title,
        target_tab: 'mcq_tests',
        target_subject_id: pendingPublish.subjectId,
        message: announcementMessage,
      });
      if (!annRes.ok) {
        setMcqSuccess('MCQ Test published.');
        return {
          ok: true,
          warning:
            annRes.error ||
            'MCQ Test was published, but the announcement could not be sent.',
        };
      }
      setMcqSuccess('MCQ Test published and Announcement sent to Students.');
    } else {
      setMcqSuccess('MCQ Test published successfully.');
    }
    return { ok: true };
  };

  const executeSavePendingTestDraft = async (
    announcementMessage: string
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'No test selected.' };
    const draftRes = await saveContentDraft({
      sectionType: 'mcq_test',
      sectionLabel: 'Online MCQ Test',
      subjectId: pendingPublish.subjectId,
      subjectName: pendingPublish.subjectLabel,
      title: pendingPublish.title,
      content: `${pendingPublish.questions.length} Questions • ${pendingPublish.timeLimitMinutes} min`,
      metadata: {
        timeLimitMinutes: pendingPublish.timeLimitMinutes,
        questions: pendingPublish.questions,
      },
      announcementMessage,
    });

    if (!draftRes.ok) {
      return { ok: false, error: draftRes.error || 'Unable to save draft.' };
    }

    resetBuilder();
    setShowBuilder(false);
    setMcqSuccess(
      'MCQ Test saved as draft. You can publish it anytime from Announcements > Saved Drafts.'
    );
    return { ok: true };
  };

  const handleResetStudentAttempt = async (row: McqResultRecord) => {
    if (!isSuperAdmin) return;
    setMcqError(null);
    setMcqSuccess(null);
    setResettingAttemptKey(row.id);
    const res = await resetStudentMcqAttempt(
      row.studentId,
      row.subjectId,
      row.testKey
    );
    setResettingAttemptKey(null);
    setConfirmResetRowId(null);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to reset student MCQ attempt.');
      return;
    }
    setMcqSuccess(
      `MCQ attempt reset for ${row.studentName} (${row.testTitle}). Student can now re-attempt.`
    );
    await loadResults();
  };

  const handleConfirmResetItSingle = async () => {
    if (!pendingItResetRow || itResetBusy) return;
    const target = pendingItResetRow;
    setItResetBusy(true);
    setMcqError(null);
    setMcqSuccess(null);
    const res = await resetSingleItExamSubmission(target.attemptId);
    setItResetBusy(false);
    setPendingItResetRow(null);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to reset this student test.');
      return;
    }
    setItExamResults((prev) =>
      prev.filter((item) => item.attemptId !== target.attemptId)
    );
    setMcqSuccess(
      `Test reset for ${target.studentName || 'Student'} (${target.rollNumber || target.seatNo}). Student will now see "Start The Test" again.`
    );
    await loadResults();
  };

  const handleConfirmResetItAll = async () => {
    if (itResetBusy) return;
    setItResetBusy(true);
    setMcqError(null);
    setMcqSuccess(null);
    const res = await resetAllItExamSubmissions();
    setItResetBusy(false);
    setPendingItResetAll(false);
    if (!res.ok) {
      setMcqError(res.error || 'Unable to reset all student tests.');
      return;
    }
    setItExamResults([]);
    setMcqSuccess(
      'All IT Online Test attempts have been reset. All students can attempt again.'
    );
    await loadResults();
  };

  // Group tests by subject in requested display order
  const subjectGroups = useMemo(() => {
    const filterKey =
      mode === 'subject' && subjectId
        ? normalizeMcqSubjectKey(subjectId)
        : selectedSubjectFilter;

    const orderedOptions =
      filterKey !== 'all'
        ? MCQ_SUBJECT_OPTIONS.filter((s) => s.id === filterKey)
        : MCQ_SUBJECT_OPTIONS;

    const effectiveOptions =
      orderedOptions.length > 0
        ? orderedOptions
        : filterKey && filterKey !== 'all'
        ? [{ id: filterKey, label: subjectName || getMcqSubjectLabel(filterKey) }]
        : MCQ_SUBJECT_OPTIONS;

    const groups: Array<{ subjectId: string; subjectLabel: string; tests: McqTest[] }> = [];
    for (const opt of effectiveOptions) {
      const matching = mcqTests.filter(
        (t) => normalizeMcqSubjectKey(t.subjectId) === opt.id
      );
      if (matching.length > 0) {
        groups.push({
          subjectId: opt.id,
          subjectLabel: opt.label,
          tests: matching,
        });
      }
    }

    // Include any non-standard subject key tests just in case
    if (filterKey === 'all') {
      const knownIds = new Set<string>(MCQ_SUBJECT_OPTIONS.map((o) => o.id));
      const extras = mcqTests.filter(
        (t) => !knownIds.has(normalizeMcqSubjectKey(t.subjectId))
      );
      if (extras.length > 0) {
        groups.push({
          subjectId: 'other',
          subjectLabel: 'Other Subjects',
          tests: extras,
        });
      }
    }

    return groups;
  }, [mcqTests, mode, subjectId, subjectName, selectedSubjectFilter]);

  const filteredAdminResults = useMemo(() => {
    const q = resultsSearch.trim().toLowerCase();
    if (!q) return allResults;
    return allResults.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.studentEmail.toLowerCase().includes(q) ||
        r.division.toLowerCase().includes(q) ||
        r.rollNo.toLowerCase().includes(q) ||
        r.testTitle.toLowerCase().includes(q) ||
        getMcqSubjectLabel(r.subjectId).toLowerCase().includes(q)
    );
  }, [allResults, resultsSearch]);

  const visibleBoardExams = useMemo(() => {
    if (!onStartBoardExam) return [];
    const normalizedSubj = subjectId ? normalizeMcqSubjectKey(subjectId) : '';
    const normalizedSubjName = subjectName ? normalizeMcqSubjectKey(subjectName) : '';
    const isItContext =
      (mode === 'subject' &&
        (normalizedSubj === 'it' || normalizedSubjName === 'it')) ||
      (mode === 'all' &&
        (selectedSubjectFilter === 'all' || selectedSubjectFilter === 'it'));
    if (!isItContext) return [];
    const effectiveStudentView = !canManage || previewStudentView;
    return boardExams.filter((paper) => {
      if (!matchesItSubjectFilter(paper)) return false;
      if (effectiveStudentView) {
        return isItExamVisibleToStudents(paper);
      }
      return true;
    });
  }, [
    boardExams,
    mode,
    subjectId,
    subjectName,
    selectedSubjectFilter,
    onStartBoardExam,
    canManage,
    previewStudentView,
  ]);

  const boardPlacementTabs = useMemo(() => {
    const sections = Array.from(
      new Set(
        visibleBoardExams.map(
          (p) => (p.placementSection || 'Mock Tests').trim() || 'Mock Tests'
        )
      )
    );
    return sections.length > 1 ? ['All', ...sections] : [];
  }, [visibleBoardExams]);

  const filteredBoardExams = useMemo(() => {
    if (selectedBoardPlacement === 'All' || boardPlacementTabs.length === 0) {
      return visibleBoardExams;
    }
    return visibleBoardExams.filter(
      (p) => (p.placementSection || 'Mock Tests').trim() === selectedBoardPlacement
    );
  }, [visibleBoardExams, selectedBoardPlacement, boardPlacementTabs]);

  // Helper: render single Test Card
  const renderTestCard = (test: McqTest) => {
    const totalQuestions = test.questions.length;
    const totalMarks = totalQuestions;
    const subjectLabel = getMcqSubjectLabel(test.subjectId);
    const lockedAttempt = !canManage ? myAttempts[test.id] : undefined;
    const isLocked = Boolean(lockedAttempt);
    const isChecking = checkingTestId === test.id;

    const effectiveStudentView = !canManage || previewStudentView;

    // PART 1: Clean Student List View for Economics, OCM, SP, and Book Keeping
    // Shows ONLY Chapter Number + Chapter Name and [Start Test] (or [View Test] if already attempted)
    if (
      effectiveStudentView &&
      isGuidedChapterSubject(test.subjectId, subjectId, subjectName)
    ) {
      const isBookKeepingCard =
        normalizeMcqSubjectKey(test.subjectId || subjectId || subjectName || '') ===
        'book-keeping';
      const chapterInfo = formatMcqChapterDisplay(test.title);
      const cardDisplayTitle = isBookKeepingCard
        ? formatBkStudentCardTitle(test.title, test.id)
        : chapterInfo.displayTitle;
      return (
        <div
          key={`${test.subjectId}::${test.id}`}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-[#7C3AED]" />
            </div>
            <span className="text-[14px] font-bold text-[#0F172A] dark:text-white break-words">
              {cardDisplayTitle}
            </span>
          </div>

          <div className="shrink-0">
            {isLocked ? (
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__view_test`}
                section={subjectLabel}
                defaultLabel="View Test"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => void startTest(test, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #2563EB 0%, #3B82F6 100%)',
                    }}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{isChecking ? 'Loading...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            ) : (
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__start_test`}
                section={subjectLabel}
                defaultLabel="Start Test"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => void startTest(test)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isChecking ? 'Checking...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={`${test.subjectId}::${test.id}`}
        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
            {isLocked ? (
              <Lock className="w-4 h-4 text-[#64748B] dark:text-slate-300" />
            ) : (
              <ClipboardList className="w-4 h-4 text-[#7C3AED]" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-bold text-[#0F172A] dark:text-white break-words">
                {test.title}
              </span>
              {canManage ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                    test.isActive
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {test.isActive ? 'Active' : 'Inactive'}
                </span>
              ) : isLocked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <Lock className="w-3 h-3" />
                  <span>Completed</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  New - Not Attempted
                </span>
              )}
            </div>
            <div className="text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                {subjectLabel}
              </span>
              <span>&bull;</span>
              <span>
                {totalQuestions} {totalQuestions === 1 ? 'Question' : 'Questions'}
              </span>
              <span>&bull;</span>
              <span>{test.timeLimitMinutes} min</span>
              <span>&bull;</span>
              <span>
                {totalMarks} {totalMarks === 1 ? 'Mark' : 'Marks'}
              </span>
            </div>
            {!canManage && lockedAttempt && (
              <div className="text-[12px] font-bold text-emerald-700 dark:text-emerald-300 pt-0.5 tabular-nums">
                Your Score: {lockedAttempt.correctCount} / {lockedAttempt.totalQuestions} - Completed
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!canManage && isLocked ? (
            <>
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__completed`}
                section={subjectLabel}
                defaultLabel="Completed - Cannot Re-Attempt"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-90"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__review`}
                section={subjectLabel}
                defaultLabel="Review"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => void startTest(test)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #2563EB 0%, #3B82F6 100%)',
                    }}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{isChecking ? 'Loading...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </>
          ) : (
            <EditableButtonControl
              buttonId={`mcq_test_${test.id}__start_test`}
              section={subjectLabel}
              defaultLabel="Start Test"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={isChecking}
                  onClick={() => void startTest(test)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isChecking ? 'Checking...' : label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}

          {canManage && (
            <>
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__toggle_active`}
                section={subjectLabel}
                defaultLabel={test.isActive ? 'Deactivate' : 'Activate'}
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleToggleTestActive(test)}
                    disabled={togglingTestId === test.id}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-50"
                  >
                    {togglingTestId === test.id ? 'Updating...' : label}
                  </button>
                )}
              </EditableButtonControl>
              <button
                type="button"
                onClick={() => {
                  const testResults = allResults.filter(
                    (r) => r.testKey === test.id || r.testTitle.trim().toLowerCase() === test.title.trim().toLowerCase()
                  );
                  downloadItMcqResultsExcel(testResults, test.title);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-[11.5px] font-bold text-white cursor-pointer"
                title={`Download Result Excel Sheet for ${test.title}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__manage_questions`}
                section={subjectLabel}
                defaultLabel="Manage Questions"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleStartEditTest(test)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 hover:text-[#7C3AED] cursor-pointer"
                    aria-label="Manage Questions"
                    title="Edit Test & Manage Questions"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`mcq_test_${test.id}__delete`}
                section={subjectLabel}
                defaultLabel="Delete"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleDeleteTest(test)}
                    disabled={deletingTestId === test.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deletingTestId === test.id ? 'Deleting...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </>
          )}
        </div>
      </div>
    );
  };

  // =========================================================================
  // VIEW 1: ACTIVE TEST PLAYER OR LOCKED RESULT PAGE
  // =========================================================================
  if (activeTest) {
    const dbLock = !canManage ? myAttempts[activeTest.id] : undefined;
    const isResultView = testSubmitted || Boolean(dbLock);
    const activeResult: McqSubmissionResult | null =
      submittedResult || (dbLock ? toSubmissionResultFromLock(dbLock, activeTest) : null);

    const totalQuestions = activeTest.questions.length;
    const answeredCount = activeTest.questions.filter(
      (q) => typeof selectedAnswers[q.id] === 'number'
    ).length;

    // GUIDED FLOW (Economics, OCM, SP): Parts 3, 4, 5 (for Students and Admin Preview)
    if (isGuidedChapterSubject(activeTest.subjectId, subjectId, subjectName)) {
      const chapterInfo = formatMcqChapterDisplay(activeTest.title);
      const safeIdx = Math.min(Math.max(0, activeQuestionIdx), Math.max(0, totalQuestions - 1));
      const currentQ = activeTest.questions[safeIdx];
      const currentAnswer = currentQ ? selectedAnswers[currentQ.id] : undefined;
      const isFirstQuestion = safeIdx === 0;
      const isLastQuestion = safeIdx >= totalQuestions - 1;

      if (isResultView && activeResult) {
        const breakdown = computeMcqDifficultyBreakdown(
          activeTest.questions,
          activeResult.questionResults,
          activeResult.difficultyBreakdown
        );
        const unattemptedCount = Math.max(0, activeResult.total - activeResult.attempted);

        return (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
            {mcqError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
                {mcqError}
              </div>
            )}

            {/* Top Chapter Header */}
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  {chapterInfo.displayTitle}
                </h3>
                <div className="text-[12px] font-medium text-[#64748B] dark:text-slate-300 mt-0.5">
                  Test Result Summary
                </div>
              </div>
              <EditableButtonControl
                buttonId="mcq_guided__back_to_list"
                section={getMcqSubjectLabel(activeTest.subjectId)}
                defaultLabel="Back to MCQ Test"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={exitTestToList}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>

            {/* PART 4: RESULT SUMMARY SCREEN WITH DIFFICULTY BIFURCATION */}
            <div className="rounded-xl bg-white dark:bg-[#10173D] border border-[#7C3AED]/40 p-5 space-y-4 shadow-sm shrink-0">
              <div className="flex flex-col items-center text-center space-y-1.5 pb-2 border-b border-[#E2E8F0] dark:border-[#253066]">
                <div className="text-[12px] font-bold uppercase tracking-wider text-[#7C3AED] dark:text-[#C4B5FD]">
                  Test Completed
                </div>
                <div className="text-[28px] sm:text-[32px] font-black text-[#0F172A] dark:text-white tabular-nums tracking-tight">
                  Your Score: {activeResult.correct} / {activeResult.total} Marks
                </div>
              </div>

              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2.5 text-[13.5px]">
                <div className="font-bold text-[#0F172A] dark:text-white tabular-nums">
                  Total Questions: {activeResult.total}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                  <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    Easy Questions: {breakdown.easy.total} - Correct: {breakdown.easy.correct}
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    Medium Questions: {breakdown.medium.total} - Correct: {breakdown.medium.correct}
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                    Hard Questions: {breakdown.hard.total} - Correct: {breakdown.hard.correct}
                  </div>
                </div>
                <div className="pt-1 font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
                  Correct: {activeResult.correct} | Incorrect: {activeResult.wrong} | Unattempted:{' '}
                  {unattemptedCount}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <EditableButtonControl
                  buttonId="mcq_guided__toggle_result_details"
                  section={getMcqSubjectLabel(activeTest.subjectId)}
                  defaultLabel={showDetailResultList ? 'Hide Result Details' : 'View Your Result'}
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => setShowDetailResultList((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-[13.5px] font-extrabold text-white cursor-pointer hover:brightness-105 shadow-[0_8px_20px_rgba(124,58,237,0.35)]"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <Eye className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>

            {/* PART 5: VIEW YOUR RESULT - DETAIL LIST */}
            {showDetailResultList && (
              <div className="space-y-3 pb-2">
                <div className="text-[14px] font-bold text-[#0F172A] dark:text-white px-0.5">
                  Question-wise Result Details
                </div>
                {activeTest.questions.map((q, qIdx) => {
                  const qResult = activeResult.questionResults[q.id];
                  const isSkipped =
                    !qResult ||
                    qResult.chosenIndex === null ||
                    qResult.chosenIndex === undefined;
                  const isCorrect = Boolean(qResult?.isCorrect);
                  const chosenIdx = !isSkipped ? qResult.chosenIndex! : null;
                  const correctIdx = qResult?.correctIndex ?? q.correctIndex ?? 0;
                  const yourAnswerDisplay =
                    chosenIdx !== null
                      ? `${String.fromCharCode(65 + chosenIdx)}. ${q.options[chosenIdx] || ''}`
                      : 'Unattempted';
                  const correctAnswerDisplay = `${String.fromCharCode(
                    65 + correctIdx
                  )}. ${q.options[correctIdx] || ''}`;
                  const statusDisplay = isCorrect
                    ? '✅ Correct'
                    : isSkipped
                    ? '⏭️ Unattempted'
                    : '❌ Incorrect';
                  const explanationText = qResult?.explanation || q.explanation;

                  return (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug whitespace-pre-line">
                          Q{qIdx + 1}. {q.question}
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 shrink-0">
                          {normalizeMcqDifficulty(
                            qResult?.difficulty || q.difficulty,
                            qIdx + 1
                          )}
                        </span>
                      </div>

                      <div className="space-y-1 text-[13px] pt-1">
                        <div>
                          <span className="font-semibold text-[#64748B] dark:text-slate-300">
                            Your Answer:{' '}
                          </span>
                          <span
                            className={`font-bold ${
                              isCorrect
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : isSkipped
                                ? 'text-slate-600 dark:text-slate-300'
                                : 'text-red-600 dark:text-red-300'
                            }`}
                          >
                            {yourAnswerDisplay}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#64748B] dark:text-slate-300">
                            Correct Answer:{' '}
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {correctAnswerDisplay}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#64748B] dark:text-slate-300">
                            Status:{' '}
                          </span>
                          <span
                            className={`font-bold ${
                              isCorrect
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : isSkipped
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-red-600 dark:text-red-300'
                            }`}
                          >
                            {statusDisplay}
                          </span>
                        </div>
                      </div>

                      {explanationText && (
                        <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 text-[12px] text-[#0F172A] dark:text-slate-200 mt-1">
                          <span className="font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                            Explanation:{' '}
                          </span>
                          {explanationText}
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex justify-center pt-1">
                  <EditableButtonControl
                    buttonId="mcq_guided__back_to_list"
                    section={getMcqSubjectLabel(activeTest.subjectId)}
                    defaultLabel="Back to MCQ Test"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={exitTestToList}
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer shadow-sm"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              </div>
            )}
          </div>
        );
      }

      // PART 3: FULL TEST MODE — ONE QUESTION PER SCREEN, NO SCROLL, NO EXIT, STRICT ANTI-COPY
      return (
        <div
          onContextMenu={(e) => {
            e.preventDefault();
            setCopyWarningVisible(true);
            if (copyWarningTimerRef.current !== null) {
              window.clearTimeout(copyWarningTimerRef.current);
            }
            copyWarningTimerRef.current = window.setTimeout(() => {
              copyWarningTimerRef.current = null;
              setCopyWarningVisible(false);
            }, 3000);
          }}
          onCopy={(e) => {
            e.preventDefault();
            setCopyWarningVisible(true);
          }}
          onCut={(e) => {
            e.preventDefault();
            setCopyWarningVisible(true);
          }}
          onPaste={(e) => {
            e.preventDefault();
            setCopyWarningVisible(true);
          }}
          onDragStart={(e) => e.preventDefault()}
          className="flex-1 min-h-0 h-full flex flex-col justify-between gap-2 sm:gap-2.5 overflow-hidden select-none [&_*]:select-none"
        >
          {copyWarningVisible && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-3.5 py-1.5 text-[12px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2 shrink-0"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Copying is not allowed during test.</span>
            </div>
          )}

          {mcqError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-1.5 text-[11.5px] font-medium text-red-700 dark:text-red-300 shrink-0">
              {mcqError}
            </div>
          )}

          {/* Top Bar: Chapter Name + Exact Timer Clock (No Exit Button) */}
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-3 shrink-0">
            <h3 className="text-[13.5px] sm:text-[15.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight truncate min-w-0">
              {chapterInfo.displayTitle}
            </h3>

            <div
              aria-label="Remaining time"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-[13.5px] font-extrabold tabular-nums shadow-sm shrink-0 ${
                remainingSeconds <= 60
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-700 text-red-600 dark:text-red-300'
                  : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>
          </div>

          {/* Single Question Screen (Fits One Screen Without Scrolling on Mobile, Tablet, Laptop & PC) */}
          {currentQ && (
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 sm:px-5 sm:py-3.5 flex-1 min-h-0 flex flex-col justify-between gap-2 overflow-hidden">
              {/* Question Number & Answered Count Row */}
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E2E8F0]/80 dark:border-[#253066] shrink-0 tabular-nums">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] sm:text-[13px] font-extrabold text-[#7C3AED] dark:text-[#C4B5FD]">
                  Q{safeIdx + 1} / {totalQuestions}
                </span>
                <div className="flex items-center gap-2 text-[11.5px] sm:text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                  {lastSavedFeedback && (
                    <span className="text-emerald-600 dark:text-emerald-300 font-bold">
                      {lastSavedFeedback}
                    </span>
                  )}
                  <span>
                    Answered: {answeredCount} / {totalQuestions}
                  </span>
                </div>
              </div>

              {/* Middle Question Text + 4 Options */}
              <div className="flex-1 min-h-0 flex flex-col justify-center gap-2 sm:gap-2.5 py-0.5 overflow-hidden">
                <div className="text-[13.5px] sm:text-[15px] lg:text-[16px] font-bold text-[#0F172A] dark:text-white leading-snug whitespace-pre-line break-words">
                  Q{safeIdx + 1}. {currentQ.question}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:gap-2">
                  {currentQ.options.map((opt, optIdx) => {
                    const letter = String.fromCharCode(65 + optIdx);
                    const isChosen = currentAnswer === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submittingTest}
                        onClick={() => {
                          const nextAnswers = {
                            ...selectedAnswers,
                            [currentQ.id]: optIdx,
                          };
                          setSelectedAnswers(nextAnswers);
                          persistCurrentProgress(nextAnswers, safeIdx, remainingSeconds);
                        }}
                        className={`flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl border text-left text-[12.5px] sm:text-[13.5px] font-medium leading-snug transition-colors cursor-pointer disabled:opacity-60 ${
                          isChosen
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-[#2563EB] dark:border-blue-400 text-[#1E3A8A] dark:text-blue-100 ring-1 ring-[#2563EB]/30'
                            : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#2563EB]/50'
                        }`}
                      >
                        <span className="break-words">
                          <strong className="mr-2">{letter}.</strong>
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {typeof currentAnswer === 'number' && !submittingTest && (
                  <div className="shrink-0">
                    <EditableButtonControl
                      buttonId="mcq_guided__clear_selection"
                      section={getMcqSubjectLabel(activeTest.subjectId)}
                      defaultLabel="Clear Selection"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => {
                            const nextAnswers = { ...selectedAnswers };
                            delete nextAnswers[currentQ.id];
                            setSelectedAnswers(nextAnswers);
                            persistCurrentProgress(nextAnswers, safeIdx, remainingSeconds);
                          }}
                          className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white underline cursor-pointer"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                  </div>
                )}
              </div>

              {/* Bottom Navigation Buttons: Q1 = Save & Next | Q2..n-1 = Previous + Save & Next | Last = Previous + Save & Next + Finish Test */}
              <div className="pt-2 sm:pt-2.5 border-t border-[#E2E8F0] dark:border-[#253066] flex items-center justify-between gap-2 shrink-0">
                <div>
                  {!isFirstQuestion && (
                    <EditableButtonControl
                      buttonId="mcq_guided__previous"
                      section={getMcqSubjectLabel(activeTest.subjectId)}
                      defaultLabel="Previous"
                    >
                      {(label) => (
                        <button
                          type="button"
                          disabled={submittingTest}
                          onClick={() => {
                            const prevIdx = Math.max(0, safeIdx - 1);
                            persistCurrentProgress(selectedAnswers, prevIdx, remainingSeconds);
                            setActiveQuestionIdx(prevIdx);
                            setLastSavedFeedback(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] sm:text-[13px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-50"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>{label}</span>
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <EditableButtonControl
                    buttonId="mcq_guided__save_and_next"
                    section={getMcqSubjectLabel(activeTest.subjectId)}
                    defaultLabel="Save & Next"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={submittingTest}
                        onClick={() => {
                          if (!isLastQuestion) {
                            const nextIdx = Math.min(totalQuestions - 1, safeIdx + 1);
                            persistCurrentProgress(
                              selectedAnswers,
                              nextIdx,
                              remainingSeconds,
                              'Saved'
                            );
                            setActiveQuestionIdx(nextIdx);
                          } else {
                            persistCurrentProgress(
                              selectedAnswers,
                              safeIdx,
                              remainingSeconds,
                              'Answer Saved'
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-lg text-[12px] sm:text-[13px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-50"
                        style={{
                          background: 'linear-gradient(90deg, #2563EB 0%, #3B82F6 100%)',
                        }}
                      >
                        <span>{label}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </EditableButtonControl>

                  {isLastQuestion && (
                    <EditableButtonControl
                      buttonId="mcq_guided__finish_test"
                      section={getMcqSubjectLabel(activeTest.subjectId)}
                      defaultLabel="Finish Test"
                    >
                      {(label) => (
                        <button
                          type="button"
                          disabled={submittingTest}
                          onClick={() => void executeSubmitTest(false)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-lg text-[12px] sm:text-[13px] font-extrabold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                          style={{
                            background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                          }}
                        >
                          <span>{submittingTest ? 'Submitting...' : label}</span>
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        {mcqError && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
            {mcqError}
          </div>
        )}

        {/* Top Header */}
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
              {activeTest.title}
            </h3>
            <div className="text-[12px] font-medium text-[#64748B] dark:text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>
                {totalQuestions} {totalQuestions === 1 ? 'Question' : 'Questions'} &bull;{' '}
                {activeTest.timeLimitMinutes} min
              </span>
              {!isResultView && (
                <>
                  <span>&bull;</span>
                  <span className="font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                    Question {Math.min(activeQuestionIdx + 1, totalQuestions)} of{' '}
                    {totalQuestions}
                  </span>
                  <span>&bull;</span>
                  <span>
                    {answeredCount} of {totalQuestions} Answered
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isResultView && (
              <>
                <div
                  aria-label="Remaining time"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-[13.5px] font-extrabold tabular-nums shadow-sm ${
                    remainingSeconds <= 60
                      ? 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-700 text-red-600 dark:text-red-300'
                      : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{formatTimer(remainingSeconds)}</span>
                </div>
                <EditableButtonControl
                  buttonId="mcq_standard__exit_test"
                  section={getMcqSubjectLabel(activeTest.subjectId)}
                  defaultLabel="Exit Test"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={exitTestToList}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              </>
            )}

            {isResultView && canManage && (
              <EditableButtonControl
                buttonId="mcq_standard__back_to_manage"
                section={getMcqSubjectLabel(activeTest.subjectId)}
                defaultLabel="Back To Manage Tests"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={exitTestToList}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            )}
          </div>
        </div>

        {/* RESULT SUMMARY CARD (ONE-TIME LOCKED VIEW) */}
        {isResultView && activeResult && (
          <div className="rounded-xl bg-white dark:bg-[#10173D] border border-[#7C3AED]/40 p-4 space-y-4 shadow-sm shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                    Test Result Summary
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[20px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                      {activeResult.correct} / {activeResult.total} ({activeResult.percent}%)
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-extrabold ${
                        activeResult.passed
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {activeResult.passed ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2">
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
                  Total Questions
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                  {activeResult.total}
                </div>
              </div>
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2">
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
                  Attempted
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                  {activeResult.attempted}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Correct Answers
                </div>
                <div className="text-[16px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {activeResult.correct}
                </div>
              </div>
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2">
                <div className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                  Wrong Answers
                </div>
                <div className="text-[16px] font-extrabold text-red-700 dark:text-red-300 tabular-nums">
                  {activeResult.wrong}
                </div>
              </div>
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2 col-span-2 sm:col-span-1">
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
                  Time Taken
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                  {formatDurationWords(activeResult.timeTakenSeconds)}
                </div>
              </div>
            </div>

            {!canManage && (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-4 text-center space-y-3">
                <div className="flex items-center justify-center gap-2 text-[14px] font-bold text-[#0F172A] dark:text-white">
                  <Lock className="w-4 h-4 text-[#64748B] dark:text-slate-300 shrink-0" />
                  <span>
                    You Have Already Completed This Test. You Cannot Attempt This Test Again.
                  </span>
                </div>
                <div className="flex justify-center">
                  <EditableButtonControl
                    buttonId="mcq_standard__go_to_dashboard"
                    section={getMcqSubjectLabel(activeTest.subjectId)}
                    defaultLabel="Go To Dashboard"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={handleGoToDashboard}
                        className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-[13.5px] font-extrabold text-white cursor-pointer hover:brightness-105 shadow-[0_8px_20px_rgba(124,58,237,0.35)]"
                        style={{
                          background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        <Home className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              </div>
            )}
          </div>
        )}

        {/* QUESTIONS LIST (Answer Review when submitted, Interactive Player when taking test) */}
        <div className="space-y-3">
          {isResultView && (
            <div className="text-[14px] font-bold text-[#0F172A] dark:text-white px-0.5">
              Review Answers
            </div>
          )}

          {activeTest.questions.map((q, qIdx) => {
            const chosen = selectedAnswers[q.id];
            const qResult = activeResult?.questionResults[q.id];
            const explanationText = qResult?.explanation || q.explanation;

            return (
              <div
                key={q.id}
                onClick={() => {
                  if (!isResultView) setActiveQuestionIdx(qIdx);
                }}
                className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug whitespace-pre-line">
                    Q{qIdx + 1}. {q.question}
                  </div>
                  {isResultView && qResult && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        qResult.isCorrect
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {qResult.isCorrect
                        ? 'Correct'
                        : qResult.chosenIndex === null
                        ? 'Not Answered'
                        : 'Wrong'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const letter = String.fromCharCode(65 + optIdx);
                    const isChosen =
                      isResultView && qResult
                        ? qResult.chosenIndex === optIdx
                        : chosen === optIdx;
                    const isCorrectOption = qResult
                      ? qResult.correctIndex === optIdx
                      : false;

                    let optionClass =
                      'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#2563EB]/50';

                    if (isResultView) {
                      if (isCorrectOption) {
                        optionClass =
                          'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                      } else if (isChosen && !isCorrectOption) {
                        optionClass =
                          'bg-red-50 dark:bg-red-950/50 border-red-500 text-red-700 dark:text-red-200';
                      } else {
                        optionClass =
                          'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300';
                      }
                    } else if (isChosen) {
                      optionClass =
                        'bg-blue-50 dark:bg-blue-950/50 border-[#2563EB] dark:border-blue-400 text-[#1E3A8A] dark:text-blue-100 ring-1 ring-[#2563EB]/30';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isResultView || submittingTest}
                        onClick={() => {
                          if (isResultView) return;
                          setActiveQuestionIdx(qIdx);
                          setSelectedAnswers((prev) => ({
                            ...prev,
                            [q.id]: optIdx,
                          }));
                        }}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-left text-[13px] font-medium transition-colors ${optionClass} ${
                          isResultView || submittingTest
                            ? 'cursor-default'
                            : 'cursor-pointer'
                        }`}
                      >
                        <span className="break-words">
                          <strong className="mr-1.5">{letter}.</strong>
                          {opt}
                        </span>
                        {isResultView && isCorrectOption && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {isResultView && isChosen && !isCorrectOption && (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {isResultView && qResult && (
                  <div className="space-y-1.5 pt-1 text-[12px]">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <span className="font-semibold text-[#64748B] dark:text-slate-300">
                          Your Answer:{' '}
                        </span>
                        <span
                          className={`font-bold ${
                            qResult.isCorrect
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-red-600 dark:text-red-300'
                          }`}
                        >
                          {qResult.chosenIndex !== null
                            ? `${String.fromCharCode(65 + qResult.chosenIndex)}. ${
                                q.options[qResult.chosenIndex] || ''
                              }`
                            : 'Not Answered'}
                        </span>
                      </span>
                      <span>
                        <span className="font-semibold text-[#64748B] dark:text-slate-300">
                          Correct Answer:{' '}
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {String.fromCharCode(65 + qResult.correctIndex)}.{' '}
                          {q.options[qResult.correctIndex] || ''}
                        </span>
                      </span>
                    </div>

                    {explanationText && (
                      <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 text-[12px] text-[#0F172A] dark:text-slate-200">
                        <span className="font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                          Explanation:{' '}
                        </span>
                        {explanationText}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SUBMIT TEST BIG BUTTON (hidden permanently once submitted) */}
        {!isResultView && (
          <div className="pt-2 pb-1 flex justify-center sm:justify-end">
            <EditableButtonControl
              buttonId="mcq_standard__submit_test"
              section={getMcqSubjectLabel(activeTest.subjectId)}
              defaultLabel="Submit Test"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={submittingTest}
                  onClick={handleClickSubmitTest}
                  className="w-full sm:w-auto min-w-[200px] px-7 py-2.5 rounded-full text-[14px] font-extrabold text-white cursor-pointer hover:brightness-105 disabled:opacity-60 shadow-[0_8px_20px_rgba(124,58,237,0.35)]"
                  style={{
                    background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  {submittingTest ? 'Submitting Test...' : label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        )}

        {/* Unanswered Questions Warning Modal */}
        {showUnansweredWarning && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Submit Confirmation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                    Confirm Test Submission
                  </h4>
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300 mt-1">
                    You Have Not Answered All Questions. Do You Still Want To Submit?
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <EditableButtonControl
                  buttonId="mcq_standard__continue_test"
                  section={getMcqSubjectLabel(activeTest.subjectId)}
                  defaultLabel="No, Continue Test"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => setShowUnansweredWarning(false)}
                      className="px-4 py-1.5 rounded-full text-[12.5px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="mcq_standard__confirm_submit"
                  section={getMcqSubjectLabel(activeTest.subjectId)}
                  defaultLabel="Yes, Submit"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => void executeSubmitTest(false)}
                      className="px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: TEST LIST / ADMIN MANAGEMENT & STUDENT RESULTS
  // =========================================================================
  const pageHeader =
    mode === 'all' ? (
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
              aria-label="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
            {canManage ? 'Manage MCQ Tests' : 'Online MCQ Test'}
          </h2>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <EditableButtonControl
              buttonId="mcq_all__manage_tests_tab"
              section="Online MCQ Test"
              defaultLabel="Manage Tests"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setAdminViewTab('tests');
                    setMcqError(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                    adminViewTab === 'tests'
                      ? 'text-white shadow-sm'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#253066]'
                  }`}
                  style={
                    adminViewTab === 'tests'
                      ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                      : undefined
                  }
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="mcq_all__view_results_tab"
              section="Online MCQ Test"
              defaultLabel="View Student Results"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setAdminViewTab('results');
                    setMcqError(null);
                    void loadResults();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                    adminViewTab === 'results'
                      ? 'text-white shadow-sm'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#253066]'
                  }`}
                  style={
                    adminViewTab === 'results'
                      ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                      : undefined
                  }
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{label} ({allResults.length})</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        )}
      </div>
    ) : canManage ? (
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <EditableButtonControl
            buttonId={`mcq_${subjectId || 'subj'}__manage_tests_tab`}
            section={subjectName || 'Online MCQ Test'}
            defaultLabel={subjectName ? `${subjectName} Tests` : 'Manage Tests'}
          >
            {(label) => (
              <button
                type="button"
                onClick={() => {
                  setPreviewStudentView(false);
                  setAdminViewTab('tests');
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer ${
                  adminViewTab === 'tests' && !previewStudentView
                    ? 'text-white'
                    : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#253066]'
                }`}
                style={
                  adminViewTab === 'tests' && !previewStudentView
                    ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                    : undefined
                }
              >
                {label}
              </button>
            )}
          </EditableButtonControl>
          <EditableButtonControl
            buttonId={`mcq_${subjectId || 'subj'}__student_results_tab`}
            section={subjectName || 'Online MCQ Test'}
            defaultLabel="Student Results"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => {
                  setPreviewStudentView(false);
                  setAdminViewTab('results');
                  void loadResults();
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer ${
                  adminViewTab === 'results'
                    ? 'text-white'
                    : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#253066]'
                }`}
                style={
                  adminViewTab === 'results'
                    ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                    : undefined
                }
              >
                {label} ({allResults.length + itExamResults.length})
              </button>
            )}
          </EditableButtonControl>
          {isGuidedChapterSubject(undefined, subjectId, subjectName) && (
            <EditableButtonControl
              buttonId={`mcq_${subjectId || 'subj'}__student_view_toggle`}
              section={subjectName || 'Online MCQ Test'}
              defaultLabel={previewStudentView ? 'Student View (On)' : 'Student View'}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setAdminViewTab('tests');
                    setShowBuilder(false);
                    setPreviewStudentView((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer ${
                    previewStudentView && adminViewTab === 'tests'
                      ? 'text-white'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#253066]'
                  }`}
                  style={
                    previewStudentView && adminViewTab === 'tests'
                      ? { background: 'linear-gradient(90deg, #2563EB 0%, #3B82F6 100%)' }
                      : undefined
                  }
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}
        </div>

        <EditableButtonControl
          buttonId={`mcq_${subjectId || 'subj'}__${showBuilder ? 'close_builder' : 'add_new_test'}`}
          section={subjectName || 'Online MCQ Test'}
          defaultLabel={showBuilder ? 'Close Builder' : 'Add New Test'}
        >
          {(label) => (
            <button
              type="button"
              onClick={() => {
                setPreviewStudentView(false);
                if (showBuilder) {
                  setShowBuilder(false);
                  resetBuilder();
                } else {
                  resetBuilder();
                  setAdminViewTab('tests');
                  setShowBuilder(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          )}
        </EditableButtonControl>
      </div>
    ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {pageHeader}

      {mcqError && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
          {mcqError}
        </div>
      )}
      {mcqSuccess && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
          {mcqSuccess}
        </div>
      )}

      {/* ADMIN VIEW: STUDENT RESULTS TABLE */}
      {canManage && adminViewTab === 'results' ? (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
              All Student MCQ Results
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedExcelTestKey}
                onChange={(e) => setSelectedExcelTestKey(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-semibold text-[#0F172A] dark:text-white"
              >
                <option value="ALL">All Tests ({filteredAdminResults.length})</option>
                {Array.from(
                  new Map(
                    allResults.map((r) => [r.testKey || r.testTitle, r.testTitle])
                  ).entries()
                ).map(([k, title]) => (
                  <option key={k} value={k}>
                    {title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={allResults.length === 0}
                onClick={() => {
                  const chosen =
                    selectedExcelTestKey === 'ALL'
                      ? filteredAdminResults
                      : filteredAdminResults.filter(
                          (r) =>
                            (r.testKey || r.testTitle) === selectedExcelTestKey
                        );
                  const chosenTitle =
                    selectedExcelTestKey === 'ALL'
                      ? subjectName
                        ? `${subjectName}_Online_Test`
                        : 'IT_Online_Test'
                      : chosen[0]?.testTitle || 'IT_Online_Test';
                  downloadItMcqResultsExcel(chosen, chosenTitle);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-[12px] font-bold cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Result Excel Sheet</span>
              </button>
              <input
                type="search"
                value={resultsSearch}
                onChange={(e) => setResultsSearch(e.target.value)}
                placeholder="Search by Student Name, Roll No, Division, Test..."
                className="w-full sm:w-72 h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12.5px] text-[#0F172A] dark:text-white"
              />
            </div>
          </div>

          {/* IT ONLINE TEST SUBMISSIONS (WITH PERMANENT ADMIN "RESET TEST" BUTTON) */}
          {itExamResults.length > 0 && (
            <div className="space-y-2.5 pb-2 border-b border-[#E2E8F0] dark:border-[#253066]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
                  IT Online Test Student Submissions ({itExamResults.length})
                </div>
                <button
                  type="button"
                  disabled={itResetBusy}
                  onClick={() => setPendingItResetAll(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[11.5px] font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Tests</span>
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#253066]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#253066] text-[11.5px] font-bold text-[#64748B] dark:text-slate-300">
                      <th className="py-2.5 px-3">Student Name</th>
                      <th className="py-2.5 px-3">Division</th>
                      <th className="py-2.5 px-3">Roll / Seat No</th>
                      <th className="py-2.5 px-3">Test Name</th>
                      <th className="py-2.5 px-3">Score</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Reset Test</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#253066] text-[12.5px]">
                    {itExamResults
                      .filter((r) => {
                        const q = resultsSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (r.studentName || '').toLowerCase().includes(q) ||
                          (r.rollNumber || '').toLowerCase().includes(q) ||
                          (r.seatNo || '').toLowerCase().includes(q) ||
                          (r.division || '').toLowerCase().includes(q) ||
                          (r.paperTitle || r.paperId).toLowerCase().includes(q)
                        );
                      })
                      .map((sub) => (
                        <tr
                          key={sub.attemptId}
                          className="bg-white dark:bg-[#11183C] hover:bg-[#F5F7FA]/60 dark:hover:bg-[#161F4D]/60"
                        >
                          <td className="py-2.5 px-3 font-bold text-[#0F172A] dark:text-white">
                            {sub.studentName || 'Student'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#0F172A] dark:text-slate-200">
                            {sub.division || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#0F172A] dark:text-slate-200 tabular-nums">
                            {sub.rollNumber || sub.seatNo}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#0F172A] dark:text-white">
                            {sub.paperTitle || sub.paperId}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">
                            <span className="font-extrabold text-[#0F172A] dark:text-white">
                              {sub.autoGradedScore}/
                              {sub.autoGradedMax || sub.totalPaperMarks} (
                              {sub.percentage}%)
                            </span>
                            <span
                              className={`ml-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                sub.passed
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {sub.passed ? 'Pass' : 'Fail'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B] dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {formatItTestDateTime(sub.completedAt)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={itResetBusy}
                              onClick={() => setPendingItResetRow(sub)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11.5px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset Test</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {resultsLoading ? (
            <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
              Loading student results...
            </div>
          ) : filteredAdminResults.length === 0 ? (
            itExamResults.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                No student MCQ submissions recorded yet.
              </div>
            ) : null
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#253066]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#253066] text-[11.5px] font-bold text-[#64748B] dark:text-slate-300">
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Division</th>
                    <th className="py-2.5 px-3">Roll Number</th>
                    <th className="py-2.5 px-3">Test Name</th>
                    <th className="py-2.5 px-3">Score</th>
                    <th className="py-2.5 px-3">Date</th>
                    {isSuperAdmin && (
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#253066] text-[12.5px]">
                  {filteredAdminResults.map((row) => {
                    const isResetting = resettingAttemptKey === row.id;
                    const isConfirmingReset = confirmResetRowId === row.id;
                    return (
                      <tr
                        key={row.id}
                        className="bg-white dark:bg-[#11183C] hover:bg-[#F5F7FA]/60 dark:hover:bg-[#161F4D]/60"
                      >
                        <td className="py-2.5 px-3 font-bold text-[#0F172A] dark:text-white">
                          <div>{row.studentName}</div>
                          {row.studentEmail && (
                            <div className="text-[11px] font-normal text-[#64748B] dark:text-slate-400">
                              {row.studentEmail}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#0F172A] dark:text-slate-200">
                          {row.division}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#0F172A] dark:text-slate-200 tabular-nums">
                          {row.rollNo}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#0F172A] dark:text-white">
                            {row.testTitle}
                          </div>
                          <div className="text-[11px] text-[#7C3AED] dark:text-[#C4B5FD]">
                            {getMcqSubjectLabel(row.subjectId)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-[#0F172A] dark:text-white">
                              {row.correctCount}/{row.totalQuestions} ({row.scorePercent}%)
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                row.passed
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {row.passed ? 'Pass' : 'Fail'}
                            </span>
                          </div>
                          {row.timeTakenSeconds > 0 && (
                            <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                              Time: {formatDurationWords(row.timeTakenSeconds)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] dark:text-slate-300 whitespace-nowrap tabular-nums">
                          {formatItTestDateTime(row.submittedAt)}
                        </td>
                        {isSuperAdmin && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {isConfirmingReset ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isResetting}
                                  onClick={() => void handleResetStudentAttempt(row)}
                                  className="px-2.5 py-1 rounded-lg bg-[#EF4444] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isResetting ? 'Resetting...' : 'Confirm Reset'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isResetting}
                                  onClick={() => setConfirmResetRowId(null)}
                                  className="px-2 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isResetting}
                                onClick={() => setConfirmResetRowId(row.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11.5px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset Attempt</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Admin Add New Test Button in 'all' mode */}
          {canManage && mode === 'all' && (
            <div className="flex justify-end shrink-0">
              <EditableButtonControl
                buttonId={`mcq_all__${showBuilder ? 'close_builder' : 'add_new_test'}`}
                section="Online MCQ Test"
                defaultLabel={showBuilder ? 'Close Builder' : 'Add New Test'}
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      if (showBuilder) {
                        setShowBuilder(false);
                        resetBuilder();
                      } else {
                        resetBuilder();
                        setShowBuilder(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          {/* Admin Test & Question Builder Form */}
          {canManage && showBuilder && (
            <form
              onSubmit={handleSaveTestForm}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3.5"
            >
              <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                {editingTest
                  ? `Edit MCQ Test: ${editingTest.title}`
                  : 'Add New MCQ Test'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                    Test Name
                  </label>
                  <input
                    type="text"
                    value={formTestTitle}
                    onChange={(e) => setFormTestTitle(e.target.value)}
                    placeholder="e.g. English Unit Test Practice"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                  />
                </div>

                {mode === 'all' && (
                  <div className="sm:col-span-3">
                    <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    <select
                      value={formSubjectId}
                      onChange={(e) => setFormSubjectId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                    >
                      {MCQ_SUBJECT_OPTIONS.map((subj) => (
                        <option key={subj.id} value={subj.id}>
                          {subj.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={mode === 'all' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                    Total Time (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formTimeLimit}
                    onChange={(e) => setFormTimeLimit(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white tabular-nums"
                  />
                </div>

                <div className={mode === 'all' ? 'sm:col-span-2' : 'sm:col-span-4'}>
                  <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                    Total Questions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={formQuestionCount}
                    onChange={(e) => handleQuestionCountChange(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white tabular-nums"
                  />
                </div>
              </div>

              {/* Questions Editor */}
              <div className="space-y-3">
                {formQuestions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                        Question {qIdx + 1}
                      </span>
                      {formQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormQuestions((prev) => {
                              const next = prev.filter((_, idx) => idx !== qIdx);
                              setFormQuestionCount(String(next.length));
                              return next;
                            })
                          }
                          className="text-[11.5px] font-semibold text-[#EF4444] cursor-pointer"
                        >
                          Delete Question
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={q.question}
                      onChange={(e) =>
                        updateBuilderQuestion(qIdx, (prev) => ({
                          ...prev,
                          question: e.target.value,
                        }))
                      }
                      placeholder="Question Text"
                      className="w-full px-3 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12.5px] text-[#0F172A] dark:text-white"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[0, 1, 2, 3].map((optIdx) => (
                        <div key={optIdx} className="flex items-center gap-1.5">
                          <span className="w-5 text-center text-[11.5px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] shrink-0">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <input
                            type="text"
                            value={q.options[optIdx]}
                            onChange={(e) =>
                              updateBuilderQuestion(qIdx, (prev) => {
                                const nextOpts = [...prev.options] as [
                                  string,
                                  string,
                                  string,
                                  string,
                                ];
                                nextOpts[optIdx] = e.target.value;
                                return { ...prev, options: nextOpts };
                              })
                            }
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                            className="flex-1 min-w-0 h-8.5 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] text-[#0F172A] dark:text-white"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start pt-0.5">
                      <div className="sm:col-span-4 flex items-center gap-2">
                        <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 shrink-0">
                          Correct Answer:
                        </span>
                        <select
                          value={q.correctIndex ?? 0}
                          onChange={(e) =>
                            updateBuilderQuestion(qIdx, (prev) => ({
                              ...prev,
                              correctIndex: Number(e.target.value) as 0 | 1 | 2 | 3,
                            }))
                          }
                          className="w-full h-8 px-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-semibold text-[#0F172A] dark:text-white"
                        >
                          <option value={0}>Option A</option>
                          <option value={1}>Option B</option>
                          <option value={2}>Option C</option>
                          <option value={3}>Option D</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3 flex items-center gap-2">
                        <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 shrink-0">
                          Difficulty:
                        </span>
                        <select
                          value={q.difficulty || 'Medium'}
                          onChange={(e) =>
                            updateBuilderQuestion(qIdx, (prev) => ({
                              ...prev,
                              difficulty: e.target.value as McqDifficulty,
                            }))
                          }
                          className="w-full h-8 px-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-semibold text-[#0F172A] dark:text-white"
                        >
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>

                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          value={q.explanation || ''}
                          onChange={(e) =>
                            updateBuilderQuestion(qIdx, (prev) => ({
                              ...prev,
                              explanation: e.target.value,
                            }))
                          }
                          placeholder="Why this answer is correct? (Shown in View Result)"
                          className="w-full h-8 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] text-[#0F172A] dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <EditableButtonControl
                  buttonId={`mcq_builder__add_question`}
                  section={subjectName || 'Online MCQ Test'}
                  defaultLabel="Add Question"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() =>
                        setFormQuestions((prev) => {
                          const next = [...prev, createEmptyQuestion()];
                          setFormQuestionCount(String(next.length));
                          return next;
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>

                <EditableButtonControl
                  buttonId={`mcq_builder__${editingTest ? 'update_test' : 'save_test'}`}
                  section={subjectName || 'Online MCQ Test'}
                  defaultLabel={editingTest ? 'Update MCQ Test' : 'Save MCQ Test'}
                >
                  {(label) => (
                    <button
                      type="submit"
                      disabled={savingTest}
                      className="px-5 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {savingTest ? 'Saving...' : label}
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </form>
          )}

          {/* Subject Filter Bar in All-Subjects Mode */}
          {mode === 'all' && (
            <div className="flex flex-wrap gap-1.5 shrink-0">
              <EditableButtonControl
                buttonId="mcq_all__filter_all"
                section="Online MCQ Test"
                defaultLabel="All Subjects"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer transition-colors ${
                      selectedSubjectFilter === 'all'
                        ? 'text-white'
                        : 'bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-slate-200'
                    }`}
                    style={
                      selectedSubjectFilter === 'all'
                        ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                        : undefined
                    }
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              {MCQ_SUBJECT_OPTIONS.slice(0, 6).map((subj) => {
                const isSelected = selectedSubjectFilter === subj.id;
                const shortLabel =
                  subj.id === 'ocm'
                    ? 'OCM'
                    : subj.id === 'book-keeping'
                    ? 'B.K.'
                    : subj.id === 'sp'
                    ? 'S.P.'
                    : subj.id === 'it'
                    ? 'I.T.'
                    : subj.label;
                return (
                  <EditableButtonControl
                    key={subj.id}
                    buttonId={`mcq_all__filter_${subj.id}`}
                    section="Online MCQ Test"
                    defaultLabel={shortLabel}
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => setSelectedSubjectFilter(subj.id)}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer transition-colors ${
                          isSelected
                            ? 'text-white'
                            : 'bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-slate-200'
                        }`}
                        style={
                          isSelected
                            ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                            : undefined
                        }
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                );
              })}
            </div>
          )}

          {/* Subject-Wise Practice Test List */}
          <div className="space-y-4">
            {/* Admin-only shortcut to Examination Controller for IT Online Board Papers */}
            {canManage &&
              onOpenExamAdmin &&
              ((mode === 'subject' &&
                (normalizeMcqSubjectKey(subjectId || '') === 'it' ||
                  normalizeMcqSubjectKey(subjectName || '') === 'it')) ||
                (mode === 'all' &&
                  (selectedSubjectFilter === 'all' || selectedSubjectFilter === 'it'))) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-2.5">
                  <div className="text-[12px] font-semibold text-[#475569] dark:text-slate-300">
                    IT Board Examination Controller (Create, Draft &amp; Publish Papers)
                  </div>
                  <EditableButtonControl
                    buttonId="mcq_it__open_exam_controller"
                    section="Information Technology"
                    defaultLabel="Open Exam Controller"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={onOpenExamAdmin}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                        style={{
                          background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              )}

            {/* Published MSBSHSE IT Online Board Exam Papers (starts with FYJC_IT_MOCK_TEST) */}
            {filteredBoardExams.length > 0 && (
              <div className="space-y-2.5">
                {boardPlacementTabs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {boardPlacementTabs.map((tab) => (
                      <EditableButtonControl
                        key={tab}
                        buttonId={`board_exam__placement_${tab.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`}
                        section="Information Technology"
                        defaultLabel={tab}
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => setSelectedBoardPlacement(tab)}
                            className={`px-3 py-1 rounded-lg text-[11.5px] font-bold cursor-pointer transition-colors ${
                              selectedBoardPlacement === tab
                                ? 'text-white'
                                : 'bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-slate-200'
                            }`}
                            style={
                              selectedBoardPlacement === tab
                                ? {
                                    background:
                                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                  }
                                : undefined
                            }
                          >
                            {label}
                          </button>
                        )}
                      </EditableButtonControl>
                    ))}
                  </div>
                )}

                {mode === 'all' && (
                  <div className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white px-0.5">
                    Information Technology (Online Exam Simulator)
                  </div>
                )}

                <div className="space-y-2.5">
                  {filteredBoardExams.map((paper) => {
                    const visStatus = getItExamVisibilityStatus(paper);
                    const isActiveForStudents = visStatus === 'published';
                    const isTogglingPaper = togglingBoardExamId === paper.paperId;
                    const attemptedResult =
                      !canManage ? myBoardExamAttempts[paper.paperId] : undefined;
                    return (
                      <div
                        key={paper.paperId}
                        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                            <ClipboardList className="w-4 h-4 text-[#7C3AED]" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-bold text-[#0F172A] dark:text-white break-words">
                                {paper.title}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                  attemptedResult
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : isActiveForStudents
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : visStatus === 'hidden'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {attemptedResult
                                  ? 'Completed'
                                  : isActiveForStudents
                                  ? 'Active'
                                  : visStatus === 'hidden'
                                  ? 'Inactive'
                                  : 'Draft'}
                              </span>
                            </div>
                            <div className="text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                                {paper.placementSection || 'Mock Tests'}
                              </span>
                              <span>&bull;</span>
                              <span>{paper.sections.length} Questions</span>
                              <span>&bull;</span>
                              <span>{paper.durationMinutes} min</span>
                              <span>&bull;</span>
                              <span>{paper.totalMarks} Marks</span>
                            </div>
                            {attemptedResult && (
                              <div className="text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                Your Score: {attemptedResult.autoGradedScore} /{' '}
                                {attemptedResult.autoGradedMax ||
                                  attemptedResult.totalPaperMarks}{' '}
                                ({attemptedResult.percentage}%)
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {canManage && !previewStudentView && (
                            <button
                              type="button"
                              disabled={isTogglingPaper}
                              onClick={() => void handleToggleBoardExamActive(paper)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-bold cursor-pointer disabled:opacity-50 transition-colors ${
                                isActiveForStudents
                                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-100'
                                  : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {isTogglingPaper
                                ? 'Updating...'
                                : isActiveForStudents
                                ? 'Deactivate'
                                : 'Activate'}
                            </button>
                          )}
                          {attemptedResult ? (
                            <button
                              type="button"
                              onClick={() =>
                                onViewBoardExamResult?.(paper, attemptedResult)
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105 bg-emerald-600 hover:bg-emerald-700 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          ) : (
                            <EditableButtonControl
                              buttonId={`board_exam_${paper.paperId}__start`}
                              section="Information Technology"
                              defaultLabel="Start The Test"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => onStartBoardExam?.(paper)}
                                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                                  style={{
                                    background:
                                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                  }}
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(mcqLoading && mcqTests.length === 0) ||
            (boardExamsLoading && filteredBoardExams.length === 0 && mcqTests.length === 0) ? (
              <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                Loading MCQ tests...
              </div>
            ) : subjectGroups.length === 0 && filteredBoardExams.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13.5px] font-semibold text-[#64748B] dark:text-slate-300">
                Test Will Be Available Soon
              </div>
            ) : mode === 'subject' ? (
              subjectGroups.length > 0 && (
                <div className="space-y-2.5">
                  {subjectGroups.flatMap((g) => g.tests).map(renderTestCard)}
                </div>
              )
            ) : (
              subjectGroups.map((group) => (
                <div key={group.subjectId} className="space-y-2">
                  <div className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white px-0.5">
                    {group.subjectLabel}
                  </div>
                  <div className="space-y-2">{group.tests.map(renderTestCard)}</div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* PART 2: DYNAMIC START TEST POPUP WINDOW INSIDE DASHBOARD (Loaded from Supabase) */}
      {startPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start Test Notice"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
        >
          {(() => {
            const chapterInfo = formatMcqChapterDisplay(startPopup.test.title);
            const qCount = startPopup.test.questions.length;
            const tMins = startPopup.test.timeLimitMinutes;
            const mCount = qCount;
            const chapterLine = chapterInfo.chapterNumber
              ? `Chapter ${chapterInfo.chapterNumber}: ${chapterInfo.chapterName}`
              : chapterInfo.displayTitle;
            const savedCount = startPopup.savedProgress
              ? Object.keys(startPopup.savedProgress.answers).length
              : 0;
            const hasSavedResume = Boolean(
              startPopup.savedProgress &&
                (savedCount > 0 ||
                  startPopup.savedProgress.remainingSeconds <
                    Math.max(1, tMins) * 60)
            );
            const vars = {
              studentName: resolvedStudentName,
              chapterTitle: chapterLine,
              questionsCount: qCount,
              minutesCount: tMins,
              marksCount: mCount,
            };
            const escapedName = resolvedStudentName.replace(
              /[.*+?^${}()|[\]\\]/g,
              '\\$&'
            );
            const renderedTitle = interpolateMcqInstructionText(
              instructionsConfig.titleTemplate,
              vars
            ).trim();
            const rawRenderedIntro = interpolateMcqInstructionText(
              instructionsConfig.introTemplate,
              vars
            ).trim();
            // Ensure Student Name never duplicates below the top bold greeting line
            const renderedIntro = renderedTitle
              ? rawRenderedIntro
                  .replace(
                    new RegExp(`^\\s*dear\\s+${escapedName}\\s*,?\\s*`, 'i'),
                    ''
                  )
                  .replace(/^\s*dear\s+[^,\n]+,?\s*/i, (m) =>
                    renderedTitle.toLowerCase().startsWith('dear') ? '' : m
                  )
                  .trim()
              : rawRenderedIntro;
            const renderedSummary = interpolateMcqInstructionText(
              instructionsConfig.summaryTemplate,
              vars
            ).trim();
            const activePoints = instructionsConfig.points
              .filter((pt) => pt.isActive)
              .map((pt) => ({
                ...pt,
                renderedText: interpolateMcqInstructionText(
                  pt.instructionText,
                  vars
                ).trim(),
              }))
              .filter((pt) => pt.renderedText.length > 0);
            const hasBodyContent = Boolean(
              renderedIntro ||
                renderedSummary ||
                activePoints.length > 0 ||
                (hasSavedResume && startPopup.savedProgress)
            );

            return (
              <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 sm:p-6 space-y-4">
                <div
                  className={`flex items-start gap-3 ${
                    renderedTitle ? 'justify-between' : 'justify-end'
                  }`}
                >
                  {renderedTitle && (
                    <h3 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white">
                      {renderedTitle}
                    </h3>
                  )}
                  <button
                    type="button"
                    onClick={() => setStartPopup(null)}
                    aria-label="Close"
                    className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {hasBodyContent && (
                  <div className="space-y-3 text-[13.5px] text-[#334155] dark:text-slate-200 leading-relaxed">
                    {renderedIntro && (
                      <p className="font-medium text-[#0F172A] dark:text-white">
                        {renderedIntro}
                      </p>
                    )}

                    {renderedSummary && (
                      <p className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 font-medium text-[#0F172A] dark:text-white">
                        {renderedSummary}
                      </p>
                    )}

                    {activePoints.length > 0 && (
                      <div>
                        <div className="font-bold text-[#0F172A] dark:text-white mb-1">
                          Important Instructions:
                        </div>
                        <ol className="list-decimal list-inside space-y-1 text-[13px]">
                          {activePoints.map((pt) => (
                            <li key={pt.id}>{pt.renderedText}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {hasSavedResume && startPopup.savedProgress && (
                      <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2 text-[12.5px] font-semibold text-blue-800 dark:text-blue-200">
                        Auto-saved progress found ({savedCount} answered,{' '}
                        {formatTimer(startPopup.savedProgress.remainingSeconds)} left). Your
                        progress will resume automatically.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#253066]">
                  <EditableButtonControl
                    buttonId="mcq_popup__cancel"
                    section={getMcqSubjectLabel(startPopup.test.subjectId)}
                    defaultLabel="Cancel"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => setStartPopup(null)}
                        className="px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                  <EditableButtonControl
                    buttonId="mcq_popup__begin_test"
                    section={getMcqSubjectLabel(startPopup.test.subjectId)}
                    defaultLabel="Begin Test"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() =>
                          beginGuidedTestSession(startPopup.test, startPopup.savedProgress)
                        }
                        className="px-5 py-2 rounded-lg text-[13px] font-extrabold text-white cursor-pointer hover:brightness-105 shadow-sm"
                        style={{
                          background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Universal Pre-Publish Confirmation & Draft Modal */}
      {pendingPublish && (
        <Suspense fallback={null}>
          <UniversalPublishModal
            open={Boolean(pendingPublish)}
            preview={pendingPublish?.preview || null}
            defaultAnnouncementMessage={pendingPublish?.defaultAnnouncementMessage || ''}
            onPublishWithAnnouncement={(msg) => executePublishPendingTest(msg)}
            onPublishWithoutAnnouncement={() => executePublishPendingTest(null)}
            onSaveAsDraft={(msg) => executeSavePendingTestDraft(msg)}
            onClose={() => setPendingPublish(null)}
          />
        </Suspense>
      )}
      {/* Admin-Only Single Student Reset Test Confirmation Modal */}
      {canManage && pendingItResetRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Reset Test"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
            <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
              Reset Test — {pendingItResetRow.studentName || 'Student'}
            </h3>
            <p className="text-[13px] text-[#334155] dark:text-slate-200 leading-relaxed">
              Are you sure you want to reset this student&apos;s test? Student will be able to attempt again.
            </p>
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2 text-[12px] text-[#475569] dark:text-slate-300 space-y-0.5">
              <div>
                <span className="font-bold text-[#0F172A] dark:text-white">Test:</span>{' '}
                {pendingItResetRow.paperTitle || pendingItResetRow.paperId}
              </div>
              <div>
                <span className="font-bold text-[#0F172A] dark:text-white">Roll / Seat No:</span>{' '}
                {pendingItResetRow.rollNumber || pendingItResetRow.seatNo}
              </div>
              <div>
                <span className="font-bold text-[#0F172A] dark:text-white">Score:</span>{' '}
                {pendingItResetRow.autoGradedScore} /{' '}
                {pendingItResetRow.autoGradedMax || pendingItResetRow.totalPaperMarks} (
                {pendingItResetRow.percentage}%)
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={itResetBusy}
                onClick={() => setPendingItResetRow(null)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-[#F5F7FA] dark:bg-[#161F4D] text-[12.5px] font-bold text-[#334155] dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={itResetBusy}
                onClick={() => void handleConfirmResetItSingle()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {itResetBusy ? 'Resetting...' : 'Yes, Reset Test'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Reset All IT Tests Confirmation Modal */}
      {canManage && pendingItResetAll && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Reset All Tests"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
            <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
              Reset All Student Tests
            </h3>
            <p className="text-[13px] text-[#334155] dark:text-slate-200 leading-relaxed">
              This will delete all saved attempts, responses, results, and marks for ALL IT Online Tests so every student sees &quot;Start The Test&quot; again. Your exam papers will NOT be deleted.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={itResetBusy}
                onClick={() => setPendingItResetAll(false)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-[#F5F7FA] dark:bg-[#161F4D] text-[12.5px] font-bold text-[#334155] dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={itResetBusy}
                onClick={() => void handleConfirmResetItAll()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {itResetBusy ? 'Resetting...' : 'Yes, Reset All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
