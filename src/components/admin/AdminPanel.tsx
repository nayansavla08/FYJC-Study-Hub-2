import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Plus,
  Edit3,
  Eye,
  Trash2,
  Send,
  FileSpreadsheet,
  FileText,
  LogOut,
  ArrowLeft,
  CheckCheck,
  RefreshCw,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import type {
  AdminNotification,
  ExamAttemptResult,
  ExamPaper,
  StudentSession,
} from '../../types/exam';
import {
  downloadAllResultsExcel,
  downloadAllResultsPdf,
  downloadDetailedResultPdf,
} from '../../utils/pdfExport';
import { BoardCrest } from '../BoardCrest';
import { ExamInterface } from '../exam/ExamInterface';
import { AdminExamBuilder } from './AdminExamBuilder';
import { EditableButtonControl } from '../EditableButtonLabel';

interface AdminPanelProps {
  adminToken: string;
  onLogout: () => void;
  onBackToStudent: () => void;
  onExamsChanged: () => void;
  extraHeaderActions?: React.ReactNode;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  adminToken,
  onLogout,
  onBackToStudent,
  onExamsChanged,
  extraHeaderActions,
}) => {
  const [activeTab, setActiveTab] = useState<'exams' | 'results' | 'notifications'>(
    'exams'
  );
  const [exams, setExams] = useState<ExamPaper[]>([]);
  const [submissions, setSubmissions] = useState<ExamAttemptResult[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingPaper, setEditingPaper] = useState<ExamPaper | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [previewPaper, setPreviewPaper] = useState<ExamPaper | null>(null);
  const [liveAlert, setLiveAlert] = useState<AdminNotification | null>(null);
  const seenNotifIds = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const fetchAdminData = useCallback(async () => {
    try {
      const [exRes, subRes, notifRes] = await Promise.all([
        fetch('/api/admin/exams', { headers: authHeaders }),
        fetch('/api/admin/submissions', { headers: authHeaders }),
        fetch('/api/admin/notifications', { headers: authHeaders }),
      ]);

      if (exRes.status === 401 || subRes.status === 401 || notifRes.status === 401) {
        onLogout();
        return;
      }

      const [exData, subData, notifData] = await Promise.all([
        exRes.json() as Promise<{ exams?: ExamPaper[] }>,
        subRes.json() as Promise<{ submissions?: ExamAttemptResult[] }>,
        notifRes.json() as Promise<{ notifications?: AdminNotification[] }>,
      ]);

      if (exData.exams) setExams(exData.exams);
      if (subData.submissions) setSubmissions(subData.submissions);
      if (notifData.notifications) {
        const list = notifData.notifications;
        if (!initializedRef.current) {
          list.forEach((n) => seenNotifIds.current.add(n.id));
          initializedRef.current = true;
        } else {
          const newestUnread = list.find(
            (n) => !n.read && !seenNotifIds.current.has(n.id)
          );
          list.forEach((n) => seenNotifIds.current.add(n.id));
          if (newestUnread) {
            setLiveAlert(newestUnread);
          }
        }
        setNotifications(list);
      }
    } catch {
      // ignore transient network polls
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onLogout]);

  useEffect(() => {
    fetchAdminData();
    const id = setInterval(fetchAdminData, 4000);
    return () => clearInterval(id);
  }, [fetchAdminData]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleSavePaper = async (paper: ExamPaper, publishNow?: boolean) => {
    const payload: ExamPaper = {
      ...paper,
      status: publishNow ? 'published' : paper.status === 'published' && !isCreatingNew ? 'draft' : paper.status || 'draft',
    };

    const url = isCreatingNew
      ? '/api/admin/exams'
      : `/api/admin/exams/${encodeURIComponent(editingPaper?.paperId || paper.paperId)}`;
    const method = isCreatingNew ? 'POST' : 'PUT';

    const res = await fetch(url, {
      method,
      headers: authHeaders,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { exam?: ExamPaper; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save paper.');
    }

    setEditingPaper(null);
    setIsCreatingNew(false);
    await fetchAdminData();
    onExamsChanged();
  };

  const handleTogglePublish = async (paper: ExamPaper) => {
    const nextPublish = paper.status !== 'published';
    const res = await fetch(
      `/api/admin/exams/${encodeURIComponent(paper.paperId)}/publish`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ publish: nextPublish }),
      }
    );
    if (res.ok) {
      if (previewPaper?.paperId === paper.paperId) {
        setPreviewPaper({
          ...previewPaper,
          status: nextPublish ? 'published' : 'draft',
        });
      }
      await fetchAdminData();
      onExamsChanged();
    }
  };

  const handleDeletePaper = async (paperId: string) => {
    const res = await fetch(`/api/admin/exams/${encodeURIComponent(paperId)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      await fetchAdminData();
      onExamsChanged();
    }
  };

  const handleMarkNotificationsRead = async (id?: string) => {
    const res = await fetch('/api/admin/notifications/mark-read', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      const data = (await res.json()) as { notifications?: AdminNotification[] };
      if (data.notifications) setNotifications(data.notifications);
      if (!id) setLiveAlert(null);
    }
  };

  // Full Paper Preview (exact Student Exam Screen layout)
  if (previewPaper) {
    const previewSession: StudentSession = {
      seatNo: 'FYJC_001',
      studentName: 'Preview Student',
      stream: 'Commerce',
      invigilatorSignature: previewPaper.invigilatorCode || 'INV2026',
      collegeIndexNo: previewPaper.collegeIndexNo || '3304004',
      hcCode: 'NO',
      loginTimestamp: new Date().toISOString(),
    };
    return (
      <div className="min-h-screen flex flex-col">
        <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Eye className="w-4 h-4 text-emerald-400" />
            <span>
              ADMIN PREVIEW MODE — Viewing{' '}
              <strong className="font-mono-code">{previewPaper.paperId}</strong>{' '}
              exactly as Student will see it
            </span>
          </div>
          <div className="flex items-center gap-2">
            {previewPaper.status !== 'published' && (
              <EditableButtonControl
                buttonId="exam_admin__publish_paper_now"
                section="IT Exam Admin"
                defaultLabel="Publish Paper Now"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleTogglePublish(previewPaper);
                      setPreviewPaper(null);
                    }}
                    className="px-3 py-1 bg-[#16a34a] hover:bg-[#15803d] text-white font-bold rounded cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            )}
            <EditableButtonControl
              buttonId="exam_admin__close_preview"
              section="IT Exam Admin"
              defaultLabel="Close Preview"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setPreviewPaper(null)}
                  className="px-3 py-1 bg-white text-slate-900 font-bold rounded hover:bg-slate-200 cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
        <div className="flex-1">
          <ExamInterface
            paper={previewPaper}
            session={previewSession}
            studentName="Preview Student"
            initialProgress={null}
            previewMode
            onFinishExam={() => setPreviewPaper(null)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Admin Top Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-20">
        <div className="max-w-[1250px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BoardCrest size={38} />
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Super Admin — Examination Controller
              </h1>
              <p className="text-xs text-slate-500">
                Create, Review, Publish Exams &amp; Track Student Results
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-5 text-sm font-medium text-slate-600">
            <EditableButtonControl
              buttonId="exam_admin__tab_exams"
              section="IT Exam Admin"
              defaultLabel="Exams & Builder"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPaper(null);
                    setIsCreatingNew(false);
                    setActiveTab('exams');
                  }}
                  className={`cursor-pointer whitespace-nowrap ${
                    activeTab === 'exams'
                      ? 'text-[#0a368a] font-bold underline underline-offset-4'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {label} ({exams.length})
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="exam_admin__tab_results"
              section="IT Exam Admin"
              defaultLabel="Student Results"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setActiveTab('results')}
                  className={`cursor-pointer whitespace-nowrap ${
                    activeTab === 'results'
                      ? 'text-[#0a368a] font-bold underline underline-offset-4'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {label} ({submissions.length})
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="exam_admin__tab_notifications"
              section="IT Exam Admin"
              defaultLabel="Notifications"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setActiveTab('notifications')}
                  className={`inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'notifications'
                      ? 'text-[#0a368a] font-bold underline underline-offset-4'
                      : 'hover:text-slate-900'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>{label}</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-600 text-white rounded">
                      {unreadCount}
                    </span>
                  )}
                </button>
              )}
            </EditableButtonControl>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {extraHeaderActions}
            <button
              type="button"
              onClick={fetchAdminData}
              className="p-2 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
              title="Refresh Live Data"
            >
              <RefreshCw className="w-4 h-4 text-slate-700" />
            </button>
            <EditableButtonControl
              buttonId="exam_admin__student_view"
              section="IT Exam Admin"
              defaultLabel="Student View"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onBackToStudent}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-xs font-semibold rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="exam_admin__sign_out"
              section="IT Exam Admin"
              defaultLabel="Sign Out"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      </header>

      {/* Immediate Live Submission Notification Banner */}
      {liveAlert && (
        <div className="bg-emerald-700 text-white px-6 py-2.5">
          <div className="max-w-[1250px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-300 shrink-0" />
              <span>NEW SUBMISSION: {liveAlert.message}</span>
            </div>
            <div className="flex items-center gap-3">
              <EditableButtonControl
                buttonId="exam_admin__view_student_result"
                section="IT Exam Admin"
                defaultLabel="View Student Result"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('results');
                      handleMarkNotificationsRead(liveAlert.id);
                      setLiveAlert(null);
                    }}
                    className="underline font-bold cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="exam_admin__dismiss_alert"
                section="IT Exam Admin"
                defaultLabel="Dismiss"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      handleMarkNotificationsRead(liveAlert.id);
                      setLiveAlert(null);
                    }}
                    className="px-2 py-0.5 bg-white/15 rounded hover:bg-white/25 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-[1250px] mx-auto px-6 py-8">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
            Loading Super Admin workspace...
          </div>
        ) : activeTab === 'exams' ? (
          editingPaper || isCreatingNew ? (
            <AdminExamBuilder
              initialPaper={editingPaper}
              isNew={isCreatingNew}
              onSavePaper={handleSavePaper}
              onPreviewPaper={(p) => setPreviewPaper(p)}
              onCancel={() => {
                setEditingPaper(null);
                setIsCreatingNew(false);
              }}
            />
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Examination Papers (Drafts &amp; Published)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Only <strong>Published</strong> papers appear in the Student Dashboard &gt; IT Subject Section. Draft papers stay completely hidden from students.
                  </p>
                </div>

                <EditableButtonControl
                  buttonId="exam_admin__create_new_exam"
                  section="IT Exam Admin"
                  defaultLabel="Create New Exam Paper"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPaper(null);
                        setIsCreatingNew(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0a368a] hover:bg-[#082c70] text-white text-xs font-bold rounded-md cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {exams.map((paper) => {
                  const isPublished = paper.status === 'published';
                  return (
                    <div
                      key={paper.paperId}
                      className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-code text-xs font-bold px-2 py-0.5 bg-slate-100 border border-slate-300 rounded">
                            {paper.paperId}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded border ${
                              isPublished
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {isPublished
                              ? 'PUBLISHED (Visible to Students)'
                              : 'DRAFT (Hidden from Students)'}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            Subject: {paper.subject || 'IT'} · Placement:{' '}
                            {paper.placementSection || 'IT Subject Section'}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900">
                          {paper.title}
                        </h3>

                        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3 font-mono-code">
                          <span>Questions: {paper.sections.length} Sections</span>
                          <span>·</span>
                          <span>Total Marks: {paper.totalMarks}</span>
                          <span>·</span>
                          <span>Duration: {paper.durationMinutes} mins</span>
                          <span>·</span>
                          <span>Batch: {paper.batchPrefix || paper.batch || 'B1'}</span>
                          <span>·</span>
                          <span>
                            Invigilator Code:{' '}
                            <strong className="text-[#0a368a]">
                              {paper.invigilatorCode || 'INV2026'}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <EditableButtonControl
                          buttonId="exam_admin__preview_paper"
                          section="IT Exam Admin"
                          defaultLabel="Preview / Review"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => setPreviewPaper(paper)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold rounded-md cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>

                        <EditableButtonControl
                          buttonId="exam_admin__edit_paper"
                          section="IT Exam Admin"
                          defaultLabel="Edit"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => {
                                setIsCreatingNew(false);
                                setEditingPaper(paper);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>

                        <EditableButtonControl
                          buttonId={
                            isPublished
                              ? 'exam_admin__unpublish_paper'
                              : 'exam_admin__publish_paper'
                          }
                          section="IT Exam Admin"
                          defaultLabel={isPublished ? 'Unpublish' : 'Publish'}
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(paper)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-md cursor-pointer ${
                                isPublished
                                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                                  : 'bg-[#16a34a] hover:bg-[#15803d] text-white'
                              }`}
                            >
                              {isPublished ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>

                        <button
                          type="button"
                          onClick={() => handleDeletePaper(paper.paperId)}
                          className="p-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          title="Delete Exam Paper"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : activeTab === 'results' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  All Student Submissions &amp; Results
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Download individual Detailed Result PDFs or export all students in Excel / PDF.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <EditableButtonControl
                  buttonId="exam_admin__download_all_excel"
                  section="IT Exam Admin"
                  defaultLabel="Download All Results (Excel)"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={submissions.length === 0}
                      onClick={() => downloadAllResultsExcel(submissions)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-md cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="exam_admin__download_all_pdf"
                  section="IT Exam Admin"
                  defaultLabel="Download All Results (PDF)"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={submissions.length === 0}
                      onClick={() => downloadAllResultsPdf(submissions)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0a368a] hover:bg-[#082c70] disabled:opacity-50 text-white text-xs font-bold rounded-md cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>

            {submissions.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
                No student has submitted an exam yet. Once a student finishes a test, their score, notification, and Detailed Result PDF will appear here immediately.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Roll / Seat No</th>
                      <th className="py-3 px-4">Paper ID</th>
                      <th className="py-3 px-4">Marks</th>
                      <th className="py-3 px-4">Percentage</th>
                      <th className="py-3 px-4">Submit Time</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Detailed PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {submissions.map((sub) => {
                      const maxEval =
                        sub.autoGradedMax > 0
                          ? sub.autoGradedMax
                          : sub.totalPaperMarks;
                      return (
                        <tr key={sub.attemptId} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {sub.studentName || 'Student'}
                          </td>
                          <td className="py-3 px-4 font-mono-code font-bold text-[#0a368a]">
                            {sub.seatNo}
                          </td>
                          <td className="py-3 px-4 font-mono-code text-xs">
                            {sub.paperId}
                          </td>
                          <td className="py-3 px-4 font-mono-code tabular-nums font-bold">
                            {sub.autoGradedScore} / {maxEval}
                          </td>
                          <td className="py-3 px-4 font-mono-code tabular-nums font-bold">
                            {sub.percentage}%
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {new Date(sub.completedAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded border ${
                                sub.passed
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : 'bg-red-50 text-red-700 border-red-300'
                              }`}
                            >
                              {sub.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <EditableButtonControl
                              buttonId="exam_admin__download_student_pdf"
                              section="IT Exam Admin"
                              defaultLabel="Download PDF"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => downloadDetailedResultPdf(sub)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#0a368a] text-[#0a368a] hover:bg-blue-50 text-xs font-bold rounded cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Admin Submission Notifications
              </h2>
              {unreadCount > 0 && (
                <EditableButtonControl
                  buttonId="exam_admin__mark_all_read"
                  section="IT Exam Admin"
                  defaultLabel="Mark All Read"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationsRead()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
                No notifications yet. Whenever a student submits an exam, an instant notification will appear here.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                      !n.read ? 'bg-blue-50/60' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          !n.read ? 'text-[#0a368a]' : 'text-emerald-600'
                        }`}
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {n.message}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    {!n.read && (
                      <EditableButtonControl
                        buttonId="exam_admin__mark_read"
                        section="IT Exam Admin"
                        defaultLabel="Mark Read"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleMarkNotificationsRead(n.id)}
                            className="text-xs font-semibold text-[#0a368a] underline cursor-pointer"
                          >
                            {label}
                          </button>
                        )}
                      </EditableButtonControl>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
