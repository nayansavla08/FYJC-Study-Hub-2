import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  clearReviewedSecurityAlerts,
  deleteSecurityAlert,
  downloadSecurityAlertsCsv,
  fetchSecurityAlerts,
  fetchSecuritySettings,
  getCachedSecuritySettings,
  markSecurityAlertsReviewed,
  SECURITY_EVENT_META,
  subscribeSecurityAlerts,
  subscribeSecuritySettings,
  updateSecuritySettings,
  type SecurityAlertRecord,
  type SecuritySettings,
} from '../lib/securityAlerts';

interface AdminSecurityAlertsSectionProps {
  isAdmin: boolean;
  adminEmail?: string;
  onBack: () => void;
  onUnreadCountChange?: (count: number) => void;
}

type FilterMode = 'all' | 'unreviewed' | 'high' | 'capture' | 'exam';

function formatAlertDateTime(raw?: string | null): string {
  if (!raw) return '--';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export default function AdminSecurityAlertsSection({
  isAdmin,
  adminEmail,
  onBack,
  onUnreadCountChange,
}: AdminSecurityAlertsSectionProps) {
  const [alerts, setAlerts] = useState<SecurityAlertRecord[]>([]);
  const [settings, setSettings] = useState<SecuritySettings>(() => getCachedSecuritySettings());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [savingSetting, setSavingSetting] = useState<'watermark' | 'alerts' | null>(null);

  const loadData = useCallback(
    async (showSpinner = false) => {
      if (!isAdmin) return;
      if (showSpinner) setLoading(true);
      else setRefreshing(true);
      setError(null);

      const [alertsRes, settingsRes] = await Promise.all([
        fetchSecurityAlerts(300),
        fetchSecuritySettings(),
      ]);

      setLoading(false);
      setRefreshing(false);

      if (settingsRes.ok) {
        setSettings(settingsRes.settings);
      }

      if (alertsRes.tableMissing || settingsRes.tableMissing) {
        setTableMissing(true);
      } else {
        setTableMissing(false);
      }

      if (!alertsRes.ok) {
        if (!alertsRes.tableMissing) {
          setError(alertsRes.error || 'Unable to load security alerts.');
        }
        return;
      }

      setAlerts(alertsRes.alerts);
      const unread = alertsRes.alerts.filter((a) => !a.is_reviewed).length;
      onUnreadCountChange?.(unread);
    },
    [isAdmin, onUnreadCountChange]
  );

  useEffect(() => {
    if (!isAdmin) return;
    void loadData(true);
    const unsubAlerts = subscribeSecurityAlerts(() => {
      void loadData(false);
    });
    const unsubSettings = subscribeSecuritySettings((next) => {
      setSettings(next);
    });
    return () => {
      unsubAlerts();
      unsubSettings();
    };
  }, [isAdmin, loadData]);

  const counts = useMemo(() => {
    let unreviewed = 0;
    let high = 0;
    let capture = 0;
    let reviewed = 0;
    for (const a of alerts) {
      if (!a.is_reviewed) unreviewed++;
      else reviewed++;
      if (a.severity === 'high') high++;
      if (SECURITY_EVENT_META[a.event_type]?.category === 'capture') capture++;
    }
    return { total: alerts.length, unreviewed, high, capture, reviewed };
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filterMode === 'unreviewed' && a.is_reviewed) return false;
      if (filterMode === 'high' && a.severity !== 'high') return false;
      if (filterMode === 'capture' && SECURITY_EVENT_META[a.event_type]?.category !== 'capture') {
        return false;
      }
      if (filterMode === 'exam' && SECURITY_EVENT_META[a.event_type]?.category !== 'exam') {
        return false;
      }
      if (!q) return true;
      const meta = SECURITY_EVENT_META[a.event_type]?.label || a.event_type;
      return (
        (a.student_name || '').toLowerCase().includes(q) ||
        (a.student_email || '').toLowerCase().includes(q) ||
        (a.page_context || '').toLowerCase().includes(q) ||
        (a.details || '').toLowerCase().includes(q) ||
        meta.toLowerCase().includes(q)
      );
    });
  }, [alerts, filterMode, searchQuery]);

  const handleToggleSetting = async (field: 'watermark_enabled' | 'alerts_enabled') => {
    if (!isAdmin || savingSetting) return;
    setSavingSetting(field === 'watermark_enabled' ? 'watermark' : 'alerts');
    setFeedback(null);
    const nextVal = !settings[field];
    const res = await updateSecuritySettings({ [field]: nextVal }, adminEmail);
    setSavingSetting(null);
    if (!res.ok || !res.settings) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update setting.' });
      return;
    }
    setSettings(res.settings);
    setFeedback({
      type: 'success',
      text:
        field === 'watermark_enabled'
          ? `Student watermark turned ${nextVal ? 'ON' : 'OFF'}.`
          : `Activity monitoring turned ${nextVal ? 'ON' : 'OFF'}.`,
    });
  };

  const handleMarkReviewed = async (id: string) => {
    if (!isAdmin || busyAction) return;
    setBusyAction(`review:${id}`);
    setFeedback(null);
    const res = await markSecurityAlertsReviewed({ ids: [id] });
    setBusyAction(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to mark alert as reviewed.' });
      return;
    }
    setAlerts((prev) => {
      const next = prev.map((a) =>
        a.id === id
          ? {
              ...a,
              is_reviewed: true,
              reviewed_at: new Date().toISOString(),
              reviewed_by: adminEmail || 'Admin',
            }
          : a
      );
      onUnreadCountChange?.(next.filter((a) => !a.is_reviewed).length);
      return next;
    });
  };

  const handleMarkAllReviewed = async () => {
    if (!isAdmin || counts.unreviewed === 0 || busyAction) return;
    setBusyAction('mark_all');
    setFeedback(null);
    const res = await markSecurityAlertsReviewed({ markAll: true });
    setBusyAction(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to mark all alerts as reviewed.' });
      return;
    }
    setAlerts((prev) =>
      prev.map((a) =>
        a.is_reviewed
          ? a
          : {
              ...a,
              is_reviewed: true,
              reviewed_at: new Date().toISOString(),
              reviewed_by: adminEmail || 'Admin',
            }
      )
    );
    onUnreadCountChange?.(0);
    setFeedback({ type: 'success', text: 'All alerts marked as reviewed.' });
  };

  const handleClearReviewed = async () => {
    if (!isAdmin || counts.reviewed === 0 || busyAction) return;
    setBusyAction('clear_reviewed');
    setFeedback(null);
    const res = await clearReviewedSecurityAlerts();
    setBusyAction(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to clear reviewed alerts.' });
      return;
    }
    setAlerts((prev) => prev.filter((a) => !a.is_reviewed));
    setFeedback({ type: 'success', text: 'Reviewed alerts cleared.' });
  };

  const handleDeleteAlert = async (id: string) => {
    if (!isAdmin || busyAction) return;
    setBusyAction(`del:${id}`);
    setFeedback(null);
    const res = await deleteSecurityAlert(id);
    setBusyAction(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to delete alert.' });
      return;
    }
    setAlerts((prev) => {
      const next = prev.filter((a) => a.id !== id);
      onUnreadCountChange?.(next.filter((a) => !a.is_reviewed).length);
      return next;
    });
  };

  if (!isAdmin) return null;

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer shrink-0"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0" />
              <span className="truncate">Security Alerts</span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                ADMIN ONLY
              </span>
            </h2>
            <p className="text-[12px] text-[#64748B] dark:text-slate-300 mt-0.5">
              Silent monitoring of screenshot shortcuts, print/save attempts, DevTools, and unusual tab switches. Students never see these alerts.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData(false)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => downloadSecurityAlertsCsv(filteredAlerts)}
            disabled={filteredAlerts.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Migration Notice if table missing */}
      {tableMissing && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-4 py-3 text-[12.5px] font-medium text-amber-900 dark:text-amber-200 flex items-start gap-2.5 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Setup required:</strong> Run{' '}
            <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono text-[11.5px]">
              supabase/migrations/20261219_054_security_alerts_and_monitoring.sql
            </code>{' '}
            in your Supabase SQL Editor to activate Admin-only Security Alerts and dynamic watermark settings.
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-[12.5px] font-medium text-red-700 dark:text-red-300 shrink-0">
          {error}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border shrink-0 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Summary + Live Controls */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 shrink-0">
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3">
          <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            Total Alerts
          </div>
          <div className="text-[20px] font-extrabold text-[#0F172A] dark:text-white mt-0.5">
            {counts.total}
          </div>
        </div>
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 p-3">
          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
            Unreviewed
          </div>
          <div className="text-[20px] font-extrabold text-rose-700 dark:text-rose-200 mt-0.5">
            {counts.unreviewed}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 p-3">
          <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            High Severity
          </div>
          <div className="text-[20px] font-extrabold text-amber-800 dark:text-amber-200 mt-0.5">
            {counts.high}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleToggleSetting('watermark_enabled')}
          disabled={savingSetting !== null || tableMissing}
          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${
            settings.watermark_enabled
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800'
              : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            <span>Student Watermark</span>
            {settings.watermark_enabled ? (
              <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
          <div
            className={`text-[14px] font-extrabold mt-1 ${
              settings.watermark_enabled
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {savingSetting === 'watermark'
              ? 'Updating...'
              : settings.watermark_enabled
              ? 'ON'
              : 'OFF'}
          </div>
        </button>
        <button
          type="button"
          onClick={() => void handleToggleSetting('alerts_enabled')}
          disabled={savingSetting !== null || tableMissing}
          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${
            settings.alerts_enabled
              ? 'bg-violet-50 dark:bg-violet-950/35 border-violet-200 dark:border-violet-800'
              : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            <span>Silent Alerts</span>
            <ShieldCheck
              className={`w-3.5 h-3.5 ${
                settings.alerts_enabled
                  ? 'text-[#7C3AED] dark:text-violet-300'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`text-[14px] font-extrabold mt-1 ${
              settings.alerts_enabled
                ? 'text-[#7C3AED] dark:text-violet-300'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {savingSetting === 'alerts'
              ? 'Updating...'
              : settings.alerts_enabled
              ? 'ON'
              : 'OFF'}
          </div>
        </button>
      </div>

      {/* Filters, Search & Bulk Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as FilterMode, label: 'All' },
            { id: 'unreviewed' as FilterMode, label: `Unreviewed (${counts.unreviewed})` },
            { id: 'high' as FilterMode, label: `High (${counts.high})` },
            { id: 'capture' as FilterMode, label: `Screenshots / Print (${counts.capture})` },
            { id: 'exam' as FilterMode, label: 'Tab Switches / Exam' },
          ].map((f) => {
            const active = filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                    : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-slate-200 border-[#E2E8F0] dark:border-[#253066] hover:border-[#7C3AED]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, page, event..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] text-[#0F172A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          {counts.unreviewed > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllReviewed()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A2463] hover:bg-[#161F4D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-60"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{busyAction === 'mark_all' ? 'Marking...' : 'Mark All Reviewed'}</span>
            </button>
          )}
          {counts.reviewed > 0 && (
            <button
              type="button"
              onClick={() => void handleClearReviewed()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 text-[11.5px] font-bold cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Reviewed</span>
            </button>
          )}
        </div>
      </div>

      {/* Honest Browser Limitation Note */}
      <div className="rounded-xl bg-slate-50 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2 text-[11.5px] text-[#64748B] dark:text-slate-300 shrink-0">
        <strong>Note:</strong> Tab switches and window focus changes can happen accidentally (e.g., incoming calls or notifications) — review patterns before taking action. OS-level screen recorders and external cameras cannot be detected by web browsers, so keeping the <strong>Student Watermark</strong> ON helps identify any leaked capture.
      </div>

      {/* Alerts List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#64748B] dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED]" />
          <span>Loading security alerts...</span>
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center space-y-1.5">
          <ShieldCheck className="w-7 h-7 text-emerald-500 mx-auto" />
          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            No matching alerts
          </div>
          <p className="text-[12px] text-[#64748B] dark:text-slate-300">
            {alerts.length === 0
              ? 'Any suspicious shortcut, capture attempt, or rapid tab switching by students will appear here silently.'
              : 'Try changing the filter or search query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredAlerts.map((alert) => {
            const meta = SECURITY_EVENT_META[alert.event_type] || {
              label: alert.event_type,
              category: 'action',
            };
            const sevClass =
              alert.severity === 'high'
                ? 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
                : alert.severity === 'medium'
                ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
                : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#1B2559] dark:text-slate-200 dark:border-[#2A356B]';

            return (
              <div
                key={alert.id}
                className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  alert.is_reviewed
                    ? 'bg-[#F8FAFC] dark:bg-[#10173D]/70 border-[#E2E8F0] dark:border-[#232D61] opacity-80'
                    : 'bg-white dark:bg-[#161F4D] border-rose-200/80 dark:border-rose-900/70 shadow-xs'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${sevClass}`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                      {meta.label}
                    </span>
                    {!alert.is_reviewed && (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold bg-rose-600 text-white uppercase">
                        New
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[#334155] dark:text-slate-200 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-bold">{alert.student_name || 'Student'}</span>
                    {alert.student_email && (
                      <span className="text-[#64748B] dark:text-slate-400">
                        ({alert.student_email})
                      </span>
                    )}
                    {alert.page_context && (
                      <span className="text-[#7C3AED] dark:text-violet-300 font-semibold">
                        • {alert.page_context}
                      </span>
                    )}
                  </div>
                  {alert.details && (
                    <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                      {alert.details}
                    </div>
                  )}
                  <div className="text-[11px] text-[#94A3B8] dark:text-slate-400">
                    {formatAlertDateTime(alert.created_at)}
                    {alert.is_reviewed && alert.reviewed_by
                      ? ` • Reviewed by ${alert.reviewed_by}`
                      : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!alert.is_reviewed && (
                    <button
                      type="button"
                      onClick={() => void handleMarkReviewed(alert.id)}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Reviewed</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteAlert(alert.id)}
                    disabled={busyAction !== null}
                    aria-label="Delete alert"
                    className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-rose-600 dark:text-rose-300 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
