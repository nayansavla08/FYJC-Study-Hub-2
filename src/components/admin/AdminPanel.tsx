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
  Download,
  Power,
  RotateCcw,
} from 'lucide-react';
import type {
  AdminNotification,
  ExamAttemptResult,
  ExamPaper,
  StudentSession,
} from '../../types/exam';
import {
  downloadAllResultsPdf,
  downloadDetailedResultPdf,
} from '../../utils/pdfExport';
import {
  downloadItExamSubmissionsExcel,
  formatItTestDateTime,
} from '../../utils/itTestResultExcelExport';
import {
  fetchAdminSupabaseExamPapers,
  fetchAdminSupabaseExamSubmissions,
  getItExamVisibilityStatus,
  normalizeExamVisibility,
  resetAllItExamSubmissions,
  resetSingleItExamSubmission,
  syncAdminExamDeleteToSupabase,
  syncAdminExamFlagsToSupabase,
  syncAdminExamSaveToSupabase,
} from '../../lib/itExamPortal';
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
  const [selectedResultPaperId, setSelectedResultPaperId] = useState<string>('ALL');
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingResetSub, setPendingResetSub] = useState<ExamAttemptResult | null>(null);
  const [pendingResetAll, setPendingResetAll] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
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
      const [exRes, subRes, notifRes, sbPapers, sbSubs] = await Promise.all([
        fetch('/api/admin/exams', { headers: authHeaders }).catch(() => null),
        fetch('/api/admin/submissions', { headers: authHeaders }).catch(() => null),
        fetch('/api/admin/notifications', { headers: authHeaders }).catch(() => null),
        fetchAdminSupabaseExamPapers(),
        fetchAdminSupabaseExamSubmissions(),
      ]);

      if (
        (exRes && exRes.status === 401) ||
        (subRes && subRes.status === 401) ||
        (notifRes && notifRes.status === 401)
      ) {
        onLogout();
        return;
      }

      const [exData, subData, notifData] = await Promise.all([
        exRes && exRes.ok
          ? (exRes.json() as Promise<{ exams?: ExamPaper[] }>)
          : Promise.resolve({ exams: [] }),
        subRes && subRes.ok
          ? (subRes.json() as Promise<{ submissions?: ExamAttemptResult[] }>)
          : Promise.resolve({ submissions: [] }),
        notifRes && notifRes.ok
          ? (notifRes.json() as Promise<{ notifications?: AdminNotification[] }>)
          : Promise.resolve({ notifications: [] }),
      ]);

      const mergedExams = new Map<string, ExamPaper>();
      for (const p of sbPapers) {
        mergedExams.set(p.paperId, normalizeExamVisibility(p));
      }
      for (const p of exData.exams || []) {
        if (!mergedExams.has(p.paperId)) {
          mergedExams.set(p.paperId, normalizeExamVisibility(p));
        }
      }
      setExams(Array.from(mergedExams.values()));

      const mergedSubs = new Map<string, ExamAttemptResult>();
      for (const s of sbSubs) {
        mergedSubs.set(s.attemptId, s);
      }
      for (const s of subData.submissions || []) {
        if (!mergedSubs.has(s.attemptId)) {
          mergedSubs.set(s.attemptId, s);
        }
      }
      const sortedSubs = Array.from(mergedSubs.values()).sort(
        (a, b) =>
          (new Date(b.completedAt).getTime() || 0) -
          (new Date(a.completedAt).getTime() || 0)
      );
      setSubmissions(sortedSubs);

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
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchAdminData();
      }
    }, 45_000);
    return () => clearInterval(id);
  }, [fetchAdminData]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredSubmissions = useMemo(() => {
    if (selectedResultPaperId === 'ALL') return submissions;
    return submissions.filter((s) => s.paperId === selectedResultPaperId);
  }, [submissions, selectedResultPaperId]);

  const selectedResultPaperTitle = useMemo(() => {
    if (selectedResultPaperId === 'ALL') return 'IT_Online_Test';
    const found = exams.find((e) => e.paperId === selectedResultPaperId);
    if (found?.title) return found.title;
    const subFound = submissions.find((s) => s.paperId === selectedResultPaperId);
    return subFound?.paperTitle || selectedResultPaperId;
  }, [selectedResultPaperId, exams, submissions]);

  const handleConfirmResetSingle = async () => {
    if (!pendingResetSub || resetBusy) return;
    const target = pendingResetSub;
    setResetBusy(true);
    setStatusNotice(null);
    const res = await resetSingleItExamSubmission(target.attemptId, adminToken);
    setResetBusy(false);
    setPendingResetSub(null);
    if (!res.ok) {
      setStatusNotice(res.error || 'Unable to reset this student test.');
      return;
    }
    setSubmissions((prev) => prev.filter((s) => s.attemptId !== target.attemptId));
    setStatusNotice(
      `Test reset for ${target.studentName || 'Student'} (${target.rollNumber || target.seatNo}). Student can now click "Start The Test" again.`
    );
    onExamsChanged();
  };

  const handleConfirmResetAll = async () => {
    if (resetBusy) return;
    const paperScope = selectedResultPaperId === 'ALL' ? undefined : selectedResultPaperId;
    setResetBusy(true);
    setStatusNotice(null);
    const res = await resetAllItExamSubmissions(paperScope, adminToken);
    setResetBusy(false);
    setPendingResetAll(false);
    if (!res.ok) {
      setStatusNotice(res.error || 'Unable to reset student tests.');
      return;
    }
    setSubmissions((prev) =>
      paperScope ? prev.filter((s) => s.paperId !== paperScope) : []
    );
    setStatusNotice(
      paperScope
        ? `All attempts for ${selectedResultPaperTitle} have been reset. Students can attempt again.`
        : 'All IT Online Test attempts have been reset. All students can attempt again.'
    );
    onExamsChanged();
  };

  const handleSavePaper = async (paper: ExamPaper, publishNow?: boolean) => {
    const nextPublished =
      publishNow === true
        ? true
        : publishNow === false
          ? false
          : paper.status === 'published' || paper.isPublished === true;
    const payload = normalizeExamVisibility({
      ...paper,
      board: (paper.board || 'HSC').toUpperCase(),
      className: (paper.className || 'FYJC').toUpperCase(),
      status: nextPublished ? 'published' : 'draft',
      isPublished: nextPublished,
      isActive: paper.isActive !== false,
    });

    const url = isCreatingNew
      ? '/api/admin/exams'
      : `/api/admin/exams/${encodeURIComponent(editingPaper?.paperId || paper.paperId)}`;
    const method = isCreatingNew ? 'POST' : 'PUT';

    const [apiRes, sbSync] = await Promise.all([
      fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify(payload),
      }).catch(() => null),
      syncAdminExamSaveToSupabase(payload),
    ]);

    if (apiRes && !apiRes.ok && !sbSync.synced) {
      const data = (await apiRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Failed to save paper.');
    }
    if (!apiRes && !sbSync.synced) {
      throw new Error(sbSync.error || 'Failed to save paper.');
    }

    setStatusNotice(
      payload.visibleToStudents
        ? `"${payload.title}" saved and is now PUBLISHED & ACTIVE (visible to Students).`
        : !payload.isPublished
          ? `"${payload.title}" saved as DRAFT (hidden from Students).`
          : `"${payload.title}" saved as HIDDEN / INACTIVE (hidden from Students).`
    );
    setEditingPaper(null);
    setIsCreatingNew(false);
    await fetchAdminData();
    onExamsChanged();
  };

  const handleTogglePublish = async (paper: ExamPaper) => {
    const norm = normalizeExamVisibility(paper);
    const nextPublish = !norm.isPublished;
    setToggleBusyId(paper.paperId);
    setStatusNotice(null);
    try {
      const [res, sbSync] = await Promise.all([
        fetch(`/api/admin/exams/${encodeURIComponent(paper.paperId)}/publish`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            publish: nextPublish,
            isPublished: nextPublish,
            isActive: norm.isActive !== false,
          }),
        }).catch(() => null),
        syncAdminExamFlagsToSupabase(paper.paperId, {
          isPublished: nextPublish,
          isActive: norm.isActive !== false,
        }),
      ]);
      if ((res && res.ok) || sbSync.synced) {
        if (previewPaper?.paperId === paper.paperId) {
          setPreviewPaper(
            normalizeExamVisibility({
              ...previewPaper,
              status: nextPublish ? 'published' : 'draft',
              isPublished: nextPublish,
            })
          );
        }
        setStatusNotice(
          nextPublish && norm.isActive !== false
            ? `"${paper.title}" is now Published & visible to Students.`
            : nextPublish
              ? `"${paper.title}" is Published, but currently Inactive (hidden). Click Activate to show it to Students.`
              : `"${paper.title}" is now Unpublished (Draft) and hidden from Students.`
        );
        await fetchAdminData();
        onExamsChanged();
      }
    } finally {
      setToggleBusyId(null);
    }
  };

  const handleToggleActive = async (paper: ExamPaper) => {
    const norm = normalizeExamVisibility(paper);
    const nextActive = !(norm.isActive !== false);
    setToggleBusyId(paper.paperId);
    setStatusNotice(null);
    try {
      const [res, sbSync] = await Promise.all([
        fetch(`/api/admin/exams/${encodeURIComponent(paper.paperId)}/publish`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            publish: Boolean(norm.isPublished),
            isPublished: Boolean(norm.isPublished),
            isActive: nextActive,
          }),
        }).catch(() => null),
        syncAdminExamFlagsToSupabase(paper.paperId, {
          isPublished: Boolean(norm.isPublished),
          isActive: nextActive,
        }),
      ]);
      if ((res && res.ok) || sbSync.synced) {
        setStatusNotice(
          nextActive && norm.isPublished
            ? `"${paper.title}" is now Active & visible to Students.`
            : nextActive
              ? `"${paper.title}" is Active (Draft). Click Publish to show it to Students.`
              : `"${paper.title}" is now Inactive (Hidden from Students).`
        );
        await fetchAdminData();
        onExamsChanged();
      }
    } finally {
      setToggleBusyId(null);
    }
  };

  const handleDeletePaper = async (paperId: string) => {
    const [res] = await Promise.all([
      fetch(`/api/admin/exams/${encodeURIComponent(paperId)}`, {
        method: 'DELETE',
        headers: authHeaders,
      }).catch(() => null),
      syncAdminExamDeleteToSupabase(paperId),
    ]);
    if (!res || res.ok) {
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
                    Examination Papers (Published / Draft / Hidden)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    A test appears on the Student Dashboard <strong>only</strong> when both <strong>Published</strong> and <strong>Active</strong> are ON.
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

              {statusNotice && (
                <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold px-4 py-2.5 rounded-md flex items-center justify-between gap-3">
                  <span>{statusNotice}</span>
                  <button
                    type="button"
                    onClick={() => setStatusNotice(null)}
                    className="underline font-bold cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                {exams.map((rawPaper) => {
                  const paper = normalizeExamVisibility(rawPaper);
                  const isPublished = Boolean(paper.isPublished);
                  const isActive = paper.isActive !== false;
                  const visStatus = getItExamVisibilityStatus(paper);
                  const paperSubs = submissions.filter((s) => s.paperId === paper.paperId);
                  const busy = toggleBusyId === paper.paperId;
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
                              visStatus === 'published'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : visStatus === 'hidden'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {visStatus === 'published'
                              ? 'Status: Published (Visible to Students)'
                              : visStatus === 'hidden'
                                ? 'Status: Hidden (Inactive)'
                                : 'Status: Draft (Hidden from Students)'}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            Board: {paper.board || 'HSC'} · Class: {paper.className || 'FYJC'} · Subject: {paper.subject || 'IT'} · Placement:{' '}
                            {paper.placementSection || 'Unit Tests'}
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
                          <span>Attempts: {paperSubs.length}</span>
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

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePublish(paper)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-md cursor-pointer disabled:opacity-60 ${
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
                          <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleActive(paper)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-md cursor-pointer disabled:opacity-60 ${
                            isActive
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-800 border border-slate-400'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => downloadItExamSubmissionsExcel(paperSubs, paper.title)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-md cursor-pointer"
                          title={`Download Result Excel Sheet for ${paper.title}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Result Excel Sheet</span>
                        </button>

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
                <select
                  value={selectedResultPaperId}
                  onChange={(e) => setSelectedResultPaperId(e.target.value)}
                  className="h-9 px-3 border border-slate-300 rounded-md bg-white text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">All Tests ({submissions.length})</option>
                  {exams.map((ex) => {
                    const cnt = submissions.filter((s) => s.paperId === ex.paperId).length;
                    return (
                      <option key={ex.paperId} value={ex.paperId}>
                        {ex.title} ({cnt})
                      </option>
                    );
                  })}
                </select>
                <EditableButtonControl
                  buttonId="exam_admin__download_all_excel"
                  section="IT Exam Admin"
                  defaultLabel="Download Result Excel Sheet"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={filteredSubmissions.length === 0}
                      onClick={() =>
                        downloadItExamSubmissionsExcel(
                          filteredSubmissions,
                          selectedResultPaperTitle
                        )
                      }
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
                      disabled={filteredSubmissions.length === 0}
                      onClick={() => downloadAllResultsPdf(filteredSubmissions)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0a368a] hover:bg-[#082c70] disabled:opacity-50 text-white text-xs font-bold rounded-md cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
                <button
                  type="button"
                  disabled={filteredSubmissions.length === 0 || resetBusy}
                  onClick={() => setPendingResetAll(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Tests</span>
                </button>
              </div>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
                No student has submitted this exam yet. Once a student finishes a test, their score, notification, and Result Excel / PDF will appear here immediately.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Division</th>
                      <th className="py-3 px-4">Roll / Seat No</th>
                      <th className="py-3 px-4">Test Name</th>
                      <th className="py-3 px-4">Marks</th>
                      <th className="py-3 px-4">Percentage</th>
                      <th className="py-3 px-4">Test Diya Kab</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Detailed PDF</th>
                      <th className="py-3 px-4 text-right">Reset Test</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSubmissions.map((sub) => {
                      const maxEval =
                        sub.autoGradedMax > 0
                          ? sub.autoGradedMax
                          : sub.totalPaperMarks;
                      return (
                        <tr key={sub.attemptId} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {sub.studentName || 'Student'}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                            {sub.division || '-'}
                          </td>
                          <td className="py-3 px-4 font-mono-code font-bold text-[#0a368a]">
                            {sub.rollNumber || sub.seatNo}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-800">
                            {sub.paperTitle || sub.paperId}
                          </td>
                          <td className="py-3 px-4 font-mono-code tabular-nums font-bold">
                            {sub.autoGradedScore} / {maxEval}
                          </td>
                          <td className="py-3 px-4 font-mono-code tabular-nums font-bold">
                            {sub.percentage}%
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {formatItTestDateTime(sub.completedAt)}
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
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={resetBusy}
                              onClick={() => setPendingResetSub(sub)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-400 text-amber-800 hover:bg-amber-100 disabled:opacity-50 text-xs font-bold rounded cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reset Test</span>
                            </button>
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

      {/* Single Student Reset Test Confirmation Modal */}
      {pendingResetSub && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Reset Test"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Reset Test — {pendingResetSub.studentName || 'Student'}
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Are you sure you want to reset this student&apos;s test? Student will be able to attempt again.
            </p>
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
              <div>
                <span className="font-semibold text-slate-800">Test:</span>{' '}
                {pendingResetSub.paperTitle || pendingResetSub.paperId}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Roll / Seat No:</span>{' '}
                {pendingResetSub.rollNumber || pendingResetSub.seatNo}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Score:</span>{' '}
                {pendingResetSub.autoGradedScore} /{' '}
                {pendingResetSub.autoGradedMax || pendingResetSub.totalPaperMarks} (
                {pendingResetSub.percentage}%)
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setPendingResetSub(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void handleConfirmResetSingle()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {resetBusy ? 'Resetting...' : 'Yes, Reset Test'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset All Tests Confirmation Modal */}
      {pendingResetAll && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Reset All Tests"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Reset All Student Tests
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              This will delete all saved attempts, responses, results, and marks for{' '}
              <span className="font-bold">
                {selectedResultPaperId === 'ALL'
                  ? 'ALL IT Online Tests'
                  : selectedResultPaperTitle}
              </span>
              . Every student will see &quot;Start The Test&quot; again. Your exam papers will NOT be deleted.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setPendingResetAll(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void handleConfirmResetAll()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {resetBusy ? 'Resetting...' : 'Yes, Reset All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
