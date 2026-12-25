import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sanitizeErrorMessage } from './errorUtils';
import { clearCachedPdfUrl } from './pdfUtils';
import { cachedFetch, clearAllPortalCaches, invalidateCache } from './queryCache';
import { clearActiveTrackingSession, recordStudentLogoutTracking } from './accountTracking';
import {
  classifyRecoveryError,
  FORGOT_PASSWORD_SUCCESS_MESSAGE,
  PASSWORD_RESET_REDIRECT_URL,
  parseRecoveryLocation,
  type ParsedRecoveryLocation,
} from './passwordReset';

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

function isTransientFetchError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /failed to fetch|networkerror|network request failed|load failed/i.test(msg);
}

function isRetrySafeSupabaseRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const method = (
    init?.method ||
    (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET') ||
    'GET'
  )
    .trim()
    .toUpperCase();

  if (method === 'GET' || method === 'HEAD') {
    return true;
  }

  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  return (
    rawUrl.includes('/auth/v1/token?grant_type=refresh_token') ||
    rawUrl.includes('/rest/v1/rpc/check_email_already_registered') ||
    rawUrl.includes('/rest/v1/rpc/get_') ||
    rawUrl.includes('/rest/v1/rpc/sync_missing_student_profiles')
  );
}

const resilientSupabaseFetch: typeof fetch = async (input, init) => {
  const canRetry = isRetrySafeSupabaseRequest(input, init);
  const maxAttempts = canRetry ? 3 : 1;
  const retryDelaysMs = [250, 650];
  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (init?.signal?.aborted) {
      break;
    }
    try {
      const response = await globalThis.fetch(input, init);
      if (
        canRetry &&
        attempt < maxAttempts - 1 &&
        (response.status === 502 || response.status === 503 || response.status === 504)
      ) {
        await new Promise((r) => setTimeout(r, retryDelaysMs[attempt] ?? 500));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (init?.signal?.aborted || !canRetry || !isTransientFetchError(err) || attempt >= maxAttempts - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, retryDelaysMs[attempt] ?? 500));
    }
  }

  throw lastError instanceof Error ? lastError : new TypeError('Failed to fetch');
};

const initialRecoveryLocationSnapshot: ParsedRecoveryLocation | null =
  typeof window !== 'undefined'
    ? parseRecoveryLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash
      )
    : null;

let detectedPasswordRecoveryEvent = false;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
      global: {
        fetch: resilientSupabaseFetch,
      },
    })
  : null;

if (supabase) {
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      detectedPasswordRecoveryEvent = true;
    }
  });
}

export function getInitialRecoveryLocationSnapshot(): ParsedRecoveryLocation | null {
  return initialRecoveryLocationSnapshot;
}

export function hasDetectedPasswordRecoveryEvent(): boolean {
  return detectedPasswordRecoveryEvent;
}

export function clearDetectedPasswordRecoveryEvent(): void {
  detectedPasswordRecoveryEvent = false;
}

export interface RegistrationPayload {
  fullName?: string;
  email: string;
  password: string;
  className?: string;
  phone?: string;
}

export interface StudentProfile {
  id?: string | number;
  full_name: string;
  first_name?: string;
  surname?: string;
  email: string;
  class_name: string;
  division: string;
  batch?: string;
  phone: string;
  roll_no: string;
  seat_no?: string;
  completed_chapters: number;
  total_chapters: number;
  role?: string;
  approval_status?: string;
  profile_completed?: boolean;
  profile_locked?: boolean;
  is_profile_saved?: boolean;
  saved_date?: string | null;
  created_at?: string | null;
  is_blocked?: boolean;
  blocked_at?: string | null;
  subject_stream?: string;
  license_status?: 'awaiting' | 'activated' | 'deactivated';
  license_key?: string;
  license_validity?: string | null;
  login_restricted?: boolean;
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
      silentHold?: boolean;
    };

export interface StoredSessionDescriptor {
  role: 'student' | 'admin';
  email: string;
  id?: string | number;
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
  const batch = toSafeString(row.batch).toUpperCase();
  const phone =
    toSafeString(row.phone) ||
    toSafeString(row.phone_number) ||
    toSafeString(row.mobile);
  const rollNo = toSafeString(row.roll_no);
  const seatNo = toSafeString(row.seat_no);
  const role = toSafeString(row.role).toLowerCase() || undefined;
  const approvalStatus =
    toSafeString(row.approval_status).toLowerCase() || undefined;
  const hasCoreFields = Boolean(
    firstName && surname && division && rollNo && phone
  );
  const isProfileSaved =
    row.is_profile_saved === true || row.profile_locked === true;
  const profileCompleted =
    row.profile_completed === true || isProfileSaved || hasCoreFields;
  const profileLocked = isProfileSaved;
  const savedDate = toSafeString(row.saved_date) || null;
  const createdAt = toSafeString(row.created_at) || null;

  const rawLicStatus = toSafeString(row.license_status).toLowerCase();
  const isBlocked = row.is_blocked === true;
  let resolvedLicenseStatus: 'awaiting' | 'activated' | 'deactivated' = 'awaiting';
  if (isBlocked || rawLicStatus === 'deactivated') {
    resolvedLicenseStatus = 'deactivated';
  } else if (rawLicStatus === 'awaiting') {
    resolvedLicenseStatus = 'awaiting';
  } else if (rawLicStatus === 'activated') {
    resolvedLicenseStatus = 'activated';
  } else if (approvalStatus === 'rejected') {
    resolvedLicenseStatus = 'deactivated';
  } else if (approvalStatus === 'approved') {
    resolvedLicenseStatus = 'activated';
  }

  // SECURITY: Never expose license_key or license_validity unless license_status === 'activated'
  const rawLicenseKey =
    resolvedLicenseStatus === 'activated' ? toSafeString(row.license_key) : '';
  const rawLicenseValidity =
    resolvedLicenseStatus === 'activated'
      ? toSafeString(row.license_validity) || '2027-04-10'
      : null;

  const rawCompleted =
    typeof row.completed_chapters === 'number' ? row.completed_chapters : 0;
  const rawTotal =
    typeof row.total_chapters === 'number' && row.total_chapters > 0
      ? row.total_chapters
      : DEFAULT_TOTAL_CHAPTERS;

  return {
    id:
      typeof row.id === 'string' || typeof row.id === 'number'
        ? row.id
        : undefined,
    full_name: fullName,
    first_name: firstName,
    surname,
    email,
    class_name: className,
    division,
    batch,
    phone,
    roll_no: rollNo,
    seat_no: seatNo,
    completed_chapters: rawCompleted,
    total_chapters: rawTotal,
    role,
    approval_status: approvalStatus,
    profile_completed: profileCompleted,
    profile_locked: profileLocked,
    is_profile_saved: isProfileSaved,
    saved_date: savedDate,
    created_at: createdAt,
    is_blocked: isBlocked,
    blocked_at: toSafeString(row.blocked_at) || null,
    subject_stream: toSafeString(row.subject_stream || row.subject) || '',
    license_status: resolvedLicenseStatus,
    license_key: rawLicenseKey,
    license_validity: rawLicenseValidity,
    login_restricted:
      typeof row.login_restricted === 'boolean' ? row.login_restricted : undefined,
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
  invalidateCache('rules_regulations');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RULES_EVENT));
  }
}

export async function hasAuthenticatedSession(
  clientOverride?: SupabaseClient | null
): Promise<boolean> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) return false;
  try {
    const { data, error } = await client.auth.getSession();
    return !error && Boolean(data?.session?.user);
  } catch {
    return false;
  }
}

export async function fetchRulesRegulations(): Promise<{
  ok: boolean;
  rules: RuleRegulation[];
  error?: string;
}> {
  if (!supabase || !(await hasAuthenticatedSession())) {
    return {
      ok: true,
      rules: [],
    };
  }

  return cachedFetch('rules_regulations', 60_000, async () => {
    if (!supabase) return { ok: true, rules: [] };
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
          error: sanitizeErrorMessage(fallback.error.message, 'Unable to load rules.'),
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
  });
}

export async function createRuleRegulation(payload: {
  title: string;
  content: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Rules service is currently unavailable.' };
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
        return { ok: false, error: sanitizeErrorMessage(legacyErr.message, 'Unable to save rule.') };
      }
      notifyRulesChange();
      return { ok: true };
    }
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save rule.') };
  }

  notifyRulesChange();
  return { ok: true };
}

export async function updateRuleRegulation(
  id: string,
  payload: { title: string; content: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Rules service is currently unavailable.' };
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
        return { ok: false, error: sanitizeErrorMessage(legacyErr.message, 'Unable to update rule.') };
      }
      notifyRulesChange();
      return { ok: true };
    }
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update rule.') };
  }

  notifyRulesChange();
  return { ok: true };
}

export async function deleteRuleRegulation(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Rules service is currently unavailable.' };
  }

  const { error } = await supabase
    .from('rules_regulations')
    .delete()
    .eq('id', id);

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete rule.') };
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
  window.addEventListener(RULES_EVENT, onLocalEvent);

  return () => {
    window.removeEventListener(RULES_EVENT, onLocalEvent);
    void client.removeChannel(channel);
  };
}

export interface RegistrationResult {
  ok: boolean;
  message: string;
  requiresEmailVerification?: boolean;
  autoLoggedIn?: boolean;
  student?: StudentProfile;
}

export async function registerStudent(
  payload: RegistrationPayload
): Promise<RegistrationResult> {
  if (!supabase || !isSupabaseConfigured) {
    console.error('[Supabase Registration] Client not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.', {
      hasUrl: Boolean(supabaseUrl),
      hasAnonKey: Boolean(supabaseAnonKey),
    });
    return {
      ok: false,
      message: 'Registration service is not configured. Please contact Admin.',
    };
  }

  const trimmedName = (payload.fullName || '').trim().replace(/\s+/g, ' ');
  const nameParts = trimmedName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || null;
  const surname = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null;
  const normalizedEmail = payload.email.trim().toLowerCase();

  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return {
      ok: false,
      message: 'Please enter a valid email ID.',
    };
  }
  if (!payload.password || payload.password.length < 6) {
    return {
      ok: false,
      message: 'Password must be at least 6 characters long.',
    };
  }

  const emailRedirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;

  // 1. Pre-check One Email = One Account Only (best-effort RPC; non-blocking if unavailable)
  try {
    const dupRes = await supabase.rpc('check_email_already_registered', {
      p_email: normalizedEmail,
    });
    if (dupRes.error) {
      // Best-effort pre-check; registration continues cleanly
    } else if (dupRes.data === true) {
      return {
        ok: false,
        message: 'This Email ID is already registered. Please Login.',
      };
    }
  } catch {
    // Best-effort pre-check; registration continues cleanly
  }

  const ensureProfileRow = async (
    userId: string,
    hasActiveSession: boolean
  ): Promise<Record<string, unknown> | null> => {
    if (hasActiveSession) {
      try {
        const upsertRes = await supabase
          .from('profiles')
          .upsert(
            [
              {
                id: userId,
                email: normalizedEmail,
                first_name: firstName,
                surname,
                division: '',
                batch: '',
                roll_no: '',
                seat_no: '',
                phone: '',
                role: 'student',
                approval_status: 'pending',
                is_blocked: false,
                license_status: 'awaiting',
                profile_completed: false,
                profile_locked: false,
                is_profile_saved: false,
              },
            ],
            { onConflict: 'id', ignoreDuplicates: true }
          )
          .select()
          .maybeSingle();

        if (!upsertRes.error && upsertRes.data) {
          return upsertRes.data as Record<string, unknown>;
        }
      } catch {
        // Fall through to RPC fallback
      }
    }

    try {
      await supabase.rpc('ensure_student_profile_after_signup', {
        p_user_id: userId,
        p_email: normalizedEmail,
        p_first_name: firstName,
        p_surname: surname,
      });
    } catch {
      // Best-effort RPC fallback
    }

    if (hasActiveSession) {
      const retry = await fetchVerifiedProfileRow(supabase, userId, normalizedEmail);
      return retry.row;
    }
    return null;
  };

  try {
    // 2. Direct Supabase Auth signUp() with ONLY email and password (+ emailRedirectTo)
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: payload.password,
      options: {
        emailRedirectTo,
      },
    });

    if (signUpError) {
      const rawMsg = (signUpError.message || '').trim();
      const rawCode = ((signUpError as { code?: string }).code || '').trim();
      console.error('[Supabase Registration Error]', {
        message: rawMsg,
        code: rawCode,
        status: signUpError.status,
      });

      if (
        rawCode === 'user_already_exists' ||
        /already\s*registered|already\s*exists|email.*already|duplicate/i.test(rawMsg)
      ) {
        return {
          ok: false,
          message: 'This Email ID is already registered. Please Login.',
        };
      }

      // If confirmation email failed to send, check whether account was still created and allow login
      const isEmailSendFailure =
        /error sending confirmation|confirmation email|smtp|mailer|send.*email|email_send/i.test(
          rawMsg
        ) ||
        rawCode === 'unexpected_failure' ||
        rawCode === 'over_email_send_rate_limit';

      if (isEmailSendFailure) {
        try {
          const fallbackSignIn = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password: payload.password,
          });
          if (!fallbackSignIn.error && fallbackSignIn.data.user) {
            const profileRow = await ensureProfileRow(fallbackSignIn.data.user.id, true);
            const studentProfile = profileRow
              ? normalizeStudentRow(profileRow)
              : normalizeStudentRow({
                  id: fallbackSignIn.data.user.id,
                  email: normalizedEmail,
                  first_name: firstName,
                  surname,
                  role: 'student',
                  approval_status: 'pending',
                  license_status: 'awaiting',
                  profile_completed: false,
                });
            saveSession({
              role: 'student',
              email: studentProfile.email,
              id: studentProfile.id,
            });
            return {
              ok: true,
              autoLoggedIn: true,
              requiresEmailVerification: false,
              student: studentProfile,
              message: 'Registration successful! Redirecting to your Dashboard...',
            };
          }
        } catch {
          // Non-blocking fallback
        }

        if (/error sending confirmation|confirmation email|smtp|mailer/i.test(rawMsg)) {
          return {
            ok: false,
            message:
              'Account could not be confirmed by email right now. Please try logging in or ask Admin to check email settings.',
          };
        }
      }

      if (rawCode === 'over_email_send_rate_limit' || /rate limit/i.test(rawMsg)) {
        return {
          ok: false,
          message: 'Too many signup emails sent. Please wait a minute and try again.',
        };
      }

      if (/password/i.test(rawMsg) && /6|short|weak|length/i.test(rawMsg)) {
        return {
          ok: false,
          message: 'Password must be at least 6 characters long.',
        };
      }

      if (/invalid.*email|unable to validate email/i.test(rawMsg)) {
        return {
          ok: false,
          message: 'Please enter a valid email ID.',
        };
      }

      return {
        ok: false,
        message: sanitizeErrorMessage(
          rawMsg,
          'Could not complete registration. Please check your details and try again.'
        ),
      };
    }

    const createdUser = signUpData.user;
    if (!createdUser) {
      console.error('[Supabase Registration Error] signUp returned no user and no error.');
      return {
        ok: false,
        message: 'Registration did not return an account. Please try again.',
      };
    }

    // Supabase returns identities: [] when an email is already registered (enumeration protection)
    if (Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
      return {
        ok: false,
        message: 'This Email ID is already registered. Please Login.',
      };
    }

    const hasSession = Boolean(signUpData.session);
    const profileRow = await ensureProfileRow(createdUser.id, hasSession);

    if (hasSession) {
      const studentProfile = profileRow
        ? normalizeStudentRow(profileRow)
        : normalizeStudentRow({
            id: createdUser.id,
            email: normalizedEmail,
            first_name: firstName,
            surname,
            role: 'student',
            approval_status: 'pending',
            license_status: 'awaiting',
            profile_completed: false,
          });

      saveSession({
        role: 'student',
        email: studentProfile.email,
        id: studentProfile.id,
      });

      return {
        ok: true,
        autoLoggedIn: true,
        requiresEmailVerification: false,
        student: studentProfile,
        message: 'Registration successful! Redirecting to your Dashboard...',
      };
    }

    return {
      ok: true,
      autoLoggedIn: false,
      requiresEmailVerification: true,
      message:
        'Registration successful! Please check your email (including Spam folder) to verify your account.',
    };
  } catch (err) {
    console.error('[Supabase Registration Unexpected Error]', err);
    const errMsg = err instanceof Error ? err.message : String(err || '');
    return {
      ok: false,
      message: sanitizeErrorMessage(
        errMsg,
        'Network error during registration. Please check your connection and try again.'
      ),
    };
  }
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
      message: sanitizeErrorMessage(error.message, 'Access denied'),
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

    if (authError) {
      const errMsg = authError.message.toLowerCase();
      const errCode = (authError as { code?: string }).code;
      console.error('[Supabase Login Error]', { message: authError.message, code: errCode });
      if (
        errCode === 'email_not_confirmed' ||
        errMsg.includes('email not confirmed') ||
        errMsg.includes('not confirmed')
      ) {
        return {
          ok: false,
          message: 'Please verify your Email first. Check your Inbox (including Spam folder).',
        };
      }
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    if (!authData.user) {
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const userEmail = (authData.user.email || normalizedEmail)
      .trim()
      .toLowerCase();

    // 2. Fetch verified profile from profiles table
    let { row: profileRow, error: profileError } =
      await fetchVerifiedProfileRow(client, authData.user.id, userEmail);

    if (profileError) {
      console.error('[Supabase Profile Fetch Error]', profileError);
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    // Bootstrap missing student profile when auth sign-in succeeded
    if (!profileRow) {
      const metaFullName =
        typeof authData.user.user_metadata?.full_name === 'string'
          ? authData.user.user_metadata.full_name.trim()
          : '';
      const metaFirst =
        typeof authData.user.user_metadata?.first_name === 'string'
          ? authData.user.user_metadata.first_name.trim()
          : metaFullName.split(/\s+/)[0] || '';
      const metaSurname =
        typeof authData.user.user_metadata?.surname === 'string'
          ? authData.user.user_metadata.surname.trim()
          : metaFullName.split(/\s+/).slice(1).join(' ');

      const insertRes = await client
        .from('profiles')
        .upsert(
          [
            {
              id: authData.user.id,
              email: userEmail,
              first_name: metaFirst,
              surname: metaSurname,
              division: '',
              roll_no: '',
              phone: '',
              role: 'student',
              profile_completed: false,
              approval_status: 'pending',
              license_status: 'awaiting',
              is_blocked: false,
            },
          ],
          { onConflict: 'id', ignoreDuplicates: true }
        )
        .select()
        .maybeSingle();

      if (!insertRes.error && insertRes.data) {
        profileRow = insertRes.data as Record<string, unknown>;
      } else {
        try {
          await client.rpc('ensure_student_profile_after_signup', {
            p_user_id: authData.user.id,
            p_email: userEmail,
            p_first_name: metaFirst,
            p_surname: metaSurname,
          });
        } catch {
          // Ignore RPC unavailability
        }
        const retry = await fetchVerifiedProfileRow(
          client,
          authData.user.id,
          userEmail
        );
        profileRow = retry.row;
      }
    }

    if (!profileRow) {
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const profileRole = toSafeString(profileRow.role).toLowerCase();

    // 3. Explicit admin / super_admin route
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

    // 4. Student check
    if (profileRole !== 'student') {
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Invalid Login Details',
      };
    }

    const studentProfile = normalizeStudentRow(profileRow);

    // Silent Admin-controlled Login Restriction check (ONLY affects students with restriction ON).
    // Keeps approval_status/license_status untouched as Approved/Active, signs out immediately,
    // clears caches, and returns silentHold so UI stays on continuous "Logging in..." spinner.
    const { checkCurrentStudentLoginRestricted } = await import('./loginRestrictions');
    const isLoginRestricted = await checkCurrentStudentLoginRestricted(
      studentProfile.email,
      studentProfile.login_restricted
    );
    if (isLoginRestricted) {
      await client.auth.signOut().catch(() => undefined);
      clearSession();
      clearAllPortalCaches();
      return {
        ok: false,
        message: '',
        silentHold: true,
      };
    }

    // Always clear stale local/portal caches before evaluating authoritative DB license status
    clearAllPortalCaches();

    const rawDbLicStatus = toSafeString(profileRow.license_status).toLowerCase();
    const isDbRejectedOnly =
      (studentProfile.approval_status || '').toLowerCase() === 'rejected' &&
      rawDbLicStatus !== 'activated' &&
      rawDbLicStatus !== 'awaiting' &&
      !studentProfile.is_blocked;

    if (isDbRejectedOnly) {
      await client.auth.signOut();
      clearSession();
      return {
        ok: false,
        message: 'Your registration was rejected. Contact Admin.',
      };
    }

    // Check fresh DB status on profiles (+ student_licenses only when profiles lacks explicit license_status)
    let isDeactivated =
      studentProfile.is_blocked === true ||
      studentProfile.license_status === 'deactivated';

    if (!isDeactivated && !rawDbLicStatus && studentProfile.id) {
      const licCheck = await client
        .from('student_licenses')
        .select('license_status')
        .eq('student_id', String(studentProfile.id))
        .maybeSingle();
      if (!licCheck.error && licCheck.data) {
        const st = toSafeString((licCheck.data as { license_status?: string }).license_status).toUpperCase();
        if (st === 'DEACTIVATED') {
          isDeactivated = true;
        }
      }
    }

    const { removeLocalBlockedStudent } = await import('./blockedStudents');

    if (isDeactivated) {
      await client.auth.signOut();
      clearSession();
      clearAllPortalCaches();
      return {
        ok: false,
        message: 'Your Account License is Deactivated, Contact Admin',
      };
    }

    // Clear any stale local blocked record since fresh DB status is active or awaiting
    removeLocalBlockedStudent(studentProfile.id, studentProfile.email);

    const resolvedLicenseStatus: 'awaiting' | 'activated' =
      studentProfile.license_status === 'activated' ? 'activated' : 'awaiting';

    // Enforce single-device concurrent login lock (blocks second device within 60 min)
    const { claimActiveDeviceSession, CONCURRENT_LOGIN_ERROR } = await import('./activeSession');
    const sessionLock = await claimActiveDeviceSession();
    if (sessionLock.blocked) {
      await client.auth.signOut();
      clearSession();
      clearAllPortalCaches();
      return {
        ok: false,
        message: sessionLock.message || CONCURRENT_LOGIN_ERROR,
      };
    }

    const effectiveStudent: StudentProfile = {
      ...studentProfile,
      is_blocked: false,
      license_status: resolvedLicenseStatus,
    };

    saveSession({
      role: 'student',
      email: effectiveStudent.email,
      id: effectiveStudent.id,
    });

    return {
      ok: true,
      role: 'student',
      message: 'Login successful.',
      student: effectiveStudent,
    };
  } catch {
    clearSession();
    return {
      ok: false,
      message: 'Invalid Login Details',
    };
  }
}

let inFlightStudentProfileFetch: Promise<StudentProfile | null> | null = null;
let cachedStudentProfile: { profile: StudentProfile | null; fetchedAt: number } | null = null;
const STUDENT_PROFILE_CACHE_TTL_MS = 30_000;

export function invalidateStudentProfileCache(): void {
  cachedStudentProfile = null;
}

export async function fetchStudentProfile(
  _email?: string,
  _userId?: string | number,
  clientOverride?: SupabaseClient | null,
  options?: { force?: boolean }
): Promise<StudentProfile | null> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) return null;

  const isDefaultClient = clientOverride === undefined;
  if (
    isDefaultClient &&
    !options?.force &&
    cachedStudentProfile &&
    Date.now() - cachedStudentProfile.fetchedAt < STUDENT_PROFILE_CACHE_TTL_MS
  ) {
    return cachedStudentProfile.profile;
  }

  if (isDefaultClient && inFlightStudentProfileFetch) {
    return inFlightStudentProfileFetch;
  }

  const run = async (): Promise<StudentProfile | null> => {
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) {
      if (isDefaultClient) cachedStudentProfile = { profile: null, fetchedAt: Date.now() };
      return null;
    }

    const userEmail = (authData.user.email || '').trim().toLowerCase();
    const { row: profileRow, error: profileError } = await fetchVerifiedProfileRow(
      client,
      authData.user.id,
      userEmail
    );

    // Fail-closed: missing profile, DB error, or non-student role denies access
    if (profileError || !profileRow) {
      if (isDefaultClient) cachedStudentProfile = { profile: null, fetchedAt: Date.now() };
      return null;
    }

    const role = toSafeString(profileRow.role).toLowerCase();
    if (role !== 'student') {
      if (isDefaultClient) cachedStudentProfile = { profile: null, fetchedAt: Date.now() };
      return null;
    }

    const normalized = normalizeStudentRow(profileRow);
    if (isDefaultClient) {
      cachedStudentProfile = { profile: normalized, fetchedAt: Date.now() };
    }
    return normalized;
  };

  if (!isDefaultClient) return run();
  inFlightStudentProfileFetch = run().finally(() => {
    inFlightStudentProfileFetch = null;
  });
  return inFlightStudentProfileFetch;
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
  onUpdate: () => void,
  userId?: string | number
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const normalized = email.trim().toLowerCase();
  const uid = userId !== undefined && userId !== null ? String(userId).trim() : '';

  // Debounce bursts so multiple column updates only trigger 1 refresh
  let debounceTimer: number | null = null;
  const trigger = () => {
    invalidateStudentProfileCache();
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 500);
  };

  const profileFilter = uid
    ? `id=eq.${uid}`
    : normalized
    ? `email=eq.${normalized}`
    : undefined;

  let ch = client.channel(
    `profile-live-${uid || normalized}-${Math.random().toString(36).slice(2, 8)}`
  );

  if (profileFilter) {
    ch = ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: profileFilter },
      trigger
    );
  }
  if (uid) {
    ch = ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'student_licenses', filter: `student_id=eq.${uid}` },
      trigger
    );
  }

  ch.subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void client.removeChannel(ch);
  };
}

export const PROFILE_DIVISIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] as const;
export const PROFILE_BATCHES = ['B1', 'B2'] as const;

export interface StudentProfileFormValues {
  firstName: string;
  surname: string;
  division: string;
  batch?: string;
  rollNo: string;
  phone: string;
}

export function deriveSeatNumberFromRollInput(rawRollNo: string): string {
  const trimmed = rawRollNo.trim().toUpperCase();
  if (!trimmed) return '';
  if (/^FYJC_\d+$/i.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    return `FYJC_${digits.slice(-3).padStart(3, '0')}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed;
  return `FYJC_${digits.slice(-3).padStart(3, '0')}`;
}

export function validateStudentProfileInput(
  values: StudentProfileFormValues
): string | null {
  const firstName = values.firstName.trim().replace(/\s+/g, ' ');
  const surname = values.surname.trim().replace(/\s+/g, ' ');
  const division = values.division.trim().toUpperCase();
  const batch = (values.batch || '').trim().toUpperCase();
  const rollNo = values.rollNo.trim().toUpperCase();
  const phone = values.phone.trim();

  if (!firstName || !surname || !division || !rollNo || !phone) {
    return 'Please Fill All Mandatory Fields';
  }

  if (!/^[A-Za-z][A-Za-z ]{1,}$/.test(firstName)) {
    return 'Student Name must contain only alphabets (minimum 2 characters).';
  }

  if (!/^[A-Za-z][A-Za-z ]{1,}$/.test(surname)) {
    return 'Student Surname must contain only alphabets (minimum 2 characters).';
  }

  if (!(PROFILE_DIVISIONS as readonly string[]).includes(division)) {
    return 'Please select a valid Division (A to I).';
  }

  if (batch && !(PROFILE_BATCHES as readonly string[]).includes(batch)) {
    return 'Please select a valid Batch (B1 or B2).';
  }

  if (!/^(\d+|FYJC_\d+)$/i.test(rollNo)) {
    return 'Roll Number must be numbers or format FYJC_001.';
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return 'Please Enter Valid 10 Digit Phone Number';
  }

  return null;
}

function mapProfileSaveError(message: string, code?: string): string {
  const lower = message.toLowerCase();
  if (
    code === '23505' ||
    lower.includes('already registered') ||
    lower.includes('roll_no') ||
    lower.includes('profiles_unique_student_roll_no')
  ) {
    return 'This Roll Number Is Already Registered';
  }
  if (lower.includes('already saved') || lower.includes('locked')) {
    return 'Your Data Is Already Saved. You Cannot Change It Again.';
  }
  if (lower.includes('mandatory')) {
    return 'Please Fill All Mandatory Fields';
  }
  if (lower.includes('10 digit phone')) {
    return 'Please Enter Valid 10 Digit Phone Number';
  }
  if (/supabase|postgres|postgrest|schema cache|rpc|network|fetch/i.test(lower)) {
    return 'Unable to save profile details right now. Please try again.';
  }
  return message;
}

export async function updateStudentProfileDetails(
  profile: StudentProfile,
  updates: StudentProfileFormValues
): Promise<{ ok: boolean; student?: StudentProfile; error?: string }> {
  if (profile.profile_locked || profile.is_profile_saved) {
    return {
      ok: false,
      error: 'Your Data Is Already Saved. You Cannot Change It Again.',
    };
  }

  const validationError = validateStudentProfileInput(updates);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const firstName = updates.firstName.trim().replace(/\s+/g, ' ');
  const surname = updates.surname.trim().replace(/\s+/g, ' ');
  const division = updates.division.trim().toUpperCase();
  const batch = (updates.batch || profile.batch || '').trim().toUpperCase();
  const rollNo = updates.rollNo.trim().toUpperCase();
  const seatNo = deriveSeatNumberFromRollInput(rollNo);
  const phone = updates.phone.trim();

  if (!supabase) {
    return { ok: false, error: 'Unable to save profile details right now. Please try again.' };
  }

  const nowIso = new Date().toISOString();

  // Primary path: atomic server-side RPC (checks roll number uniqueness + batch + locks profile)
  const rpcRes = await supabase.rpc('save_student_profile_once', {
    p_first_name: firstName,
    p_surname: surname,
    p_division: division,
    p_batch: batch,
    p_roll_no: rollNo,
    p_phone: phone,
    p_seat_no: seatNo,
  });

  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const normalized = normalizeStudentRow(rpcRes.data as Record<string, unknown>);
    return {
      ok: true,
      student: {
        ...normalized,
        full_name: `${firstName} ${surname}`,
        first_name: firstName,
        surname,
        class_name: division,
        division,
        batch,
        roll_no: rollNo,
        seat_no: normalized.seat_no || seatNo,
        phone,
        profile_completed: true,
        profile_locked: true,
        is_profile_saved: true,
        saved_date: normalized.saved_date || nowIso,
      },
    };
  }

  if (rpcRes.error) {
    const rpcCode = (rpcRes.error as { code?: string }).code;
    const isMissingRpc =
      rpcCode === '42883' ||
      rpcCode === 'PGRST202' ||
      /could not find the function|does not exist/i.test(rpcRes.error.message);

    if (!isMissingRpc) {
      return {
        ok: false,
        error: mapProfileSaveError(rpcRes.error.message, rpcCode),
      };
    }
  }

  // Fallback path if Migration 014 RPC is not yet deployed: try legacy 5-arg RPC then direct update
  const legacyRpc = await supabase.rpc('save_student_profile_once', {
    p_first_name: firstName,
    p_surname: surname,
    p_division: division,
    p_roll_no: rollNo.replace(/\D/g, '') || rollNo,
    p_phone: phone,
  });

  if (!legacyRpc.error && legacyRpc.data && typeof legacyRpc.data === 'object') {
    const normalized = normalizeStudentRow(legacyRpc.data as Record<string, unknown>);
    return {
      ok: true,
      student: {
        ...normalized,
        full_name: `${firstName} ${surname}`,
        first_name: firstName,
        surname,
        class_name: division,
        division,
        batch,
        roll_no: rollNo,
        seat_no: seatNo,
        phone,
        profile_completed: true,
        profile_locked: true,
        is_profile_saved: true,
        saved_date: normalized.saved_date || nowIso,
      },
    };
  }

  const matchKey = profile.id !== undefined ? 'id' : 'email';
  const matchVal = profile.id !== undefined ? profile.id : profile.email;
  if (matchVal === undefined) {
    return { ok: false, error: 'Profile identifier missing.' };
  }

  const fullPatch: Record<string, string | boolean> = {
    first_name: firstName,
    surname,
    division,
    batch,
    roll_no: rollNo,
    seat_no: seatNo,
    phone,
    profile_completed: true,
    profile_locked: true,
    is_profile_saved: true,
    saved_date: nowIso,
    updated_at: nowIso,
  };

  let updateRes = await supabase
    .from('profiles')
    .update(fullPatch)
    .eq(matchKey, matchVal)
    .select()
    .maybeSingle();

  if (
    updateRes.error &&
    isMissingColumnError(updateRes.error.message, (updateRes.error as { code?: string }).code)
  ) {
    const compatPatch: Record<string, string | boolean> = {
      first_name: firstName,
      surname,
      division,
      roll_no: rollNo,
      phone,
      profile_completed: true,
      profile_locked: true,
      updated_at: nowIso,
    };
    updateRes = await supabase
      .from('profiles')
      .update(compatPatch)
      .eq(matchKey, matchVal)
      .select()
      .maybeSingle();
  }

  if (updateRes.error) {
    return {
      ok: false,
      error: mapProfileSaveError(
        updateRes.error.message,
        (updateRes.error as { code?: string }).code
      ),
    };
  }

  const normalized = updateRes.data
    ? normalizeStudentRow(updateRes.data as Record<string, unknown>)
    : profile;

  return {
    ok: true,
    student: {
      ...normalized,
      full_name: `${firstName} ${surname}`,
      first_name: firstName,
      surname,
      class_name: division,
      division,
      batch,
      roll_no: rollNo,
      seat_no: normalized.seat_no || seatNo,
      phone,
      profile_completed: true,
      profile_locked: true,
      is_profile_saved: true,
      saved_date: normalized.saved_date || nowIso,
    },
  };
}

export async function unlockStudentProfile(
  studentId: string | number
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Unable to unlock student profile right now.' };
  }

  const { error } = await supabase.rpc('unlock_student_profile', {
    p_student_id: String(studentId),
  });

  if (error) {
    return { ok: false, error: mapProfileSaveError(error.message, (error as { code?: string }).code) };
  }
  return { ok: true };
}

export async function setStudentApprovalStatus(
  studentId: string | number,
  status: 'approved' | 'rejected' | 'pending',
  studentMeta?: { email?: string; name?: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Unable to update student approval status right now.' };
  }

  let succeeded = false;
  const { error } = await supabase.rpc('set_student_approval', {
    p_student_id: String(studentId),
    p_status: status,
  });

  if (!error) {
    succeeded = true;
  } else {
    // Fallback direct update if older RPC rejects pre-profile approval
    const nowIso = new Date().toISOString();
    const directRes = await supabase
      .from('profiles')
      .update({
        approval_status: status,
        license_status:
          status === 'approved'
            ? 'activated'
            : status === 'rejected'
            ? 'deactivated'
            : 'awaiting',
        is_blocked: status === 'rejected',
        blocked_at: status === 'rejected' ? nowIso : null,
        blocked_by: status === 'rejected' ? undefined : null,
        license_validity: status === 'approved' ? '2027-04-10' : null,
        updated_at: nowIso,
      })
      .eq('id', String(studentId));

    if (!directRes.error) {
      succeeded = true;
    } else {
      return {
        ok: false,
        error: sanitizeErrorMessage(
          error.message || directRes.error.message,
          'Unable to update student approval status.'
        ),
      };
    }
  }

  invalidateCache('blocked_students');
  if (succeeded && (status === 'approved' || status === 'pending')) {
    const { removeLocalBlockedStudent } = await import('./blockedStudents');
    removeLocalBlockedStudent(studentId, studentMeta?.email);
  }

  if (succeeded && (status === 'approved' || status === 'rejected')) {
    const { recordAdminAuditLog } = await import('./blockedStudents');
    void recordAdminAuditLog({
      action: status === 'approved' ? 'approve' : 'reject',
      targetStudentId: String(studentId),
      targetStudentEmail: studentMeta?.email || '',
      targetStudentName: studentMeta?.name || studentMeta?.email || 'Student',
      details: `Student status updated to ${status}`,
    });
  }

  return { ok: true };
}

export async function superAdminUpdateStudentProfile(
  studentId: string | number,
  updates: {
    firstName: string;
    surname: string;
    className: string;
    batch: string;
    rollNo: string;
    phone: string;
    subjectStream?: string;
    profileLocked?: boolean;
    email?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Unable to update student profile right now.' };
  }

  const firstName = updates.firstName.trim().replace(/\s+/g, ' ');
  const surname = updates.surname.trim().replace(/\s+/g, ' ');
  const division = updates.className.trim().toUpperCase();
  const batch = updates.batch.trim().toUpperCase();
  const rollNo = updates.rollNo.trim().toUpperCase();
  const seatNo = deriveSeatNumberFromRollInput(rollNo);
  const phone = updates.phone.trim();
  const subjectStream = (updates.subjectStream || '').trim();
  const locked = updates.profileLocked ?? false;

  const logEdit = async () => {
    const { recordAdminAuditLog } = await import('./blockedStudents');
    void recordAdminAuditLog({
      action: 'edit',
      targetStudentId: String(studentId),
      targetStudentEmail: updates.email || '',
      targetStudentName: `${firstName} ${surname}`.trim() || updates.email || 'Student',
      details: `Updated student profile details${subjectStream ? ` (Subject: ${subjectStream})` : ''}`,
    });
  };

  const rpcRes = await supabase.rpc('super_admin_update_student_profile', {
    p_student_id: String(studentId),
    p_first_name: firstName,
    p_surname: surname,
    p_division: division,
    p_batch: batch,
    p_roll_no: rollNo,
    p_phone: phone,
    p_profile_locked: locked,
    p_seat_no: seatNo,
  });

  if (!rpcRes.error) {
    if (subjectStream !== undefined) {
      await supabase
        .from('profiles')
        .update({ subject_stream: subjectStream, updated_at: new Date().toISOString() })
        .eq('id', String(studentId));
    }
    void logEdit();
    return { ok: true };
  }

  const rpcCode = (rpcRes.error as { code?: string }).code;
  const isMissingSignature =
    rpcCode === '42883' ||
    rpcCode === 'PGRST202' ||
    /could not find the function|does not exist/i.test(rpcRes.error.message);

  if (!isMissingSignature) {
    return { ok: false, error: mapProfileSaveError(rpcRes.error.message, rpcCode) };
  }

  // Fallback legacy RPC then direct update
  const legacyRes = await supabase.rpc('super_admin_update_student_profile', {
    p_student_id: String(studentId),
    p_first_name: firstName,
    p_surname: surname,
    p_division: division,
    p_roll_no: rollNo,
    p_phone: phone,
    p_profile_locked: locked,
  });

  if (!legacyRes.error) {
    if (subjectStream !== undefined) {
      await supabase
        .from('profiles')
        .update({ subject_stream: subjectStream, updated_at: new Date().toISOString() })
        .eq('id', String(studentId));
    }
    void logEdit();
    return { ok: true };
  }

  const directRes = await supabase
    .from('profiles')
    .update({
      first_name: firstName,
      surname,
      division,
      batch,
      roll_no: rollNo,
      seat_no: seatNo,
      phone,
      subject_stream: subjectStream,
      profile_completed: Boolean(firstName && surname && division && rollNo && phone),
      profile_locked: locked,
      updated_at: new Date().toISOString(),
    })
    .eq('id', String(studentId));

  if (directRes.error) {
    return {
      ok: false,
      error: mapProfileSaveError(
        directRes.error.message,
        (directRes.error as { code?: string }).code
      ),
    };
  }
  void logEdit();
  return { ok: true };
}

export async function syncStudentActivity(
  profile: StudentProfile,
  options: {
    completedChapters?: number;
    totalChapters?: number;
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

  const updatedProfile: StudentProfile = {
    ...profile,
    completed_chapters: nextCompleted,
    total_chapters: nextTotal,
  };

  if (!supabase) {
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

let lastMissingProfilesSyncAt = 0;
const MISSING_PROFILES_SYNC_TTL_MS = 5 * 60_000;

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

  // Only run maintenance backfill RPC once every 5 minutes instead of on every student list read
  if (Date.now() - lastMissingProfilesSyncAt > MISSING_PROFILES_SYNC_TTL_MS) {
    lastMissingProfilesSyncAt = Date.now();
    try {
      await supabase.rpc('sync_missing_student_profiles');
    } catch {
      // Non-blocking fallback if RPC is unavailable
    }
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
        error: sanitizeErrorMessage(fallback.error.message, 'Unable to load students.'),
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

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 800);
  };

  const channel = client
    .channel(`admin-profiles-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'student_licenses' },
      trigger
    )
    .subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void client.removeChannel(channel);
  };
}

export async function deleteStudentRecord(
  student: StudentProfile,
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: false, error: 'Account service is currently unavailable.' };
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

  if (student.id !== undefined) {
    const rpcRes = await client.rpc('super_admin_delete_student', {
      p_student_id: String(student.id),
    });
    if (!rpcRes.error) {
      return { ok: true };
    }
    const rpcCode = (rpcRes.error as { code?: string }).code;
    const isMissingRpc =
      rpcCode === '42883' ||
      rpcCode === 'PGRST202' ||
      /could not find the function|does not exist/i.test(rpcRes.error.message);
    if (!isMissingRpc) {
      return {
        ok: false,
        error: sanitizeErrorMessage(
          rpcRes.error.message,
          'Unable to remove student account.'
        ),
      };
    }
  }

  const matchKey = student.id !== undefined ? 'id' : 'email';
  const matchVal = student.id !== undefined ? student.id : student.email;

  const { error } = await client
    .from('profiles')
    .delete()
    .eq(matchKey, matchVal);

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to remove student account.') };
  }

  return { ok: true };
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return {
      ok: false,
      message: 'Please enter a valid registered email ID.',
    };
  }

  if (!supabase) {
    return {
      ok: true,
      message: FORGOT_PASSWORD_SUCCESS_MESSAGE,
    };
  }

  try {
    await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo: PASSWORD_RESET_REDIRECT_URL,
    });
  } catch {
    // Intentionally swallow provider errors so registered/unregistered emails return identical feedback
  }

  return {
    ok: true,
    message: FORGOT_PASSWORD_SUCCESS_MESSAGE,
  };
}

export async function completePasswordResetUpdate(
  newPassword: string
): Promise<
  | { ok: true; message: string }
  | { ok: false; kind: 'validation' | 'expired' | 'invalid'; message: string }
> {
  if (!supabase) {
    return {
      ok: false,
      kind: 'invalid',
      message: 'Invalid link. Please request a new reset link.',
    };
  }

  if (!newPassword || newPassword.length < 6) {
    return {
      ok: false,
      kind: 'validation',
      message: 'Password must be at least 6 characters long.',
    };
  }

  try {
    const { data: sessionRes } = await supabase.auth.getSession();
    if (!sessionRes.session) {
      return {
        ok: false,
        kind: 'expired',
        message: 'This link has expired. Please request a new reset link.',
      };
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      const code = (error as { code?: string }).code || '';
      const raw = `${code} ${error.message || ''}`;
      // Same password check or weak password validation
      if (/different from the old password|should be different|weak/i.test(raw)) {
        return {
          ok: false,
          kind: 'validation',
          message: 'Please choose a new password different from your old password (min 6 characters).',
        };
      }
      if (/auth session missing|jwt|expired|invalid|otp|token/i.test(raw)) {
        const classified = classifyRecoveryError(raw);
        return {
          ok: false,
          kind: classified.kind,
          message: classified.message,
        };
      }
      return {
        ok: false,
        kind: 'expired',
        message: 'This link has expired. Please request a new reset link.',
      };
    }

    clearDetectedPasswordRecoveryEvent();
    clearActiveTrackingSession();
    clearSession();
    clearCachedPdfUrl();
    clearAllPortalCaches();

    await supabase.auth.signOut({ scope: 'global' }).catch(async () => {
      await supabase?.auth.signOut().catch(() => undefined);
    });

    return {
      ok: true,
      message: 'Your password has been updated successfully.',
    };
  } catch {
    return {
      ok: false,
      kind: 'expired',
      message: 'This link has expired. Please request a new reset link.',
    };
  }
}

export async function logoutAccount(): Promise<void> {
  try {
    const { releaseActiveDeviceSession } = await import('./activeSession');
    await releaseActiveDeviceSession();
  } catch {
    // Ignore session cleanup errors
  }
  await recordStudentLogoutTracking();
  clearSession();
  clearCachedPdfUrl();
  clearAllPortalCaches();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fyjc-logout-cleanup'));
    try {
      window.localStorage.removeItem('fyjc_my_result_student_profile_v1');
      window.localStorage.removeItem('fyjc_my_result_latest_v1');
      window.localStorage.removeItem('fyjc_result_notifications_local_v1');
    } catch {
      // Ignore storage cleanup errors
    }
  }
  if (supabase) {
    await supabase.auth.signOut();
  }
}
