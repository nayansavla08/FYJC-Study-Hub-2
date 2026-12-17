import { supabase, type StudentProfile } from './supabase';

export type TrackedDeviceType = 'Mobile' | 'Tablet' | 'Laptop';

export interface LoginTrackingRecord {
  id: string;
  user_id: string;
  email: string;
  name: string;
  roll_no: string;
  device_id: string;
  session_token: string;
  device_type: TrackedDeviceType;
  device_name: string;
  browser: string;
  ip_address: string;
  location: string;
  login_at: string;
  last_seen_at: string;
  logout_at: string | null;
  is_active: boolean;
  force_logout: boolean;
}

export interface TrackedAccountSummary {
  student: StudentProfile;
  userId: string;
  name: string;
  rollNo: string;
  email: string;
  totalDevicesCount: number;
  activeDevicesCount: number;
  activeLogs: LoginTrackingRecord[];
  allLogs: LoginTrackingRecord[];
  latestLog: LoginTrackingRecord | null;
  latestLoginAt: string | null;
  latestLogoutAt: string | null;
  isOnlineNow: boolean;
  isMultiDeviceLogin: boolean;
  hasIpOrLocationMismatch: boolean;
  distinctIps: string[];
  distinctLocations: string[];
  totalLoginsCount: number;
}

export const ONLINE_HEARTBEAT_WINDOW_MS = 3 * 60 * 1000;

const DEVICE_UID_STORAGE_KEY = 'fyjc_device_uid_v1';
const ACTIVE_TRACKING_SESSION_KEY = 'fyjc_active_tracking_session_v1';

let inMemoryTrackingSession: { sessionToken: string; userId: string } | null = null;

function safeRandomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `trk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(DEVICE_UID_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const created = `dev_${safeRandomToken()}`;
    window.localStorage.setItem(DEVICE_UID_STORAGE_KEY, created);
    return created;
  } catch {
    return `dev_${safeRandomToken()}`;
  }
}

export function getActiveTrackingSession(): { sessionToken: string; userId: string } | null {
  if (inMemoryTrackingSession) return inMemoryTrackingSession;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TRACKING_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sessionToken?: unknown; userId?: unknown };
    if (
      typeof parsed?.sessionToken === 'string' &&
      parsed.sessionToken.trim() &&
      typeof parsed?.userId === 'string' &&
      parsed.userId.trim()
    ) {
      inMemoryTrackingSession = {
        sessionToken: parsed.sessionToken.trim(),
        userId: parsed.userId.trim(),
      };
      return inMemoryTrackingSession;
    }
  } catch {
    // Ignore storage parse failure
  }
  return null;
}

export function setActiveTrackingSession(sessionToken: string, userId: string): void {
  const next = { sessionToken, userId };
  inMemoryTrackingSession = next;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ACTIVE_TRACKING_SESSION_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failure
  }
}

export function clearActiveTrackingSession(): void {
  inMemoryTrackingSession = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ACTIVE_TRACKING_SESSION_KEY);
  } catch {
    // Ignore storage failure
  }
}

export function detectClientDeviceInfo(): {
  deviceType: TrackedDeviceType;
  deviceName: string;
  browser: string;
} {
  if (typeof navigator === 'undefined') {
    return {
      deviceType: 'Laptop',
      deviceName: 'Unknown Device',
      browser: 'Unknown Browser',
    };
  }

  const ua = navigator.userAgent || '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
      ?.platform ||
    navigator.platform ||
    '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  // 1. Browser detection
  let browser = 'Browser';
  const edg = /Edg(?:A|iOS)?\/(\d+)/i.exec(ua);
  const opr = /(?:OPR|Opera)\/(\d+)/i.exec(ua);
  const samsung = /SamsungBrowser\/(\d+)/i.exec(ua);
  const firefox = /(?:Firefox|FxiOS)\/(\d+)/i.exec(ua);
  const chrome = /(?:Chrome|CriOS)\/(\d+)/i.exec(ua);
  const safari = /Version\/(\d+(?:\.\d+)?).*Safari/i.exec(ua);

  if (edg) {
    browser = `Edge ${edg[1]}`;
  } else if (samsung) {
    browser = `Samsung Internet ${samsung[1]}`;
  } else if (opr) {
    browser = `Opera ${opr[1]}`;
  } else if (firefox) {
    browser = `Firefox ${firefox[1]}`;
  } else if (chrome) {
    const isBrave = Boolean((navigator as Navigator & { brave?: unknown }).brave);
    browser = `${isBrave ? 'Brave' : 'Chrome'} ${chrome[1]}`;
  } else if (safari) {
    browser = `Safari ${safari[1]}`;
  } else if (/Safari/i.test(ua)) {
    browser = 'Safari';
  }

  // 2. Device Type & Device Name detection
  const isIpad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isIphone = /iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isAndroidMobile = isAndroid && /Mobile/i.test(ua);
  const isTabletUa =
    isIpad ||
    (isAndroid && !isAndroidMobile) ||
    /Tablet|PlayBook|Silk/i.test(ua);
  const isMobileUa =
    isIphone ||
    isAndroidMobile ||
    /Windows Phone|IEMobile|Opera Mini|Mobile/i.test(ua);

  let deviceType: TrackedDeviceType = 'Laptop';
  if (isTabletUa) {
    deviceType = 'Tablet';
  } else if (isMobileUa) {
    deviceType = 'Mobile';
  }

  let deviceName = 'Windows Laptop / PC';
  if (isIphone) {
    deviceName = 'Apple iPhone';
  } else if (isIpad) {
    deviceName = 'Apple iPad';
  } else if (isAndroid) {
    const androidModelMatch = /Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i.exec(ua);
    const rawModel = androidModelMatch?.[1]?.trim() || '';
    const cleanModel =
      rawModel && !/^K$/i.test(rawModel) && !/^Linux/i.test(rawModel)
        ? rawModel
        : '';
    if (deviceType === 'Tablet') {
      deviceName = cleanModel ? `Android Tablet (${cleanModel})` : 'Android Tablet';
    } else {
      deviceName = cleanModel ? `Android Phone (${cleanModel})` : 'Android Phone';
    }
  } else if (/Macintosh|Mac OS/i.test(ua) || /Mac/i.test(platform)) {
    deviceName = 'MacBook / macOS';
  } else if (/CrOS/i.test(ua)) {
    deviceName = 'Chromebook';
  } else if (/Windows NT 10\.0|Windows NT 11/i.test(ua)) {
    deviceName = 'Windows Laptop / PC';
  } else if (/Windows/i.test(ua) || /Win/i.test(platform)) {
    deviceName = 'Windows PC';
  } else if (/Linux/i.test(ua) || /Linux/i.test(platform)) {
    deviceName = 'Linux Laptop / PC';
  }

  return { deviceType, deviceName, browser };
}

async function getCallerAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

export function isApprovedActiveTrackingStudent(
  student: StudentProfile | null | undefined
): boolean {
  if (!student) return false;
  return (
    (student.role || '').trim().toLowerCase() === 'student' &&
    !student.is_blocked &&
    (student.approval_status || '').trim().toLowerCase() === 'approved' &&
    (student.license_status || '').trim().toLowerCase() === 'activated'
  );
}

export async function startOrVerifyStudentTracking(
  student: StudentProfile
): Promise<{ ok: boolean; forceLogout?: boolean; sessionToken?: string }> {
  if (!isApprovedActiveTrackingStudent(student) || !student.id) {
    return { ok: false };
  }

  const token = await getCallerAccessToken();
  if (!token) return { ok: false };

  const userId = String(student.id);
  const existing = getActiveTrackingSession();
  if (existing && existing.userId === userId) {
    const hb = await sendTrackingHeartbeat(existing.sessionToken);
    if (hb.forceLogout) {
      return { ok: false, forceLogout: true };
    }
    if (hb.ok) {
      return { ok: true, sessionToken: existing.sessionToken };
    }
    // If existing session wasn't found in DB (e.g. migration just applied), create one below
  }

  const sessionToken = safeRandomToken();
  const deviceId = getOrCreateDeviceId();
  const { deviceType, deviceName, browser } = detectClientDeviceInfo();
  const fullName =
    [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
    student.full_name ||
    student.email ||
    'Student';

  try {
    const res = await fetch('/api/tracking/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionToken,
        deviceId,
        deviceType,
        deviceName,
        browser,
        name: fullName,
        rollNo: student.roll_no || student.seat_no || '',
        email: student.email || '',
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      forceLogout?: boolean;
      sessionToken?: string;
    };

    if (res.status === 403 && data.forceLogout) {
      return { ok: false, forceLogout: true };
    }

    if (res.ok && data.ok) {
      const resolvedToken = data.sessionToken || sessionToken;
      setActiveTrackingSession(resolvedToken, userId);
      return { ok: true, sessionToken: resolvedToken };
    }
  } catch {
    // Non-blocking fallback if network temporarily hiccups
  }
  return { ok: false };
}

export async function sendTrackingHeartbeat(
  explicitSessionToken?: string
): Promise<{ ok: boolean; forceLogout?: boolean }> {
  const active = getActiveTrackingSession();
  const sessionToken = explicitSessionToken || active?.sessionToken;
  if (!sessionToken) return { ok: false };

  const token = await getCallerAccessToken();
  if (!token) return { ok: false };

  try {
    const res = await fetch('/api/tracking/heartbeat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionToken }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      forceLogout?: boolean;
    };
    if (data.forceLogout) {
      clearActiveTrackingSession();
      return { ok: false, forceLogout: true };
    }
    return { ok: Boolean(res.ok && data.ok), forceLogout: false };
  } catch {
    return { ok: false };
  }
}

export async function recordStudentLogoutTracking(options?: {
  keepalive?: boolean;
}): Promise<void> {
  const active = getActiveTrackingSession();
  const deviceId = getOrCreateDeviceId();
  const sessionToken = active?.sessionToken || '';
  clearActiveTrackingSession();

  const token = await getCallerAccessToken();
  if (!token) return;
  if (!sessionToken && !deviceId) return;

  try {
    await fetch('/api/tracking/logout', {
      method: 'POST',
      keepalive: Boolean(options?.keepalive),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionToken,
        deviceId,
      }),
    });
  } catch {
    // Ignore logout tracking error so user sign-out never hangs
  }
}

export function subscribeStudentForceLogout(
  userId: string | number | undefined,
  onForcedLogout: () => void
): () => void {
  if (!supabase || !userId) return () => {};
  const targetUserId = String(userId);
  const client = supabase;

  const channel = client
    .channel(`student-force-logout-${targetUserId}-${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'login_tracking',
        filter: `user_id=eq.${targetUserId}`,
      },
      (payload) => {
        const nextRow = (payload.new || {}) as Partial<LoginTrackingRecord>;
        const active = getActiveTrackingSession();
        const rowSession = typeof nextRow.session_token === 'string' ? nextRow.session_token : '';
        if (
          nextRow.force_logout === true &&
          (!active || !rowSession || rowSession === active.sessionToken)
        ) {
          onForcedLogout();
        }
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeLoginTracking(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`admin-login-tracking-${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'login_tracking',
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function fetchAdminAccountTracking(): Promise<{
  ok: boolean;
  students: StudentProfile[];
  logs: LoginTrackingRecord[];
  serverNow: string;
  tableMissing?: boolean;
  error?: string;
}> {
  const token = await getCallerAccessToken();
  if (!token) {
    return {
      ok: false,
      students: [],
      logs: [],
      serverNow: new Date().toISOString(),
      error: 'Admin session required.',
    };
  }

  try {
    const res = await fetch('/api/admin/tracking', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      students?: StudentProfile[];
      logs?: LoginTrackingRecord[];
      serverNow?: string;
      tableMissing?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        students: [],
        logs: [],
        serverNow: new Date().toISOString(),
        error: data.error || 'Unable to load account tracking data.',
      };
    }
    return {
      ok: true,
      students: Array.isArray(data.students) ? data.students : [],
      logs: Array.isArray(data.logs) ? data.logs : [],
      serverNow: data.serverNow || new Date().toISOString(),
      tableMissing: Boolean(data.tableMissing),
    };
  } catch {
    return {
      ok: false,
      students: [],
      logs: [],
      serverNow: new Date().toISOString(),
      error: 'Network error while fetching live tracking.',
    };
  }
}

export async function forceLogoutStudentAllDevices(
  studentId: string
): Promise<{ ok: boolean; terminatedCount?: number; error?: string }> {
  const token = await getCallerAccessToken();
  if (!token) {
    return { ok: false, error: 'Admin session required.' };
  }
  try {
    const res = await fetch(
      `/api/admin/tracking/${encodeURIComponent(studentId)}/logout-all`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      terminatedCount?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Unable to log out student devices.',
      };
    }
    return { ok: true, terminatedCount: data.terminatedCount ?? 0 };
  } catch {
    return { ok: false, error: 'Network error while logging out student devices.' };
  }
}

export function isTrackingRowOnlineNow(
  row: LoginTrackingRecord,
  nowMs: number = Date.now()
): boolean {
  if (!row.is_active || row.force_logout || row.logout_at) {
    return false;
  }
  const refTime = new Date(row.last_seen_at || row.login_at).getTime();
  if (!Number.isFinite(refTime)) return false;
  return nowMs - refTime <= ONLINE_HEARTBEAT_WINDOW_MS;
}

function getDeviceIdentityKey(row: LoginTrackingRecord): string {
  const devId = (row.device_id || '').trim();
  if (devId) return devId;
  return `${row.device_type}::${row.device_name}::${row.browser}`;
}

export function buildTrackedAccountSummaries(
  students: StudentProfile[],
  logs: LoginTrackingRecord[],
  nowMs: number = Date.now()
): TrackedAccountSummary[] {
  const activeApprovedStudents = students.filter(isApprovedActiveTrackingStudent);
  const logsByUser = new Map<string, LoginTrackingRecord[]>();

  for (const log of logs) {
    const uid = String(log.user_id || '').trim();
    if (!uid) continue;
    const list = logsByUser.get(uid) || [];
    list.push(log);
    logsByUser.set(uid, list);
  }

  return activeApprovedStudents.map((student) => {
    const userId = String(student.id || '').trim();
    const studentLogs = [...(logsByUser.get(userId) || [])].sort(
      (a, b) => new Date(b.login_at).getTime() - new Date(a.login_at).getTime()
    );

    const activeLogs = studentLogs.filter((r) => isTrackingRowOnlineNow(r, nowMs));
    const uniqueAllDevices = new Set<string>();
    const uniqueActiveDevices = new Set<string>();
    const distinctIpSet = new Set<string>();
    const distinctLocationSet = new Set<string>();

    for (const row of studentLogs) {
      uniqueAllDevices.add(getDeviceIdentityKey(row));
      const ip = (row.ip_address || '').trim();
      if (ip && ip !== '--') distinctIpSet.add(ip);
      const loc = (row.location || '').trim();
      if (
        loc &&
        loc !== '--' &&
        loc.toLowerCase() !== 'unknown' &&
        loc.toLowerCase() !== 'local network'
      ) {
        distinctLocationSet.add(loc.toLowerCase());
      }
    }

    for (const row of activeLogs) {
      uniqueActiveDevices.add(getDeviceIdentityKey(row));
    }

    // Count distinct active devices, or if same device has multiple active sessions fallback cleanly
    const activeDevicesCount =
      activeLogs.length > 0 ? Math.max(uniqueActiveDevices.size, 1) : 0;

    // Also inspect display locations preserving original casing
    const displayLocationMap = new Map<string, string>();
    for (const row of studentLogs) {
      const loc = (row.location || '').trim();
      if (loc && loc !== '--') {
        const key = loc.toLowerCase();
        if (!displayLocationMap.has(key)) displayLocationMap.set(key, loc);
      }
    }

    const latestLog = studentLogs[0] || null;
    const latestLoggedOut =
      studentLogs.find((r) => Boolean(r.logout_at))?.logout_at || null;

    const fullName =
      [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
      (student.full_name || '').trim() ||
      (student.email || 'Student');

    return {
      student,
      userId,
      name: fullName,
      rollNo: (student.roll_no || student.seat_no || '').trim() || '--',
      email: (student.email || '').trim().toLowerCase(),
      totalDevicesCount: uniqueAllDevices.size,
      activeDevicesCount,
      activeLogs,
      allLogs: studentLogs,
      latestLog,
      latestLoginAt: latestLog?.login_at || null,
      latestLogoutAt: latestLog?.is_active && isTrackingRowOnlineNow(latestLog, nowMs)
        ? latestLoggedOut
        : latestLog?.logout_at || latestLoggedOut || null,
      isOnlineNow: activeDevicesCount > 0,
      isMultiDeviceLogin: activeDevicesCount >= 2 || activeLogs.length >= 2,
      hasIpOrLocationMismatch: distinctIpSet.size > 1 || distinctLocationSet.size > 1,
      distinctIps: Array.from(distinctIpSet),
      distinctLocations: Array.from(displayLocationMap.values()),
      totalLoginsCount: studentLogs.length,
    };
  });
}
