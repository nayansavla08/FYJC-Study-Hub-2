import { supabase } from './supabase';

export interface LoginRestrictionEntry {
  email: string;
  studentName: string;
  isRestricted: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export type LoginRestrictionsMap = Record<string, LoginRestrictionEntry>;

export const DEFAULT_LOGIN_RESTRICTED_STUDENTS: readonly {
  email: string;
  studentName: string;
}[] = [
  { email: 'sejpalkheer07@gmail.com', studentName: 'Kheer Thakkar' },
  { email: 'sukhejameghana@gmail.com', studentName: 'Meghana Sukheja' },
];

const LOCAL_STORAGE_KEY = 'fyjc_login_restrictions_v1';
const LOCAL_EVENT_NAME = 'fyjc-login-restrictions-updated';

const DEFAULT_EMAIL_SET = new Set(
  DEFAULT_LOGIN_RESTRICTED_STUDENTS.map((s) => s.email.toLowerCase())
);

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function isMissingSchemaError(message?: string, code?: string): boolean {
  const m = String(message || '').toLowerCase();
  const c = String(code || '').toUpperCase();
  return (
    c === '42P01' ||
    c === '42883' ||
    c === '42703' ||
    c === 'PGRST202' ||
    c === 'PGRST205' ||
    m.includes('does not exist') ||
    m.includes('could not find the table') ||
    m.includes('could not find the function')
  );
}

function buildDefaultMap(): LoginRestrictionsMap {
  const map: LoginRestrictionsMap = {};
  for (const item of DEFAULT_LOGIN_RESTRICTED_STUDENTS) {
    const key = normalizeEmail(item.email);
    map[key] = {
      email: key,
      studentName: item.studentName,
      isRestricted: true,
      updatedAt: null,
      updatedBy: 'default',
    };
  }
  return map;
}

export function readLocalLoginRestrictions(): LoginRestrictionsMap {
  if (typeof window === 'undefined') return buildDefaultMap();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return buildDefaultMap();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return buildDefaultMap();
    const result: LoginRestrictionsMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const entry = v as Partial<LoginRestrictionEntry>;
      const email = normalizeEmail(entry.email || k);
      if (!email) continue;
      result[email] = {
        email,
        studentName: String(entry.studentName || email).trim(),
        isRestricted: Boolean(entry.isRestricted),
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
        updatedBy: typeof entry.updatedBy === 'string' ? entry.updatedBy : null,
      };
    }
    return result;
  } catch {
    return buildDefaultMap();
  }
}

function writeLocalLoginRestrictions(map: LoginRestrictionsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(LOCAL_EVENT_NAME));
  } catch {
    // Ignore storage quota errors
  }
}

export function isEmailRestrictedInMap(
  map: LoginRestrictionsMap,
  email?: string | null,
  profileLoginRestricted?: boolean
): boolean {
  const key = normalizeEmail(email || '');
  if (!key) return Boolean(profileLoginRestricted);
  if (Object.prototype.hasOwnProperty.call(map, key)) {
    return map[key].isRestricted;
  }
  if (typeof profileLoginRestricted === 'boolean') {
    return profileLoginRestricted;
  }
  return DEFAULT_EMAIL_SET.has(key);
}

/**
 * Authoritative student-side check run strictly during login & session restore.
 * Never affects Admins or unrestricted students.
 * Never leaks other students' restriction records.
 */
export async function checkCurrentStudentLoginRestricted(
  email?: string | null,
  profileLoginRestricted?: boolean
): Promise<boolean> {
  const normalized = normalizeEmail(email || '');

  if (supabase) {
    // 1. Authoritative security-definer RPC (checks student_login_restrictions + profiles)
    const rpcRes = await supabase.rpc('check_my_login_restricted');
    if (!rpcRes.error && typeof rpcRes.data === 'boolean') {
      return rpcRes.data;
    }

    // 2. Fallback: direct RLS-protected row read for own email only
    if (normalized) {
      const rowRes = await supabase
        .from('student_login_restrictions')
        .select('is_restricted')
        .eq('email', normalized)
        .maybeSingle();

      if (!rowRes.error) {
        if (rowRes.data && typeof (rowRes.data as { is_restricted?: unknown }).is_restricted === 'boolean') {
          return Boolean((rowRes.data as { is_restricted: boolean }).is_restricted);
        }
        // Table exists and student has no row => not restricted unless profile explicitly says so
        return Boolean(profileLoginRestricted);
      }
    }
  }

  // 3. Explicit profile column if present
  if (typeof profileLoginRestricted === 'boolean' && profileLoginRestricted) {
    return true;
  }

  // 4. Schema not yet migrated: fall back to local cache seeded with the 2 default emails only
  const localMap = readLocalLoginRestrictions();
  if (normalized && Object.prototype.hasOwnProperty.call(localMap, normalized)) {
    return localMap[normalized].isRestricted;
  }
  return DEFAULT_EMAIL_SET.has(normalized);
}

/**
 * Admin: fetch all login restriction entries.
 */
export async function fetchLoginRestrictions(): Promise<{
  ok: boolean;
  map: LoginRestrictionsMap;
  schemaMissing?: boolean;
}> {
  if (!supabase) {
    return { ok: true, map: readLocalLoginRestrictions(), schemaMissing: true };
  }

  const rpcRes = await supabase.rpc('admin_list_login_restrictions');
  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    const map: LoginRestrictionsMap = {};
    for (const raw of rpcRes.data as Record<string, unknown>[]) {
      const email = normalizeEmail(String(raw.email || ''));
      if (!email) continue;
      map[email] = {
        email,
        studentName: String(raw.student_name || email).trim(),
        isRestricted: Boolean(raw.is_restricted),
        updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : null,
        updatedBy: typeof raw.updated_by === 'string' ? raw.updated_by : null,
      };
    }
    writeLocalLoginRestrictions(map);
    return { ok: true, map };
  }

  // Fallback to direct table select
  const tableRes = await supabase
    .from('student_login_restrictions')
    .select('email, student_name, is_restricted, updated_at, updated_by');

  if (!tableRes.error && Array.isArray(tableRes.data)) {
    const map: LoginRestrictionsMap = {};
    for (const raw of tableRes.data as Record<string, unknown>[]) {
      const email = normalizeEmail(String(raw.email || ''));
      if (!email) continue;
      map[email] = {
        email,
        studentName: String(raw.student_name || email).trim(),
        isRestricted: Boolean(raw.is_restricted),
        updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : null,
        updatedBy: typeof raw.updated_by === 'string' ? raw.updated_by : null,
      };
    }
    writeLocalLoginRestrictions(map);
    return { ok: true, map };
  }

  const missing = isMissingSchemaError(
    tableRes.error?.message || rpcRes.error?.message,
    (tableRes.error as { code?: string } | null)?.code ||
      (rpcRes.error as { code?: string } | null)?.code
  );
  return { ok: false, map: readLocalLoginRestrictions(), schemaMissing: missing };
}

/**
 * Admin: turn ON/OFF login restriction for a specific student (or add a new student).
 * Strictly NEVER modifies approval_status, license_status, or is_blocked.
 */
export async function setStudentLoginRestriction(
  email: string,
  studentName: string,
  isRestricted: boolean
): Promise<{
  ok: boolean;
  map: LoginRestrictionsMap;
  error?: string;
  schemaMissing?: boolean;
}> {
  const normalized = normalizeEmail(email);
  const cleanName = String(studentName || '').trim() || normalized;
  if (!normalized || !normalized.includes('@')) {
    return {
      ok: false,
      map: readLocalLoginRestrictions(),
      error: 'Enter a valid student email ID.',
    };
  }

  const nextLocal = { ...readLocalLoginRestrictions() };
  nextLocal[normalized] = {
    email: normalized,
    studentName: cleanName,
    isRestricted,
    updatedAt: new Date().toISOString(),
  };

  if (!supabase) {
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal, schemaMissing: true };
  }

  const rpcRes = await supabase.rpc('admin_set_student_login_restriction', {
    p_email: normalized,
    p_student_name: cleanName,
    p_is_restricted: isRestricted,
  });

  if (!rpcRes.error) {
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  // Fallback to direct table upsert + profiles flag sync
  const upsertRes = await supabase.from('student_login_restrictions').upsert(
    {
      email: normalized,
      student_name: cleanName,
      is_restricted: isRestricted,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'email' }
  );

  if (!upsertRes.error) {
    await supabase
      .from('profiles')
      .update({ login_restricted: isRestricted })
      .ilike('email', normalized);
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  const missing = isMissingSchemaError(
    upsertRes.error.message || rpcRes.error.message,
    (upsertRes.error as { code?: string }).code ||
      (rpcRes.error as { code?: string }).code
  );
  if (missing) {
    // Still try updating profiles.login_restricted if column exists
    await supabase
      .from('profiles')
      .update({ login_restricted: isRestricted })
      .ilike('email', normalized);
    writeLocalLoginRestrictions(nextLocal);
    return {
      ok: true,
      map: nextLocal,
      schemaMissing: true,
    };
  }

  return {
    ok: false,
    map: readLocalLoginRestrictions(),
    error: upsertRes.error.message || rpcRes.error.message || 'Unable to update login restriction.',
  };
}

/**
 * Admin: remove a student from the login restriction list (unrestricts immediately).
 */
export async function removeStudentLoginRestriction(email: string): Promise<{
  ok: boolean;
  map: LoginRestrictionsMap;
  error?: string;
}> {
  const normalized = normalizeEmail(email);
  const nextLocal = { ...readLocalLoginRestrictions() };
  delete nextLocal[normalized];

  if (!supabase) {
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  const rpcRes = await supabase.rpc('admin_remove_student_login_restriction', {
    p_email: normalized,
  });

  if (!rpcRes.error) {
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  const delRes = await supabase
    .from('student_login_restrictions')
    .delete()
    .eq('email', normalized);

  if (!delRes.error) {
    await supabase
      .from('profiles')
      .update({ login_restricted: false })
      .ilike('email', normalized);
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  if (
    isMissingSchemaError(
      delRes.error.message || rpcRes.error.message,
      (delRes.error as { code?: string }).code
    )
  ) {
    writeLocalLoginRestrictions(nextLocal);
    return { ok: true, map: nextLocal };
  }

  return {
    ok: false,
    map: readLocalLoginRestrictions(),
    error: delRes.error.message || rpcRes.error.message || 'Unable to remove student from restriction list.',
  };
}

export function subscribeLoginRestrictions(onChange: () => void): () => void {
  const onLocalEvent = () => onChange();
  if (typeof window !== 'undefined') {
    window.addEventListener(LOCAL_EVENT_NAME, onLocalEvent);
  }

  let cleanupChannel: (() => void) | null = null;
  if (supabase) {
    const client = supabase;
    const ch = client
      .channel(`login-restrictions-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'student_login_restrictions' },
        () => onChange()
      )
      .subscribe();
    cleanupChannel = () => {
      void client.removeChannel(ch);
    };
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(LOCAL_EVENT_NAME, onLocalEvent);
    }
    cleanupChannel?.();
  };
}
