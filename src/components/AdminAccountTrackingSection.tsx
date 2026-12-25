import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Download,
  History,
  Laptop,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Users,
  X,
} from 'lucide-react';
import {
  buildTrackedAccountSummaries,
  fetchAdminAccountTracking,
  forceLogoutStudentAllDevices,
  isTrackingRowOnlineNow,
  subscribeLoginTracking,
  type LoginTrackingRecord,
  type TrackedAccountSummary,
  type TrackedDeviceType,
} from '../lib/accountTracking';
import type { StudentProfile } from '../lib/supabase';
import { downloadAccountTrackingExcel } from '../utils/accountTrackingExcelExport';

interface AdminAccountTrackingSectionProps {
  isAdmin: boolean;
  onBack: () => void;
}

type TrackingFilterMode = 'all' | 'online' | 'multi_device';
type TrackingSortMode = 'latest_login' | 'active_devices' | 'total_logins' | 'name';

function formatTrackingDateTime(raw?: string | null): string {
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

function DeviceTypeIcon({ type }: { type: TrackedDeviceType }) {
  if (type === 'Mobile') return <Smartphone className="w-3.5 h-3.5 shrink-0" />;
  if (type === 'Tablet') return <Tablet className="w-3.5 h-3.5 shrink-0" />;
  return <Laptop className="w-3.5 h-3.5 shrink-0" />;
}

export default function AdminAccountTrackingSection({
  isAdmin,
  onBack,
}: AdminAccountTrackingSectionProps) {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [logs, setLogs] = useState<LoginTrackingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<TrackingFilterMode>('all');
  const [sortMode, setSortMode] = useState<TrackingSortMode>('latest_login');

  const [historyAccount, setHistoryAccount] = useState<TrackedAccountSummary | null>(null);
  const [loggingOutId, setLoggingOutId] = useState<string | null>(null);

  const loadTracking = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);

    const res = await fetchAdminAccountTracking();
    if (res.ok) {
      setStudents(res.students);
      setLogs(res.logs);
      setTableMissing(Boolean(res.tableMissing));
      setError(null);
      const localNow = Date.now();
      const parsedServerNow = res.serverNow ? new Date(res.serverNow).getTime() : NaN;
      if (Number.isFinite(parsedServerNow)) {
        setServerClockOffsetMs(parsedServerNow - localNow);
      }
      setLastUpdatedAt(res.serverNow || new Date(localNow).toISOString());
      setNowTick(localNow);
    } else if (res.error) {
      setError(res.error);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadTracking(true);

    const unsubscribe = subscribeLoginTracking(() => {
      void loadTracking(false);
    });

    const autoRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadTracking(false);
      }
    }, 60_000);

    const tickTimer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 15_000);

    return () => {
      unsubscribe();
      window.clearInterval(autoRefreshTimer);
      window.clearInterval(tickTimer);
    };
  }, [isAdmin, loadTracking]);

  const effectiveNowMs = nowTick + serverClockOffsetMs;

  const allAccounts = useMemo(
    () => buildTrackedAccountSummaries(students, logs, effectiveNowMs),
    [students, logs, effectiveNowMs]
  );

  // Keep open Full History modal synchronized with live updates
  const activeHistoryAccount = useMemo(() => {
    if (!historyAccount) return null;
    return (
      allAccounts.find((a) => a.userId === historyAccount.userId) || historyAccount
    );
  }, [allAccounts, historyAccount]);

  const counts = useMemo(() => {
    let onlineCount = 0;
    let activeTodayCount = 0;
    let multiDeviceCount = 0;
    let ipMismatchCount = 0;
    for (const acc of allAccounts) {
      if (acc.isOnlineNow) onlineCount += 1;
      if (acc.isActiveToday) activeTodayCount += 1;
      if (acc.isMultiDeviceLogin) multiDeviceCount += 1;
      if (acc.hasIpOrLocationMismatch) ipMismatchCount += 1;
    }
    return {
      total: allAccounts.length,
      online: onlineCount,
      activeToday: activeTodayCount,
      multiDevice: multiDeviceCount,
      ipMismatch: ipMismatchCount,
    };
  }, [allAccounts]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allAccounts.filter((acc) => {
      if (filterMode === 'online' && !acc.isOnlineNow) return false;
      if (filterMode === 'multi_device' && !acc.isMultiDeviceLogin) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.rollNo.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.phone.toLowerCase().includes(q) ||
        acc.distinctIps.some((ip) => ip.toLowerCase().includes(q)) ||
        acc.distinctLocations.some((loc) => loc.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'active_devices') {
        if (b.activeDevicesCount !== a.activeDevicesCount) {
          return b.activeDevicesCount - a.activeDevicesCount;
        }
      } else if (sortMode === 'total_logins') {
        if (b.totalLoginsCount !== a.totalLoginsCount) {
          return b.totalLoginsCount - a.totalLoginsCount;
        }
      } else if (sortMode === 'name') {
        return a.name.localeCompare(b.name);
      }

      const aTime = a.latestLoginAt ? new Date(a.latestLoginAt).getTime() : 0;
      const bTime = b.latestLoginAt ? new Date(b.latestLoginAt).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return a.name.localeCompare(b.name);
    });
  }, [allAccounts, filterMode, searchQuery, sortMode]);

  if (!isAdmin) return null;

  const handleForceLogoutAll = async (account: TrackedAccountSummary) => {
    if (loggingOutId) return;
    setLoggingOutId(account.userId);
    setFeedback(null);
    const res = await forceLogoutStudentAllDevices(account.userId);
    setLoggingOutId(null);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || `Unable to log out ${account.name}.`,
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `${account.name} has been logged out from all devices (${
        res.terminatedCount ?? 0
      } active session(s) closed).`,
    });
    await loadTracking(false);
  };

  return (
    <section
      aria-label="Account Tracking"
      className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto touch-scroll-smooth"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] sm:text-[18px] font-bold text-[#0F172A] dark:text-white truncate">
                Account Tracking
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE
              </span>
            </div>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">
              Live device, IP & location monitoring for Approved + Active license accounts (1 Account = 1 Device policy)
              {lastUpdatedAt ? ` • Updated ${formatTrackingDateTime(lastUpdatedAt)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTracking(false)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Live'}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadAccountTrackingExcel(filteredAndSorted)}
            disabled={filteredAndSorted.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Excel / Export to Excel</span>
          </button>
        </div>
      </div>

      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            <span>Active Approved Accounts</span>
            <Users className="w-4 h-4 text-[#7C3AED]" />
          </div>
          <div className="mt-1 text-[22px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
            {counts.total}
          </div>
          <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
            License Active & Approved only
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <span>Online Now (Live)</span>
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-1 text-[22px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {counts.online}
          </div>
          <div className="text-[10.5px] text-emerald-600/90 dark:text-emerald-400">
            Currently online users
          </div>
        </div>

        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
            <span>Total Active Today</span>
            <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-1 text-[22px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
            {counts.activeToday}
          </div>
          <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
            Logged in or active today
          </div>
        </div>

        <div
          className={`rounded-xl p-3 border ${
            counts.multiDevice > 0
              ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700'
              : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
          }`}
        >
          <div
            className={`flex items-center justify-between text-[11px] font-semibold ${
              counts.multiDevice > 0
                ? 'text-red-700 dark:text-red-300'
                : 'text-[#64748B] dark:text-slate-300'
            }`}
          >
            <span>Multiple Device Logins</span>
            <ShieldAlert
              className={`w-4 h-4 ${
                counts.multiDevice > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`mt-1 text-[22px] font-extrabold tabular-nums ${
              counts.multiDevice > 0
                ? 'text-red-700 dark:text-red-300'
                : 'text-[#0F172A] dark:text-white'
            }`}
          >
            {counts.multiDevice}
          </div>
          <div
            className={`text-[10.5px] ${
              counts.multiDevice > 0
                ? 'text-red-600 dark:text-red-300 font-semibold'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {counts.multiDevice > 0 ? 'Shared login suspected' : 'No shared logins now'}
          </div>
        </div>

        <div
          className={`rounded-xl p-3 border ${
            counts.ipMismatch > 0
              ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700'
              : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
          }`}
        >
          <div
            className={`flex items-center justify-between text-[11px] font-semibold ${
              counts.ipMismatch > 0
                ? 'text-red-700 dark:text-red-300'
                : 'text-[#64748B] dark:text-slate-300'
            }`}
          >
            <span>Different IP / Location</span>
            <MapPin
              className={`w-4 h-4 ${
                counts.ipMismatch > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`mt-1 text-[22px] font-extrabold tabular-nums ${
              counts.ipMismatch > 0
                ? 'text-red-700 dark:text-red-300'
                : 'text-[#0F172A] dark:text-white'
            }`}
          >
            {counts.ipMismatch}
          </div>
          <div
            className={`text-[10.5px] ${
              counts.ipMismatch > 0
                ? 'text-red-600 dark:text-red-300 font-semibold'
                : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {counts.ipMismatch > 0 ? 'Accounts with IP/City changes' : 'All IPs/Locations consistent'}
          </div>
        </div>
      </div>

      {/* Missing SQL Table Notice */}
      {tableMissing && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/35 p-3 text-[12px] text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Database setup required:</strong> Please run migration{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono text-[11px]">
              supabase/migrations/20261218_047_account_tracking_complete_fix.sql
            </code>{' '}
            in your Supabase SQL Editor to store permanent login/logout history in{' '}
            <code className="font-mono text-[11px]">login_tracking</code>.
          </div>
        </div>
      )}

      {/* Feedback / Error Banners */}
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-[12.5px] font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-700 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/35 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-700 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Student Name, Roll Number, Email, Mobile, IP or City..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer transition-colors ${
              filterMode === 'all'
                ? 'bg-[#7C3AED] text-white'
                : 'bg-white dark:bg-[#10173D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#2A356B]'
            }`}
          >
            All Active Users ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('online')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer transition-colors ${
              filterMode === 'online'
                ? 'bg-emerald-600 text-white'
                : 'bg-white dark:bg-[#10173D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#2A356B]'
            }`}
          >
            Online Now ({counts.online})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('multi_device')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer transition-colors ${
              filterMode === 'multi_device'
                ? 'bg-red-600 text-white'
                : counts.multiDevice > 0
                ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700'
                : 'bg-white dark:bg-[#10173D] text-[#0F172A] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#2A356B]'
            }`}
          >
            Multiple Device Login ({counts.multiDevice})
          </button>

          <select
            aria-label="Sort tracked accounts"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as TrackingSortMode)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
          >
            <option value="latest_login">Sort: Latest Login Time</option>
            <option value="active_devices">Sort: Active Devices</option>
            <option value="total_logins">Sort: Total Logins</option>
            <option value="name">Sort: Student Name</option>
          </select>
        </div>
      </div>

      {/* Live Tracking Table */}
      <div className="flex-1 min-h-0 rounded-xl border border-[#E2E8F0] dark:border-[#253066] overflow-auto touch-scroll-smooth">
        {loading ? (
          <div className="p-8 flex flex-col items-center justify-center gap-2 text-[#64748B] dark:text-slate-300">
            <div className="w-7 h-7 rounded-full border-3 border-[#7C3AED] border-t-transparent animate-spin" />
            <span className="text-[12.5px] font-medium">Loading live account tracking...</span>
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No Active Approved accounts match the current filter.
          </div>
        ) : (
          <table className="w-full min-w-[1160px] text-left border-collapse text-[12px]">
            <thead className="bg-[#1E1B4B] text-white sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">Student & Status</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">Devices (Total / Live)</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">Device & Browser Details</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">IP Address & Location</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">Login & Logout Time</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap">Live Status</th>
                <th className="px-3 py-2.5 font-bold whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
              {filteredAndSorted.map((acc) => {
                const latest = acc.latestLog;
                const displayDevices =
                  acc.activeLogs.length > 0
                    ? acc.activeLogs
                    : latest
                    ? [latest]
                    : [];

                const isRedFlagged =
                  acc.isMultiDeviceLogin || acc.hasConcurrentLocationMismatch;

                return (
                  <tr
                    key={acc.userId}
                    className={`transition-colors ${
                      isRedFlagged
                        ? 'bg-red-50/75 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/45'
                        : 'bg-white dark:bg-[#11183C] hover:bg-[#F8FAFC] dark:hover:bg-[#161F4D]/70'
                    }`}
                  >
                    {/* Student Info & Badges */}
                    <td className="px-3 py-3 align-top">
                      <div className="font-bold text-[13px] text-[#0F172A] dark:text-white">
                        {acc.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-300 mt-0.5">
                        Roll No: <strong className="text-[#0F172A] dark:text-white">{acc.rollNo}</strong>
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate max-w-[210px]">
                        {acc.email || '--'}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                        Mobile: <strong className="text-[#0F172A] dark:text-slate-200">{acc.phone || '--'}</strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          License: Active
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[10px] font-bold">
                          Approved
                        </span>
                      </div>
                      {acc.isMultiDeviceLogin && (
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10.5px] font-extrabold shadow-sm">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Multiple Device Login - Shared Login Suspected
                        </div>
                      )}
                      {acc.hasConcurrentLocationMismatch && (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-700 text-white text-[10.5px] font-extrabold shadow-sm">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Different Locations Active Simultaneously
                        </div>
                      )}
                    </td>

                    {/* Total Devices / Active Devices / Total Logins */}
                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      <div className="space-y-1">
                        <div className="text-[11.5px] text-[#475569] dark:text-slate-300">
                          Total Devices:{' '}
                          <strong className="text-[#0F172A] dark:text-white tabular-nums">
                            {acc.totalDevicesCount}
                          </strong>
                        </div>
                        <div
                          className={`text-[11.5px] font-bold tabular-nums ${
                            acc.isMultiDeviceLogin
                              ? 'text-red-700 dark:text-red-300'
                              : acc.activeDevicesCount > 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          Active Devices Now: {acc.activeDevicesCount}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                          Total Logins: <strong className="text-[#0F172A] dark:text-white">{acc.totalLoginsCount}</strong>
                        </div>
                      </div>
                    </td>

                    {/* Device Details */}
                    <td className="px-3 py-3 align-top">
                      {displayDevices.length === 0 ? (
                        <span className="text-[11.5px] text-[#94A3B8]">No login recorded yet</span>
                      ) : (
                        <div className="space-y-1.5 max-w-[230px]">
                          {displayDevices.slice(0, 3).map((d) => (
                            <div
                              key={d.id || d.session_token}
                              className="rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] px-2 py-1"
                            >
                              <div className="flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-white text-[11.5px]">
                                <DeviceTypeIcon type={d.device_type} />
                                <span>{d.device_type}</span>
                                <span className="text-[#64748B] dark:text-slate-400 font-normal">
                                  • {d.browser || '--'}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-[#475569] dark:text-slate-300 truncate">
                                {d.device_name || '--'}
                              </div>
                            </div>
                          ))}
                          {displayDevices.length > 3 && (
                            <div className="text-[10.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                              +{displayDevices.length - 3} more active device(s)
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* IP Address & Location (RED when different across same account) */}
                    <td className="px-3 py-3 align-top">
                      {acc.distinctIps.length === 0 && !latest ? (
                        <span className="text-[11.5px] text-[#94A3B8]">--</span>
                      ) : (
                        <div
                          className={`rounded-lg p-2 border max-w-[230px] ${
                            acc.hasIpOrLocationMismatch
                              ? 'bg-red-100/90 dark:bg-red-950/60 border-red-400 dark:border-red-700 text-red-900 dark:text-red-200'
                              : 'bg-[#F8FAFC] dark:bg-[#161F4D]/60 border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-slate-200'
                          }`}
                        >
                          <div className="text-[11px] font-mono font-bold break-all">
                            IP: {acc.distinctIps.join(', ') || latest?.ip_address || '--'}
                          </div>
                          <div className="flex items-start gap-1 mt-1 text-[11px]">
                            <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>
                              {acc.distinctLocations.join(' | ') || latest?.location || '--'}
                            </span>
                          </div>
                          {acc.hasIpOrLocationMismatch && (
                            <div className="mt-1 text-[10px] font-extrabold text-red-700 dark:text-red-300 uppercase tracking-wide">
                              Different IP / Location Detected
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Login, Last Active & Logout Time */}
                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      <div className="space-y-1 text-[11px]">
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400">Login: </span>
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {formatTrackingDateTime(acc.latestLoginAt)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400">Last Active: </span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {formatTrackingDateTime(acc.lastSeenAt)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400">Logout: </span>
                          <span className="font-semibold text-[#475569] dark:text-slate-300">
                            {formatTrackingDateTime(acc.latestLogoutAt)}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Live Status */}
                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      {acc.isOnlineNow ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-extrabold">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Online Now
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                          <span className="w-2 h-2 rounded-full bg-slate-400" />
                          Offline
                        </span>
                      )}
                    </td>

                    {/* Admin Actions */}
                    <td className="px-3 py-3 align-top whitespace-nowrap text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryAccount(acc)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                        >
                          <History className="w-3 h-3 text-[#7C3AED]" />
                          <span>View Full History</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleForceLogoutAll(acc)}
                          disabled={loggingOutId === acc.userId || !acc.isOnlineNow}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>
                            {loggingOutId === acc.userId
                              ? 'Logging Out...'
                              : 'Logout All Devices'}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* View Full History Modal */}
      {activeHistoryAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Login History - ${activeHistoryAccount.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
          onClick={() => setHistoryAccount(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#2A356B] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[#E2E8F0] dark:border-[#232D61] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white">
                  Full Login / Logout History — {activeHistoryAccount.name}
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-300">
                  Roll No: <strong>{activeHistoryAccount.rollNo}</strong> •{' '}
                  {activeHistoryAccount.email} • Total Logins:{' '}
                  <strong>{activeHistoryAccount.totalLoginsCount}</strong> • Total Devices:{' '}
                  <strong>{activeHistoryAccount.totalDevicesCount}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {activeHistoryAccount.isOnlineNow && (
                  <button
                    type="button"
                    onClick={() => void handleForceLogoutAll(activeHistoryAccount)}
                    disabled={loggingOutId === activeHistoryAccount.userId}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout All Devices</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHistoryAccount(null)}
                  className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                  aria-label="Close history modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto touch-scroll-smooth p-4">
              {activeHistoryAccount.allLogs.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                  No login/logout history recorded for this student yet.
                </div>
              ) : (
                <table className="w-full min-w-[780px] text-left border-collapse text-[12px]">
                  <thead className="bg-[#1E1B4B] text-white">
                    <tr>
                      <th className="px-3 py-2 font-bold">#</th>
                      <th className="px-3 py-2 font-bold">Device Type</th>
                      <th className="px-3 py-2 font-bold">Device Name</th>
                      <th className="px-3 py-2 font-bold">Browser</th>
                      <th className="px-3 py-2 font-bold">IP Address</th>
                      <th className="px-3 py-2 font-bold">Location (City / State)</th>
                      <th className="px-3 py-2 font-bold">Login Time & Date</th>
                      <th className="px-3 py-2 font-bold">Logout Time & Date</th>
                      <th className="px-3 py-2 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
                    {activeHistoryAccount.allLogs.map((log, idx) => {
                      const online = isTrackingRowOnlineNow(log, effectiveNowMs);
                      const mismatch = activeHistoryAccount.hasIpOrLocationMismatch;
                      return (
                        <tr
                          key={log.id || `${log.session_token}_${idx}`}
                          className="bg-white dark:bg-[#11183C]"
                        >
                          <td className="px-3 py-2.5 text-[#64748B] dark:text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#0F172A] dark:text-white">
                            <span className="inline-flex items-center gap-1.5">
                              <DeviceTypeIcon type={log.device_type} />
                              <span>{log.device_type}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A] dark:text-slate-200">
                            {log.device_name || '--'}
                          </td>
                          <td className="px-3 py-2.5 text-[#475569] dark:text-slate-300">
                            {log.browser || '--'}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-mono font-bold ${
                              mismatch
                                ? 'text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/35'
                                : 'text-[#0F172A] dark:text-slate-200'
                            }`}
                          >
                            {log.ip_address || '--'}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-semibold ${
                              mismatch
                                ? 'text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/35'
                                : 'text-[#0F172A] dark:text-slate-200'
                            }`}
                          >
                            {log.location || '--'}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[#0F172A] dark:text-white">
                            {formatTrackingDateTime(log.login_at)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[#475569] dark:text-slate-300">
                            {formatTrackingDateTime(log.logout_at)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {online ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold">
                                Online Now
                              </span>
                            ) : log.force_logout ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10.5px] font-bold">
                                Forced Logout
                              </span>
                            ) : log.logout_at ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-bold">
                                Logged Out
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-bold">
                                Offline
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
