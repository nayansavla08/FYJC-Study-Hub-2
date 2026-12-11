import { supabase } from './supabase';
import { invalidateCache } from './queryCache';
import { removeLocalBlockedStudent } from './blockedStudents';
import type {
  AdminStudentLicenseRecord,
  LicenseAuditLogRecord,
  LicenseStatus,
  StudentLicenseView,
} from '../types/license';

export const DEFAULT_LICENSE_VALID_TILL = '10 April 2027';
const DEFAULT_LICENSE_VALIDITY_ISO = '2027-04-10';

export function formatLicenseValidityDisplay(raw: string | null | undefined): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    if (val === DEFAULT_LICENSE_VALIDITY_ISO) {
      return DEFAULT_LICENSE_VALID_TILL;
    }
    const parsed = new Date(`${val}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
  }
  return val;
}

function toLicenseValidityIso(raw: string | null | undefined): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  if (!val || val.toLowerCase() === '10 april 2027') {
    return DEFAULT_LICENSE_VALIDITY_ISO;
  }
  const parsed = new Date(val);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return DEFAULT_LICENSE_VALIDITY_ISO;
}

function generateClientFallbackKey(existingKeys: Set<string>): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;

  const pick = (pool: string): string => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };

  for (let attempt = 0; attempt < 30; attempt++) {
    const chars: string[] = [pick(upper), pick(lower), pick(digits)];
    for (let i = 3; i < 16; i++) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i--) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      const j = arr[0] % (i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }
    const key = `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
    if (!existingKeys.has(key)) return key;
  }
  return `${pick(upper)}${pick(lower)}${pick(digits)}${pick(upper)}-${pick(all)}${pick(all)}${pick(all)}${pick(all)}-${pick(all)}${pick(all)}${pick(all)}${pick(all)}-${pick(all)}${pick(all)}${pick(all)}${pick(all)}`;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

async function fetchMyLicenseDirectSupabase(): Promise<{
  ok: boolean;
  license: StudentLicenseView;
  error?: string;
}> {
  if (!supabase) {
    return {
      ok: false,
      license: { status: 'AWAITING', licenseKey: '', validTill: '' },
      error: 'Authentication unavailable.',
    };
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (!uid) {
      return {
        ok: false,
        license: { status: 'AWAITING', licenseKey: '', validTill: '' },
        error: 'Authentication required.',
      };
    }

    const [{ data: prof }, { data: lic }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase
        .from('student_licenses')
        .select('license_status,license_key,valid_till')
        .eq('student_id', uid)
        .maybeSingle(),
    ]);

    const rawLicStatus = String(prof?.license_status || '').trim().toLowerCase();
    const rawApproval = String(prof?.approval_status || '').trim().toLowerCase();
    const isBlocked = Boolean(prof?.is_blocked);

    let status: LicenseStatus = 'AWAITING';
    if (isBlocked || rawLicStatus === 'deactivated') {
      status = 'DEACTIVATED';
    } else if (rawLicStatus === 'awaiting') {
      status = 'AWAITING';
    } else if (rawLicStatus === 'activated') {
      status = 'ACTIVATED';
    } else if (String(lic?.license_status || '').toUpperCase() === 'DEACTIVATED') {
      status = 'DEACTIVATED';
    } else if (rawApproval === 'rejected' || String(lic?.license_status || '').toUpperCase() === 'REJECTED') {
      status = 'DEACTIVATED';
    } else if (String(lic?.license_status || '').toUpperCase() === 'ACTIVATED' || rawApproval === 'approved') {
      status = 'ACTIVATED';
    }

    if (status !== 'ACTIVATED') {
      return {
        ok: true,
        license: { status, licenseKey: '', validTill: '' },
      };
    }

    const key = String(prof?.license_key || lic?.license_key || '').trim();
    const validTill =
      formatLicenseValidityDisplay(lic?.valid_till || (prof?.license_validity as string | null)) ||
      DEFAULT_LICENSE_VALID_TILL;

    return {
      ok: true,
      license: {
        status: 'ACTIVATED',
        licenseKey: key,
        validTill,
      },
    };
  } catch {
    return {
      ok: false,
      license: { status: 'AWAITING', licenseKey: '', validTill: '' },
      error: 'Unable to load account license.',
    };
  }
}

export async function fetchMyLicense(): Promise<{
  ok: boolean;
  license: StudentLicenseView;
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return {
      ok: false,
      license: { status: 'AWAITING', licenseKey: '', validTill: '' },
      error: 'Authentication required.',
    };
  }

  try {
    const res = await fetch('/api/student/license', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return fetchMyLicenseDirectSupabase();
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      license?: StudentLicenseView;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.license) {
      return fetchMyLicenseDirectSupabase();
    }
    const status = data.license.status;
    const hideSensitive = status !== 'ACTIVATED';
    return {
      ok: true,
      license: {
        status,
        licenseKey: hideSensitive ? '' : data.license.licenseKey || '',
        validTill: hideSensitive
          ? ''
          : formatLicenseValidityDisplay(data.license.validTill) ||
            DEFAULT_LICENSE_VALID_TILL,
      },
    };
  } catch {
    return fetchMyLicenseDirectSupabase();
  }
}

async function fetchAdminStudentLicensesDirectSupabase(): Promise<{
  ok: boolean;
  records: AdminStudentLicenseRecord[];
  migrationRequired?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, records: [], error: 'Supabase is not configured.' };
  }
  try {
    const [{ data: profiles, error: profErr }, { data: licRows }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('student_licenses').select('*'),
    ]);
    if (profErr || !Array.isArray(profiles)) {
      return { ok: false, records: [], error: profErr?.message || 'Unable to load students.' };
    }

    const licMap = new Map<string, Record<string, unknown>>();
    if (Array.isArray(licRows)) {
      for (const r of licRows) {
        if (r && typeof r === 'object' && 'student_id' in r) {
          licMap.set(String((r as { student_id: string }).student_id), r as Record<string, unknown>);
        }
      }
    }

    const records: AdminStudentLicenseRecord[] = profiles
      .filter((p) => {
        const r = String(p.role || '').trim().toLowerCase();
        return r !== 'admin' && r !== 'super_admin';
      })
      .map((p) => {
        const studentId = String(p.id || '');
        const lic = licMap.get(studentId);
        const firstName = String(p.first_name || '').trim();
        const surname = String(p.surname || '').trim();
        const name = [firstName, surname].filter(Boolean).join(' ') || String(p.full_name || p.email || 'Student');
        const isBlocked = Boolean(p.is_blocked);
        const rawApproval = String(p.approval_status || 'pending').trim().toLowerCase();
        const approvalStatus: 'pending' | 'approved' | 'rejected' =
          rawApproval === 'approved' || rawApproval === 'rejected' ? rawApproval : 'pending';
        const pLicStatus = String(p.license_status || '').trim().toLowerCase();
        const slStatus = String(lic?.license_status || '').trim().toUpperCase();

        let status: LicenseStatus = 'AWAITING';
        if (isBlocked || pLicStatus === 'deactivated') {
          status = 'DEACTIVATED';
        } else if (pLicStatus === 'awaiting') {
          status = 'AWAITING';
        } else if (pLicStatus === 'activated') {
          status = 'ACTIVATED';
        } else if (slStatus === 'DEACTIVATED' || rawApproval === 'rejected') {
          status = 'DEACTIVATED';
        } else if (slStatus === 'ACTIVATED' || approvalStatus === 'approved') {
          status = 'ACTIVATED';
        }

        const hideSensitive = status !== 'ACTIVATED';
        const key = String(p.license_key || lic?.license_key || '').trim();
        const validTill = formatLicenseValidityDisplay(
          (lic?.valid_till as string | undefined) || (p.license_validity as string | undefined)
        );

        return {
          studentId,
          name,
          email: String(p.email || ''),
          rollNo: String(p.roll_no || ''),
          division: String(p.division || ''),
          phone: String(p.phone || ''),
          profileCompleted: Boolean(p.profile_completed),
          approvalStatus,
          isBlocked,
          status,
          licenseKey: hideSensitive ? '' : key,
          validTill: hideSensitive ? '' : validTill || DEFAULT_LICENSE_VALID_TILL,
          approvedAt: lic?.approved_at ? String(lic.approved_at) : null,
          updatedAt: lic?.updated_at ? String(lic.updated_at) : null,
          createdAt: p.created_at ? String(p.created_at) : null,
        };
      });

    return { ok: true, records, migrationRequired: false };
  } catch {
    return { ok: false, records: [], error: 'Unable to load student licenses.' };
  }
}

export async function fetchAdminStudentLicenses(): Promise<{
  ok: boolean;
  records: AdminStudentLicenseRecord[];
  migrationRequired?: boolean;
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, records: [], error: 'Admin authentication required.' };
  }

  try {
    const res = await fetch('/api/admin/licenses', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return fetchAdminStudentLicensesDirectSupabase();
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      records?: AdminStudentLicenseRecord[];
      migrationRequired?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.records)) {
      return fetchAdminStudentLicensesDirectSupabase();
    }
    return {
      ok: true,
      records: data.records.map((r) => ({
        ...r,
        licenseKey: r.status === 'ACTIVATED' ? r.licenseKey || '' : '',
        validTill:
          r.status === 'ACTIVATED'
            ? formatLicenseValidityDisplay(r.validTill) || DEFAULT_LICENSE_VALID_TILL
            : '',
      })),
      migrationRequired: Boolean(data.migrationRequired),
    };
  } catch {
    return fetchAdminStudentLicensesDirectSupabase();
  }
}

export async function approveStudentLicense(
  studentId: string,
  options?: { validTill?: string; regenerate?: boolean }
): Promise<{
  ok: boolean;
  license?: {
    studentId: string;
    status: 'ACTIVATED';
    licenseKey: string;
    validTill: string;
    approvedAt?: string;
    updatedAt?: string;
  };
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    const res = await fetch(
      `/api/admin/licenses/${encodeURIComponent(studentId)}/approve`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          validTill: options?.validTill,
          regenerate: options?.regenerate === true,
        }),
      }
    );
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        license?: {
          studentId: string;
          status: 'ACTIVATED';
          licenseKey: string;
          validTill: string;
          approvedAt?: string;
          updatedAt?: string;
        };
        error?: string;
      };
      if (res.ok && data.ok && data.license) {
        invalidateCache('blocked_students');
        removeLocalBlockedStudent(studentId);
        return { ok: true, license: data.license };
      }
      if (res.status === 400 || res.status === 403 || res.status === 404) {
        return { ok: false, error: data.error || 'Unable to approve student license.' };
      }
    }
  } catch {
    // Fallback below
  }

  const direct = await updateStudentLicenseDirectSupabase(studentId, {
    status: 'ACTIVATED',
    validTill: options?.validTill || DEFAULT_LICENSE_VALID_TILL,
  });
  if (!direct.ok || !direct.license) {
    return { ok: false, error: direct.error || 'Unable to approve student license.' };
  }
  invalidateCache('blocked_students');
  removeLocalBlockedStudent(studentId);
  return {
    ok: true,
    license: {
      studentId,
      status: 'ACTIVATED',
      licenseKey: direct.license.licenseKey,
      validTill: direct.license.validTill || DEFAULT_LICENSE_VALID_TILL,
      updatedAt: direct.license.updatedAt,
    },
  };
}

export async function rejectStudentLicense(studentId: string): Promise<{
  ok: boolean;
  license?: {
    studentId: string;
    status: 'REJECTED';
    licenseKey: string;
    validTill: string;
    updatedAt?: string;
  };
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    const res = await fetch(
      `/api/admin/licenses/${encodeURIComponent(studentId)}/reject`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      license?: {
        studentId: string;
        status: 'REJECTED';
        licenseKey: string;
        validTill: string;
        updatedAt?: string;
      };
      error?: string;
    };
    if (!res.ok || !data.ok || !data.license) {
      return { ok: false, error: data.error || 'Unable to reject student license.' };
    }
    return { ok: true, license: data.license };
  } catch {
    return { ok: false, error: 'Network error while rejecting student license.' };
  }
}

async function updateStudentLicenseDirectSupabase(
  studentId: string,
  updates: { status?: 'AWAITING' | 'ACTIVATED' | 'DEACTIVATED'; validTill?: string }
): Promise<{
  ok: boolean;
  license?: {
    studentId: string;
    status: 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED';
    licenseKey: string;
    validTill: string;
    updatedAt?: string;
  };
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const nextStatus = updates.status || 'ACTIVATED';
  const validTillDisplay =
    nextStatus === 'ACTIVATED'
      ? formatLicenseValidityDisplay(updates.validTill) || DEFAULT_LICENSE_VALID_TILL
      : '';
  const nowIso = new Date().toISOString();

  try {
    // 1. Try atomic RPC from migration 023
    const { data: rpcRows, error: rpcErr } = await supabase.rpc(
      'admin_set_student_license_status',
      {
        p_student_id: studentId,
        p_license_status: nextStatus.toLowerCase(),
        p_valid_till: validTillDisplay || DEFAULT_LICENSE_VALID_TILL,
      }
    );

      if (!rpcErr && Array.isArray(rpcRows) && rpcRows[0]) {
      const row = rpcRows[0] as {
        license_status?: string;
        license_key?: string;
        valid_till?: string;
      };
      const resolvedStatus = (String(row.license_status || nextStatus).toUpperCase() as
        | 'AWAITING'
        | 'ACTIVATED'
        | 'DEACTIVATED');
      invalidateCache('blocked_students');
      if (resolvedStatus !== 'DEACTIVATED') {
        removeLocalBlockedStudent(studentId);
      }
      const hideSensitive = resolvedStatus !== 'ACTIVATED';
      return {
        ok: true,
        license: {
          studentId,
          status: resolvedStatus,
          licenseKey: hideSensitive ? '' : String(row.license_key || '').trim(),
          validTill: hideSensitive
            ? ''
            : formatLicenseValidityDisplay(row.valid_till) || DEFAULT_LICENSE_VALID_TILL,
          updatedAt: nowIso,
        },
      };
    }

    // 2. Fallback direct updates to profiles + student_licenses
    const { data: prof } = await supabase
      .from('profiles')
      .select('id,license_key')
      .eq('id', studentId)
      .maybeSingle();

    const { data: allLic } = await supabase
      .from('student_licenses')
      .select('student_id,license_key');

    const usedKeys = new Set<string>();
    let existingLicKey = '';
    if (Array.isArray(allLic)) {
      for (const item of allLic) {
        if (item.license_key) usedKeys.add(String(item.license_key));
        if (item.student_id === studentId && item.license_key) {
          existingLicKey = String(item.license_key);
        }
      }
    }

    const key =
      String(prof?.license_key || existingLicKey || '').trim() ||
      generateClientFallbackKey(usedKeys);

    const directProfilePatch: Record<string, unknown> = {
      license_status: nextStatus.toLowerCase(),
      license_key: key,
      license_validity:
        nextStatus === 'ACTIVATED' ? toLicenseValidityIso(validTillDisplay) : null,
      is_blocked: nextStatus === 'DEACTIVATED',
      blocked_at: nextStatus === 'DEACTIVATED' ? nowIso : null,
      blocked_by: null,
      updated_at: nowIso,
    };
    if (nextStatus === 'ACTIVATED') {
      directProfilePatch.approval_status = 'approved';
    } else if (nextStatus === 'AWAITING') {
      directProfilePatch.approval_status = 'pending';
    }

    const { error: patchErr } = await supabase
      .from('profiles')
      .update(directProfilePatch)
      .eq('id', studentId);

    if (patchErr) {
      // Retry via RPCs / compat columns if schema differs
      if (nextStatus === 'DEACTIVATED') {
        await supabase.rpc('admin_set_student_block', {
          p_student_id: studentId,
          p_blocked: true,
        });
      } else {
        await supabase.rpc('set_student_approval', {
          p_student_id: studentId,
          p_status: nextStatus === 'ACTIVATED' ? 'approved' : 'pending',
        });
      }
      const compatErr = await supabase
        .from('profiles')
        .update({
          approval_status:
            nextStatus === 'ACTIVATED'
              ? 'approved'
              : nextStatus === 'AWAITING'
              ? 'pending'
              : undefined,
          is_blocked: nextStatus === 'DEACTIVATED',
          blocked_at: nextStatus === 'DEACTIVATED' ? nowIso : null,
          updated_at: nowIso,
        })
        .eq('id', studentId);
      if (compatErr.error) {
        return { ok: false, error: compatErr.error.message || 'Unable to update student license.' };
      }
    }

    await supabase.from('student_licenses').upsert(
      {
        student_id: studentId,
        license_status: nextStatus,
        license_key: key,
        valid_till: nextStatus === 'ACTIVATED' ? validTillDisplay : '',
        updated_at: nowIso,
      },
      { onConflict: 'student_id' }
    );

    invalidateCache('blocked_students');
    if (nextStatus !== 'DEACTIVATED') {
      removeLocalBlockedStudent(studentId);
    }

    const hideSensitive = nextStatus !== 'ACTIVATED';
    return {
      ok: true,
      license: {
        studentId,
        status: nextStatus,
        licenseKey: hideSensitive ? '' : key,
        validTill: hideSensitive ? '' : validTillDisplay,
        updatedAt: nowIso,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update student license.',
    };
  }
}

export async function updateStudentLicense(
  studentId: string,
  updates: { status?: 'AWAITING' | 'ACTIVATED' | 'DEACTIVATED'; validTill?: string }
): Promise<{
  ok: boolean;
  license?: {
    studentId: string;
    status: 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED';
    licenseKey: string;
    validTill: string;
    updatedAt?: string;
  };
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    const res = await fetch(
      `/api/admin/licenses/${encodeURIComponent(studentId)}`,
      {
        method: 'PATCH',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      }
    );
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return updateStudentLicenseDirectSupabase(studentId, updates);
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      license?: {
        studentId: string;
        status: 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED';
        licenseKey: string;
        validTill: string;
        updatedAt?: string;
      };
      error?: string;
    };
    if (!res.ok || !data.ok || !data.license) {
      if (res.status === 400 || res.status === 403 || res.status === 404) {
        return { ok: false, error: data.error || 'Unable to update student license.' };
      }
      return updateStudentLicenseDirectSupabase(studentId, updates);
    }
    invalidateCache('blocked_students');
    if (data.license.status !== 'DEACTIVATED') {
      removeLocalBlockedStudent(studentId);
    }
    const hideSensitive = data.license.status !== 'ACTIVATED';
    return {
      ok: true,
      license: {
        ...data.license,
        licenseKey: hideSensitive ? '' : data.license.licenseKey || '',
        validTill: hideSensitive
          ? ''
          : formatLicenseValidityDisplay(data.license.validTill) ||
            DEFAULT_LICENSE_VALID_TILL,
      },
    };
  } catch {
    return updateStudentLicenseDirectSupabase(studentId, updates);
  }
}

export async function fetchLicenseAuditLogs(): Promise<{
  ok: boolean;
  logs: LicenseAuditLogRecord[];
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, logs: [], error: 'Admin authentication required.' };
  }

  try {
    const res = await fetch('/api/admin/license-audit-logs', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      logs?: LicenseAuditLogRecord[];
      error?: string;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.logs)) {
      return {
        ok: false,
        logs: [],
        error: data.error || 'Unable to fetch license audit logs.',
      };
    }
    return { ok: true, logs: data.logs };
  } catch {
    return {
      ok: false,
      logs: [],
      error: 'Network error while fetching license audit logs.',
    };
  }
}
