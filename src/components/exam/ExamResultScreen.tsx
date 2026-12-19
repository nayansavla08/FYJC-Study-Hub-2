import React, { useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  Printer,
  ArrowLeft,
  Download,
  Award,
  ShieldCheck,
} from 'lucide-react';
import type { ExamAttemptResult, ExamPaper } from '../../types/exam';
import { formatTimeHMS } from '../../utils/examStorage';
import { downloadDetailedResultPdf } from '../../utils/pdfExport';
import { BoardCrest } from '../BoardCrest';
import { EditableButtonControl } from '../EditableButtonLabel';

interface ExamResultScreenProps {
  paper: ExamPaper;
  result: ExamAttemptResult;
  onBackToDashboard: () => void;
  protectedView?: boolean;
  noticeMessage?: string | null;
}

export const ExamResultScreen: React.FC<ExamResultScreenProps> = ({
  paper,
  result,
  onBackToDashboard,
  protectedView = false,
  noticeMessage = null,
}) => {
  const maxEvaluated =
    result.autoGradedMax > 0 ? result.autoGradedMax : result.totalPaperMarks;

  // Protected Result View: block Right Click, Copy, Select, Drag, Print (Ctrl/Cmd + P), Save (Ctrl/Cmd + S)
  useEffect(() => {
    if (!protectedView) return;
    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const blockKey = (e: KeyboardEvent) => {
      const k = (e.key || '').toLowerCase();
      if (
        (e.ctrlKey || e.metaKey) &&
        (k === 'p' || k === 's' || k === 'c' || k === 'x' || k === 'a' || k === 'u')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('contextmenu', blockEvent, true);
    document.addEventListener('copy', blockEvent, true);
    document.addEventListener('cut', blockEvent, true);
    document.addEventListener('selectstart', blockEvent, true);
    document.addEventListener('dragstart', blockEvent, true);
    window.addEventListener('keydown', blockKey, true);
    window.addEventListener('beforeprint', blockEvent, true);
    return () => {
      document.removeEventListener('contextmenu', blockEvent, true);
      document.removeEventListener('copy', blockEvent, true);
      document.removeEventListener('cut', blockEvent, true);
      document.removeEventListener('selectstart', blockEvent, true);
      document.removeEventListener('dragstart', blockEvent, true);
      window.removeEventListener('keydown', blockKey, true);
      window.removeEventListener('beforeprint', blockEvent, true);
    };
  }, [protectedView]);

  return (
    <div
      className={`min-h-screen bg-[#f8fafc] text-slate-900 ${
        protectedView ? 'select-none' : ''
      }`}
    >
      <header className="bg-white border-b border-slate-200 px-6 py-4 no-print">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <EditableButtonControl
            buttonId="exam_result__back_to_dashboard"
            section="IT Exam Result"
            defaultLabel="Back to Student Dashboard"
          >
            {(label) => (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-[#0a368a] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          {protectedView ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700">
              <ShieldCheck className="w-4 h-4 text-[#0a368a]" />
              <span>Protected View Only (Download &amp; Print Disabled)</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <EditableButtonControl
                buttonId="exam_result__download_pdf"
                section="IT Exam Result"
                defaultLabel="Download Detailed Result PDF"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => downloadDetailedResultPdf(result)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#16a34a] text-white hover:bg-[#15803d] rounded-md cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="exam_result__print"
                section="IT Exam Result"
                defaultLabel="Print"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0a368a] text-white hover:bg-[#082c70] rounded-md cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        {noticeMessage && (
          <div className="rounded-md bg-amber-50 border border-amber-300 px-4 py-3 text-sm font-semibold text-amber-900">
            {noticeMessage}
          </div>
        )}

        {/* Immediate Result Summary Card */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="flex items-start gap-4">
              <BoardCrest size={54} className="shrink-0" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-[#bbf7d0] text-slate-950 font-bold text-[11px] px-2.5 py-0.5 border border-[#16a34a]">
                    {result.paperTitle || paper.title || 'FYJC PRACTICE PAPER'}
                  </span>
                  <span className="text-xs font-mono-code font-semibold text-slate-500">
                    {result.paperId}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-slate-900 mt-1.5">
                  {result.paperTitle || paper.title}
                </h1>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-600">
                  <div>
                    Student Name:{' '}
                    <strong className="text-slate-900">
                      {result.studentName || 'Student'}
                    </strong>
                  </div>
                  <div>
                    Roll / Seat No:{' '}
                    <strong className="font-mono-code text-slate-900">
                      {result.seatNo}
                    </strong>
                  </div>
                  <div>
                    Batch:{' '}
                    <strong className="font-mono-code text-slate-900">
                      {result.batch || `B1 (${result.studentName || 'Student'})`}
                    </strong>
                  </div>
                  <div>
                    Time Taken:{' '}
                    <strong className="font-mono-code tabular-nums text-slate-900">
                      {formatTimeHMS(result.timeTakenSeconds)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#f8fafc] border border-slate-200 rounded-md px-6 py-4 text-right shrink-0 space-y-1">
              <div className="text-xs font-semibold text-slate-500">
                Total Marks Obtained
              </div>
              <div className="text-3xl font-bold text-[#0a368a] font-mono-code tabular-nums">
                {result.autoGradedScore} / {maxEvaluated}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <span className="text-sm font-bold text-slate-900 font-mono-code">
                  {result.percentage}%
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded border ${
                    result.passed
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-red-50 text-red-700 border-red-300'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{result.passed ? 'PASS' : 'FAIL'}</span>
                </span>
              </div>
              {result.subjectiveMax > 0 && (
                <div className="text-[11px] text-slate-500">
                  +{result.subjectiveMax} Marks Teacher-Graded (Total Paper:{' '}
                  {result.totalPaperMarks}M)
                </div>
              )}
            </div>
          </div>

          {/* Primary Download Detailed Result PDF Call-to-Action (hidden in Protected View-Only mode) */}
          {!protectedView && (
            <div className="flex flex-wrap items-center justify-between gap-4 bg-blue-50/70 border border-blue-200 rounded-md p-4 no-print">
              <div className="text-xs text-slate-700">
                <strong className="text-[#0a368a]">
                  Official Result Statement Ready:
                </strong>{' '}
                Download your structured PDF containing Maharashtra State Board header, every question response, correct answer key, and awarded marks.
              </div>
              <EditableButtonControl
                buttonId="exam_result__download_pdf"
                section="IT Exam Result"
                defaultLabel="Download Detailed Result PDF"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => downloadDetailedResultPdf(result)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0a368a] hover:bg-[#082c70] text-white text-xs font-bold rounded-md cursor-pointer shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          {/* Section-wise Breakdown Table */}
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-3">
              Section-wise Performance Breakdown
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-4">Attempted</th>
                    <th className="py-2.5 px-4 text-right">Marks Obtained</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.sectionBreakdown.map((row) => (
                    <tr key={row.sectionId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {row.title}
                      </td>
                      <td className="py-2.5 px-4 font-mono-code tabular-nums text-slate-600">
                        {row.answeredCount} / {row.totalCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-code tabular-nums font-semibold">
                        {row.earned === null ? (
                          <span className="text-slate-500">
                            Model Key Review ({row.max} Marks)
                          </span>
                        ) : (
                          <span className="text-slate-900">
                            {row.earned} / {row.max}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Detailed Question-by-Question Evaluation Table */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Question-by-Question Detailed Evaluation
            </h2>
            <span className="text-xs text-slate-500">
              Fill in the Blanks checked case-insensitively (TRIM + UPPERCASE)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Question No</th>
                  <th className="py-2.5 px-4">Question</th>
                  <th className="py-2.5 px-4">Student Response</th>
                  <th className="py-2.5 px-4">Correct Answer</th>
                  <th className="py-2.5 px-4">Result</th>
                  <th className="py-2.5 px-4 text-right">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(result.questionEvaluations || []).map((row, idx) => (
                  <tr key={`${row.questionNumber}_${idx}`} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono-code font-bold text-[#0a368a] whitespace-nowrap align-top">
                      {row.questionNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-900 align-top max-w-xs">
                      {row.questionText}
                    </td>
                    <td className="py-3 px-4 font-mono-code font-semibold text-slate-800 align-top">
                      {row.studentResponse}
                    </td>
                    <td className="py-3 px-4 font-mono-code font-semibold text-emerald-700 align-top">
                      {row.correctAnswer}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      {row.resultStatus === 'Correct' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Correct
                        </span>
                      ) : row.resultStatus === 'Wrong' ? (
                        <span className="inline-flex items-center gap-1 text-red-600 font-bold">
                          <XCircle className="w-3.5 h-3.5" />
                          Wrong
                        </span>
                      ) : (
                        <span className="text-slate-500 font-semibold">
                          {row.resultStatus}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-code font-bold align-top whitespace-nowrap">
                      {row.resultStatus === 'Pending Review'
                        ? 'Review'
                        : `${row.marksAwarded} / ${row.maxMarks}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
