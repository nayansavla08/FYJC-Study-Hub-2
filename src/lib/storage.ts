import { supabase, type StudentProfile } from './supabase';
import type {
  LoggedInStudentProfile,
  ResultUpdateNotification,
  SavedTablePayload,
  StoredStudentRecord,
  SupabaseResultRowPayload,
  TableMarksState,
} from '../types/result';
import {
  DEFAULT_INTERNAL_MARKS,
  makeStudentKey,
  normalizeMarksState,
} from '../utils/calculator';

const PROFILE_STORAGE_KEY = 'fyjc_my_result_student_profile_v1';
const RESULT_TABLE_STORAGE_PREFIX = 'fyjc_my_result_marks_v1_';
const RESULT_LATEST_KEY = 'fyjc_my_result_latest_v1';
const LOCAL_NOTIFICATIONS_KEY = 'fyjc_result_notifications_local_v1';
export const RESULT_UPDATES_CHANNEL = 'fyjc_result_updates';

export function buildStudentProfilePayload(
  profile: StudentProfile
): LoggedInStudentProfile {
  const combinedName = [profile.first_name, profile.surname]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .trim();

  return {
    name: combinedName || profile.full_name || 'Student',
    rollNo: (profile.roll_no || '').trim() || '--',
    division: (profile.division || profile.class_name || '').trim() || '--',
    studentId:
      profile.id !== undefined && !profile.is_demo
        ? String(profile.id)
        : undefined,
    email: profile.email || undefined,
  };
}

export function syncStudentProfileToStorage(
  profile: StudentProfile | null
): void {
  if (typeof window === 'undefined' || !profile) return;
  try {
    const payload = buildStudentProfilePayload(profile);
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('student-profile-updated'));
  } catch {
    // Ignore storage errors
  }
}

export function resolveStudentProfile(
  override?: Partial<LoggedInStudentProfile>
): LoggedInStudentProfile {
  if (override && (override.name || override.rollNo || override.division)) {
    return {
      name: (override.name || '').trim() || 'Student',
      rollNo: (override.rollNo || '').trim() || '--',
      division: (override.division || '').trim() || '--',
      studentId: override.studentId,
      email: override.email,
    };
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LoggedInStudentProfile>;
        if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
          return {
            name: parsed.name.trim(),
            rollNo: (parsed.rollNo || '').trim() || '--',
            division: (parsed.division || '').trim() || '--',
            studentId: parsed.studentId,
            email: parsed.email,
          };
        }
      }

      // Check URL query parameters if opened via standalone link
      const params = new URLSearchParams(window.location.search);
      const qName = params.get('name')?.trim();
      const qRoll = params.get('rollNo')?.trim();
      const qDiv = params.get('division')?.trim() || params.get('div')?.trim();
      if (qName) {
        return {
          name: qName,
          rollNo: qRoll || '--',
          division: qDiv || '--',
        };
      }
    } catch {
      // Ignore storage/URL parsing errors
    }
  }

  return {
    name: 'Student',
    rollNo: '--',
    division: '--',
  };
}

export async function fetchProfileFromSupabase(
  studentName: string
): Promise<LoggedInStudentProfile | null> {
  if (!supabase) return null;
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (authData?.user) {
      const { data: byId } = await supabase
        .from('profiles')
        .select('id, first_name, surname, full_name, roll_no, division, email')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (byId) {
        const row = byId as Record<string, unknown>;
        const fullName =
          [row.first_name, row.surname]
            .filter((v) => typeof v === 'string' && v.trim())
            .join(' ')
            .trim() ||
          String(row.full_name || '').trim() ||
          studentName;
        const resolved: LoggedInStudentProfile = {
          name: fullName,
          rollNo: String(row.roll_no || '').trim() || '--',
          division: String(row.division || '').trim() || '--',
          studentId: String(row.id),
          email: typeof row.email === 'string' ? row.email : undefined,
        };
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              PROFILE_STORAGE_KEY,
              JSON.stringify(resolved)
            );
          } catch {
            // Ignore storage errors
          }
        }
        return resolved;
      }
    }
  } catch {
    // Ignore errors
  }
  return null;
}

export function loadTableFromLocalStorage(
  student?: LoggedInStudentProfile
): SavedTablePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const keysToCheck: string[] = [];
    if (student) {
      keysToCheck.push(
        `${RESULT_TABLE_STORAGE_PREFIX}${makeStudentKey(student)}`
      );
    } else {
      const resolved = resolveStudentProfile();
      keysToCheck.push(
        `${RESULT_TABLE_STORAGE_PREFIX}${makeStudentKey(resolved)}`
      );
    }
    keysToCheck.push(RESULT_LATEST_KEY);

    for (const key of keysToCheck) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as SavedTablePayload;
      if (parsed && parsed.marks) {
        if (
          student &&
          parsed.student &&
          makeStudentKey(parsed.student) !== makeStudentKey(student) &&
          key === RESULT_LATEST_KEY
        ) {
          continue;
        }
        const normalized = normalizeMarksState(parsed.marks);
        for (const subjKey of Object.keys(normalized) as Array<keyof typeof normalized>) {
          if (normalized[subjKey].internal === '20') {
            normalized[subjKey].internal = String(DEFAULT_INTERNAL_MARKS);
          }
        }
        return {
          student: parsed.student ?? resolveStudentProfile(student),
          marks: normalized,
          savedAt: parsed.savedAt ?? '',
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveTableToLocalStorage(payload: SavedTablePayload): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const serialized = JSON.stringify(payload);
    window.localStorage.setItem(
      `${RESULT_TABLE_STORAGE_PREFIX}${makeStudentKey(payload.student)}`,
      serialized
    );
    window.localStorage.setItem(RESULT_LATEST_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export async function fetchStudentMarksFromServer(
  student: LoggedInStudentProfile
): Promise<TableMarksState | null> {
  try {
    const params = new URLSearchParams({
      name: student.name,
      rollNo: student.rollNo,
      division: student.division,
    });
    if (student.studentId) {
      params.set('studentId', student.studentId);
    }
    const headers: Record<string, string> = {};
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.access_token) {
        headers.Authorization = `Bearer ${sessionData.session.access_token}`;
      }
    }

    const res = await fetch(`/api/student/result?${params.toString()}`, {
      headers,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      record?: { marks?: TableMarksState } | null;
    };
    if (data?.ok && data.record?.marks) {
      return normalizeMarksState(data.record.marks);
    }
  } catch {
    // Server might be unavailable in static mode
  }
  return null;
}

export async function fetchSavedMarksFromSupabase(
  studentName: string
): Promise<TableMarksState | null> {
  if (!supabase) return null;
  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData?.session?.user) return null;
    const rpcRes = await supabase.rpc('get_my_result_sheet');
    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const rec = rpcRes.data as {
        marks?: TableMarksState;
        lastUpdatedBy?: string;
      };
      if (rec.marks) {
        const normalized = normalizeMarksState(rec.marks);
        const isAdminEdited = (rec.lastUpdatedBy || '')
          .toLowerCase()
          .includes('super admin');
        if (!isAdminEdited) {
          for (const k of Object.keys(normalized) as Array<keyof TableMarksState>) {
            if (normalized[k].internal === '20') {
              normalized[k].internal = String(DEFAULT_INTERNAL_MARKS);
            }
          }
        }
        return normalized;
      }
    }

    // Fallback query by current auth user or student_name
    const { data: authData } = await supabase.auth.getUser();
    if (authData?.user) {
      const { data } = await supabase
        .from('my_result_records')
        .select('marks, last_updated_by')
        .eq('student_id', authData.user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data && (data as { marks?: TableMarksState }).marks) {
        const rec = data as { marks: TableMarksState; last_updated_by?: string };
        const normalized = normalizeMarksState(rec.marks);
        if (!(rec.last_updated_by || '').toLowerCase().includes('super admin')) {
          for (const k of Object.keys(normalized) as Array<keyof TableMarksState>) {
            if (normalized[k].internal === '20') {
              normalized[k].internal = String(DEFAULT_INTERNAL_MARKS);
            }
          }
        }
        return normalized;
      }
    }

    if (studentName.trim() && studentName.trim() !== 'Student') {
      const { data } = await supabase
        .from('my_result_records')
        .select('marks, last_updated_by')
        .eq('student_name', studentName.trim())
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data && (data as { marks?: TableMarksState }).marks) {
        const rec = data as { marks: TableMarksState; last_updated_by?: string };
        const normalized = normalizeMarksState(rec.marks);
        if (!(rec.last_updated_by || '').toLowerCase().includes('super admin')) {
          for (const k of Object.keys(normalized) as Array<keyof TableMarksState>) {
            if (normalized[k].internal === '20') {
              normalized[k].internal = String(DEFAULT_INTERNAL_MARKS);
            }
          }
        }
        return normalized;
      }
    }
  } catch {
    // Ignore errors
  }
  return null;
}

export async function syncRowsToSupabase(
  rows: SupabaseResultRowPayload[]
): Promise<boolean> {
  if (!supabase || rows.length === 0) return false;
  try {
    const first = rows[0];
    const marksState = {} as TableMarksState;
    for (const row of rows) {
      marksState[row.subject_id] = {
        ut1: row.ut1 !== null ? String(row.ut1) : '',
        terminal: row.terminal !== null ? String(row.terminal) : '',
        ut2: row.ut2 !== null ? String(row.ut2) : '',
        annual: row.annual !== null ? String(row.annual) : '',
        internal:
          row.internal !== null
            ? String(row.internal)
            : String(DEFAULT_INTERNAL_MARKS),
      };
    }

    const { error } = await supabase.rpc('admin_upsert_result_sheet', {
      p_student_key: first.student_key,
      p_student_name: first.student_name,
      p_roll_no: first.roll_no,
      p_division: first.division,
      p_marks: marksState,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function saveTableResult(
  payload: SavedTablePayload,
  supabaseRows: SupabaseResultRowPayload[]
): Promise<{
  localSaved: boolean;
  serverSaved: boolean;
  supabaseSaved: boolean;
  marks?: TableMarksState;
  message: string;
}> {
  let finalMarks = normalizeMarksState(payload.marks);
  const localSaved = saveTableToLocalStorage({
    ...payload,
    marks: finalMarks,
  });

  let serverSaved = false;
  let supabaseSaved = false;
  let serverNotification: ResultUpdateNotification | undefined;

  // 1. Save to Server API
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.access_token) {
        headers.Authorization = `Bearer ${sessionData.session.access_token}`;
      }
    }

    const res = await fetch('/api/student/result', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        student: payload.student,
        marks: finalMarks,
        savedAt: payload.savedAt,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        record?: { marks?: TableMarksState };
        notification?: ResultUpdateNotification;
      };
      if (data?.ok) {
        serverSaved = true;
        if (data.notification) {
          serverNotification = data.notification;
        }
        if (data.record?.marks) {
          finalMarks = normalizeMarksState(data.record.marks);
          saveTableToLocalStorage({
            ...payload,
            marks: finalMarks,
          });
        }
      }
    }
  } catch {
    // Non-fatal if running without server
  }

  // 2. Save to Supabase RPC
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc('save_student_result_sheet', {
        p_student_name: payload.student.name,
        p_roll_no: payload.student.rollNo,
        p_division: payload.student.division,
        p_marks: finalMarks,
      });

      if (!error) {
        supabaseSaved = true;
        if (data && typeof data === 'object' && 'marks' in data) {
          finalMarks = normalizeMarksState(
            (data as { marks: TableMarksState }).marks
          );
          saveTableToLocalStorage({
            ...payload,
            marks: finalMarks,
          });
        }
      } else if (supabaseRows.length > 0) {
        // Check if admin user is testing student table
        const synced = await syncRowsToSupabase(supabaseRows);
        if (synced) supabaseSaved = true;
      }
    } catch {
      // Non-fatal fallback
    }
  }

  if (localSaved || serverSaved || supabaseSaved) {
    const fallbackNotification: ResultUpdateNotification =
      serverNotification ?? {
        id: `local-${Date.now()}`,
        studentKey: makeStudentKey(payload.student),
        studentName: payload.student.name,
        rollNo: payload.student.rollNo,
        division: payload.student.division,
        batch: payload.student.batch,
        examNames: ['Unit Test 1', 'Terminal Exam'],
        message: `${payload.student.name} (${payload.student.rollNo}) ne Unit Test 1 / Terminal Exam ke Marks Update kiye`,
        updatedAt: payload.savedAt,
        createdAtIso: new Date().toISOString(),
        read: false,
      };

    if (typeof window !== 'undefined') {
      try {
        if (!serverNotification) {
          const rawList = window.localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
          const existingList = rawList
            ? (JSON.parse(rawList) as ResultUpdateNotification[])
            : [];
          window.localStorage.setItem(
            LOCAL_NOTIFICATIONS_KEY,
            JSON.stringify([fallbackNotification, ...existingList].slice(0, 50))
          );
        }
        window.dispatchEvent(
          new CustomEvent('fyjc-result-updated', {
            detail: fallbackNotification,
          })
        );
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(RESULT_UPDATES_CHANNEL);
          ch.postMessage({
            type: 'RESULT_UPDATED',
            notification: fallbackNotification,
          });
          ch.close();
        }
      } catch {
        // Ignore broadcast error
      }
    }

    return {
      localSaved: true,
      serverSaved,
      supabaseSaved,
      marks: finalMarks,
      message: 'Your Marks Are Saved',
    };
  }

  return {
    localSaved: false,
    serverSaved: false,
    supabaseSaved: false,
    message: 'Unable to save marks right now. Please try again.',
  };
}

async function resolveAdminAuthHeader(
  explicitToken?: string | null
): Promise<string | null> {
  if (explicitToken && explicitToken.trim()) {
    return `Bearer ${explicitToken.trim()}`;
  }
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        return `Bearer ${data.session.access_token}`;
      }
    } catch {
      // Ignore auth lookup failure
    }
  }
  return null;
}

export async function fetchServerStudentsForAdmin(
  explicitToken?: string | null
): Promise<{ unauthorized: boolean; students: StoredStudentRecord[] }> {
  const authHeader = await resolveAdminAuthHeader(explicitToken);
  if (!authHeader) return { unauthorized: false, students: [] };

  try {
    const res = await fetch('/api/admin/students', {
      headers: { Authorization: authHeader },
    });
    if (res.status === 401) {
      return { unauthorized: Boolean(explicitToken), students: [] };
    }
    if (!res.ok) return { unauthorized: false, students: [] };
    const data = (await res.json()) as {
      students?: StoredStudentRecord[];
    };
    return {
      unauthorized: false,
      students: Array.isArray(data.students)
        ? data.students.map((rec) => ({
            ...rec,
            marks: normalizeMarksState(rec.marks),
          }))
        : [],
    };
  } catch {
    return { unauthorized: false, students: [] };
  }
}

export async function fetchResultNotificationsFromServer(
  explicitToken?: string | null
): Promise<ResultUpdateNotification[]> {
  const localNotifications: ResultUpdateNotification[] = (() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();

  const authHeader = await resolveAdminAuthHeader(explicitToken);
  if (!authHeader) return localNotifications;

  try {
    const res = await fetch('/api/admin/result-notifications', {
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return localNotifications;
    const data = (await res.json()) as {
      notifications?: ResultUpdateNotification[];
    };
    const serverList = Array.isArray(data.notifications)
      ? data.notifications
      : [];
    const seen = new Set(serverList.map((n) => n.id));
    return [
      ...serverList,
      ...localNotifications.filter((n) => !seen.has(n.id)),
    ];
  } catch {
    return localNotifications;
  }
}

export async function markResultNotificationsReadOnServer(
  explicitToken?: string | null,
  id?: string
): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
      if (raw) {
        const list = JSON.parse(raw) as ResultUpdateNotification[];
        if (Array.isArray(list)) {
          const next = list.map((n) =>
            !id || n.id === id ? { ...n, read: true } : n
          );
          window.localStorage.setItem(
            LOCAL_NOTIFICATIONS_KEY,
            JSON.stringify(next)
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  const authHeader = await resolveAdminAuthHeader(explicitToken);
  if (!authHeader) return;
  try {
    await fetch('/api/admin/result-notifications/mark-read', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({ id: id || '' }),
    });
  } catch {
    // Ignore network error
  }
}

export async function fetchAllResultRecordsFromSupabase(): Promise<
  StoredStudentRecord[]
> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc('admin_list_result_sheets');
    if (!error && Array.isArray(data)) {
      return (data as StoredStudentRecord[]).map((rec) => {
        const normalized = normalizeMarksState(rec.marks);
        const isAdminEdited = (rec.lastUpdatedBy || '')
          .toLowerCase()
          .includes('super admin');
        if (!isAdminEdited) {
          for (const k of Object.keys(normalized) as Array<keyof TableMarksState>) {
            if (normalized[k].internal === '20') {
              normalized[k].internal = String(DEFAULT_INTERNAL_MARKS);
            }
          }
        }
        return {
          ...rec,
          marks: normalized,
        };
      });
    }
  } catch {
    // Ignore errors
  }
  return [];
}

export async function upsertAdminResultRecordInSupabase(
  id: string,
  student: LoggedInStudentProfile,
  marks: TableMarksState
): Promise<{ ok: boolean; record?: StoredStudentRecord; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  try {
    const { data, error } = await supabase.rpc('admin_upsert_result_sheet', {
      p_student_key: id,
      p_student_name: student.name,
      p_roll_no: student.rollNo,
      p_division: student.division,
      p_marks: marks,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return {
      ok: true,
      record: data as StoredStudentRecord,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save record.',
    };
  }
}
