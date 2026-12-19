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
  | 'suspicious_activity';

export type SecurityAlertSeverity = 'low' | 'medium' | 'high';

export interface SecurityAlertRecord {
  id: string;
  student_id: string;
  student_name: string | null;
  student_email: string | null;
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
  suspicious_activity: { label: 'Unusual Activity', category: 'action' },
};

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
  if (eventType === 'context_menu' || eventType === 'copy_attempt') return 20_000;
  if (eventType === 'window_blur') return 25_000;
  if (eventType === 'tab_switch') return 15_000;
  return 10_000;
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
      const { error } = await supabase.rpc('log_student_security_alert', {
        p_event_type: eventType,
        p_page_context: pageContext,
        p_details: details.slice(0, 320),
        p_severity: severity,
        p_user_agent: userAgent,
      });
      if (error && isMissingSecurityTableError(error.message, (error as { code?: string }).code)) {
        // Migration 054 not run yet; fail silently
        return;
      }
    } catch {
      // Strictly silent on student side
    }
  })();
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

export async function fetchSecuritySettings(): Promise<{
  ok: boolean;
  settings: SecuritySettings;
  tableMissing?: boolean;
}> {
  const cached = getCachedSecuritySettings();
  if (!supabase) return { ok: false, settings: cached };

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
}

export async function updateSecuritySettings(
  patch: Partial<Pick<SecuritySettings, 'watermark_enabled' | 'alerts_enabled'>>,
  adminEmail?: string
): Promise<{ ok: boolean; settings?: SecuritySettings; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const current = await fetchSecuritySettings();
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

  cacheSecuritySettings(next);
  return { ok: true, settings: next };
}

export function subscribeSecuritySettings(
  onUpdate: (settings: SecuritySettings) => void
): () => void {
  const client = supabase;
  if (!client) return () => {};
  const channel = client
    .channel(`security_settings_${Math.random().toString(36).slice(2, 9)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'security_settings' },
      () => {
        void fetchSecuritySettings().then((res) => {
          if (res.ok) onUpdate(res.settings);
        });
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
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

  const { data, error } = await supabase
    .from('security_alerts')
    .select(
      'id, student_id, student_name, student_email, event_type, severity, page_context, details, user_agent, is_reviewed, reviewed_at, reviewed_by, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(Math.max(10, Math.min(500, limit)));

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
