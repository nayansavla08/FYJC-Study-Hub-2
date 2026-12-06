import { supabase } from './supabase';
import type {
  AdminStudentLicenseRecord,
  LicenseAuditLogRecord,
  StudentLicenseView,
} from '../types/license';

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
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
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      license?: StudentLicenseView;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.license) {
      return {
        ok: false,
        license: { status: 'AWAITING', licenseKey: '', validTill: '' },
        error: data.error || 'Unable to load account license.',
      };
    }
    return {
      ok: true,
      license: data.license,
    };
  } catch {
    return {
      ok: false,
      license: { status: 'AWAITING', licenseKey: '', validTill: '' },
      error: 'Network error while fetching account license.',
    };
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
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      records?: AdminStudentLicenseRecord[];
      migrationRequired?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.records)) {
      return {
        ok: false,
        records: [],
        error: data.error || 'Unable to load student licenses.',
      };
    }
    return {
      ok: true,
      records: data.records,
      migrationRequired: Boolean(data.migrationRequired),
    };
  } catch {
    return {
      ok: false,
      records: [],
      error: 'Network error while loading student licenses.',
    };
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
    if (!res.ok || !data.ok || !data.license) {
      return { ok: false, error: data.error || 'Unable to approve student license.' };
    }
    return { ok: true, license: data.license };
  } catch {
    return { ok: false, error: 'Network error while approving student license.' };
  }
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

export async function updateStudentLicense(
  studentId: string,
  updates: { status?: 'ACTIVATED' | 'DEACTIVATED'; validTill?: string }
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
      return { ok: false, error: data.error || 'Unable to update student license.' };
    }
    return { ok: true, license: data.license };
  } catch {
    return { ok: false, error: 'Network error while updating student license.' };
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
