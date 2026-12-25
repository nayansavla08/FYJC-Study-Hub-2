import { supabase } from './supabase';

export type SecurityAlertEventType =
  | 'print_screen'
  | 'screenshot_shortcut'
  | 'devtools_shortcut'
  | 'save_shortcut'
  | 'print_attempt'
  | 'copy_attempt'
  | 'context_menu'
  | 'tab_switch'
  | 'window_blur'
  | 'fullscreen_exit'
  | 'multiple_tab_switches'
  | 'possible_mobile_capture'
  | 'suspicious_activity';

export type SecurityAlertSeverity = 'low' | 'medium' | 'high';

export interface SecurityAlertRecord {
  id: string;
  student_id: string;
  student_name: string | null;
  student_email: string | null;
  student_division?: string | null;
  event_type: SecurityAlertEventType;
  severity: SecurityAlertSeverity;
  page_context: string | null;
  details: string | null;
  user_agent: string | null;
  is_reviewed: boolean;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
}

export interface PdfViewLogRecord {
  id: string;
  student_id: string;
  student_name: string | null;
  student_email: string | null;
  student_division: string | null;
  pdf_id?: string | null;
  pdf_name: string;
  page_context: string | null;
  device_type: 'Mobile' | 'Tablet' | 'Desktop';
  browser_name: string | null;
  user_agent: string | null;
  opened_at: string;
  opened_at_ms?: number | null;
  closed_at: string | null;
  duration_seconds: number;
  is_active: boolean;
  created_at: string;
}

export interface SecuritySettings {
  watermark_enabled: boolean;
  alerts_enabled: boolean;
  updated_at?: string;
  updated_by?: string | null;
}

export interface ActiveSecurityStudentInfo {
  id: string;
  name: string;
  email: string;
  division?: string;
}

const SETTINGS_CACHE_KEY = 'fyjc_security_settings_v1';
const DEFAULT_SETTINGS: SecuritySettings = {
  watermark_enabled: true,
  alerts_enabled: true,
};

let activeStudent: ActiveSecurityStudentInfo | null = null;
let currentPageContext = 'Portal';
const studentListeners = new Set<(info: ActiveSecurityStudentInfo | null) => void>();
const lastAlertSentMap = new Map<string, number>();
let tabSwitchTimestamps: number[] = [];

export const SECURITY_EVENT_META: Record<
  SecurityAlertEventType,
  { label: string; category: 'capture' | 'exam' | 'action' }
> = {
  print_screen: { label: 'PrintScreen Key Pressed', category: 'capture' },
  screenshot_shortcut: { label: 'Screenshot Shortcut Detected', category: 'capture' },
  devtools_shortcut: { label: 'Developer Tools Shortcut', category: 'action' },
  save_shortcut: { label: 'Save Page Shortcut (Ctrl/Cmd+S)', category: 'capture' },
  print_attempt: { label: 'Print Attempt Blocked', category: 'capture' },
  copy_attempt: { label: 'Copy / Cut Attempt', category: 'action' },
  context_menu: { label: 'Right-Click Blocked', category: 'action' },
  tab_switch: { label: 'Switched Tab / App', category: 'exam' },
  window_blur: { label: 'Window Lost Focus', category: 'exam' },
  fullscreen_exit: { label: 'Exited Fullscreen', category: 'exam' },
  multiple_tab_switches: { label: 'Multiple Tab Switches (Rapid)', category: 'exam' },
  possible_mobile_capture: { label: 'Possible Mobile Capture', category: 'capture' },
  suspicious_activity: { label: 'Unusual Activity', category: 'action' },
};

export function detectClientDeviceAndBrowser(): {
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  browserName: string;
  userAgent: string;
} {
  if (typeof navigator === 'undefined') {
    return { deviceType: 'Desktop', browserName: 'Unknown', userAgent: '' };
  }
  const ua = String(navigator.userAgent || '');
  const lower = ua.toLowerCase();

  let deviceType: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  const isIPad =
    /ipad/.test(lower) ||
    (lower.includes('macintosh') && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  if (isIPad || (/android/.test(lower) && !/mobile/.test(lower)) || /tablet/.test(lower)) {
    deviceType = 'Tablet';
  } else if (/iphone|ipod|android.*mobile|windows phone|blackberry|opera mini|mobile/.test(lower)) {
    deviceType = 'Mobile';
  }

  let browserName = 'Browser';
  if (/edga|edgios|edg\//.test(lower)) browserName = 'Edge';
  else if (/samsungbrowser/.test(lower)) browserName = 'Samsung Internet';
  else if (/opr\/|opera/.test(lower)) browserName = 'Opera';
  else if (/crios|chrome\//.test(lower) && !/wv\)|webview/.test(lower)) browserName = 'Chrome';
  else if (/fxios|firefox\//.test(lower)) browserName = 'Firefox';
  else if (/safari\//.test(lower) && !/chrome|crios|android/.test(lower)) browserName = 'Safari';
  else if (/wv\)|webview/.test(lower)) browserName = 'In-App Browser';

  return { deviceType, browserName, userAgent: ua.slice(0, 240) };
}

export function formatDurationCompact(seconds?: number | null): string {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

export function isMissingSecurityTableError(msg?: string, code?: string): boolean {
  const m = (msg || '').toLowerCase();
  const c = (code || '').toUpperCase();
  return (
    c === '42P01' ||
    c === 'PGRST205' ||
    c === 'PGRST202' ||
    c === '42883' ||
    m.includes('does not exist') ||
    m.includes('could not find the table') ||
    m.includes('could not find the function') ||
    m.includes('schema cache')
  );
}

export function setSecurityAlertStudent(info: ActiveSecurityStudentInfo | null): void {
  activeStudent = info ? { ...info } : null;
  if (!info) {
    lastAlertSentMap.clear();
    tabSwitchTimestamps = [];
  }
  studentListeners.forEach((cb) => cb(activeStudent));
}

export function getSecurityAlertStudent(): ActiveSecurityStudentInfo | null {
  return activeStudent;
}

export function subscribeSecurityAlertStudent(
  cb: (info: ActiveSecurityStudentInfo | null) => void
): () => void {
  studentListeners.add(cb);
  cb(activeStudent);
  return () => {
    studentListeners.delete(cb);
  };
}

export function setSecurityPageContext(label: string): () => void {
  const prev = currentPageContext;
  currentPageContext = (label || 'Portal').trim().slice(0, 200);
  return () => {
    if (currentPageContext === (label || 'Portal').trim().slice(0, 200)) {
      currentPageContext = prev;
    }
  };
}

export function getSecurityPageContext(): string {
  return currentPageContext;
}

function getDefaultCooldownMs(eventType: SecurityAlertEventType): number {
  if (eventType === 'context_menu' || eventType === 'copy_attempt') return 60_000;
  if (eventType === 'window_blur') return 30_000;
  if (eventType === 'tab_switch') return 20_000;
  if (eventType === 'possible_mobile_capture') return 10_000;
  return 15_000;
}

/**
 * Silently reports a student security/unusual activity event to Supabase.
 * Strictly no-op when no student session is active (e.g., Admin or signed-out).
 * Never throws and never displays any message to the student.
 */
export function reportSecurityAlert(params: {
  eventType: SecurityAlertEventType;
  severity?: SecurityAlertSeverity;
  pageContext?: string;
  details?: string;
}): void {
  if (!supabase || !activeStudent) return;

  const now = Date.now();
  let eventType = params.eventType;
  let severity: SecurityAlertSeverity = params.severity || 'low';
  let details = params.details || '';

  // Escalate repeated tab switches inside a 2-minute window
  if (eventType === 'tab_switch') {
    tabSwitchTimestamps = tabSwitchTimestamps.filter((ts) => now - ts < 120_000);
    tabSwitchTimestamps.push(now);
    if (tabSwitchTimestamps.length >= 3) {
      eventType = 'multiple_tab_switches';
      severity = 'high';
      details = details
        ? `${details} (${tabSwitchTimestamps.length} switches in 2 min)`
        : `Switched tab/app ${tabSwitchTimestamps.length} times within 2 minutes`;
    }
  }

  const key = `${eventType}::${params.pageContext || currentPageContext}`;
  const cooldown = getDefaultCooldownMs(eventType);
  const lastAt = lastAlertSentMap.get(key) || 0;
  if (now - lastAt < cooldown) return;
  lastAlertSentMap.set(key, now);

  const pageContext = (params.pageContext || currentPageContext || 'Portal').slice(0, 200);
  const userAgent =
    typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 240) : '';

  void (async () => {
    try {
      const { data, error } = await supabase.rpc('log_student_security_alert', {
        p_event_type: eventType,
        p_page_context: pageContext,
        p_details: details.slice(0, 320),
        p_severity: severity,
        p_user_agent: userAgent,
      });
      // Safe backward-compatibility fallback if SQL migration 064 hasn't been applied yet
      const skippedReason =
        data && typeof data === 'object' && 'skipped' in data
          ? String((data as { skipped?: unknown }).skipped || '')
          : '';
      if (!error && skippedReason === 'invalid_event' && eventType === 'possible_mobile_capture') {
        await supabase.rpc('log_student_security_alert', {
          p_event_type: 'suspicious_activity',
          p_page_context: pageContext,
          p_details: `[Possible Mobile Capture] ${details}`.slice(0, 320),
          p_severity: severity,
          p_user_agent: userAgent,
        });
        return;
      }
      if (error && isMissingSecurityTableError(error.message, (error as { code?: string }).code)) {
        return;
      }
    } catch {
      // Strictly silent on student side
    }
  })();
}

// ---------- Silent Student PDF View Logging ----------

export interface ActivePdfViewSession {
  ready: Promise<void>;
  updateDuration: (durationSeconds: number, closed?: boolean) => void;
  close: () => void;
}

/**
 * Logs when ANY non-admin student opens a PDF into public.pdf_view_logs
 * and tracks how long it stayed open. Never blocks on missing role/activeStudent.
 */
export function startStudentPdfViewLog(
  pdfName: string,
  pageContext?: string,
  options?: { pdfId?: string; isAdmin?: boolean }
): ActivePdfViewSession {
  const noopSession: ActivePdfViewSession = {
    ready: Promise.resolve(),
    updateDuration: () => {},
    close: () => {},
  };
  if (!supabase) {
    console.error('[PDF View Log] Supabase client unavailable');
    return noopSession;
  }
  if (options?.isAdmin === true) {
    return noopSession;
  }

  const client = supabase;
  const openedAtMs = Date.now();
  const openedAtIso = new Date(openedAtMs).toISOString();
  let logId: string | null = null;
  let closed = false;
  let pendingClose = false;
  let pendingDuration = 0;

  const sendUpdate = (durationSec: number, isClosed: boolean) => {
    if (!logId) return;
    const safeSec = Math.max(0, Math.floor(durationSec));
    void (async () => {
      try {
        const { error } = await client.rpc('log_student_pdf_view_update', {
          p_log_id: logId,
          p_duration_seconds: safeSec,
          p_closed: isClosed,
        });
        if (error) {
          console.error('[PDF View Log] Failed to update duration:', error.message || error);
        }
      } catch (err) {
        console.error('[PDF View Log] Duration update exception:', err);
      }
    })();
  };

  const { deviceType, browserName, userAgent } = detectClientDeviceAndBrowser();
  const cleanPdfName = (pdfName || 'Document').trim().slice(0, 240);
  const cleanPdfId = (options?.pdfId || cleanPdfName).trim().slice(0, 240);
  const cleanContext = (pageContext || currentPageContext || 'PDF Viewer').trim().slice(0, 200);

  const ready = (async () => {
    try {
      // Resolve identity from activeStudent OR fallback to authenticated Supabase user
      let resolvedId = activeStudent?.id ? String(activeStudent.id).trim() : '';
      let resolvedEmail = activeStudent?.email ? String(activeStudent.email).trim() : '';
      let resolvedName = activeStudent?.name ? String(activeStudent.name).trim() : '';
      let resolvedDivision = activeStudent?.division ? String(activeStudent.division).trim() : '';

      if (!resolvedId || !resolvedEmail) {
        const { data: userData, error: userErr } = await client.auth.getUser();
        if (userErr) {
          console.error('[PDF View Log] Could not read auth user:', userErr.message);
        }
        const u = userData?.user;
        if (!u) {
          console.error('[PDF View Log] Skipped: no authenticated user session found');
          return;
        }
        if (!resolvedId) resolvedId = u.id;
        if (!resolvedEmail) resolvedEmail = (u.email || '').trim();
        if (!resolvedName) {
          const metaName =
            typeof u.user_metadata?.full_name === 'string'
              ? u.user_metadata.full_name.trim()
              : typeof u.user_metadata?.name === 'string'
              ? u.user_metadata.name.trim()
              : '';
          resolvedName = metaName || resolvedEmail.split('@')[0] || 'Student';
        }
      }

      // 1. Primary path: 7-arg SECURITY DEFINER RPC (migration 064 fixed)
      let rpcRes = await client.rpc('log_student_pdf_view_open', {
        p_pdf_name: cleanPdfName,
        p_page_context: cleanContext,
        p_device_type: deviceType,
        p_browser_name: browserName,
        p_user_agent: userAgent,
        p_pdf_id: cleanPdfId,
        p_opened_at_ms: openedAtMs,
      });

      // 2. Backwards-compatible fallback: older 5-arg RPC signature if migration wasn't re-run yet
      if (
        rpcRes.error &&
        isMissingSecurityTableError(
          rpcRes.error.message,
          (rpcRes.error as { code?: string }).code
        )
      ) {
        rpcRes = await client.rpc('log_student_pdf_view_open', {
          p_pdf_name: cleanPdfName,
          p_page_context: cleanContext,
          p_device_type: deviceType,
          p_browser_name: browserName,
          p_user_agent: userAgent,
        });
      }

      const rpcPayload =
        rpcRes.data && typeof rpcRes.data === 'object'
          ? (rpcRes.data as { ok?: boolean; logId?: unknown; skipped?: unknown; error?: unknown })
          : null;

      if (!rpcRes.error && rpcPayload?.ok === true) {
        if (rpcPayload.skipped === 'admin') {
          return;
        }
        const newId = rpcPayload.logId;
        if (typeof newId === 'string' && newId.trim()) {
          logId = newId.trim();
          console.log('PDF log saved', {
            collection: 'pdf_view_logs',
            logId,
            pdfId: cleanPdfId,
            pdfTitle: cleanPdfName,
            studentEmail: resolvedEmail,
            deviceType,
            openedAtMs,
          });
          if (pendingClose || closed) {
            sendUpdate(
              Math.max(pendingDuration, Math.round((Date.now() - openedAtMs) / 1000)),
              true
            );
          } else if (pendingDuration > 0) {
            sendUpdate(pendingDuration, false);
          }
          return;
        }
      }

      console.error('[PDF View Log] RPC log_student_pdf_view_open failed, trying direct insert:', {
        rpcError: rpcRes.error?.message || rpcRes.error || null,
        rpcPayload,
      });

      // 3. Direct INSERT fallback into public.pdf_view_logs (exact same table name!)
      const insertFull = await client
        .from('pdf_view_logs')
        .insert({
          student_id: resolvedId,
          student_name: (resolvedName || 'Student').slice(0, 120),
          student_email: resolvedEmail.slice(0, 160) || null,
          student_division: resolvedDivision.slice(0, 40) || null,
          pdf_id: cleanPdfId,
          pdf_name: cleanPdfName,
          page_context: cleanContext,
          device_type: deviceType,
          browser_name: browserName,
          user_agent: userAgent,
          opened_at: openedAtIso,
          opened_at_ms: openedAtMs,
          duration_seconds: 0,
          is_active: true,
        })
        .select('id')
        .maybeSingle();

      if (!insertFull.error && insertFull.data?.id) {
        logId = String(insertFull.data.id);
        console.log('PDF log saved', {
          collection: 'pdf_view_logs',
          via: 'direct_insert',
          logId,
          pdfId: cleanPdfId,
          pdfTitle: cleanPdfName,
          studentEmail: resolvedEmail,
          deviceType,
          openedAtMs,
        });
        return;
      }

      // Legacy table shape fallback without pdf_id / opened_at_ms
      if (insertFull.error) {
        const msg = (insertFull.error.message || '').toLowerCase();
        if (msg.includes('pdf_id') || msg.includes('opened_at_ms')) {
          const insertLegacy = await client
            .from('pdf_view_logs')
            .insert({
              student_id: resolvedId,
              student_name: (resolvedName || 'Student').slice(0, 120),
              student_email: resolvedEmail.slice(0, 160) || null,
              student_division: resolvedDivision.slice(0, 40) || null,
              pdf_name: cleanPdfName,
              page_context: cleanContext,
              device_type: deviceType,
              browser_name: browserName,
              user_agent: userAgent,
              opened_at: openedAtIso,
              duration_seconds: 0,
              is_active: true,
            })
            .select('id')
            .maybeSingle();

          if (!insertLegacy.error && insertLegacy.data?.id) {
            logId = String(insertLegacy.data.id);
            console.log('PDF log saved', {
              collection: 'pdf_view_logs',
              via: 'direct_insert_legacy',
              logId,
              pdfTitle: cleanPdfName,
              studentEmail: resolvedEmail,
            });
            return;
          }
          console.error('[PDF View Log] Direct legacy insert failed:', insertLegacy.error);
          return;
        }
        console.error('[PDF View Log] Direct insert failed:', insertFull.error);
      }
    } catch (err) {
      console.error('[PDF View Log] Unexpected error saving PDF log:', err);
    }
  })();

  return {
    ready,
    updateDuration: (durationSeconds: number, markClosed = false) => {
      const sec = Math.max(0, Math.floor(durationSeconds));
      if (sec > pendingDuration) pendingDuration = sec;
      if (markClosed) {
        closed = true;
        pendingClose = true;
      }
      if (logId) {
        sendUpdate(pendingDuration, markClosed);
      }
    },
    close: () => {
      if (closed) return;
      closed = true;
      pendingClose = true;
      const elapsed = Math.max(pendingDuration, Math.round((Date.now() - openedAtMs) / 1000));
      pendingDuration = elapsed;
      if (logId) {
        sendUpdate(elapsed, true);
      }
    },
  };
}

// ---------- Security Settings (Watermark & Monitoring toggles) ----------

export function getCachedSecuritySettings(): SecuritySettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SecuritySettings>;
    return {
      watermark_enabled:
        typeof parsed.watermark_enabled === 'boolean' ? parsed.watermark_enabled : true,
      alerts_enabled: typeof parsed.alerts_enabled === 'boolean' ? parsed.alerts_enabled : true,
      updated_at: parsed.updated_at,
      updated_by: parsed.updated_by,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function cacheSecuritySettings(settings: SecuritySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

const SECURITY_SETTINGS_TTL_MS = 5 * 60_000;
let lastSecuritySettingsFetchedAt = 0;
let inFlightSecuritySettingsFetch: Promise<{
  ok: boolean;
  settings: SecuritySettings;
  tableMissing?: boolean;
}> | null = null;
const securitySettingsListeners = new Set<(settings: SecuritySettings) => void>();
let sharedSecuritySettingsChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null =
  null;

export async function fetchSecuritySettings(options?: { force?: boolean }): Promise<{
  ok: boolean;
  settings: SecuritySettings;
  tableMissing?: boolean;
}> {
  const cached = getCachedSecuritySettings();
  if (!supabase) return { ok: false, settings: cached };

  if (
    !options?.force &&
    lastSecuritySettingsFetchedAt > 0 &&
    Date.now() - lastSecuritySettingsFetchedAt < SECURITY_SETTINGS_TTL_MS
  ) {
    return { ok: true, settings: cached };
  }

  if (inFlightSecuritySettingsFetch) {
    return inFlightSecuritySettingsFetch;
  }

  inFlightSecuritySettingsFetch = (async () => {
    const { data, error } = await supabase
      .from('security_settings')
      .select('watermark_enabled, alerts_enabled, updated_at, updated_by')
      .eq('id', 'global')
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        settings: cached,
        tableMissing: isMissingSecurityTableError(error.message, (error as { code?: string }).code),
      };
    }

    lastSecuritySettingsFetchedAt = Date.now();
    if (!data) {
      return { ok: true, settings: cached };
    }

    const next: SecuritySettings = {
      watermark_enabled: Boolean(data.watermark_enabled),
      alerts_enabled: Boolean(data.alerts_enabled),
      updated_at: data.updated_at || undefined,
      updated_by: data.updated_by || null,
    };
    cacheSecuritySettings(next);
    return { ok: true, settings: next };
  })().finally(() => {
    inFlightSecuritySettingsFetch = null;
  });

  return inFlightSecuritySettingsFetch;
}

export async function updateSecuritySettings(
  patch: Partial<Pick<SecuritySettings, 'watermark_enabled' | 'alerts_enabled'>>,
  adminEmail?: string
): Promise<{ ok: boolean; settings?: SecuritySettings; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const current = await fetchSecuritySettings({ force: true });
  const next: SecuritySettings = {
    watermark_enabled:
      typeof patch.watermark_enabled === 'boolean'
        ? patch.watermark_enabled
        : current.settings.watermark_enabled,
    alerts_enabled:
      typeof patch.alerts_enabled === 'boolean'
        ? patch.alerts_enabled
        : current.settings.alerts_enabled,
    updated_at: new Date().toISOString(),
    updated_by: adminEmail || null,
  };

  const { error } = await supabase.from('security_settings').upsert(
    {
      id: 'global',
      watermark_enabled: next.watermark_enabled,
      alerts_enabled: next.alerts_enabled,
      updated_at: next.updated_at,
      updated_by: next.updated_by,
    },
    { onConflict: 'id' }
  );

  if (error) {
    return { ok: false, error: error.message || 'Unable to update security settings.' };
  }

  lastSecuritySettingsFetchedAt = Date.now();
  cacheSecuritySettings(next);
  securitySettingsListeners.forEach((cb) => cb(next));
  return { ok: true, settings: next };
}

export function subscribeSecuritySettings(
  onUpdate: (settings: SecuritySettings) => void
): () => void {
  const client = supabase;
  if (!client) return () => {};
  securitySettingsListeners.add(onUpdate);

  // Singleton shared Realtime channel so multiple PDF/Video watermarks never open duplicate channels
  if (!sharedSecuritySettingsChannel) {
    sharedSecuritySettingsChannel = client
      .channel('security_settings_shared')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'security_settings' },
        () => {
          lastSecuritySettingsFetchedAt = 0;
          void fetchSecuritySettings({ force: true }).then((res) => {
            if (res.ok) {
              securitySettingsListeners.forEach((cb) => cb(res.settings));
            }
          });
        }
      )
      .subscribe();
  }

  return () => {
    securitySettingsListeners.delete(onUpdate);
    if (securitySettingsListeners.size === 0 && sharedSecuritySettingsChannel) {
      const ch = sharedSecuritySettingsChannel;
      sharedSecuritySettingsChannel = null;
      void client.removeChannel(ch);
    }
  };
}

// ---------- Admin Security Alerts Management ----------

export async function fetchSecurityAlerts(limit = 250): Promise<{
  ok: boolean;
  alerts: SecurityAlertRecord[];
  tableMissing?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, alerts: [], error: 'Database unavailable.' };
  }

  let { data, error } = await supabase
    .from('security_alerts')
    .select(
      'id, student_id, student_name, student_email, student_division, event_type, severity, page_context, details, user_agent, is_reviewed, reviewed_at, reviewed_by, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(Math.max(10, Math.min(500, limit)));

  // Fallback if student_division column (migration 064) hasn't been added yet
  if (error && (error.message || '').toLowerCase().includes('student_division')) {
    const legacy = await supabase
      .from('security_alerts')
      .select(
        'id, student_id, student_name, student_email, event_type, severity, page_context, details, user_agent, is_reviewed, reviewed_at, reviewed_by, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(Math.max(10, Math.min(500, limit)));
    data = legacy.data as typeof data;
    error = legacy.error;
  }

  if (error) {
    return {
      ok: false,
      alerts: [],
      tableMissing: isMissingSecurityTableError(error.message, (error as { code?: string }).code),
      error: error.message || 'Unable to load security alerts.',
    };
  }

  return { ok: true, alerts: (data || []) as SecurityAlertRecord[] };
}

// ---------- Admin PDF View Logs Management ----------

export async function fetchPdfViewLogs(limit = 500): Promise<{
  ok: boolean;
  logs: PdfViewLogRecord[];
  tableMissing?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, logs: [], error: 'Database unavailable.' };
  }

  // No DB orderBy / date filter so rows with null timestamps or missing indexes are NEVER hidden.
  // Sorting happens cleanly on the frontend using opened_at_ms || opened_at || created_at.
  let { data, error } = await supabase
    .from('pdf_view_logs')
    .select(
      'id, student_id, student_name, student_email, student_division, pdf_id, pdf_name, page_context, device_type, browser_name, user_agent, opened_at, opened_at_ms, closed_at, duration_seconds, is_active, created_at'
    )
    .limit(Math.max(50, Math.min(1000, limit)));

  // Fallback if pdf_id / opened_at_ms columns haven't been added yet
  if (error) {
    const lower = (error.message || '').toLowerCase();
    if (lower.includes('pdf_id') || lower.includes('opened_at_ms')) {
      const legacy = await supabase
        .from('pdf_view_logs')
        .select(
          'id, student_id, student_name, student_email, student_division, pdf_name, page_context, device_type, browser_name, user_agent, opened_at, closed_at, duration_seconds, is_active, created_at'
        )
        .limit(Math.max(50, Math.min(1000, limit)));
      data = legacy.data as typeof data;
      error = legacy.error;
    }
  }

  if (error) {
    console.error('[PDF View Log] Admin fetchPdfViewLogs failed:', error);
    return {
      ok: false,
      logs: [],
      tableMissing: isMissingSecurityTableError(error.message, (error as { code?: string }).code),
      error: error.message || 'Unable to load PDF view logs.',
    };
  }

  const rows = ((data || []) as PdfViewLogRecord[]).slice().sort((a, b) => {
    const aMs = Number(a.opened_at_ms) || Date.parse(a.opened_at || a.created_at || '') || 0;
    const bMs = Number(b.opened_at_ms) || Date.parse(b.opened_at || b.created_at || '') || 0;
    return bMs - aMs;
  });

  return { ok: true, logs: rows };
}

export async function deletePdfViewLog(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('pdf_view_logs').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function clearAllPdfViewLogs(): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const rpcRes = await supabase.rpc('admin_clear_pdf_view_logs');
  if (!rpcRes.error) return { ok: true };
  if (isMissingSecurityTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    const { error } = await supabase.from('pdf_view_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  return { ok: false, error: rpcRes.error.message };
}

export function subscribePdfViewLogs(
  onEvent: () => void
): () => void {
  const client = supabase;
  if (!client) return () => {};
  let timer: number | null = null;
  const trigger = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onEvent();
    }, 300);
  };
  const channel = client
    .channel(`pdf_view_logs_admin_${Math.random().toString(36).slice(2, 9)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pdf_view_logs' },
      trigger
    )
    .subscribe();

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    void client.removeChannel(channel);
  };
}

export async function fetchUnreviewedSecurityAlertCount(): Promise<{
  count: number;
  tableMissing?: boolean;
}> {
  if (!supabase) return { count: 0 };
  const { count, error } = await supabase
    .from('security_alerts')
    .select('id', { count: 'exact', head: true })
    .eq('is_reviewed', false);

  if (error) {
    return {
      count: 0,
      tableMissing: isMissingSecurityTableError(error.message, (error as { code?: string }).code),
    };
  }
  return { count: count || 0 };
}

export async function markSecurityAlertsReviewed(params: {
  ids?: string[];
  markAll?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const rpcRes = await supabase.rpc('admin_mark_security_alerts_reviewed', {
    p_ids: params.ids || null,
    p_mark_all: Boolean(params.markAll),
  });
  if (!rpcRes.error) return { ok: true };

  // Fallback direct update (still protected by Admin-only RLS)
  if (isMissingSecurityTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    let query = supabase
      .from('security_alerts')
      .update({ is_reviewed: true, reviewed_at: new Date().toISOString() });
    if (params.markAll) {
      query = query.eq('is_reviewed', false);
    } else if (params.ids && params.ids.length > 0) {
      query = query.in('id', params.ids);
    } else {
      return { ok: true };
    }
    const { error } = await query;
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  return { ok: false, error: rpcRes.error.message };
}

export async function clearReviewedSecurityAlerts(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const rpcRes = await supabase.rpc('admin_clear_reviewed_security_alerts');
  if (!rpcRes.error) return { ok: true };

  if (isMissingSecurityTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    const { error } = await supabase
      .from('security_alerts')
      .delete()
      .eq('is_reviewed', true);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  return { ok: false, error: rpcRes.error.message };
}

export async function deleteSecurityAlert(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('security_alerts').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export function subscribeSecurityAlerts(
  onEvent: (payload: { eventType: string; record?: Partial<SecurityAlertRecord> }) => void
): () => void {
  const client = supabase;
  if (!client) return () => {};
  const channel = client
    .channel(`security_alerts_admin_${Math.random().toString(36).slice(2, 9)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'security_alerts' },
      (payload) => {
        onEvent({
          eventType: payload.eventType,
          record: (payload.new || payload.old) as Partial<SecurityAlertRecord> | undefined,
        });
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadSecurityAlertsCsv(alerts: SecurityAlertRecord[]): void {
  const headers = [
    'Date & Time',
    'Severity',
    'Event',
    'Student Name',
    'Division',
    'Student Email',
    'Page / Content',
    'Details',
    'Status',
    'Reviewed By',
  ];
  const rows = alerts.map((a) => {
    const dt = a.created_at ? new Date(a.created_at).toLocaleString('en-IN') : '';
    const eventLabel = SECURITY_EVENT_META[a.event_type]?.label || a.event_type;
    return [
      escapeCsvCell(dt),
      escapeCsvCell(a.severity.toUpperCase()),
      escapeCsvCell(eventLabel),
      escapeCsvCell(a.student_name || 'Student'),
      escapeCsvCell(a.student_division || ''),
      escapeCsvCell(a.student_email || ''),
      escapeCsvCell(a.page_context || ''),
      escapeCsvCell(a.details || ''),
      escapeCsvCell(a.is_reviewed ? 'Reviewed' : 'Pending'),
      escapeCsvCell(a.reviewed_by || ''),
    ].join(',');
  });
  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `security_alerts_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPdfViewLogsCsv(logs: PdfViewLogRecord[]): void {
  const headers = [
    'Date',
    'Open Time',
    'Close Time',
    'Duration',
    'Student Name',
    'Division',
    'Student Email',
    'PDF Name',
    'Device Type',
    'Browser',
    'Status',
  ];
  const rows = logs.map((l) => {
    const openDate = l.opened_at ? new Date(l.opened_at) : null;
    const closeDate = l.closed_at ? new Date(l.closed_at) : null;
    const dateStr = openDate && !Number.isNaN(openDate.getTime())
      ? openDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';
    const openTime = openDate && !Number.isNaN(openDate.getTime())
      ? openDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
      : '';
    const closeTime = closeDate && !Number.isNaN(closeDate.getTime())
      ? closeDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
      : '';
    return [
      escapeCsvCell(dateStr),
      escapeCsvCell(openTime),
      escapeCsvCell(closeTime),
      escapeCsvCell(formatDurationCompact(l.duration_seconds)),
      escapeCsvCell(l.student_name || 'Student'),
      escapeCsvCell(l.student_division || ''),
      escapeCsvCell(l.student_email || ''),
      escapeCsvCell(l.pdf_name || ''),
      escapeCsvCell(l.device_type || 'Desktop'),
      escapeCsvCell(l.browser_name || ''),
      escapeCsvCell(l.is_active ? 'Open / Active' : 'Closed'),
    ].join(',');
  });
  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pdf_view_logs_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
