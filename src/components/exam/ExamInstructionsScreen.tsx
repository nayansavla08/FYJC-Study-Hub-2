import React, { useEffect, useState } from 'react';
import { ExamPaper, SavedExamProgress, StudentSession } from '../../types/exam';
import { BoardCrest } from '../BoardCrest';
import { EditableButtonControl } from '../EditableButtonLabel';

interface ExamInstructionsScreenProps {
  paper: ExamPaper;
  session: StudentSession;
  savedProgress: SavedExamProgress | null;
  onStartExam: () => void;
  onBackToLogin: () => void;
}

export const ExamInstructionsScreen: React.FC<ExamInstructionsScreenProps> = ({
  paper,
  session,
  savedProgress,
  onStartExam,
  onBackToLogin,
}) => {
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen bg-[#dce4f0] flex flex-col items-center justify-center p-4 exam-classic-font">
      <div className="w-full max-w-4xl bg-white border-2 border-[#7f9db9] shadow-2xl">
        {/* Window Title Bar */}
        <div className="bg-[#f0f0f0] border-b border-slate-300 px-3 py-1.5 flex items-center justify-between text-xs text-slate-700">
          <span className="font-semibold">Instructions</span>
          <EditableButtonControl
            buttonId="exam_instructions__back_to_login"
            section="IT Exam"
            defaultLabel="Back to Login"
          >
            {(label) => (
              <button
                type="button"
                onClick={onBackToLogin}
                className="px-2 py-0.5 border border-slate-400 bg-white hover:bg-slate-100 cursor-pointer"
              >
                {label}
              </button>
            )}
          </EditableButtonControl>
        </div>

        {/* Board Header */}
        <div className="bg-[#0a368a] text-white px-6 py-4 flex items-center gap-5">
          <BoardCrest size={68} className="shrink-0" />
          <div className="flex-1 text-center">
            <h1 className="exam-serif-title text-2xl sm:text-3xl font-bold leading-tight">
              {paper.boardTitle}
            </h1>
            <div className="mt-1.5">
              <span className="inline-block bg-[#bbf7d0] text-slate-950 font-bold text-xs px-2.5 py-0.5 border border-[#16a34a]">
                {paper.title || 'FYJC PRACTICE PAPER'}
              </span>
            </div>
          </div>
        </div>

        {/* Student Info Strip */}
        <div className="px-6 py-3 border-b border-slate-300 bg-[#f8fafc] flex flex-wrap items-center justify-between gap-3">
          <div className="text-lg font-bold text-slate-900 font-mono-code">
            {session.seatNo} &nbsp; {session.stream} &nbsp; ({paper.paperId})
          </div>
          <div className="text-base font-bold text-slate-800 font-mono-code tabular-nums">
            {clock.toLocaleDateString('en-GB')}
          </div>
        </div>

        {/* Restored Answers Banner if detected */}
        {savedProgress && savedProgress.submittedSections.length > 0 && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-400 text-emerald-900 text-sm font-semibold">
            Auto-Restore Detected: Previous saved session for Seat No{' '}
            <span className="font-mono-code font-bold">{session.seatNo}</span> found (
            {savedProgress.submittedSections.length} section(s) submitted). Your saved answers will be restored automatically when you click START EXAM.
          </div>
        )}

        {/* Instructions Content */}
        <div className="p-6 space-y-4">
          <div className="border border-slate-300 bg-white">
            <div className="px-4 py-2 border-b border-slate-300 font-bold text-sm text-slate-900">
              Colours And Their Meaning
            </div>
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center gap-3 text-sm font-bold text-slate-900">
              <span className="inline-block w-7 h-5 bg-[#dc2626] border border-red-800 shrink-0" aria-hidden="true" />
              <span>Answer not submitted.</span>
            </div>
            <div className="px-4 py-2.5 flex items-center gap-3 text-sm font-bold text-slate-900">
              <span className="inline-block w-7 h-5 bg-[#16a34a] border border-green-800 shrink-0" aria-hidden="true" />
              <span>Answer Submitted.</span>
            </div>
          </div>

          <div className="border border-slate-300 divide-y divide-slate-200 text-sm font-semibold">
            <div className="px-4 py-3 text-[#dc2626]">
              Paper will display 10 mins before the exam in lab mode, and all questions can be viewed by clicking on top or left panel buttons.
            </div>
            <div className="px-4 py-3 text-[#15803d]">
              If you Submit your answers and Relogin, the System automatically detects and restores your saved answers automatically.
            </div>
            <div className="px-4 py-3 text-[#1d4ed8] space-y-1">
              <p className="font-bold">Handicapp Category Shown On The Top Right.</p>
              <p>HC 0 : No extra time.</p>
              <p>HC 1,4 : 50 minutes extra time.</p>
              <p>HC 2,3,8,9 : 30 minutes extra time.</p>
              <p>HC 5 : 2 hours extra time.</p>
              <p>HC 6,7 : 1 hour extra time.</p>
            </div>
            <div className="px-4 py-3 text-slate-900 space-y-1">
              <p>Submit Each and Every Question Section as you Solve it.</p>
              <p>Do Not Wait to Submit till Last minute. Total Paper Marks: {paper.totalMarks} Marks | Duration: {paper.durationMinutes} Minutes.</p>
            </div>
          </div>

          <div className="text-center pt-2 space-y-4">
            <p className="text-xl font-bold text-slate-900">
              All The Best For Exam !!!!
            </p>
            <EditableButtonControl
              buttonId="exam_instructions__start_exam"
              section="IT Exam"
              defaultLabel="START EXAM"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onStartExam}
                  className="px-8 py-2.5 bg-[#4ade80] hover:bg-[#22c55e] text-slate-950 font-bold text-base border-2 border-[#166534] shadow-sm cursor-pointer transition-colors"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      </div>
    </div>
  );
};
