import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminStudentLicenseRecord,
  LicenseAuditLogRecord,
} from '../types/license';
import {
  approveStudentLicense,
  DEFAULT_LICENSE_VALID_TILL,
  fetchAdminStudentLicenses,
  fetchLicenseAuditLogs,
  formatLicenseValidityDisplay,
  rejectStudentLicense,
  updateStudentLicense,
} from '../lib/license';
import {
  syncBlockedStudentStorageEntry,
} from '../lib/blockedStudents';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminLicensePanelProps {
  onBackToDashboard: () => void;
  onSyncStudentStatus?: () => void;
}

export function AdminLicensePanel({
  onBackToDashboard,
  onSyncStudentStatus,
}: AdminLicensePanelProps) {
  const [records, setRecords] = useState<AdminStudentLicenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED'
  >('ALL');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [editingValidTillId, setEditingValidTillId] = useState<string | null>(null);
  const [validTillDraft, setValidTillDraft] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<LicenseAuditLogRecord[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const loadLicenses = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminStudentLicenses();
    if (res.ok) {
      setRecords(res.records);
      setMigrationRequired(Boolean(res.migrationRequired));
    } else if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
    setLoading(false);
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    const res = await fetchLicenseAuditLogs();
    if (res.ok) {
      setAuditLogs(res.logs);
    }
    setAuditLoading(false);
  }, []);

  useEffect(() => {
    void loadLicenses();
  }, [loadLicenses]);

  const counts = useMemo(() => {
    const out = { all: records.length, awaiting: 0, activated: 0, rejected: 0, deactivated: 0 };
    for (const r of records) {
      if (r.status === 'AWAITING') out.awaiting += 1;
      else if (r.status === 'ACTIVATED') out.activated += 1;
      else if (r.status === 'REJECTED') out.rejected += 1;
      else if (r.status === 'DEACTIVATED') out.deactivated += 1;
    }
    return out;
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.rollNo.toLowerCase().includes(q) ||
        item.division.toLowerCase().includes(q) ||
        item.licenseKey.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const handleApprove = async (item: AdminStudentLicenseRecord) => {
    setFeedback(null);
    setActionBusyId(item.studentId);
    const res = await approveStudentLicense(item.studentId);
    setActionBusyId(null);

    if (res.ok && res.license) {
      const lic = res.license;
      void syncBlockedStudentStorageEntry({
        id: item.studentId,
        email: item.email,
        blocked: false,
      });
      setRecords((prev) =>
        prev.map((row) =>
          row.studentId === item.studentId
            ? {
                ...row,
                status: 'ACTIVATED',
                approvalStatus: 'approved',
                isBlocked: false,
                licenseKey: lic.licenseKey,
                validTill: lic.validTill,
                approvedAt: lic.approvedAt || row.approvedAt,
                updatedAt: lic.updatedAt || row.updatedAt,
              }
            : row
        )
      );
      setFeedback({
        type: 'success',
        text: `License approved & activated for ${item.name}.`,
      });
      onSyncStudentStatus?.();
      if (auditOpen) void loadAuditLogs();
      void loadLicenses();
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to approve student license.',
      });
    }
  };

  const handleReject = async (item: AdminStudentLicenseRecord) => {
    setFeedback(null);
    setActionBusyId(item.studentId);
    const res = await rejectStudentLicense(item.studentId);
    setActionBusyId(null);

    if (res.ok) {
      setRecords((prev) =>
        prev.map((row) =>
          row.studentId === item.studentId
            ? {
                ...row,
                status: 'REJECTED',
                approvalStatus: 'rejected',
                licenseKey: '',
                validTill: '',
              }
            : row
        )
      );
      setFeedback({
        type: 'success',
        text: `License rejected and key cleared for ${item.name}.`,
      });
      onSyncStudentStatus?.();
      if (auditOpen) void loadAuditLogs();
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to reject student license.',
      });
    }
  };

  const handleStatusDropdownChange = async (
    item: AdminStudentLicenseRecord,
    nextStatus: 'AWAITING' | 'ACTIVATED' | 'DEACTIVATED'
  ) => {
    setFeedback(null);
    setActionBusyId(item.studentId);
    const res = await updateStudentLicense(item.studentId, {
      status: nextStatus,
      validTill: nextStatus === 'ACTIVATED' ? DEFAULT_LICENSE_VALID_TILL : undefined,
    });

    if (res.ok && res.license) {
      await syncBlockedStudentStorageEntry({
        id: item.studentId,
        email: item.email,
        blocked: nextStatus === 'DEACTIVATED',
      });
      setActionBusyId(null);

      const lic = res.license;
      setRecords((prev) =>
        prev.map((row) =>
          row.studentId === item.studentId
            ? {
                ...row,
                status: lic.status,
                approvalStatus:
                  nextStatus === 'ACTIVATED'
                    ? 'approved'
                    : nextStatus === 'AWAITING'
                    ? 'pending'
                    : row.approvalStatus,
                isBlocked: nextStatus === 'DEACTIVATED',
                licenseKey: lic.status === 'ACTIVATED' ? lic.licenseKey : '',
                validTill:
                  lic.status === 'ACTIVATED'
                    ? formatLicenseValidityDisplay(lic.validTill) ||
                      DEFAULT_LICENSE_VALID_TILL
                    : '',
                updatedAt: lic.updatedAt || row.updatedAt,
              }
            : row
        )
      );
      setFeedback({
        type: 'success',
        text: `License status updated for ${item.name}.`,
      });
      onSyncStudentStatus?.();
      if (auditOpen) void loadAuditLogs();
      void loadLicenses();
    } else {
      setActionBusyId(null);
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update license status.',
      });
    }
  };

  const handleSaveValidTill = async (item: AdminStudentLicenseRecord) => {
    const trimmed = validTillDraft.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Please enter a Valid Till date.' });
      return;
    }

    setFeedback(null);
    setActionBusyId(item.studentId);
    const res = await updateStudentLicense(item.studentId, { validTill: trimmed });
    setActionBusyId(null);

    if (res.ok && res.license) {
      const lic = res.license;
      setRecords((prev) =>
        prev.map((row) =>
          row.studentId === item.studentId
            ? {
                ...row,
                validTill: lic.validTill,
                updatedAt: lic.updatedAt || row.updatedAt,
              }
            : row
        )
      );
      setEditingValidTillId(null);
      setValidTillDraft('');
      setFeedback({
        type: 'success',
        text: `Updated Valid Till to "${lic.validTill}" for ${item.name}.`,
      });
      if (auditOpen) void loadAuditLogs();
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update Valid Till.',
      });
    }
  };

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
              FYJC Study Hub / License
            </div>
            <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white leading-tight">
              Student Licenses Management
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <EditableButtonControl
            buttonId={
              auditOpen ? 'admin_license__hide_audit' : 'admin_license__show_audit'
            }
            section="License Management"
            defaultLabel={auditOpen ? 'Hide Audit Log' : 'License Audit Log'}
          >
            {(label) => (
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !auditOpen;
                  setAuditOpen(nextOpen);
                  if (nextOpen) void loadAuditLogs();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId="admin_license__refresh"
            section="License Management"
            defaultLabel="Refresh"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => void loadLicenses()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#7C3AED] ${loading ? 'animate-spin' : ''}`} />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>

      {migrationRequired && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 px-3.5 py-2.5 text-[12px] font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2 shrink-0">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            License tables (`student_licenses` &amp; `license_audit_logs`) are not yet present in Supabase. Run the provided License SQL migration in Supabase SQL Editor to enable Approve, AI Key Generation, and Edit Valid Till.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2 text-[12.5px] font-semibold border shrink-0 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Search & Status Filter Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student name, email, roll no, or license key..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', baseLabel: 'All', count: counts.all },
              { id: 'AWAITING', baseLabel: 'Awaiting', count: counts.awaiting },
              { id: 'ACTIVATED', baseLabel: 'Activated', count: counts.activated },
              { id: 'DEACTIVATED', baseLabel: 'Deactivated', count: counts.deactivated },
              { id: 'REJECTED', baseLabel: 'Rejected', count: counts.rejected },
            ] as const
          ).map((tab) => (
            <EditableButtonControl
              key={tab.id}
              buttonId={`admin_license__filter_${tab.id.toLowerCase()}`}
              section="License Management"
              defaultLabel={tab.baseLabel}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300 hover:border-[#7C3AED]'
                  }`}
                >
                  {label} ({tab.count})
                </button>
              )}
            </EditableButtonControl>
          ))}
        </div>
      </div>

      {/* Audit Logs Drawer */}
      {auditOpen && (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 space-y-2 max-h-48 overflow-y-auto shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#0F172A] dark:text-white">
              License Audit Log
            </span>
            <EditableButtonControl
              buttonId="admin_license__refresh_logs"
              section="License Management"
              defaultLabel="Refresh Logs"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void loadAuditLogs()}
                  className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
          {auditLoading ? (
            <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
              Loading audit logs...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
              No license actions recorded yet.
            </div>
          ) : (
            <div className="space-y-1">
              {auditLogs.slice(0, 30).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-bold uppercase text-[#7C3AED] mr-1.5">
                      [{log.action}]
                    </span>
                    <span className="font-semibold text-[#0F172A] dark:text-white">
                      {log.targetStudentName}
                    </span>
                    <span className="text-[#64748B] dark:text-slate-300 ml-1.5">
                      — {log.details}
                    </span>
                  </div>
                  <span className="text-[#64748B] dark:text-slate-400 tabular-nums shrink-0">
                    {log.adminEmail} • {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Students License Table */}
      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-[#E2E8F0] dark:border-[#253066]">
        {loading ? (
          <div className="py-10 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            Loading student licenses...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No student licenses found.
          </div>
        ) : (
          <table className="w-full min-w-[860px] text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#253066]">
              <tr className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-300">
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">License Status</th>
                <th className="py-2.5 px-3">License Key</th>
                <th className="py-2.5 px-3">Valid Till</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
              {filteredRecords.map((item) => {
                const isBusy = actionBusyId === item.studentId;
                const isEditingValidTill = editingValidTillId === item.studentId;
                const showDashes =
                  item.status !== 'ACTIVATED' || !item.licenseKey;
                const dropdownValue: 'AWAITING' | 'ACTIVATED' | 'DEACTIVATED' =
                  item.status === 'ACTIVATED'
                    ? 'ACTIVATED'
                    : item.status === 'DEACTIVATED' || item.status === 'REJECTED'
                    ? 'DEACTIVATED'
                    : 'AWAITING';

                return (
                  <tr
                    key={item.studentId}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#161F4D]/60 transition-colors"
                  >
                    <td className="py-2.5 px-3 align-middle">
                      <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 break-all">
                        {item.email}
                      </div>
                      <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                        {[
                          item.division ? `Div ${item.division}` : null,
                          item.rollNo ? `Roll ${item.rollNo}` : null,
                          item.profileCompleted ? 'Profile Saved' : 'Profile Pending',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <select
                        aria-label={`License Status for ${item.name}`}
                        disabled={isBusy}
                        value={dropdownValue}
                        onChange={(e) =>
                          void handleStatusDropdownChange(
                            item,
                            e.target.value as 'AWAITING' | 'ACTIVATED' | 'DEACTIVATED'
                          )
                        }
                        className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED] disabled:opacity-50 ${
                          dropdownValue === 'ACTIVATED'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : dropdownValue === 'DEACTIVATED'
                            ? 'bg-red-100 dark:bg-red-950/60 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <option value="AWAITING">Awaiting</option>
                        <option value="ACTIVATED">Activated</option>
                        <option value="DEACTIVATED">Deactivated</option>
                      </select>
                    </td>

                    <td className="py-2.5 px-3 align-middle">
                      <span className="font-mono tabular-nums whitespace-nowrap text-[12.5px] font-semibold tracking-wider text-[#0F172A] dark:text-white">
                        {showDashes ? '----' : item.licenseKey}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      {isEditingValidTill && item.status === 'ACTIVATED' ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={validTillDraft}
                            onChange={(e) => setValidTillDraft(e.target.value)}
                            placeholder="10 April 2027"
                            className="w-36 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveValidTill(item)}
                            className="p-1.5 rounded-lg bg-[#16A34A] text-white cursor-pointer disabled:opacity-50"
                            aria-label="Save Valid Till"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingValidTillId(null);
                              setValidTillDraft('');
                            }}
                            className="p-1.5 rounded-lg bg-slate-200 dark:bg-[#1E293B] text-[#0F172A] dark:text-white cursor-pointer"
                            aria-label="Cancel edit Valid Till"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-200 tabular-nums">
                            {item.status !== 'ACTIVATED' || !item.validTill
                              ? '----'
                              : `Valid till ${item.validTill}`}
                          </span>
                          {item.status === 'ACTIVATED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingValidTillId(item.studentId);
                                setValidTillDraft(item.validTill || '10 April 2027');
                              }}
                              className="p-1 rounded-md text-[#7C3AED] hover:bg-purple-50 dark:hover:bg-[#7C3AED]/20 cursor-pointer"
                              title="Edit Valid Till"
                              aria-label="Edit Valid Till"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 align-middle text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {(item.status === 'AWAITING' || item.status === 'REJECTED') && (
                          <EditableButtonControl
                            buttonId="admin_license__approve"
                            section="License Management"
                            defaultLabel="Approve"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleApprove(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isBusy ? 'Activating...' : label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}

                        {item.status === 'ACTIVATED' && (
                          <EditableButtonControl
                            buttonId="admin_license__deactivate"
                            section="License Management"
                            defaultLabel="Deactivate"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusDropdownChange(item, 'DEACTIVATED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}

                        {item.status === 'DEACTIVATED' && (
                          <EditableButtonControl
                            buttonId="admin_license__activate"
                            section="License Management"
                            defaultLabel="Activate"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusDropdownChange(item, 'ACTIVATED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}

                        {item.status !== 'REJECTED' && (
                          <EditableButtonControl
                            buttonId="admin_license__reject"
                            section="License Management"
                            defaultLabel="Reject"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReject(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

export default AdminLicensePanel;
