import { supabase, type StudentProfile } from './supabase';

export type TrackedDeviceType = 'Mobile' | 'Tablet' | 'Laptop';

export interface LoginTrackingRecord {
  id: string;
  user_id: string;
  email: string;
  name: string;
  roll_no: string;
  phone?: string;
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
  phone: string;
  totalDevicesCount: number;
  activeDevicesCount: number;
  activeLogs: LoginTrackingRecord[];
  allLogs: LoginTrackingRecord[];
  latestLog: LoginTrackingRecord | null;
  latestLoginAt: string | null;
  latestLogoutAt: string | null;
  lastSeenAt: string | null;
  isOnlineNow: boolean;
  isActiveToday: boolean;
  isMultiDeviceLogin: boolean;
  hasIpOrLocationMismatch: boolean;
  hasConcurrentLocationMismatch: boolean;
  distinctIps: string[];
  distinctLocations: string[];
  totalLoginsCount: number;
}

export const ONLINE_HEARTBEAT_WINDOW_MS = 3 * 60 * 1000;

const DEVICE_UID_STORAGE_KEY = 'fyjc_device_uid_v1';
const ACTIVE_TRACKING_SESSION_KEY = 'fyjc_active_tracking_session_v1';

let inMemoryTrackingSession: { sessionToken: string; userId: string } | null = null;
let cachedCallerAccessToken: string | null = null;
let inFlightStartTracking: Promise<{
  ok: boolean;
  forceLogout?: boolean;
  sessionToken?: string;
}> | null = null;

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
  if (!supabase) return cachedCallerAccessToken;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token || null;
    if (token) {
      cachedCallerAccessToken = token;
    }
    return token;
  } catch {
    return cachedCallerAccessToken;
  }
}

export function isApprovedActiveTrackingStudent(
  student: StudentProfile | null | undefined
): boolean {
  if (!student) return false;
  const role = (student.role || '').trim().toLowerCase();
  const approval = (student.approval_status || '').trim().toLowerCase();
  const license = (student.license_status || '').trim().toLowerCase();
  if (role !== 'student' || student.is_blocked || approval !== 'approved') {
    return false;
  }
  return license !== 'deactivated' && license !== 'awaiting';
}

function isMissingColumnErr(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('phone')
  );
}

async function waitForCallerAccessToken(): Promise<string | null> {
  const immediate = await getCallerAccessToken();
  if (immediate) return immediate;
  await new Promise((r) => setTimeout(r, 280));
  return getCallerAccessToken();
}

export async function startOrVerifyStudentTracking(
  student: StudentProfile
): Promise<{ ok: boolean; forceLogout?: boolean; sessionToken?: string }> {
  if (!isApprovedActiveTrackingStudent(student) || !student.id) {
    return { ok: false };
  }

  if (inFlightStartTracking) {
    return inFlightStartTracking;
  }

  const run = async (): Promise<{
    ok: boolean;
    forceLogout?: boolean;
    sessionToken?: string;
  }> => {
    const token = await waitForCallerAccessToken();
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
      // If existing session wasn't found in DB or was closed, create a fresh one below
      clearActiveTrackingSession();
    }

    const sessionToken = safeRandomToken();
    const deviceId = getOrCreateDeviceId();
    const { deviceType, deviceName, browser } = detectClientDeviceInfo();
    const fullName =
      [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
      student.full_name ||
      student.email ||
      'Student';
    const rollNo = (student.roll_no || student.seat_no || '').trim();
    const email = (student.email || '').trim().toLowerCase();
    const phone = (student.phone || '').trim();

    let serverHardRejected = false;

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
          rollNo,
          email,
          phone,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        forceLogout?: boolean;
        sessionToken?: string;
        missingTable?: boolean;
      };

      if (res.status === 403 && data.forceLogout) {
        return { ok: false, forceLogout: true };
      }
      if (res.status === 403) {
        serverHardRejected = true;
      }

      if (res.ok && data.ok) {
        const resolvedToken = data.sessionToken || sessionToken;
        setActiveTrackingSession(resolvedToken, userId);
        return { ok: true, sessionToken: resolvedToken };
      }
    } catch {
      // Fall through to direct Supabase client insert/RPC fallback
    }

    if (serverHardRejected || !supabase) {
      return { ok: false };
    }

    // Direct Supabase fallback if Express route errored or was bypassed
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const authUid = userRes?.user?.id || userId;
      const authEmail = (userRes?.user?.email || email).trim().toLowerCase();
      const nowIso = new Date().toISOString();

      const rowWithPhone: Record<string, unknown> = {
        user_id: authUid,
        email: authEmail,
        name: fullName,
        roll_no: rollNo,
        phone,
        device_id: deviceId,
        session_token: sessionToken,
        device_type: deviceType,
        device_name: deviceName,
        browser,
        ip_address: 'Unknown',
        location: 'Unknown',
        login_at: nowIso,
        last_seen_at: nowIso,
        is_active: true,
        force_logout: false,
      };

      let { error: insErr } = await supabase.from('login_tracking').insert([rowWithPhone]);
      if (insErr && isMissingColumnErr(insErr)) {
        const { phone: _omit, ...rowWithoutPhone } = rowWithPhone;
        void _omit;
        const retry = await supabase.from('login_tracking').insert([rowWithoutPhone]);
        insErr = retry.error;
      }

      if (!insErr) {
        setActiveTrackingSession(sessionToken, userId);
        return { ok: true, sessionToken };
      }

      const rpcRes = await supabase.rpc('track_student_login', {
        p_session_token: sessionToken,
        p_device_id: deviceId,
        p_device_type: deviceType,
        p_device_name: deviceName,
        p_browser: browser,
        p_ip_address: 'Unknown',
        p_location: 'Unknown',
        p_name: fullName,
        p_roll_no: rollNo,
        p_phone: phone,
      });
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
        const rpcPayload = rpcRes.data as { ok?: boolean; force_logout?: boolean };
        if (rpcPayload.force_logout) {
          return { ok: false, forceLogout: true };
        }
        if (rpcPayload.ok) {
          setActiveTrackingSession(sessionToken, userId);
          return { ok: true, sessionToken };
        }
      }
    } catch {
      // Silently non-blocking so student experience is never disrupted
    }

    return { ok: false };
  };

  inFlightStartTracking = run().finally(() => {
    inFlightStartTracking = null;
  });
  return inFlightStartTracking;
}

export async function ensureOrHeartbeatStudentTracking(
  student: StudentProfile
): Promise<{ ok: boolean; forceLogout?: boolean; sessionToken?: string }> {
  if (!isApprovedActiveTrackingStudent(student) || !student.id) {
    return { ok: false };
  }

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
    // Session closed or missing in backend/DB -> re-establish cleanly below
    clearActiveTrackingSession();
  }

  return startOrVerifyStudentTracking(student);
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
    if (res.ok && data.ok) {
      return { ok: true, forceLogout: false };
    }
    if (res.ok && !data.ok) {
      return { ok: false, forceLogout: false };
    }
  } catch {
    // Fall back to direct Supabase check/update below
  }

  if (!supabase) return { ok: false };
  try {
    const { data: row, error } = await supabase
      .from('login_tracking')
      .select('id, is_active, force_logout, logout_at')
      .eq('session_token', sessionToken)
      .maybeSingle();

    if (!error && row) {
      const rec = row as {
        id?: string;
        is_active?: boolean;
        force_logout?: boolean;
        logout_at?: string | null;
      };
      if (rec.force_logout === true || rec.is_active === false || Boolean(rec.logout_at)) {
        if (rec.force_logout) clearActiveTrackingSession();
        return { ok: false, forceLogout: Boolean(rec.force_logout) };
      }

      await supabase
        .from('login_tracking')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', String(rec.id));
      return { ok: true, forceLogout: false };
    }

    const rpcRes = await supabase.rpc('track_student_heartbeat', {
      p_session_token: sessionToken,
      p_ip_address: '',
      p_location: '',
    });
    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const rpcData = rpcRes.data as { ok?: boolean; force_logout?: boolean };
      if (rpcData.force_logout) {
        clearActiveTrackingSession();
        return { ok: false, forceLogout: true };
      }
      if (rpcData.ok) {
        return { ok: true, forceLogout: false };
      }
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export function triggerSynchronousLogoutTracking(): void {
  const active = getActiveTrackingSession();
  const deviceId = getOrCreateDeviceId();
  const sessionToken = active?.sessionToken || '';
  const token = cachedCallerAccessToken;
  if (!token || (!sessionToken && !deviceId)) return;

  clearActiveTrackingSession();
  try {
    void fetch('/api/tracking/logout', {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionToken,
        deviceId,
      }),
    }).catch(() => undefined);
  } catch {
    // Ignore unload errors
  }
}

export async function recordStudentLogoutTracking(options?: {
  keepalive?: boolean;
}): Promise<void> {
  if (options?.keepalive) {
    triggerSynchronousLogoutTracking();
    return;
  }

  const active = getActiveTrackingSession();
  const deviceId = getOrCreateDeviceId();
  const sessionToken = active?.sessionToken || '';
  clearActiveTrackingSession();

  const token = await getCallerAccessToken();
  if (!token) return;
  if (!sessionToken && !deviceId) return;

  let completed = false;
  try {
    const res = await fetch('/api/tracking/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionToken,
        deviceId,
      }),
    });
    completed = res.ok;
  } catch {
    completed = false;
  }

  if (!completed && supabase && sessionToken) {
    const nowIso = new Date().toISOString();
    await supabase
      .from('login_tracking')
      .update({
        is_active: false,
        logout_at: nowIso,
        last_seen_at: nowIso,
      })
      .eq('session_token', sessionToken)
      .eq('is_active', true)
      .then(() => undefined, () => undefined);
  }
}

export function subscribeStudentForceLogout(
  userId: string | number | undefined,
  onForcedLogout: () => void,
  studentEmail?: string
): () => void {
  if (!supabase || (!userId && !studentEmail)) return () => {};
  const targetUserId = userId ? String(userId).trim() : '';
  const targetEmail = (studentEmail || '').trim().toLowerCase();
  const client = supabase;
  // Server-side filter eliminates N^2 broadcasts of every student's heartbeats to all clients
  const filter = targetUserId
    ? `user_id=eq.${targetUserId}`
    : `email=eq.${targetEmail}`;

  const channel = client
    .channel(`student-force-logout-${targetUserId || targetEmail}-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'login_tracking',
        filter,
      },
      (payload) => {
        const nextRow = (payload.new || {}) as Partial<LoginTrackingRecord>;
        const rowUid = String(nextRow.user_id || '').trim();
        const rowEmail = String(nextRow.email || '').trim().toLowerCase();
        const active = getActiveTrackingSession();
        const rowSession = typeof nextRow.session_token === 'string' ? nextRow.session_token : '';

        const belongsToMe =
          (Boolean(targetUserId) && rowUid === targetUserId) ||
          (Boolean(targetEmail) && rowEmail === targetEmail) ||
          (Boolean(active?.sessionToken) && rowSession === active?.sessionToken);

        if (!belongsToMe) return;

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
  // Debounce bursts from multiple students logging in/heartbeating simultaneously
  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onChange();
    }, 1500);
  };

  const channel = client
    .channel(`admin-login-tracking-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'login_tracking',
      },
      trigger
    )
    .subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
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
    if (res.ok && data.ok) {
      return {
        ok: true,
        students: Array.isArray(data.students) ? data.students : [],
        logs: Array.isArray(data.logs) ? data.logs : [],
        serverNow: data.serverNow || new Date().toISOString(),
        tableMissing: Boolean(data.tableMissing),
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        students: [],
        logs: [],
        serverNow: new Date().toISOString(),
        error: data.error || 'Admin access required.',
      };
    }
  } catch {
    // Fall through to direct Supabase fallback below
  }

  if (!supabase) {
    return {
      ok: false,
      students: [],
      logs: [],
      serverNow: new Date().toISOString(),
      error: 'Network error while fetching live tracking.',
    };
  }

  try {
    const [studentsRes, logsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, email, full_name, first_name, surname, role, division, batch, roll_no, seat_no, phone, approval_status, license_status, is_blocked'
        ),
      supabase
        .from('login_tracking')
        .select(
          'id, user_id, email, name, roll_no, phone, session_token, device_id, device_type, device_name, browser, ip_address, location, login_at, logout_at, last_seen_at, is_active, force_logout, created_at'
        )
        .order('login_at', { ascending: false })
        .limit(1000),
    ]);

    let rawStudents: StudentProfile[] = [];
    if (!studentsRes.error && Array.isArray(studentsRes.data)) {
      rawStudents = studentsRes.data as StudentProfile[];
    }

    let tableMissing = false;
    let logs: LoginTrackingRecord[] = [];
    if (logsRes.error) {
      const code = (logsRes.error as { code?: string }).code || '';
      const msg = (logsRes.error.message || '').toLowerCase();
      if (code === 'PGRST205' || code === '42P01' || msg.includes('does not exist')) {
        tableMissing = true;
      }
    } else {
      logs = (logsRes.data || []) as LoginTrackingRecord[];
    }

    if (rawStudents.length === 0 || logsRes.error || logs.length === 0) {
      const rpcRes = await supabase.rpc('admin_get_account_tracking');
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
        const rpcData = rpcRes.data as {
          ok?: boolean;
          students?: StudentProfile[];
          logs?: LoginTrackingRecord[];
        };
        if (rpcData.ok) {
          if (rawStudents.length === 0 && Array.isArray(rpcData.students)) {
            rawStudents = rpcData.students;
          }
          if (Array.isArray(rpcData.logs) && rpcData.logs.length >= logs.length) {
            logs = rpcData.logs;
            tableMissing = false;
          }
        }
      }
    }

    if (studentsRes.error && rawStudents.length === 0) {
      return {
        ok: false,
        students: [],
        logs: [],
        serverNow: new Date().toISOString(),
        error: 'Unable to load approved students.',
      };
    }

    const students = rawStudents.filter(isApprovedActiveTrackingStudent);

    if (logsRes.error && !tableMissing && logs.length === 0) {
      return {
        ok: false,
        students: [],
        logs: [],
        serverNow: new Date().toISOString(),
        error: 'Unable to load login tracking history.',
      };
    }

    return {
      ok: true,
      students,
      logs,
      tableMissing,
      serverNow: new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      students: [],
      logs: [],
      serverNow: new Date().toISOString(),
      error: 'Unable to load live account tracking.',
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

function isNormalizedKnownLocation(loc: string): boolean {
  const cleaned = loc.trim();
  if (!cleaned || cleaned === '--') return false;
  const lower = cleaned.toLowerCase();
  return lower !== 'unknown' && lower !== 'local network';
}

function isSameLocalCalendarDay(isoDate: string | null | undefined, refDate: Date): boolean {
  if (!isoDate) return false;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === refDate.getFullYear() &&
    parsed.getMonth() === refDate.getMonth() &&
    parsed.getDate() === refDate.getDate()
  );
}

export function buildTrackedAccountSummaries(
  students: StudentProfile[],
  logs: LoginTrackingRecord[],
  nowMs: number = Date.now()
): TrackedAccountSummary[] {
  const activeApprovedStudents = students.filter(isApprovedActiveTrackingStudent);
  const logsByUserId = new Map<string, LoginTrackingRecord[]>();
  const logsByEmail = new Map<string, LoginTrackingRecord[]>();

  for (const log of logs) {
    const uid = String(log.user_id || '').trim();
    if (uid) {
      const list = logsByUserId.get(uid) || [];
      list.push(log);
      logsByUserId.set(uid, list);
    }
    const mail = String(log.email || '').trim().toLowerCase();
    if (mail) {
      const list = logsByEmail.get(mail) || [];
      list.push(log);
      logsByEmail.set(mail, list);
    }
  }

  const todayRef = new Date(nowMs);

  return activeApprovedStudents.map((student) => {
    const userId = String(student.id || '').trim();
    const studentEmail = (student.email || '').trim().toLowerCase();

    // Merge logs matched by user_id OR lowercase email (deduped) so mismatched auth.uid vs profiles.id never drops data
    const seenKeys = new Set<string>();
    const combinedLogs: LoginTrackingRecord[] = [];
    for (const candidate of [
      ...(userId ? logsByUserId.get(userId) || [] : []),
      ...(studentEmail ? logsByEmail.get(studentEmail) || [] : []),
    ]) {
      const k =
        candidate.id ||
        candidate.session_token ||
        `${candidate.user_id}::${candidate.login_at}::${candidate.device_id}`;
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        combinedLogs.push(candidate);
      }
    }

    const studentLogs = combinedLogs.sort(
      (a, b) => new Date(b.login_at).getTime() - new Date(a.login_at).getTime()
    );

    const activeLogs = studentLogs.filter((r) => isTrackingRowOnlineNow(r, nowMs));
    const uniqueAllDevices = new Set<string>();
    const uniqueActiveDevices = new Set<string>();
    const distinctIpSet = new Set<string>();
    const distinctLocationSet = new Set<string>();
    const activeIpSet = new Set<string>();
    const activeLocationSet = new Set<string>();

    for (const row of studentLogs) {
      uniqueAllDevices.add(getDeviceIdentityKey(row));
      const ip = (row.ip_address || '').trim();
      if (ip && ip !== '--' && ip.toLowerCase() !== 'unknown') {
        distinctIpSet.add(ip);
      }
      const loc = (row.location || '').trim();
      if (isNormalizedKnownLocation(loc)) {
        distinctLocationSet.add(loc.toLowerCase());
      }
    }

    for (const row of activeLogs) {
      uniqueActiveDevices.add(getDeviceIdentityKey(row));
      const ip = (row.ip_address || '').trim();
      if (ip && ip !== '--' && ip.toLowerCase() !== 'unknown') {
        activeIpSet.add(ip);
      }
      const loc = (row.location || '').trim();
      if (isNormalizedKnownLocation(loc)) {
        activeLocationSet.add(loc.toLowerCase());
      }
    }

    const activeDevicesCount =
      activeLogs.length > 0 ? Math.max(uniqueActiveDevices.size, 1) : 0;

    // Display locations preserving original casing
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

    let lastSeenAt: string | null = null;
    let lastSeenMaxMs = 0;
    for (const row of studentLogs) {
      const candidateIso = row.last_seen_at || row.logout_at || row.login_at;
      const ms = candidateIso ? new Date(candidateIso).getTime() : 0;
      if (Number.isFinite(ms) && ms > lastSeenMaxMs) {
        lastSeenMaxMs = ms;
        lastSeenAt = candidateIso;
      }
    }

    const isActiveToday =
      activeDevicesCount > 0 ||
      studentLogs.some(
        (r) =>
          isSameLocalCalendarDay(r.login_at, todayRef) ||
          isSameLocalCalendarDay(r.last_seen_at, todayRef) ||
          isSameLocalCalendarDay(r.logout_at, todayRef)
      );

    const hasConcurrentLocationMismatch =
      activeLogs.length >= 2 &&
      (activeIpSet.size > 1 || activeLocationSet.size > 1);
    const hasIpOrLocationMismatch =
      distinctIpSet.size > 1 || distinctLocationSet.size > 1;
    const isMultiDeviceLogin =
      activeDevicesCount >= 2 || hasConcurrentLocationMismatch;

    const fullName =
      [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
      (student.full_name || '').trim() ||
      (student.email || 'Student');

    const phone =
      (student.phone || '').trim() ||
      (studentLogs.find((r) => typeof r.phone === 'string' && r.phone.trim())?.phone || '').trim() ||
      '--';

    return {
      student,
      userId,
      name: fullName,
      rollNo: (student.roll_no || student.seat_no || '').trim() || '--',
      email: studentEmail,
      phone,
      totalDevicesCount: uniqueAllDevices.size,
      activeDevicesCount,
      activeLogs,
      allLogs: studentLogs,
      latestLog,
      latestLoginAt: latestLog?.login_at || null,
      latestLogoutAt:
        latestLog?.is_active && isTrackingRowOnlineNow(latestLog, nowMs)
          ? latestLoggedOut
          : latestLog?.logout_at || latestLoggedOut || null,
      lastSeenAt,
      isOnlineNow: activeDevicesCount > 0,
      isActiveToday,
      isMultiDeviceLogin,
      hasIpOrLocationMismatch,
      hasConcurrentLocationMismatch,
      distinctIps: Array.from(distinctIpSet),
      distinctLocations: Array.from(displayLocationMap.values()),
      totalLoginsCount: studentLogs.length,
    };
  });
}
