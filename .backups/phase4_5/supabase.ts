import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL_PLACEHOLDER = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY_PLACEHOLDER = 'YOUR_SUPABASE_ANON_KEY';

export const supabaseUrl: string = (
  import.meta.env?.VITE_SUPABASE_URL || ''
).trim();
export const supabaseAnonKey: string = (
  import.meta.env?.VITE_SUPABASE_ANON_KEY || ''
).trim();

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  supabaseUrl.length > 0 &&
  supabaseAnonKey.length > 0 &&
  supabaseUrl !== SUPABASE_URL_PLACEHOLDER &&
  supabaseAnonKey !== SUPABASE_ANON_KEY_PLACEHOLDER &&
  isValidHttpUrl(supabaseUrl);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export interface RegistrationPayload {
  fullName: string;
  email: string;
  password: string;
  className?: string;
  phone?: string;
}

export interface StudentProfile {
  id?: string | number;
  full_name: string;
  email: string;
  class_name: string;
  division: string;
  phone: string;
  roll_no: string;
  completed_chapters: number;
  total_chapters: number;
  streak_count: number;
  last_study_date: string | null;
  role?: string;
  approval_status?: string;
  profile_completed?: boolean;
  is_demo?: boolean;
}

export type AdminRole = 'admin' | 'super_admin';

export interface AdminProfile {
  id?: string | number;
  email: string;
  name: string;
  role: AdminRole;
}

export interface RuleRegulation {
  id: string;
  title: string;
  description: string;
  category?: string;
  created_at?: string;
}

export type AuthActionResult =
  | {
      ok: true;
      role: 'student';
      message: string;
      student: StudentProfile;
    }
  | {
      ok: true;
      role: 'admin';
      message: string;
      admin: AdminProfile;
    }
  | {
      ok: false;
      message: string;
    };

export interface StoredSessionDescriptor {
  role: 'student' | 'admin';
  email: string;
  id?: string | number;
  is_demo?: boolean;
}

export const DEFAULT_TOTAL_CHAPTERS = 24;
const SESSION_STORAGE_KEY = 'fyjc_active_session';
const CHAPTERS_STORAGE_PREFIX = 'fyjc_completed_chapters_';

function toSafeString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

export function createDemoStudentProfile(): StudentProfile {
  return {
    id: 'demo-student',
    full_name: 'Demo Student',
    email: 'test@gmail.com',
    class_name: 'FYJC Commerce',
    division: 'FYJC Commerce',
    phone: '',
    roll_no: '01',
    completed_chapters: 0,
    total_chapters: DEFAULT_TOTAL_CHAPTERS,
    streak_count: 0,
    last_study_date: null,
    role: 'student',
    approval_status: 'approved',
    profile_completed: true,
    is_demo: true,
  };
}

export function getSavedSession(): StoredSessionDescriptor | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSessionDescriptor;
    if (
      (parsed.role === 'student' || parsed.role === 'admin') &&
      typeof parsed.email === 'string' &&
      parsed.email.trim().length > 0
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(descriptor: StoredSessionDescriptor): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(descriptor));
  } catch {
    // Ignore storage error
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function getStoredCompletedChapterIds(email: string): string[] {
  try {
    const raw = localStorage.getItem(
      `${CHAPTERS_STORAGE_PREFIX}${email.toLowerCase()}`
    );
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

export function saveStoredCompletedChapterIds(
  email: string,
  chapterIds: string[]
): void {
  try {
    localStorage.setItem(
      `${CHAPTERS_STORAGE_PREFIX}${email.toLowerCase()}`,
      JSON.stringify(chapterIds)
    );
  } catch {
    // Ignore storage error
  }
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateKey(date: Date = new Date()): string {
  const prev = new Date(date);
  prev.setDate(prev.getDate() - 1);
  return getLocalDateKey(prev);
}

export function evaluateStreakOnOpen(
  lastStudyDate: string | null,
  streakCount: number
): { streakCount: number; shouldPersist: boolean } {
  const safeCount = Math.max(0, Number(streakCount) || 0);
  if (!lastStudyDate) {
    return { streakCount: 0, shouldPersist: safeCount !== 0 };
  }
  const today = getLocalDateKey();
  const yesterday = getYesterdayDateKey();
  if (lastStudyDate === today || lastStudyDate === yesterday) {
    return { streakCount: safeCount, shouldPersist: false };
  }
  return { streakCount: 0, shouldPersist: safeCount !== 0 };
}

export function computeStreakOnStudy(
  lastStudyDate: string | null,
  streakCount: number
): { streakCount: number; lastStudyDate: string; changed: boolean } {
  const today = getLocalDateKey();
  const yesterday = getYesterdayDateKey();
  const safeCount = Math.max(0, Number(streakCount) || 0);

  if (lastStudyDate === today) {
    const nextCount = Math.max(1, safeCount);
    return {
      streakCount: nextCount,
      lastStudyDate: today,
      changed: nextCount !== safeCount,
    };
  }

  if (lastStudyDate === yesterday) {
    return {
      streakCount: safeCount + 1,
      lastStudyDate: today,
      changed: true,
    };
  }

  return {
    streakCount: 1,
    lastStudyDate: today,
    changed: true,
  };
}

export function calculateProgressPercent(
  completedChapters: number,
  totalChapters: number
): number {
  if (!totalChapters || totalChapters <= 0) return 0;
  const pct = Math.round((completedChapters / totalChapters) * 100);
  return Math.min(100, Math.max(0, pct));
}

function normalizeStudentRow(row: Record<string, unknown>): StudentProfile {
  const firstName = toSafeString(row.first_name);
  const surname = toSafeString(row.surname);
  const combinedName = [firstName, surname].filter(Boolean).join(' ');
  const fullName =
    combinedName ||
    toSafeString(row.full_name) ||
    toSafeString(row.name) ||
    toSafeString(row.student_name) ||
    'Student';
  const email = toSafeString(row.email).toLowerCase();
  const division =
    toSafeString(row.division) ||
    toSafeString(row.class) ||
    toSafeString(row.class_name);
  const className =
    division ||
    toSafeString(row.class_name) ||
    toSafeString(row.class) ||
    toSafeString(row.std);
  const phone =
    toSafeString(row.phone) ||
    toSafeString(row.phone_number) ||
    toSafeString(row.mobile);
  const rollNo = toSafeString(row.roll_no);
  const role = toSafeString(row.role).toLowerCase() || undefined;
  const approvalStatus =
    toSafeString(row.approval_status).toLowerCase() || undefined;
  const profileCompleted =
    typeof row.profile_completed === 'boolean'
      ? row.profile_completed
      : undefined;

  const rawCompleted =
    typeof row.completed_chapters === 'number' ? row.completed_chapters : 0;
  const rawTotal =
    typeof row.total_chapters === 'number' && row.total_chapters > 0
      ? row.total_chapters
      : DEFAULT_TOTAL_CHAPTERS;
  const rawStreak =
    typeof row.streak_count === 'number' ? row.streak_count : 0;
  const rawLastDate =
    typeof row.last_study_date === 'string' ? row.last_study_date : null;

  return {
    id:
      typeof row.id === 'string' || typeof row.id === 'number'
        ? row.id
        : undefined,
    full_name: fullName,
    email,
    class_name: className,
    division,
    phone,
    roll_no: rollNo,
    completed_chapters: rawCompleted,
    total_chapters: rawTotal,
    streak_count: rawStreak,
    last_study_date: rawLastDate,
    role,
    approval_status: approvalStatus,
    profile_completed: profileCompleted,
  };
}

function normalizeRuleRow(
  row: Record<string, unknown>,
  index: number
): RuleRegulation {
  const id = toSafeString(row.id ?? row.rule_id) || `rule-${index}`;
  const title =
    toSafeString(row.title) ||
    toSafeString(row.rule_title) ||
    toSafeString(row.heading) ||
    toSafeString(row.name) ||
    toSafeString(row.subject);
  const description =
    toSafeString(row.description) ||
    toSafeString(row.rule) ||
    toSafeString(row.rule_text) ||
    toSafeString(row.content) ||
    toSafeString(row.details) ||
    toSafeString(row.text) ||
    toSafeString(row.regulation);
  const category = toSafeString(row.category || row.section) || undefined;
  const createdAt = toSafeString(row.created_at) || undefined;

  if (title || description) {
    return {
      id,
      title: title || description,
      description: title && description && title !== description ? description : title ? description : '',
      category,
      created_at: createdAt,
    };
  }

  // Fallback to any non-id, non-timestamp string column present in the table
  const ignoredKeys = new Set(['id', 'rule_id', 'created_at', 'updated_at']);
  const textValues = Object.entries(row)
    .filter(([key, val]) => !ignoredKeys.has(key) && typeof val === 'string' && val.trim().length > 0)
    .map(([, val]) => (val as string).trim());

  return {
    id,
    title: textValues[0] || `Rule ${index + 1}`,
    description: textValues.slice(1).join(' — '),
    category,
    created_at: createdAt,
  };
}

function isMissingTableError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

function isMissingColumnError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    lower.includes('schema cache') ||
    (lower.includes('column') && lower.includes('does not exist'))
  );
}

const RULES_EVENT = 'fyjc-rules-changed';

function notifyRulesChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RULES_EVENT));
  }
}

export async function fetchRulesRegulations(): Promise<{
  ok: boolean;
  rules: RuleRegulation[];
  error?: string;
}> {
  if (!supabase) {
    return {
      ok: true,
      rules: [],
    };
  }

  const { data, error } = await supabase
    .from('rules_regulations')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingTableError(error.message, (error as { code?: string }).code)) {
      return {
        ok: true,
        rules: [],
      };
    }

    // Retry without ordering by created_at in case column order differs
    const fallback = await supabase.from('rules_regulations').select('*');
    if (fallback.error) {
      if (
        isMissingTableError(
          fallback.error.message,
          (fallback.error as { code?: string }).code
        )
      ) {
        return {
          ok: true,
          rules: [],
        };
      }
      return {
        ok: false,
        rules: [],
        error: fallback.error.message,
      };
    }
    const rows = (fallback.data || []) as Record<string, unknown>[];
    return {
      ok: true,
      rules: rows.map((row, idx) => normalizeRuleRow(row, idx)),
    };
  }

  const rows = (data || []) as Record<string, unknown>[];
  return {
    ok: true,
    rules: rows.map((row, idx) => normalizeRuleRow(row, idx)),
  };
}

export async function createRuleRegulation(payload: {
  title: string;
  content: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const title = payload.title.trim();
  const description = payload.content.trim();

  const { error } = await supabase.from('rules_regulations').insert([
    {
      title,
      description,
    },
  ]);

  if (error) {
    if (isMissingColumnError(error.message, (error as { code?: string }).code)) {
      const { error: legacyErr } = await supabase
        .from('rules_regulations')
        .insert([{ title, content: description }]);
      if (legacyErr) {
        return { ok: false, error: legacyErr.message };
      }
      notifyRulesChange();
      return { ok: true };
    }
    return { ok: false, error: error.message };
  }

  notifyRulesChange();
  return { ok: true };
}

export async function updateRuleRegulation(
  id: string,
  payload: { title: string; content: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const title = payload.title.trim();
  const description = payload.content.trim();

  const { error } = await supabase
    .from('rules_regulations')
    .update({
      title,
      description,
    })
    .eq('id', id);

  if (error) {
    if (isMissingColumnError(error.message, (error as { code?: string }).code)) {
      const { error: legacyErr } = await supabase
        .from('rules_regulations')
        .update({ title, content: description })
        .eq('id', id);
      if (legacyErr) {
        return { ok: false, error: legacyErr.message };
      }
      notifyRulesChange();
      return { ok: true };
    }
    return { ok: false, error: error.message };
  }

  notifyRulesChange();
  return { ok: true };
}

export async function deleteRuleRegulation(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { error } = await supabase
    .from('rules_regulations')
    .delete()
    .eq('id', id);

  if (error) {
    return { ok: false, error: error.message };
  }

  notifyRulesChange();
  return { ok: true };
}

export function subscribeRulesRegulations(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`rules-regulations-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'rules_regulations' },
      () => {
        onUpdate();
      }
    )
    .subscribe();

  const onLocalEvent = () => onUpdate();
  const onFocus = () => onUpdate();
  window.addEventListener(RULES_EVENT, onLocalEvent);
  window.addEventListener('focus', onFocus);

  const pollId = window.setInterval(onUpdate, 15000);

  return () => {
    window.removeEventListener(RULES_EVENT, onLocalEvent);
    window.removeEventListener('focus', onFocus);
    window.clearInterval(pollId);
    void client.removeChannel(channel);
  };
}

export async function registerStudent(
  payload: RegistrationPayload
): Promise<{ ok: boolean; message: string; student?: StudentProfile }> {
  if (!supabase) {
    return {
      ok: false,
      message:
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const trimmedName = payload.fullName.trim();
  const nameParts = trimmedName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || trimmedName;
  const surname = nameParts.slice(1).join(' ');
  const normalizedEmail = payload.email.trim().toLowerCase();
  const trimmedClass = (payload.className || '').trim();

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: payload.password,
    options: {
      data: {
        full_name: trimmedName,
        first_name: firstName,
        surname,
      },
    },
  });

  if (signUpError) {
    return {
      ok: false,
      message: signUpError.message,
    };
  }

  if (signUpData.user) {
    await supabase.from('profiles').upsert(
      [
        {
          id: signUpData.user.id,
          email: normalizedEmail,
          first_name: firstName,
          surname,
          division: trimmedClass,
          role: 'student',
          profile_completed: false,
          approval_status: 'pending',
        },
      ],
      { onConflict: 'id', ignoreDuplicates: true }
    );
  }

  return {
    ok: true,
    message:
      'Registration successful! Verify your email and wait for Admin approval before logging in.',
  };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function isExplicitAdminRole(value: unknown): value is AdminRole {
  const normalized = toSafeString(value).toLowerCase();
  return normalized === 'admin' || normalized === 'super_admin';
}

async function fetchVerifiedProfileRow(
  client: SupabaseClient,
  userId: string,
  userEmail: string
): Promise<{ row: Record<string, unknown> | null; error: { message: string } | null }> {
  if (!userId) {
    return { row: null, error: { message: 'Missing authenticated user ID.' } };
  }

  const byId = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (byId.error) {
    return { row: null, error: byId.error };
  }

  if (byId.data) {
    return { row: byId.data as Record<string, unknown>, error: null };
  }

  const normalizedEmail = userEmail.trim().toLowerCase();
  if (!normalizedEmail) {
    return { row: null, error: null };
  }

  const byEmail = await client
    .from('profiles')
    .select('*')
    .ilike('email', escapeLikePattern(normalizedEmail))
    .maybeSingle();

  if (byEmail.error) {
    return { row: null, error: byEmail.error };
  }

  const row = byEmail.data as Record<string, unknown> | null;
  if (!row || toSafeString(row.email).toLowerCase() !== normalizedEmail) {
    return { row: null, error: null };
  }

  return { row, error: null };
}

function buildAdminProfileFromRow(
  row: Record<string, unknown>,
  authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> },
  fallbackEmail: string
): AdminProfile | null {
  const rawRole = toSafeString(row.role).toLowerCase();
  if (!isExplicitAdminRole(rawRole)) {
    return null;
  }

  const profileName = [
    toSafeString(row.first_name),
    toSafeString(row.surname),
  ]
    .filter(Boolean)
    .join(' ');

  const metaName =
    typeof authUser.user_metadata?.full_name === 'string'
      ? authUser.user_metadata.full_name.trim()
      : typeof authUser.user_metadata?.name === 'string'
      ? authUser.user_metadata.name.trim()
      : '';

  const verifiedEmail = (
    toSafeString(row.email) ||
    authUser.email ||
    fallbackEmail
  )
    .trim()
    .toLowerCase();

  return {
    id:
      typeof row.id === 'string' || typeof row.id === 'number'
        ? row.id
        : authUser.id,
    email: verifiedEmail,
    name:
      profileName ||
      metaName ||
      (rawRole === 'super_admin' ? 'Super Admin' : 'Admin'),
    role: rawRole,
  };
}

export async function loginAdminOnly(
  email: string,
  password: string,
  clientOverride?: SupabaseClient | null
): Promise<AuthActionResult> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return {
      ok: false,
      message:
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    return {
      ok: false,
      message: 'Enter your email ID and password.',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    const errMsg = error.message.toLowerCase();
    const errCode = (error as { code?: string }).code;
    if (
      errCode === 'user_not_found' ||
      errMsg.includes('user not found') ||
      errMsg.includes('invalid login credentials')
    ) {
      return {
        ok: false,
        message: 'User not found',
      };
    }
    return {
      ok: false,
      message: error.message,
    };
  }

  if (!data.user) {
    return {
      ok: false,
      message: 'User not found',
    };
  }

  const userEmail = (data.user.email || normalizedEmail).trim().toLowerCase();
  const { row: profileRow, error: profileError } = await fetchVerifiedProfileRow(
    client,
    data.user.id,
    userEmail
  );

  // Fail-closed: DB errors, missing profiles, or non-(admin|super_admin) roles are denied.
  if (profileError || !profileRow) {
    await client.auth.signOut();
    clearSession();
    return {
      ok: false,
      message: 'Access denied',
    };
  }

  const adminProfile = buildAdminProfileFromRow(
    profileRow,
    data.user,
    userEmail
  );
  if (!adminProfile) {
    await client.auth.signOut();
    clearSession();
    return {
      ok: false,
      message: 'Access denied',
    };
  }

  saveSession({
    role: 'admin',
    email: adminProfile.email,
    id: adminProfile.id,
  });

  return {
    ok: true,
    role: 'admin',
    message: 'Admin login successful.',
    admin: adminProfile,
  };
}

export async function loginAccount(
  email: string,
  password: string,
  clientOverride?: SupabaseClient | null
): Promise<AuthActionResult> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }

  try {
    // 1. Authenticate password via Supabase Auth
    const { data: authData, error: authError } =
      await client.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

    if (authError || !authData.user) {
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const userEmail = (authData.user.email || normalizedEmail)
      .trim()
      .toLowerCase();

    // 2. Fetch verified profile from profiles table
    const { row: profileRow, error: profileError } =
      await fetchVerifiedProfileRow(client, authData.user.id, userEmail);

    if (profileError || !profileRow) {
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const profileRole = toSafeString(profileRow.role).toLowerCase();
    const approvalStatus = toSafeString(profileRow.approval_status).toLowerCase();

    // 3. Explicit admin / super_admin route (allowed even when approval_status is "pending")
    if (isExplicitAdminRole(profileRole)) {
      const adminProfile = buildAdminProfileFromRow(
        profileRow,
        authData.user,
        userEmail
      );
      if (!adminProfile) {
        await client.auth.signOut();
        clearSession();
        return {
          ok: false,
          message: 'Invalid Login Details',
        };
      }

      saveSession({
        role: 'admin',
        email: adminProfile.email,
        id: adminProfile.id,
      });

      return {
        ok: true,
        role: 'admin',
        message: 'Login successful.',
        admin: adminProfile,
      };
    }

    // 4. Fail-closed student check: requires explicit role === 'student' AND approval_status === 'approved'
    if (profileRole !== 'student' || approvalStatus !== 'approved') {
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const studentProfile = await normalizeAndEvaluateStudent(profileRow, client);

    saveSession({
      role: 'student',
      email: studentProfile.email,
      id: studentProfile.id,
    });

    return {
      ok: true,
      role: 'student',
      message: 'Login successful.',
      student: studentProfile,
    };
  } catch {
    clearSession();
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }
}

async function normalizeAndEvaluateStudent(
  row: Record<string, unknown>,
  clientOverride?: SupabaseClient | null
): Promise<StudentProfile> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  const normalized = normalizeStudentRow(row);
  const hasStreakCol = 'streak_count' in row;

  if (hasStreakCol) {
    const evaluated = evaluateStreakOnOpen(
      normalized.last_study_date,
      normalized.streak_count
    );

    if (evaluated.shouldPersist && client) {
      const matchKey = normalized.id !== undefined ? 'id' : 'email';
      const matchVal =
        normalized.id !== undefined ? normalized.id : normalized.email;
      await client
        .from('profiles')
        .update({ streak_count: evaluated.streakCount })
        .eq(matchKey, matchVal);
      normalized.streak_count = evaluated.streakCount;
    }
  }

  return normalized;
}

export async function fetchStudentProfile(
  _email?: string,
  _userId?: string | number,
  clientOverride?: SupabaseClient | null
): Promise<StudentProfile | null> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) return null;

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) {
    return null;
  }

  const userEmail = (authData.user.email || '').trim().toLowerCase();
  const { row: profileRow, error: profileError } = await fetchVerifiedProfileRow(
    client,
    authData.user.id,
    userEmail
  );

  // Fail-closed: missing profile or DB error denies access
  if (profileError || !profileRow) {
    return null;
  }

  const role = toSafeString(profileRow.role).toLowerCase();
  const approvalStatus = toSafeString(profileRow.approval_status).toLowerCase();
  if (role !== 'student' || approvalStatus !== 'approved') {
    return null;
  }

  return normalizeAndEvaluateStudent(profileRow, client);
}

export async function fetchAdminProfile(
  _email?: string,
  _adminId?: string | number,
  clientOverride?: SupabaseClient | null
): Promise<AdminProfile | null> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) return null;

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) return null;

  const userEmail = (authData.user.email || '').trim().toLowerCase();
  const { row: profileRow, error: profileError } = await fetchVerifiedProfileRow(
    client,
    authData.user.id,
    userEmail
  );

  // Fail-closed: missing profile, DB error, or non-admin role always returns null
  if (profileError || !profileRow) {
    return null;
  }

  return buildAdminProfileFromRow(profileRow, authData.user, userEmail);
}

export function subscribeStudentProfile(
  email: string,
  onUpdate: () => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const normalized = email.trim().toLowerCase();

  const channel = client
    .channel(`profile-live-${normalized}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles' },
      () => {
        onUpdate();
      }
    )
    .subscribe();

  const onFocus = () => onUpdate();
  window.addEventListener('focus', onFocus);
  const pollId = window.setInterval(onUpdate, 15000);

  return () => {
    window.removeEventListener('focus', onFocus);
    window.clearInterval(pollId);
    void client.removeChannel(channel);
  };
}

export async function updateStudentProfileDetails(
  profile: StudentProfile,
  updates: { className?: string; phone?: string }
): Promise<{ ok: boolean; student?: StudentProfile; error?: string }> {
  if (profile.is_demo) {
    return {
      ok: true,
      student: {
        ...profile,
        class_name: updates.className ?? profile.class_name,
        division: updates.className ?? profile.division,
        phone: updates.phone ?? profile.phone,
      },
    };
  }

  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const matchKey = profile.email ? 'email' : 'id';
  const matchVal = profile.email ? profile.email : profile.id;
  if (matchVal === undefined) {
    return { ok: false, error: 'Profile identifier missing.' };
  }

  const patch: Record<string, string | boolean> = {
    updated_at: new Date().toISOString(),
  };
  if (updates.className !== undefined) {
    patch.division = updates.className.trim();
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq(matchKey, matchVal)
    .select()
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    student: data
      ? normalizeStudentRow(data as Record<string, unknown>)
      : {
          ...profile,
          class_name: updates.className ?? profile.class_name,
          division: updates.className ?? profile.division,
          phone: updates.phone ?? profile.phone,
        },
  };
}

export async function syncStudentActivity(
  profile: StudentProfile,
  options: {
    completedChapters?: number;
    totalChapters?: number;
    recordStudy?: boolean;
  }
): Promise<StudentProfile> {
  const nextCompleted =
    options.completedChapters !== undefined
      ? options.completedChapters
      : profile.completed_chapters;
  const nextTotal =
    options.totalChapters !== undefined
      ? options.totalChapters
      : profile.total_chapters;

  let nextStreak = profile.streak_count;
  let nextLastDate = profile.last_study_date;

  if (options.recordStudy) {
    const computed = computeStreakOnStudy(
      profile.last_study_date,
      profile.streak_count
    );
    nextStreak = computed.streakCount;
    nextLastDate = computed.lastStudyDate;
  }

  const updatedProfile: StudentProfile = {
    ...profile,
    completed_chapters: nextCompleted,
    total_chapters: nextTotal,
    streak_count: nextStreak,
    last_study_date: nextLastDate,
  };

  if (profile.is_demo || !supabase) {
    return updatedProfile;
  }

  const matchKey = profile.id !== undefined ? 'id' : 'email';
  const matchVal = profile.id !== undefined ? profile.id : profile.email;

  const { data: existingRow } = await supabase
    .from('profiles')
    .select('*')
    .eq(matchKey, matchVal)
    .maybeSingle();

  if (existingRow) {
    const rowKeys = new Set(Object.keys(existingRow as Record<string, unknown>));
    const patch: Record<string, string | number | null> = {};
    if (rowKeys.has('completed_chapters')) {
      patch.completed_chapters = nextCompleted;
    }
    if (rowKeys.has('total_chapters')) {
      patch.total_chapters = nextTotal;
    }
    if (rowKeys.has('streak_count')) {
      patch.streak_count = nextStreak;
    }
    if (rowKeys.has('last_study_date')) {
      patch.last_study_date = nextLastDate;
    }

    if (Object.keys(patch).length > 0) {
      await supabase.from('profiles').update(patch).eq(matchKey, matchVal);
    }
  }

  return updatedProfile;
}

function isPermissionOrMissingError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === '42501' ||
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('permission denied') ||
    lower.includes('row-level security') ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

export async function fetchAllStudents(): Promise<{
  ok: boolean;
  students: StudentProfile[];
  error?: string;
}> {
  if (!supabase) {
    return {
      ok: true,
      students: [],
    };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    const fallback = await supabase.from('profiles').select('*');
    if (fallback.error) {
      if (
        isPermissionOrMissingError(
          fallback.error.message,
          (fallback.error as { code?: string }).code
        )
      ) {
        return {
          ok: true,
          students: [],
        };
      }
      return {
        ok: false,
        students: [],
        error: fallback.error.message,
      };
    }
    return {
      ok: true,
      students: ((fallback.data || []) as Record<string, unknown>[])
        .map(normalizeStudentRow)
        .filter((item) => item.role !== 'super_admin'),
    };
  }

  return {
    ok: true,
    students: ((data || []) as Record<string, unknown>[])
      .map(normalizeStudentRow)
      .filter((item) => item.role !== 'super_admin'),
  };
}

export function subscribeAllStudents(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  const channel = client
    .channel(`admin-profiles-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles' },
      () => {
        onUpdate();
      }
    )
    .subscribe();

  const onFocus = () => onUpdate();
  window.addEventListener('focus', onFocus);
  const pollId = window.setInterval(onUpdate, 15000);

  return () => {
    window.removeEventListener('focus', onFocus);
    window.clearInterval(pollId);
    void client.removeChannel(channel);
  };
}

export async function deleteStudentRecord(
  student: StudentProfile,
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const currentAdmin = await fetchAdminProfile(undefined, undefined, client);
  if (!currentAdmin || currentAdmin.role !== 'super_admin') {
    return {
      ok: false,
      error: 'Only the Super Admin can remove student accounts.',
    };
  }

  if ((student.role || '').toLowerCase() === 'super_admin') {
    return { ok: false, error: 'Super Admin account cannot be removed.' };
  }

  const matchKey = student.id !== undefined ? 'id' : 'email';
  const matchVal = student.id !== undefined ? student.id : student.email;

  const { error } = await client
    .from('profiles')
    .delete()
    .eq(matchKey, matchVal);

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string }> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }

  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail) {
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail);
    if (error) {
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    return {
      ok: true,
      message: 'Password reset link sent to your email.',
    };
  } catch {
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }
}

export async function logoutAccount(): Promise<void> {
  clearSession();
  if (supabase) {
    await supabase.auth.signOut();
  }
}
