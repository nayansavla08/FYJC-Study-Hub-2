import React, { useEffect, useState } from 'react';
import { ExamPaper, StreamOption, StudentSession } from '../../types/exam';
import { BoardCrest } from '../BoardCrest';
import { EditableButtonControl } from '../EditableButtonLabel';

interface ExamLoginScreenProps {
  paper: ExamPaper;
  autoSeatNo: string;
  studentName: string;
  expectedInvigilatorCode?: string;
  onVerifyInvigilatorCode?: (code: string) => Promise<boolean>;
  onLoginSuccess: (session: StudentSession) => void;
  onExit: () => void;
}

export const ExamLoginScreen: React.FC<ExamLoginScreenProps> = ({
  paper,
  autoSeatNo,
  studentName,
  expectedInvigilatorCode = '',
  onVerifyInvigilatorCode,
  onLoginSuccess,
  onExit,
}) => {
  const [booting, setBooting] = useState(true);
  const [bootProgress, setBootProgress] = useState(20);
  const [invigilatorCodeInput, setInvigilatorCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  const todayFormatted = new Date().toLocaleDateString('en-GB');
  const lockedStream: StreamOption = 'Commerce';
  const lockedIndexNo = paper.collegeIndexNo || '3304004';
  const lockedSeatNo = autoSeatNo.toUpperCase();

  useEffect(() => {
    if (!booting) return;
    setBootProgress(20);
    const t1 = setTimeout(() => setBootProgress(68), 160);
    const t2 = setTimeout(() => setBootProgress(100), 380);
    const t3 = setTimeout(() => setBooting(false), 600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [booting]);

  const handleLoginClick = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = invigilatorCodeInput.trim();
    if (!trimmed) {
      setErrorMsg('Invalid Invigilator Code. Contact Admin.');
      return;
    }

    if (onVerifyInvigilatorCode) {
      setVerifying(true);
      const ok = await onVerifyInvigilatorCode(trimmed);
      setVerifying(false);
      if (!ok) {
        setErrorMsg('Invalid Invigilator Code. Contact Admin.');
        return;
      }
    } else if (trimmed !== expectedInvigilatorCode.trim()) {
      setErrorMsg('Invalid Invigilator Code. Contact Admin.');
      return;
    }

    setErrorMsg('');
    setShowSuccessDialog(true);
  };

  const handleConfirmSuccess = () => {
    setShowSuccessDialog(false);
    onLoginSuccess({
      seatNo: lockedSeatNo,
      studentName: studentName.trim(),
      stream: lockedStream,
      invigilatorSignature: invigilatorCodeInput.trim(),
      collegeIndexNo: lockedIndexNo,
      hcCode: 'NO',
      loginTimestamp: new Date().toISOString(),
    });
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#0078d7] flex items-center justify-center p-4 exam-classic-font">
        <div className="w-full max-w-[440px] bg-[#0a3d8f] border-2 border-white shadow-2xl p-6 text-center text-white">
          <div className="flex justify-center mb-3">
            <BoardCrest size={78} />
          </div>
          <h1 className="exam-serif-title text-xl font-bold leading-snug">
            {paper.boardTitle}, Pune
          </h1>
          <p className="mt-2 text-base font-bold text-[#fde047]">
            {paper.examHeading}
          </p>
          <p className="mt-3 text-sm italic text-blue-100">Please wait ...</p>
          <div className="mt-2 w-full bg-white h-5 border border-slate-400 p-0.5">
            <div
              className="h-full bg-[#16a34a] transition-all duration-200"
              style={{ width: `${bootProgress}%` }}
            />
          </div>
          <div className="mt-3 inline-block bg-white text-slate-900 font-bold text-xs px-3 py-1 border border-slate-500">
            Version 23.1
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0078d7] via-[#005a9e] to-[#003a70] flex flex-col items-center justify-center p-4 exam-classic-font">
      <div className="w-full max-w-[540px] bg-[#f0f0f0] border-2 border-[#7f9db9] shadow-2xl relative">
        {/* Classic Window Title Bar */}
        <div className="bg-white border-b border-slate-300 px-3 py-1 flex items-center justify-between">
          <span className="text-xs text-slate-700 font-medium">
            {paper.examHeading}
          </span>
          <button
            type="button"
            onClick={onExit}
            className="text-xs px-2 py-0.5 bg-[#e5e5e5] border border-slate-400 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            aria-label="Exit to Dashboard"
          >
            ✕
          </button>
        </div>

        {/* Blue Header Banner with Official Logo Centered at Top */}
        <div className="bg-[#0a368a] text-white px-5 py-4 flex flex-col items-center text-center gap-2.5 border-b-2 border-[#06225a]">
          <BoardCrest size={68} />
          <h1 className="exam-serif-title text-lg sm:text-xl font-bold leading-tight">
            {paper.boardTitle}, Pune
          </h1>
        </div>

        {/* Login Form Body */}
        <form onSubmit={handleLoginClick} className="p-6 text-slate-900 text-sm">
          <div className="text-center mb-5">
            <h2 className="exam-serif-title text-lg font-bold underline underline-offset-4">
              Login Screen
            </h2>
          </div>

          <div className="space-y-3.5 max-w-[430px] mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
              <div className="flex items-center gap-1.5">
                <span>College Index No -</span>
                <input
                  type="text"
                  value={lockedIndexNo}
                  readOnly
                  disabled
                  aria-label="College Index No"
                  className="w-24 bg-[#e5e7eb] border border-[#94a3b8] px-2 py-0.5 text-sm font-mono-code tabular-nums text-slate-900 cursor-not-allowed"
                />
              </div>
              <div>
                <span>Date - </span>
                <span className="font-mono-code tabular-nums">
                  {todayFormatted}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-[155px_1fr] items-center gap-3">
              <label htmlFor="seatNoInput" className="font-bold text-right">
                Enter Seat No -
              </label>
              <input
                id="seatNoInput"
                type="text"
                value={lockedSeatNo}
                readOnly
                disabled
                className="bg-[#e5e7eb] border border-[#94a3b8] px-2.5 py-1 text-sm font-mono-code uppercase font-bold text-slate-900 cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-[155px_1fr] items-center gap-3">
              <span className="font-bold text-right">Stream -</span>
              <div className="flex items-center gap-4">
                {(['Science', 'Arts', 'Commerce'] as StreamOption[]).map((opt) => (
                  <label
                    key={opt}
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      opt === lockedStream
                        ? 'text-slate-900 cursor-not-allowed'
                        : 'text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="radio"
                      name="stream"
                      value={opt}
                      checked={opt === lockedStream}
                      disabled
                      readOnly
                      className="accent-[#0a368a] cursor-not-allowed"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[155px_1fr] items-center gap-3">
              <label htmlFor="invigInput" className="font-bold text-right">
                Invigilator Code -
              </label>
              <input
                id="invigInput"
                type="password"
                value={invigilatorCodeInput}
                onChange={(e) => {
                  setInvigilatorCodeInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter Invigilator Code"
                className="bg-white border border-[#7f9db9] px-2.5 py-1 text-sm focus:outline-none focus:border-[#0a368a]"
                autoFocus
              />
            </div>

            <p className="text-center text-xs font-bold text-[#dc2626] pt-1">
              (Invigilator Should check all the data filled by student)
            </p>

            {errorMsg && (
              <p className="text-center text-xs font-bold text-red-700 bg-red-50 border border-red-300 py-1.5 px-2">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-center gap-4 pt-3">
              <EditableButtonControl
                buttonId="exam_login__login"
                section="IT Exam"
                defaultLabel="LOGIN"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={verifying}
                    className="px-8 py-1.5 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] active:border-t-[#707070] active:border-l-[#707070] font-bold text-sm hover:bg-[#d5e3f7] cursor-pointer disabled:opacity-60"
                  >
                    {verifying ? 'Checking...' : label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="exam_login__exit"
                section="IT Exam"
                defaultLabel="Exit"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-8 py-1.5 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] font-bold text-sm hover:bg-slate-200 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </form>

        {/* Windows-style Login Successful Modal */}
        {showSuccessDialog && (
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center p-4 z-20">
            <div className="w-72 bg-[#f0f0f0] border-2 border-[#0a368a] shadow-xl">
              <div className="bg-[#0a368a] text-white px-2.5 py-1 text-xs font-bold flex items-center justify-between">
                <span>Exam System</span>
                <button
                  type="button"
                  onClick={handleConfirmSuccess}
                  className="text-white hover:text-amber-200"
                >
                  ✕
                </button>
              </div>
              <div className="p-5 text-center space-y-2">
                <p className="font-mono-code font-bold text-sm text-slate-900">
                  {lockedSeatNo}
                </p>
                <p className="text-xs font-semibold text-slate-800">
                  LOGIN SUCCESSFUL
                </p>
                <div className="pt-2">
                  <EditableButtonControl
                    buttonId="exam_login__ok"
                    section="IT Exam"
                    defaultLabel="OK"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={handleConfirmSuccess}
                        className="px-6 py-1 bg-[#e1e1e1] border-2 border-t-white border-l-white border-r-[#707070] border-b-[#707070] text-xs font-bold hover:bg-[#d5e3f7] cursor-pointer"
                        autoFocus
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
      </div>
    </div>
  );
};
