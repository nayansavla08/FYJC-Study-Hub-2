import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnswerValue,
  ExamAnswersMap,
  ExamAttemptResult,
  ExamPaper,
  ExamSection,
  SavedExamProgress,
  StudentSession,
} from '../../types/exam';
import {
  clearExamProgress,
  evaluateExamSubmission,
  formatTimeHMS,
  isSubQuestionAnswered,
  saveExamProgress,
} from '../../utils/examStorage';
import { BoardCrest } from '../BoardCrest';
import { EditableButtonControl } from '../EditableButtonLabel';
import SecurityWatermark from '../SecurityWatermark';
import { reportSecurityAlert, setSecurityPageContext } from '../../lib/securityAlerts';

interface ExamInterfaceProps {
  paper: ExamPaper;
  session: StudentSession;
  studentName?: string;
  initialProgress: SavedExamProgress | null;
  previewMode?: boolean;
  onVerifyFinishPassword?: (pwd: string) => Promise<boolean>;
  onSubmitExamToServer?: (
    answers: ExamAnswersMap,
    timeTakenSeconds: number
  ) => Promise<ExamAttemptResult>;
  onFinishExam: (result: ExamAttemptResult) => void;
}

export const ExamInterface: React.FC<ExamInterfaceProps> = ({
  paper,
  session,
  studentName,
  initialProgress,
  previewMode = false,
  onVerifyFinishPassword,
  onSubmitExamToServer,
  onFinishExam,
}) => {
  const safeSections = useMemo(
    () => (Array.isArray(paper?.sections) ? paper.sections : []),
    [paper?.sections]
  );
  const totalExamSeconds = Math.max(1, Number(paper?.durationMinutes) || 30) * 60;

  const [activeSectionId, setActiveSectionId] = useState<string>(
    safeSections[0]?.id || ''
  );
  const [answers, setAnswers] = useState<ExamAnswersMap>(
    initialProgress?.answers || {}
  );
  const [submittedSections, setSubmittedSections] = useState<string[]>(
    initialProgress?.submittedSections || []
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialProgress?.remainingSeconds ?? totalExamSeconds
  );

  // Dialog states matching the Windows Forms UI
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [invigilatorPwd, setInvigilatorPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [selectionWarning, setSelectionWarning] = useState('');
  const [submittingExam, setSubmittingExam] = useState(false);

  const questionContainerRef = useRef<HTMLDivElement>(null);

  const activeSectionIndex = useMemo(
    () => Math.max(0, safeSections.findIndex((s) => s.id === activeSectionId)),
    [safeSections, activeSectionId]
  );

  const activeSection: ExamSection = safeSections[activeSectionIndex] || safeSections[0] || {
    id: 'empty',
    shortLabel: 'Q1',
    title: 'No Questions Loaded',
    type: 'fill-blank',
    marksPerQuestion: 1,
    totalMarks: 0,
    questions: [],
  };

  // Countdown timer only
  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-submit if countdown reaches 0 (only when valid questions exist)
  useEffect(() => {
    if (safeSections.length > 0 && remainingSeconds === 0) {
      void finalizeExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, safeSections.length]);

  // Persist progress whenever answers or submitted sections change
  useEffect(() => {
    if (previewMode) return;
    saveExamProgress({
      paperId: paper.paperId,
      session,
      answers,
      submittedSections,
      remainingSeconds,
      lastSavedAt: new Date().toISOString(),
    });
  }, [answers, submittedSections, paper.paperId, session, remainingSeconds, previewMode]);

  // Silent Admin-only monitoring during live student exam attempts (never shown to student)
  useEffect(() => {
    if (previewMode) return;
    const examLabel = `IT Online Exam: ${paper?.title || paper?.paperId || 'Exam'}`;
    const resetContext = setSecurityPageContext(examLabel);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        reportSecurityAlert({
          eventType: 'tab_switch',
          severity: 'medium',
          pageContext: examLabel,
          details: 'Switched tab or minimized browser during online exam',
        });
      }
    };

    const onBlur = () => {
      reportSecurityAlert({
        eventType: 'window_blur',
        severity: 'medium',
        pageContext: examLabel,
        details: 'Exam window lost focus',
      });
    };

    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        reportSecurityAlert({
          eventType: 'fullscreen_exit',
          severity: 'medium',
          pageContext: examLabel,
          details: 'Exited fullscreen mode during online exam',
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const rawKey = typeof e.key === 'string' ? e.key : '';
      const key = rawKey.toLowerCase();
      const code = typeof e.code === 'string' ? e.code : '';
      const isPrintScreenKey = rawKey === 'PrintScreen' || code === 'PrintScreen';
      const isMacShot =
        e.metaKey && e.shiftKey && !e.altKey && (key === '3' || key === '4' || key === '5');
      if (isPrintScreenKey) {
        reportSecurityAlert({
          eventType: 'print_screen',
          severity: 'high',
          pageContext: examLabel,
          details: 'PrintScreen pressed during online exam',
        });
      } else if (isMacShot) {
        reportSecurityAlert({
          eventType: 'screenshot_shortcut',
          severity: 'high',
          pageContext: examLabel,
          details: `macOS screenshot shortcut (Cmd+Shift+${key}) during online exam`,
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      resetContext();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [previewMode, paper?.paperId, paper?.title]);

  const updateAnswer = (sectionId: string, subQuestionId: string, val: AnswerValue) => {
    setSelectionWarning('');
    setAnswers((prev) => ({
      ...prev,
      [sectionId]: {
        ...(prev[sectionId] || {}),
        [subQuestionId]: val,
      },
    }));
  };

  const handleMultiCheck = (
    sectionId: string,
    subQuestionId: string,
    optionIndex: number,
    maxAllowed: number
  ) => {
    const currentArr = Array.isArray(answers[sectionId]?.[subQuestionId])
      ? ([...(answers[sectionId][subQuestionId] as string[])])
      : [];
    const idxStr = String(optionIndex);
    const exists = currentArr.includes(idxStr);

    if (exists) {
      updateAnswer(
        sectionId,
        subQuestionId,
        currentArr.filter((v) => v !== idxStr)
      );
    } else {
      if (currentArr.length >= maxAllowed) {
        setSelectionWarning(
          `You can select at most ${maxAllowed} answers per question in this section. Uncheck one option first.`
        );
        return;
      }
      updateAnswer(sectionId, subQuestionId, [...currentArr, idxStr]);
    }
  };

  const handleSectionSubmit = () => {
    setSubmittedSections((prev) =>
      prev.includes(activeSection.id) ? prev : [...prev, activeSection.id]
    );
    saveExamProgress({
      paperId: paper.paperId,
      session,
      answers,
      submittedSections: submittedSections.includes(activeSection.id)
        ? submittedSections
        : [...submittedSections, activeSection.id],
      remainingSeconds,
      lastSavedAt: new Date().toISOString(),
    });
    setShowSubmitModal(true);
  };

  const jumpToQuestion = (sectionId: string, subQuestionId?: string) => {
    setActiveSectionId(sectionId);
    setSelectionWarning('');
    setTimeout(() => {
      if (subQuestionId) {
        const el = document.getElementById(`row-${subQuestionId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
      questionContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  };

  const finalizeExam = async () => {
    if (submittingExam) return;
    setSubmittingExam(true);
    try {
      const timeTaken = Math.max(1, totalExamSeconds - remainingSeconds);
      if (onSubmitExamToServer && !previewMode) {
        const result = await onSubmitExamToServer(answers, timeTaken);
        clearExamProgress(paper.paperId, session.seatNo);
        onFinishExam(result);
        return;
      }

      const displayName = (studentName || session.studentName || 'Student').trim();
      const result = evaluateExamSubmission(
        paper,
        answers,
        session.seatNo,
        session.stream,
        timeTaken,
        {
          studentName: displayName,
          rollNumber: session.rollNumber || session.seatNo.replace('FYJC_', ''),
          batch: `${paper.batchPrefix || 'B1'} (${displayName})`,
        }
      );
      if (!previewMode) {
        clearExamProgress(paper.paperId, session.seatNo);
      }
      onFinishExam(result);
    } catch (err) {
      setPwdError(
        err instanceof Error ? err.message : 'Unable to submit exam. Please try again.'
      );
    } finally {
      setSubmittingExam(false);
    }
  };

  const handlePasswordConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewMode) {
      setShowPasswordPrompt(false);
      await finalizeExam();
      return;
    }

    if (onVerifyFinishPassword) {
      const ok = await onVerifyFinishPassword(invigilatorPwd.trim());
      if (!ok) {
        setPwdError('Invalid Invigilator Password. Contact Admin.');
        return;
      }
    } else if (invigilatorPwd.trim() !== paper.invigilatorPassword) {
      setPwdError('Invalid Invigilator Password. Contact Admin.');
      return;
    }

    setShowPasswordPrompt(false);
    await finalizeExam();
  };

  const totalSlots = useMemo(() => {
    return paper.sections.reduce((acc, s) => {
      if (s.type === 'match') return acc + 4;
      return acc + s.questions.length;
    }, 0);
  }, [paper.sections]);

  const submittedSlotCount = useMemo(() => {
    let count = 0;
    for (const s of paper.sections) {
      const secAns = answers[s.id] || {};
      if (s.type === 'match') {
        const q = s.questions[0];
        const map = (secAns[q.id] as Record<string, string>) || {};
        count += Object.values(map).filter((v) => v && v.trim().length > 0).length;
      } else {
        for (const q of s.questions) {
          if (isSubQuestionAnswered(s.type, secAns[q.id])) count += 1;
        }
      }
    }
    return count;
  }, [paper.sections, answers]);

  const completionPct = totalSlots > 0 ? Math.round((submittedSlotCount / totalSlots) * 100) : 0;

  if (safeSections.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-[#dce4f0] flex items-center justify-center p-4 exam-classic-font">
        <div className="w-full max-w-md bg-white border-2 border-[#7f9db9] shadow-xl p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Unable to load questions right now
          </h2>
          <p className="text-sm text-slate-600">
            Please refresh or try opening this test again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen lg:h-screen bg-[#f2f2f2] flex flex-col exam-classic-font text-slate-900 select-none">
      {!previewMode && (
        <SecurityWatermark
          isAdmin={false}
          tone="light"
          studentLabel={studentName || undefined}
        />
      )}
      {/* Slim Compact Board Header */}
      <header className="bg-[#0a368a] text-white px-3 py-1 border-b-2 border-[#06225a] shrink-0">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left Side: Fixed HC : NO + Official Logo + Board Title + Light Green Practice Paper Box */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="bg-[#082c70] border border-blue-300/60 px-2 py-0.5 text-xs font-bold flex items-center gap-1.5 shrink-0"
              title="HC is fixed to NO"
            >
              <span className="text-white">HC :</span>
              <span className="bg-[#e5e7eb] text-slate-950 px-1.5 py-0.5 font-mono-code font-bold leading-none cursor-not-allowed">
                NO
              </span>
            </div>

            <BoardCrest size={40} className="shrink-0" />

            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h1 className="exam-serif-title text-sm sm:text-lg font-bold leading-tight">
                {paper.boardTitle}
              </h1>
              <span className="bg-[#bbf7d0] text-slate-950 font-bold text-[11px] px-2 py-0.5 border border-[#16a34a] shrink-0">
                {paper.title || 'FYJC PRACTICE PAPER'}
              </span>
            </div>
          </div>

          {/* Extreme Top Right Corner: ONLY Time Left */}
          <div className="ml-auto flex items-center shrink-0">
            <div className="bg-[#082c70] border border-blue-300/70 px-3 py-1 flex items-center gap-2">
              <span className="text-white text-base sm:text-lg font-bold">
                Time Left:
              </span>
              <span
                className={`px-2.5 py-0.5 font-mono-code tabular-nums text-xl sm:text-2xl font-extrabold leading-none ${
                  remainingSeconds < 300
                    ? 'bg-red-600 text-white'
                    : 'bg-white text-slate-950'
                }`}
              >
                {formatTimeHMS(remainingSeconds)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Student Info Strip (Auto-filled & Locked) */}
      <div className="bg-[#e8edf5] border-b-2 border-[#94a3b8] px-3 py-1 text-xs font-bold text-slate-900 shrink-0">
        <div className="max-w-[1440px] mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 items-center">
          <div>
            Seat Number : <span className="font-mono-code">{session.seatNo}</span>
          </div>
          <div>
            Index No :{' '}
            <span className="font-mono-code">{paper.collegeIndexNo || '3304004'}</span>
          </div>
          <div>
            Paper ID : <span className="font-mono-code">{paper.paperId}</span>
          </div>
          <div>
            Subject Code :{' '}
            <span className="font-mono-code">{paper.subjectCode || '99'}</span>
          </div>
          <div>
            Batch :{' '}
            <span className="font-mono-code">
              {paper.batchPrefix || 'B1'} ({(studentName || session.studentName || 'Student').trim()})
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row bg-white border-x border-slate-300 overflow-hidden">
        {/* LEFT STATUS MATRIX PANEL */}
        <aside className="w-full lg:w-[270px] shrink-0 bg-[#f4f4f4] border-b lg:border-b-0 lg:border-r-2 border-slate-400 p-2.5 flex flex-col justify-between lg:overflow-y-auto">
          <div>
            <div className="text-sm font-bold text-slate-900 mb-2 border-b border-slate-300 pb-1">
              Status:
            </div>

            <div className="space-y-1.5">
              {paper.sections.map((section) => {
                const isActive = section.id === activeSection.id;
                const isSubmittedSection = submittedSections.includes(section.id);
                const secAns = answers[section.id] || {};

                const subItems =
                  section.type === 'match'
                    ? ['A', 'B', 'C', 'D'].map((k) => {
                        const matchObj =
                          (secAns[section.questions[0].id] as Record<string, string>) || {};
                        const hasVal = Boolean(matchObj[k]?.trim());
                        return {
                          key: k,
                          scrollId: section.questions[0].id,
                          answered: hasVal,
                        };
                      })
                    : section.questions.map((q) => ({
                        key: q.label,
                        scrollId: q.id,
                        answered: isSubQuestionAnswered(section.type, secAns[q.id]),
                      }));

                return (
                  <div
                    key={section.id}
                    className="flex items-start gap-2 bg-white border border-slate-300 p-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => jumpToQuestion(section.id)}
                      className={`w-12 py-2 text-xs font-bold border shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#fcd34d] border-amber-700 text-slate-950'
                          : 'bg-[#e5e7eb] border-slate-400 text-slate-900 hover:bg-slate-200'
                      }`}
                    >
                      {section.shortLabel}
                    </button>

                    <div className="grid grid-cols-5 gap-1 flex-1 pt-0.5">
                      {subItems.map((item) => {
                        const isGreen = isSubmittedSection && item.answered;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => jumpToQuestion(section.id, item.scrollId)}
                            title={`${section.shortLabel} - ${item.key}: ${
                              isGreen
                                ? 'Answer Submitted'
                                : item.answered
                                ? 'Answered (Click Submit below section)'
                                : 'Answer Not Submitted'
                            }`}
                            className={`h-4 w-full text-[10px] font-bold leading-none flex items-center justify-center border cursor-pointer ${
                              isGreen
                                ? 'bg-[#16a34a] border-green-800 text-white'
                                : item.answered
                                ? 'bg-[#f59e0b] border-amber-700 text-white'
                                : 'bg-[#dc2626] border-red-800 text-white'
                            }`}
                          >
                            {isGreen ? '✓' : '*'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 text-[11px] text-slate-700 space-y-1 bg-white border border-slate-300 p-2">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 bg-[#dc2626] inline-block border border-red-800" />
                <span>Not Submitted</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 bg-[#f59e0b] inline-block border border-amber-700" />
                <span>Entered (Click Submit)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 bg-[#16a34a] inline-block border border-green-800" />
                <span>Answer Submitted</span>
              </div>
            </div>
          </div>

          {/* Bottom Progress + Finish Exam Button */}
          <div className="mt-4 pt-3 border-t border-slate-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2" title={`${completionPct}% answered`}>
              <svg width="42" height="42" viewBox="0 0 42 42">
                <circle
                  cx="21"
                  cy="21"
                  r="17"
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="5"
                />
                <circle
                  cx="21"
                  cy="21"
                  r="17"
                  fill="none"
                  stroke="#16a34a"
                  strokeWidth="5"
                  strokeDasharray={`${(completionPct / 100) * 106.8} 106.8`}
                  transform="rotate(-90 21 21)"
                />
                <text
                  x="21"
                  y="24"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="bold"
                  fill="#0f172a"
                >
                  {completionPct}%
                </text>
              </svg>
            </div>

            <EditableButtonControl
              buttonId="exam_interface__finish_exam"
              section="IT Exam"
              defaultLabel="Finish Exam"
              wrapperClassName="flex-1 flex items-center gap-1 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setShowFinishConfirm(true)}
                  className="flex-1 min-w-0 py-2 px-3 bg-[#cfe2f3] hover:bg-[#b6d4f0] border-2 border-[#64748b] text-slate-950 font-bold text-xs cursor-pointer shadow-sm"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </aside>

        {/* RIGHT QUESTION VIEWPORT */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
          {/* Top Q1-Q8 Tabs */}
          <div className="bg-[#f8fafc] border-b border-slate-300 px-3 pt-1.5 flex flex-wrap items-center gap-1 shrink-0">
            {paper.sections.map((sec) => {
              const active = sec.id === activeSection.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpToQuestion(sec.id)}
                  className={`px-4 py-1 text-xs font-bold border-t border-x cursor-pointer ${
                    active
                      ? 'bg-white border-slate-400 text-[#0a368a] -mb-px pb-1.5'
                      : 'bg-[#e2e8f0] border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sec.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Section Title & Marks Bar */}
          <div className="px-5 py-2 border-b border-slate-300 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
            <h2 className="exam-serif-title text-lg sm:text-xl font-bold text-[#1d4ed8] underline underline-offset-4">
              {activeSection.title}
            </h2>
            <div className="text-right">
              <div className="text-sm font-bold text-[#dc2626] tabular-nums">
                {activeSection.marksFormula}
              </div>
            </div>
          </div>

          {selectionWarning && (
            <div className="mx-5 mt-2 px-3 py-2 bg-amber-50 border border-amber-400 text-amber-900 text-xs font-bold flex items-center justify-between shrink-0">
              <span>{selectionWarning}</span>
              <EditableButtonControl
                buttonId="exam_interface__dismiss"
                section="IT Exam"
                defaultLabel="Dismiss"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setSelectionWarning('')}
                    className="underline ml-2 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          {/* Scrollable Questions Area */}
          <div
            ref={questionContainerRef}
            className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4"
          >
            {/* Q1: FILL IN THE BLANKS */}
            {activeSection.type === 'fill-blank' && (
              <div className="border border-slate-400 divide-y divide-slate-300">
                {activeSection.questions.map((q) => {
                  const val = (answers[activeSection.id]?.[q.id] as string) || '';
                  return (
                    <div
                      key={q.id}
                      id={`row-${q.id}`}
                      className="grid grid-cols-1 md:grid-cols-[54px_1fr_260px] items-stretch"
                    >
                      <div className="bg-[#f8fafc] md:border-r border-slate-300 px-3 py-3 font-bold text-sm flex items-center justify-center">
                        {q.label}
                      </div>
                      <div className="px-4 py-3 text-sm font-semibold text-slate-900 flex items-center md:border-r border-slate-300">
                        {q.prompt}
                      </div>
                      <div className="p-2.5 flex items-center bg-white">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            updateAnswer(activeSection.id, q.id, e.target.value)
                          }
                          placeholder="Type answer..."
                          className="w-full h-10 px-3 border border-slate-400 bg-white text-sm font-mono-code focus:outline-none focus:border-[#0a368a]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Q2: TRUE / FALSE */}
            {activeSection.type === 'true-false' && (
              <div className="border border-slate-400 divide-y divide-slate-300">
                {activeSection.questions.map((q) => {
                  const val = (answers[activeSection.id]?.[q.id] as string) || '';
                  return (
                    <div
                      key={q.id}
                      id={`row-${q.id}`}
                      className="grid grid-cols-1 md:grid-cols-[54px_1fr_180px] items-stretch"
                    >
                      <div className="bg-[#f8fafc] md:border-r border-slate-300 px-3 py-3 font-bold text-sm flex items-center justify-center">
                        {q.label}
                      </div>
                      <div className="px-4 py-3 text-sm font-semibold text-slate-900 flex items-center md:border-r border-slate-300">
                        {q.prompt}
                      </div>
                      <div className="px-4 py-2.5 flex flex-col justify-center gap-1.5 bg-white text-sm font-bold">
                        {(['True', 'False'] as const).map((opt) => (
                          <label
                            key={opt}
                            className="inline-flex items-center gap-2 cursor-pointer"
                          >
                            <input
                              type="radio"
                              name={q.id}
                              value={opt}
                              checked={val === opt}
                              onChange={() =>
                                updateAnswer(activeSection.id, q.id, opt)
                              }
                              className="accent-[#0a368a] w-4 h-4"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Q3: MCQ SINGLE CORRECT */}
            {activeSection.type === 'mcq-single' && (
              <div className="border border-slate-400 divide-y divide-slate-400">
                {activeSection.questions.map((q) => {
                  const val = (answers[activeSection.id]?.[q.id] as string) ?? '';
                  return (
                    <div
                      key={q.id}
                      id={`row-${q.id}`}
                      className="grid grid-cols-1 md:grid-cols-[54px_1fr]"
                    >
                      <div className="bg-[#f8fafc] md:border-r border-slate-300 px-3 py-3 font-bold text-sm flex items-start justify-center">
                        {q.label}
                      </div>
                      <div>
                        <div className="bg-[#e5e7eb] px-4 py-2.5 text-sm font-bold text-slate-900 border-b border-slate-300">
                          {q.prompt}
                        </div>
                        <div className="p-3.5 space-y-2 bg-white">
                          {q.options?.map((opt, idx) => (
                            <label
                              key={idx}
                              className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer hover:bg-slate-50 px-1 py-0.5"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                checked={val === String(idx)}
                                onChange={() =>
                                  updateAnswer(activeSection.id, q.id, String(idx))
                                }
                                className="accent-[#0a368a] w-4 h-4"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Q4 & Q5: MCQ TWO / THREE CORRECT */}
            {(activeSection.type === 'mcq-two' ||
              activeSection.type === 'mcq-three') && (
              <div className="border border-slate-400 divide-y divide-slate-400">
                {activeSection.questions.map((q) => {
                  const maxAllowed = activeSection.type === 'mcq-two' ? 2 : 3;
                  const selectedArr = Array.isArray(answers[activeSection.id]?.[q.id])
                    ? (answers[activeSection.id][q.id] as string[])
                    : [];
                  return (
                    <div
                      key={q.id}
                      id={`row-${q.id}`}
                      className="grid grid-cols-1 md:grid-cols-[54px_1fr]"
                    >
                      <div className="bg-[#f8fafc] md:border-r border-slate-300 px-3 py-3 font-bold text-sm flex items-start justify-center">
                        {q.label}
                      </div>
                      <div>
                        <div className="bg-[#e5e7eb] px-4 py-2.5 text-sm font-bold text-slate-900 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                          <span>{q.prompt}</span>
                          <span className="text-xs text-[#0a368a] font-mono-code">
                            Selected: {selectedArr.length}/{maxAllowed}
                          </span>
                        </div>
                        <div className="p-3.5 space-y-2 bg-white">
                          {q.options?.map((opt, idx) => {
                            const checked = selectedArr.includes(String(idx));
                            return (
                              <label
                                key={idx}
                                className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer hover:bg-slate-50 px-1 py-0.5"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    handleMultiCheck(
                                      activeSection.id,
                                      q.id,
                                      idx,
                                      maxAllowed
                                    )
                                  }
                                  className="accent-[#0a368a] w-4 h-4"
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Q6: REARRANGE / MATCH THE FOLLOWING */}
            {activeSection.type === 'match' && (
              <div className="border border-slate-400 p-5 bg-white space-y-5">
                {activeSection.questions.map((q) => {
                  const matchVal =
                    (answers[activeSection.id]?.[q.id] as Record<string, string>) || {};
                  return (
                    <div key={q.id} id={`row-${q.id}`} className="space-y-5">
                      <h3 className="text-sm font-bold underline underline-offset-4 text-slate-900">
                        {q.prompt}
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#f8fafc] p-4 border border-slate-300">
                        <div className="space-y-3 text-sm font-semibold">
                          <div className="font-bold text-[#0a368a]">Column A</div>
                          {q.matchLeft?.map((item) => (
                            <div key={item.key}>
                              <span className="font-bold">{item.key})</span> {item.text}
                            </div>
                          ))}
                        </div>
                        <div className="space-y-3 text-sm font-semibold">
                          <div className="font-bold text-[#0a368a]">Column B</div>
                          {q.matchRight?.map((item) => (
                            <div key={item.num}>
                              <span className="font-bold">{item.num})</span> {item.text}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2.5 max-w-xs">
                        <div className="text-sm font-bold underline underline-offset-4">
                          Answer:-
                        </div>
                        {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                          <div key={letter} className="flex items-center gap-3">
                            <label
                              htmlFor={`match-${letter}`}
                              className="w-8 font-bold text-sm"
                            >
                              {letter}:-
                            </label>
                            <input
                              id={`match-${letter}`}
                              type="text"
                              maxLength={1}
                              value={matchVal[letter] || ''}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^1-4]/g, '');
                                updateAnswer(activeSection.id, q.id, {
                                  ...matchVal,
                                  [letter]: cleaned,
                                });
                              }}
                              placeholder="1-4"
                              className="w-24 px-2.5 py-1 border border-slate-400 bg-white text-sm font-mono-code focus:outline-none focus:border-[#0a368a]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Q7: SHORT ANSWER, LONG ANSWER & Q8: WRITE A PROGRAM */}
            {(activeSection.type === 'short-answer' ||
              activeSection.type === 'long-answer' ||
              activeSection.type === 'program') && (
              <div className="border border-slate-400 divide-y divide-slate-400">
                {activeSection.questions.map((q) => {
                  const val = (answers[activeSection.id]?.[q.id] as string) || '';
                  const isProgram = activeSection.type === 'program';
                  const isLong = activeSection.type === 'long-answer';
                  return (
                    <div
                      key={q.id}
                      id={`row-${q.id}`}
                      className="grid grid-cols-1 md:grid-cols-[54px_1fr]"
                    >
                      <div className="bg-[#f8fafc] md:border-r border-slate-300 px-3 py-3 font-bold text-sm flex items-start justify-center">
                        {q.label}
                      </div>
                      <div className="divide-y divide-slate-300">
                        <div className="bg-[#f1f5f9] px-4 py-3 text-sm font-bold text-slate-900">
                          {q.prompt}
                        </div>
                        <div className="p-3 bg-white flex flex-col sm:flex-row gap-3 items-start">
                          <span className="font-bold text-sm pt-1 w-12 shrink-0">
                            ANS:
                          </span>
                          <textarea
                            rows={isProgram ? 10 : isLong ? 7 : 4}
                            value={val}
                            onChange={(e) =>
                              updateAnswer(activeSection.id, q.id, e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (isProgram && e.key === 'Tab') {
                                e.preventDefault();
                                const target = e.currentTarget;
                                const start = target.selectionStart;
                                const end = target.selectionEnd;
                                const updated =
                                  val.substring(0, start) + '  ' + val.substring(end);
                                updateAnswer(activeSection.id, q.id, updated);
                                setTimeout(() => {
                                  target.selectionStart = target.selectionEnd = start + 2;
                                }, 0);
                              }
                            }}
                            placeholder={
                              isProgram
                                ? '<!DOCTYPE html>\n<html>\n  <body>\n    ...\n  </body>\n</html>'
                                : 'Type your short answer here...'
                            }
                            className={`w-full p-2.5 border border-slate-400 bg-white text-sm focus:outline-none focus:border-[#0a368a] ${
                              isProgram ? 'font-mono-code text-xs leading-relaxed' : ''
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Action Controls: Previous / Submit / Next */}
            <div className="pt-2 pb-4 flex flex-wrap items-center justify-center gap-3">
              <EditableButtonControl
                buttonId="exam_interface__previous"
                section="IT Exam"
                defaultLabel="Previous"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={activeSectionIndex === 0}
                    onClick={() =>
                      jumpToQuestion(paper.sections[activeSectionIndex - 1].id)
                    }
                    className="px-5 py-2 bg-[#e5e7eb] hover:bg-slate-300 disabled:opacity-50 text-slate-950 font-bold text-xs border-2 border-[#94a3b8] cursor-pointer disabled:cursor-not-allowed"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>

              <EditableButtonControl
                buttonId="exam_interface__submit"
                section="IT Exam"
                defaultLabel="Submit"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={handleSectionSubmit}
                    className="px-10 py-2 bg-[#7ba7d7] hover:bg-[#5c92cc] text-slate-950 font-bold text-sm border-2 border-[#3b5998] shadow-sm cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>

              <EditableButtonControl
                buttonId="exam_interface__next"
                section="IT Exam"
                defaultLabel="Next"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={activeSectionIndex >= paper.sections.length - 1}
                    onClick={() =>
                      jumpToQuestion(paper.sections[activeSectionIndex + 1].id)
                    }
                    className="px-5 py-2 bg-[#e5e7eb] hover:bg-slate-300 disabled:opacity-50 text-slate-950 font-bold text-xs border-2 border-[#94a3b8] cursor-pointer disabled:cursor-not-allowed"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </main>
      </div>

      {/* Modal 1: Answer Submitted Confirmation */}
      {showSubmitModal && (
        <div className="fixed inset-0 bg-black/35 flex items-center justify-center p-4 z-50">
          <div className="w-72 bg-[#f0f0f0] border-2 border-[#0a368a] shadow-2xl">
            <div className="bg-white border-b border-slate-300 px-3 py-1 flex items-center justify-between text-xs text-slate-700">
              <span>Status</span>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 text-center space-y-4">
              <p className="text-sm font-semibold text-slate-900">
                Answer Submitted
              </p>
              <EditableButtonControl
                buttonId="exam_interface__modal_ok"
                section="IT Exam"
                defaultLabel="OK"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setShowSubmitModal(false)}
                    className="px-7 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-[#d5e3f7] cursor-pointer"
                    autoFocus
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Finish Exam Confirmation */}
      {showFinishConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="w-80 bg-[#f0f0f0] border-2 border-[#0a368a] shadow-2xl">
            <div className="bg-white border-b border-slate-300 px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>Finish Exam Confirmation</span>
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 text-center space-y-5">
              <p className="text-sm font-semibold text-slate-900">
                Are you Sure Want to Finish Exam
              </p>
              <div className="flex items-center justify-center gap-4">
                <EditableButtonControl
                  buttonId="exam_interface__confirm_yes"
                  section="IT Exam"
                  defaultLabel="Yes"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => {
                        setShowFinishConfirm(false);
                        setInvigilatorPwd('');
                        setPwdError('');
                        setShowPasswordPrompt(true);
                      }}
                      className="px-7 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-[#d5e3f7] cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="exam_interface__confirm_no"
                  section="IT Exam"
                  defaultLabel="No"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => setShowFinishConfirm(false)}
                      className="px-7 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-slate-200 cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Enter Invigilator Password */}
      {showPasswordPrompt && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handlePasswordConfirm}
            className="w-80 bg-[#f0f0f0] border-2 border-[#0a368a] shadow-2xl"
          >
            <div className="bg-white border-b border-slate-300 px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>Invigilator Verification</span>
              <button
                type="button"
                onClick={() => setShowPasswordPrompt(false)}
                className="cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="bg-[#0a246a] text-white text-center py-2 text-sm font-bold">
              Enter Invigilator Password
            </div>
            <div className="p-4 space-y-3 text-center">
              <input
                type="password"
                value={invigilatorPwd}
                onChange={(e) => setInvigilatorPwd(e.target.value)}
                placeholder="Enter Invigilator Password"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-400 text-sm text-center focus:outline-none focus:border-[#0a368a]"
                autoFocus
              />
              {pwdError && (
                <p className="text-xs text-red-700 font-semibold">{pwdError}</p>
              )}
              <div className="flex items-center justify-center gap-3 pt-1">
                <EditableButtonControl
                  buttonId="exam_interface__pwd_ok"
                  section="IT Exam"
                  defaultLabel="OK"
                >
                  {(label) => (
                    <button
                      type="submit"
                      disabled={submittingExam}
                      className="px-6 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-[#d5e3f7] cursor-pointer disabled:opacity-60"
                    >
                      {submittingExam ? 'Saving...' : label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="exam_interface__pwd_cancel"
                  section="IT Exam"
                  defaultLabel="Cancel"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => setShowPasswordPrompt(false)}
                      className="px-6 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-slate-200 cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
