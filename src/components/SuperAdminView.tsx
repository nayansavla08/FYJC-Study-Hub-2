import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ExamColumnKey,
  LoggedInStudentProfile,
  ResultUpdateNotification,
  StoredStudentRecord,
  TableMarksState,
  TableSubjectId,
} from '../types/result';
import {
  buildSupabaseRows,
  computeTableResult,
  createInitialTableMarks,
  formatNum,
  getMaxMarksForColumn,
  normalizeMarksState,
  sanitizeIntegerMarkInput,
} from '../utils/calculator';
import {
  fetchAllResultRecordsFromSupabase,
  fetchResultNotificationsFromServer,
  fetchServerStudentsForAdmin,
  markResultNotificationsReadOnServer,
  RESULT_UPDATES_CHANNEL,
  syncRowsToSupabase,
  upsertAdminResultRecordInSupabase,
} from '../lib/storage';
import type { AdminProfile } from '../lib/supabase';
import { downloadResultWorkbookExcel } from '../utils/resultExcelExport';
import { ResultTable } from './ResultTable';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminStatusResponse {
  adminName: string;
  adminEmail?: string;
  needsBootstrap: boolean;
}

interface SuperAdminViewProps {
  embeddedInDashboard?: boolean;
  authenticatedAdmin?: AdminProfile | null;
  onBack?: () => void;
}

function triggerClientDownload(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SuperAdminView({
  embeddedInDashboard = false,
  authenticatedAdmin = null,
  onBack,
}: SuperAdminViewProps) {
  const isDashboardAdmin = Boolean(embeddedInDashboard && authenticatedAdmin);

  const [statusInfo, setStatusInfo] = useState<AdminStatusResponse | null>(() =>
    isDashboardAdmin && authenticatedAdmin
      ? {
          adminName: authenticatedAdmin.name || 'Super Admin',
          adminEmail: authenticatedAdmin.email || '',
          needsBootstrap: false,
        }
      : null
  );
  const [token, setToken] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string>(
    authenticatedAdmin?.email || ''
  );
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [students, setStudents] = useState<StoredStudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [editingRecord, setEditingRecord] = useState<{
    id: string;
    isNew: boolean;
    student: LoggedInStudentProfile;
    marks: TableMarksState;
  } | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const [historyStudent, setHistoryStudent] =
    useState<StoredStudentRecord | null>(null);
  const [notifications, setNotifications] = useState<ResultUpdateNotification[]>(
    []
  );
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const previousCountsRef = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    if (isDashboardAdmin) return;
    void fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: AdminStatusResponse) => {
        setStatusInfo(data);
        if (data.adminEmail) {
          setEmailInput(data.adminEmail);
        }
      })
      .catch(() => {
        setAuthError('Unable to reach server. Please refresh.');
      });
  }, [isDashboardAdmin]);

  const loadNotifications = useCallback(
    async (authToken: string | null) => {
      if (!isDashboardAdmin && !authToken) return;
      const list = await fetchResultNotificationsFromServer(authToken);
      setNotifications((prev) => {
        const merged = new Map<string, ResultUpdateNotification>();
        for (const item of list) merged.set(item.id, item);
        for (const item of prev) {
          if (item.id.startsWith('supa-') && !merged.has(item.id)) {
            merged.set(item.id, item);
          }
        }
        return Array.from(merged.values()).slice(0, 50);
      });
    },
    [isDashboardAdmin]
  );

  const loadStudents = useCallback(
    async (authToken: string | null, silent = false) => {
      if (!silent) {
        setLoadingStudents(true);
      }
      try {
        const mergedMap = new Map<string, StoredStudentRecord>();

        // 1. Load from Supabase RPC when logged in as Super Admin / Admin
        const remoteRecords = await fetchAllResultRecordsFromSupabase();
        for (const rec of remoteRecords) {
          mergedMap.set(rec.id, rec);
        }

        // 2. Load from Express Server (using admin token or Supabase admin session token)
        const serverRes = await fetchServerStudentsForAdmin(authToken);
        if (serverRes.unauthorized && !isDashboardAdmin) {
          setToken(null);
          setAuthError('Session expired. Please sign in again.');
          return;
        }
        for (const rec of serverRes.students) {
          const existing = mergedMap.get(rec.id);
          if (!existing || rec.updateCount > existing.updateCount) {
            mergedMap.set(rec.id, rec);
          } else if (rec.student.batch && !existing.student.batch) {
            mergedMap.set(rec.id, {
              ...existing,
              student: { ...existing.student, batch: rec.student.batch },
            });
          }
        }

        const nextList = Array.from(mergedMap.values());

        // Detect live student updates in background polling (when Supabase updated without Express)
        if (previousCountsRef.current !== null) {
          const detectedNotifs: ResultUpdateNotification[] = [];
          for (const rec of nextList) {
            const prevCount = previousCountsRef.current.get(rec.id) ?? 0;
            if (
              rec.updateCount > prevCount &&
              rec.lastUpdatedBy.toLowerCase().includes('student')
            ) {
              detectedNotifs.push({
                id: `supa-${rec.id}-${rec.updateCount}`,
                studentKey: rec.id,
                studentName: rec.student.name,
                rollNo: rec.student.rollNo,
                division: rec.student.division,
                batch: rec.student.batch,
                examNames: ['Unit Test 1 / Terminal'],
                message: `${rec.student.name} (${rec.student.rollNo}) ne Unit Test 1 / Terminal ke Marks Update kiye`,
                updatedAt: rec.lastUpdatedAt,
                createdAtIso: new Date().toISOString(),
                read: false,
              });
            }
          }
          if (detectedNotifs.length > 0) {
            setNotifications((prev) => {
              const seen = new Set(prev.map((n) => n.id));
              const fresh = detectedNotifs.filter((n) => !seen.has(n.id));
              return fresh.length > 0 ? [...fresh, ...prev].slice(0, 50) : prev;
            });
          }
        }
        const nextMap = new Map<string, number>();
        for (const rec of nextList) {
          nextMap.set(rec.id, rec.updateCount);
        }
        previousCountsRef.current = nextMap;

        setStudents(nextList);
      } catch {
        if (!silent) {
          setAuthError('Failed to load student records.');
        }
      } finally {
        if (!silent) {
          setLoadingStudents(false);
        }
      }
    },
    [isDashboardAdmin]
  );

  useEffect(() => {
    if (!isDashboardAdmin && !token) return;

    void loadStudents(token);
    void loadNotifications(token);

    const handleLiveEvent = () => {
      void loadStudents(token, true);
      void loadNotifications(token);
    };

    window.addEventListener('fyjc-result-updated', handleLiveEvent);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(RESULT_UPDATES_CHANNEL);
        channel.onmessage = () => {
          handleLiveEvent();
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('fyjc-result-updated', handleLiveEvent);
      channel?.close();
    };
  }, [isDashboardAdmin, token, loadStudents, loadNotifications]);

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters long.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          password: passwordInput,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Setup failed.');
        return;
      }
      setToken(data.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          password: passwordInput,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setToken(data.token);
      setPasswordInput('');
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.student.name.toLowerCase().includes(q) ||
        s.student.rollNo.toLowerCase().includes(q) ||
        s.student.division.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const editComputed = useMemo(() => {
    if (!editingRecord) return null;
    return computeTableResult(editingRecord.marks, { unlockAll: true });
  }, [editingRecord]);

  const handleEditCell = (
    subjectId: TableSubjectId,
    examKey: ExamColumnKey,
    value: string
  ) => {
    const sanitized = sanitizeIntegerMarkInput(value, getMaxMarksForColumn(examKey));
    if (sanitized === null) {
      return;
    }
    setEditingRecord((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        marks: {
          ...prev.marks,
          [subjectId]: {
            ...prev.marks[subjectId],
            [examKey]: sanitized,
          },
        },
      };
    });
    setEditError(null);
  };

  const handleSaveAdminEdit = async () => {
    if (!editingRecord || !editComputed) return;
    if (!isDashboardAdmin && !token) return;
    const { student, marks, id } = editingRecord;

    if (
      !student.name.trim() ||
      !student.rollNo.trim() ||
      !student.division.trim()
    ) {
      setEditError('Student Name, Roll No, and Division are required.');
      return;
    }

    if (editComputed.overall.hasAnyError) {
      setEditError('Please fix invalid marks before saving.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      const targetId = editingRecord.isNew
        ? `${student.name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}__${student.rollNo
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}__${student.division
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}`
        : id;

      let savedRecord: StoredStudentRecord | undefined;

      // Save to Supabase when authenticated in Dashboard or Supabase session exists
      const supaOutcome = await upsertAdminResultRecordInSupabase(
        targetId,
        student,
        marks
      );
      if (supaOutcome.ok && supaOutcome.record) {
        savedRecord = supaOutcome.record;
      }

      // Also save via Express Admin API if token is active
      if (token) {
        const res = await fetch(
          `/api/admin/students/${encodeURIComponent(targetId)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              student,
              marks,
            }),
          }
        );

        const data = (await res.json()) as {
          ok?: boolean;
          record?: StoredStudentRecord;
          error?: string;
        };

        if (!res.ok || !data.record) {
          if (!savedRecord) {
            setEditError(data.error || 'Failed to save student record.');
            return;
          }
        } else {
          savedRecord = savedRecord ?? data.record;
        }
      }

      if (!savedRecord) {
        setEditError(supaOutcome.error || 'Failed to save student record.');
        return;
      }

      await syncRowsToSupabase(buildSupabaseRows(student, editComputed.rows));
      await loadStudents(token);
      setEditingRecord(null);
      setSaveNotice(
        `Saved changes for ${savedRecord.student.name} (Roll ${savedRecord.student.rollNo}).`
      );
      window.setTimeout(() => setSaveNotice(null), 3000);
    } catch {
      setEditError('Network error while saving.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Student Name',
      'Roll No',
      'Division',
      'Grand Total (1200)',
      'Percentage (%)',
      'Updates',
      'Last Updated By',
      'Last Updated At',
    ];
    const csvRows = students.map((rec) => {
      const normalized = normalizeMarksState(rec.marks);
      const computed = computeTableResult(normalized, { unlockAll: true });
      return [
        `"${rec.student.name.replace(/"/g, '""')}"`,
        `"${rec.student.rollNo.replace(/"/g, '""')}"`,
        `"${rec.student.division.replace(/"/g, '""')}"`,
        String(computed.totals.grandTotal.sum),
        computed.overall.percentage.toFixed(1),
        String(rec.updateCount),
        `"${rec.lastUpdatedBy.replace(/"/g, '""')}"`,
        `"${rec.lastUpdatedAt.replace(/"/g, '""')}"`,
      ].join(',');
    });
    triggerClientDownload(
      'fyjc-my-results-report.csv',
      [headers.join(','), ...csvRows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    triggerClientDownload(
      'fyjc-my-results-backup.json',
      JSON.stringify(students, null, 2),
      'application/json'
    );
  };

  const handleDownloadExcelReport = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      await downloadResultWorkbookExcel(students);
    } finally {
      setExportingExcel(false);
    }
  };

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const handleDismissNotification = (id?: string) => {
    setNotifications((prev) =>
      prev.map((n) => (!id || n.id === id ? { ...n, read: true } : n))
    );
    void markResultNotificationsReadOnServer(token, id);
  };

  // Unauthenticated Screen (Standalone /admin route only)
  if (!isDashboardAdmin && !token) {
    return (
      <div className="min-h-screen bg-[#0A1633] flex items-center justify-center px-4 py-8">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0A1633] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                Super Admin Console
              </h1>
              <p className="text-xs text-slate-500">
                {statusInfo?.adminName || 'Nayan Sanwala'} · FYJC Commerce
              </p>
            </div>
          </div>

          {statusInfo?.needsBootstrap ? (
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-[#0A1633] font-medium">
                First-time setup: Enter your Super Admin email and create a secure password.
              </div>

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Super Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  placeholder="Enter Super Admin email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#0A1633]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-pass"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Create Admin Password (min 8 characters)
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  minLength={8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-[#0A1633]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-pass-confirm"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-pass-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-[#0A1633]"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-10 rounded-lg bg-[#0A1633] hover:bg-[#132554] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Configuring...' : 'Set Password & Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Super Admin Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#0A1633]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-[#0A1633]"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-10 rounded-lg bg-[#0A1633] hover:bg-[#132554] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Signing In...' : 'Sign In as Super Admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        embeddedInDashboard
          ? 'flex-1 min-h-0 bg-[#0A1633] rounded-2xl text-slate-900 overflow-y-auto pb-6'
          : 'min-h-screen bg-[#0A1633] text-slate-900 pb-10'
      }
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-5 space-y-4">
        {/* Super Admin Header */}
        <header className="bg-white rounded-xl px-5 py-3.5 shadow-lg border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {embeddedInDashboard && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Back to Dashboard"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <div className="w-10 h-10 rounded-lg bg-[#0A1633] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
                Super Admin Console — {statusInfo?.adminName || 'Nayan Sanwala'}
              </h1>
              <p className="text-xs text-slate-500">
                {statusInfo?.adminEmail ? `${statusInfo.adminEmail} · ` : ''}Full
                Marks &amp; Audit History Access
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <EditableButtonControl
              buttonId="super_admin__download_excel"
              section="Super Admin Results"
              defaultLabel="Download Excel Report"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void handleDownloadExcelReport()}
                  disabled={exportingExcel}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold px-3.5 transition-colors whitespace-nowrap cursor-pointer shadow-sm"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  {exportingExcel ? 'Preparing Excel...' : label}
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="super_admin__export_csv"
              section="Super Admin Results"
              defaultLabel="Export CSV"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-3 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="super_admin__json_backup"
              section="Super Admin Results"
              defaultLabel="JSON Backup"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0A1633] text-xs font-bold px-3 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="super_admin__add_student_result"
              section="Super Admin Results"
              defaultLabel="Add Student Result"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setEditError(null);
                    setEditingRecord({
                      id: '',
                      isNew: true,
                      student: { name: '', rollNo: '', division: 'A', batch: 'B1' },
                      marks: createInitialTableMarks(),
                    });
                  }}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-[#0A1633] hover:bg-[#132554] text-white text-xs sm:text-sm font-bold px-4 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {label}
                </button>
              )}
            </EditableButtonControl>

            {!isDashboardAdmin && (
              <EditableButtonControl
                buttonId="super_admin__sign_out"
                section="Super Admin Results"
                defaultLabel="Sign Out"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setToken(null);
                      setPasswordInput('');
                    }}
                    className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold px-3.5 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            )}
          </div>
        </header>

        {unreadNotifications.length > 0 && (
          <section
            aria-label="Live Result Update Notifications"
            className="bg-amber-50 border border-amber-300 text-slate-900 rounded-xl px-4 py-3 shadow-md space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                <Bell className="w-4 h-4 text-amber-700" aria-hidden="true" />
                <span>
                  Live Marks Update Notifications ({unreadNotifications.length})
                </span>
              </div>
              <EditableButtonControl
                buttonId="super_admin__mark_all_read"
                section="Super Admin Results"
                defaultLabel="Mark All Read"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleDismissNotification()}
                    className="text-xs font-bold text-amber-900 hover:underline cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {unreadNotifications.slice(0, 6).map((notif) => (
                <div
                  key={notif.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-amber-200 px-3 py-1.5 text-xs"
                >
                  <div className="font-bold text-slate-900">
                    {notif.message}{' '}
                    <span className="font-normal text-slate-500 ml-1.5">
                      ({notif.updatedAt})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDismissNotification(notif.id)}
                    aria-label="Dismiss notification"
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {saveNotice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saveNotice}</span>
          </div>
        )}

        {/* Search + Stats Bar */}
        <section className="bg-white rounded-xl px-5 py-3.5 shadow-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Student Name, Roll No, or Division..."
              className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#0A1633] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-4 text-xs font-bold text-slate-600">
            <span>Total Records: {students.length}</span>
            <EditableButtonControl
              buttonId="super_admin__refresh"
              section="Super Admin Results"
              defaultLabel="Refresh"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void loadStudents(token)}
                  className="text-[#0A1633] hover:underline cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </section>

        {/* Student Records Table */}
        <section className="bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-sm">
              <thead>
                <tr className="bg-[#0A1633] text-white font-bold text-xs uppercase tracking-wide">
                  <th className="border border-slate-400/40 px-3 py-2.5 text-left">
                    Student Name
                  </th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">
                    Roll No
                  </th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">
                    Div
                  </th>
                  <th className="border border-slate-400/40 px-3 py-2.5 text-left">
                    Subject Marks (Out of 200)
                  </th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">
                    Grand Total
                  </th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">
                    %
                  </th>
                  <th className="border border-slate-400/40 px-3 py-2.5 text-left">
                    Update History
                  </th>
                  <th className="border border-slate-400/40 px-3 py-2.5 text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loadingStudents ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500 font-medium"
                    >
                      Loading student records...
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500 font-medium"
                    >
                      No saved student records yet. Records appear here once a
                      student saves marks or you add a student.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((rec) => {
                    const normalized = normalizeMarksState(rec.marks);
                    const computed = computeTableResult(normalized, {
                      unlockAll: true,
                    });
                    return (
                      <tr
                        key={rec.id}
                        className="border-t border-slate-200 hover:bg-slate-50/80"
                      >
                        <td className="border border-slate-200 px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                          {rec.student.name}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2.5 text-center font-mono tabular-nums font-semibold">
                          {rec.student.rollNo}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2.5 text-center font-semibold">
                          {rec.student.division}
                        </td>
                        <td className="border border-slate-200 px-3 py-2">
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                            {computed.rows.map((r) => (
                              <span key={r.id} className="text-slate-700">
                                <strong className="text-slate-900">
                                  {r.label}:
                                </strong>{' '}
                                {formatNum(r.total200)}{' '}
                                <span className="text-emerald-700 font-bold">
                                  (
                                  {r.isPass
                                    ? 'PASS'
                                    : `-${formatNum(r.marksRequiredToPass)}`}
                                  )
                                </span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2.5 text-center font-mono tabular-nums font-bold">
                          {formatNum(computed.totals.grandTotal.sum)} / 1200
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2.5 text-center font-mono tabular-nums font-extrabold text-[#0A1633]">
                          {computed.overall.percentage.toFixed(1)}%
                        </td>
                        <td className="border border-slate-200 px-3 py-2 text-xs">
                          <div className="font-bold text-slate-900">
                            Updated {rec.updateCount}{' '}
                            {rec.updateCount === 1 ? 'time' : 'times'}
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            By: {rec.lastUpdatedBy}
                          </div>
                          <div className="text-slate-500">
                            At: {rec.lastUpdatedAt}
                          </div>
                        </td>
                        <td className="border border-slate-200 px-3 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <EditableButtonControl
                              buttonId="super_admin__edit_all"
                              section="Super Admin Results"
                              defaultLabel="Edit All"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditError(null);
                                    setEditingRecord({
                                      id: rec.id,
                                      isNew: false,
                                      student: { ...rec.student },
                                      marks: normalizeMarksState(rec.marks),
                                    });
                                  }}
                                  className="h-8 inline-flex items-center gap-1 rounded-md bg-[#0A1633] hover:bg-[#132554] text-white text-xs font-bold px-3 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {label}
                                </button>
                              )}
                            </EditableButtonControl>

                            <EditableButtonControl
                              buttonId="super_admin__history"
                              section="Super Admin Results"
                              defaultLabel="History"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => setHistoryStudent(rec)}
                                  className="h-8 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 cursor-pointer"
                                >
                                  <History
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                  {label}
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Super Admin Full-Column Edit Modal */}
      {editingRecord && editComputed && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-[1160px] w-full p-5 space-y-4 my-auto">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingRecord.isNew
                    ? 'Add Student Result Record'
                    : `Edit Marks — ${editingRecord.student.name}`}
                </h2>
                <p className="text-xs text-slate-500">
                  Super Admin Override: All 5 exam columns (UT1, Terminal, UT2,
                  Annual, Internal) are editable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                aria-label="Close editor"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Student Name
                </label>
                <input
                  type="text"
                  value={editingRecord.student.name}
                  disabled={!editingRecord.isNew}
                  onChange={(e) =>
                    setEditingRecord((prev) =>
                      prev
                        ? {
                            ...prev,
                            student: { ...prev.student, name: e.target.value },
                          }
                        : prev
                    )
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Roll No
                </label>
                <input
                  type="text"
                  value={editingRecord.student.rollNo}
                  disabled={!editingRecord.isNew}
                  onChange={(e) =>
                    setEditingRecord((prev) =>
                      prev
                        ? {
                            ...prev,
                            student: {
                              ...prev.student,
                              rollNo: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Division
                </label>
                <input
                  type="text"
                  value={editingRecord.student.division}
                  disabled={!editingRecord.isNew}
                  onChange={(e) =>
                    setEditingRecord((prev) =>
                      prev
                        ? {
                            ...prev,
                            student: {
                              ...prev.student,
                              division: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Batch (B1 / B2)
                </label>
                <select
                  value={editingRecord.student.batch || ''}
                  onChange={(e) =>
                    setEditingRecord((prev) =>
                      prev
                        ? {
                            ...prev,
                            student: {
                              ...prev.student,
                              batch: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold"
                >
                  <option value="">-- Select --</option>
                  <option value="B1">B1</option>
                  <option value="B2">B2</option>
                </select>
              </div>
            </div>

            <ResultTable
              rows={editComputed.rows}
              totals={editComputed.totals}
              marks={editingRecord.marks}
              unlockAll={true}
              onChangeCell={handleEditCell}
            />

            {editError && (
              <p role="alert" className="text-xs font-bold text-red-600">
                {editError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
              <EditableButtonControl
                buttonId="super_admin__cancel_edit"
                section="Super Admin Results"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setEditingRecord(null)}
                    className="h-9 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold px-4 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="super_admin__save_changes"
                section="Super Admin Results"
                defaultLabel="Save Super Admin Changes"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveAdminEdit()}
                    className="h-9 rounded-lg bg-[#0A1633] hover:bg-[#132554] text-white text-sm font-bold px-5 cursor-pointer disabled:opacity-60"
                  >
                    {savingEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Update History Modal */}
      {historyStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full p-5 space-y-4 my-auto">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Update History — {historyStudent.student.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Roll No: {historyStudent.student.rollNo} · Div:{' '}
                  {historyStudent.student.division} · Total Updates:{' '}
                  {historyStudent.updateCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                aria-label="Close history"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[420px] overflow-y-auto space-y-3 pr-1">
              {historyStudent.history.map((entry) => {
                const snap = computeTableResult(
                  normalizeMarksState(entry.marksSnapshot),
                  { unlockAll: true }
                );
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <UserCheck
                          className="w-4 h-4 text-[#0A1633]"
                          aria-hidden="true"
                        />
                        <span>
                          Update #{entry.updateNumber} · {entry.updatedBy}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{entry.updatedAt}</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600">{entry.note}</p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums">
                      {snap.rows.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-md bg-white border border-slate-200 px-2 py-1"
                        >
                          <div className="font-bold text-slate-900">
                            {r.label}: {formatNum(r.total200)}/200
                          </div>
                          <div className="text-slate-500">
                            UT1:{r.cells.ut1.numericValue} T:
                            {r.cells.terminal.numericValue} UT2:
                            {r.cells.ut2.numericValue} A:
                            {r.cells.annual.numericValue} I:
                            {r.cells.internal.numericValue}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
