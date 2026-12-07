import { supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export interface BlockedStudentEntry {
  id: string;
  email: string;
  blockedAt: string;
  blockedBy?: string;
}

export interface BlockedStudentsStore {
  entries: BlockedStudentEntry[];
  updatedAt?: string;
}

export type AdminAuditAction = 'approve' | 'reject' | 'block' | 'unblock' | 'edit' | 'delete';

export interface AdminAuditLogEntry {
  id: string;
  adminId?: string;
  adminEmail: string;
  action: AdminAuditAction;
  targetStudentId?: string;
  targetStudentEmail: string;
  targetStudentName: string;
  details: string;
  createdAt: string;
}

const LOCAL_BLOCKED_KEY = 'fyjc_blocked_students_v1';
const BLOCKED_EVENT = 'fyjc-blocked-students-changed';
const BLOCKED_CHANNEL = 'fyjc_blocked_students_updates';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'blocked_students.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

const LOCAL_AUDIT_KEY = 'fyjc_admin_audit_logs_v1';
const AUDIT_STORAGE_FILE = 'admin_audit_logs.json';
const AUDIT_STORAGE_PATH = `${STORAGE_FOLDER}/${AUDIT_STORAGE_FILE}`;

function normalizeStore(raw: unknown): BlockedStudentsStore {
  if (!raw || typeof raw !== 'object') {
    return { entries: [] };
  }
  const rec = raw as { entries?: unknown; updatedAt?: unknown };
  const entries: BlockedStudentEntry[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rec.entries)) {
    for (const item of rec.entries) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === 'string' ? r.id.trim() : '';
      const email = typeof r.email === 'string' ? r.email.trim().toLowerCase() : '';
      if (!id && !email) continue;
      const key = `${id}|${email}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        id,
        email,
        blockedAt:
          typeof r.blockedAt === 'string' ? r.blockedAt : new Date().toISOString(),
        blockedBy: typeof r.blockedBy === 'string' ? r.blockedBy : undefined,
      });
    }
  }

  return {
    entries,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : undefined,
  };
}

export function readLocalBlockedStudents(): BlockedStudentsStore {
  if (typeof window === 'undefined') return { entries: [] };
  try {
    const raw = window.localStorage.getItem(LOCAL_BLOCKED_KEY);
    if (!raw) return { entries: [] };
    return normalizeStore(JSON.parse(raw));
  } catch {
    return { entries: [] };
  }
}

function writeLocalBlockedStudents(store: BlockedStudentsStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_BLOCKED_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastBlockedChange(): void {
  invalidateCache('blocked_students');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BLOCKED_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BLOCKED_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

async function resolveReadBuckets(): Promise<string[]> {
  const resolved = await resolveStorageBucket();
  return Array.from(
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
}

export async function fetchBlockedStudents(): Promise<{
  ok: boolean;
  store: BlockedStudentsStore;
}> {
  const local = readLocalBlockedStudents();
  if (!supabase) {
    return { ok: true, store: local };
  }

  return cachedFetch('blocked_students', 20_000, async () => {
    if (!supabase) return { ok: true, store: local };
    const client = supabase;
    let mergedStore = local;

    const readStorageTask = (async (): Promise<BlockedStudentsStore | null> => {
      try {
        const buckets = await resolveReadBuckets();
        for (const bucket of buckets) {
          const { data: listed, error: listErr } = await client.storage
            .from(bucket)
            .list(STORAGE_FOLDER, { limit: 20, search: STORAGE_FILE });

          if (listErr || !listed || !listed.some((obj) => obj.name === STORAGE_FILE)) {
            continue;
          }

          const { data: blob, error: dlErr } = await client.storage
            .from(bucket)
            .download(STORAGE_PATH);

          if (!dlErr && blob) {
            const text = await blob.text();
            return normalizeStore(JSON.parse(text));
          }

          const { data: pub } = client.storage.from(bucket).getPublicUrl(STORAGE_PATH);
          if (pub?.publicUrl) {
            const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
            if (resp.ok) {
              const parsed = (await resp.json()) as unknown;
              return normalizeStore(parsed);
            }
          }
        }
      } catch {
        // Continue to DB check
      }
      return null;
    })();

    const readDbTask = (async () => {
      try {
        const { data: blockedRows, error: dbErr } = await client
          .from('profiles')
          .select('id, email, blocked_at, is_blocked')
          .eq('is_blocked', true);

        if (!dbErr && Array.isArray(blockedRows)) {
          return blockedRows as Array<Record<string, unknown>>;
        }
      } catch {
        // Column may not exist yet on older schema
      }
      return [];
    })();

    const [storageStore, blockedRows] = await Promise.all([
      Promise.race([
        readStorageTask,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]),
      readDbTask,
    ]);

    if (storageStore) {
      mergedStore = storageStore;
    }

    if (blockedRows.length > 0) {
      const entries = [...mergedStore.entries];
      for (const r of blockedRows) {
        const rid = r.id ? String(r.id) : '';
        const remail = typeof r.email === 'string' ? r.email.trim().toLowerCase() : '';
        if (!rid && !remail) continue;
        if (
          !entries.some(
            (e) => (rid && e.id === rid) || (remail && e.email === remail)
          )
        ) {
          entries.push({
            id: rid,
            email: remail,
            blockedAt:
              typeof r.blocked_at === 'string'
                ? r.blocked_at
                : new Date().toISOString(),
          });
        }
      }
      mergedStore = normalizeStore({ ...mergedStore, entries });
    }

    writeLocalBlockedStudents(mergedStore);
    return { ok: true, store: mergedStore };
  });
}

async function saveBlockedStudentsStore(
  nextStore: BlockedStudentsStore
): Promise<{ ok: boolean; store: BlockedStudentsStore; error?: string }> {
  const normalized = normalizeStore({
    ...nextStore,
    updatedAt: new Date().toISOString(),
  });

  writeLocalBlockedStudents(normalized);
  broadcastBlockedChange();

  if (!supabase) {
    return { ok: true, store: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return { ok: true, store: normalized };
    }

    const resolved = await resolveStorageBucket();
    if (!resolved.bucket) {
      return {
        ok: false,
        store: normalized,
        error: resolved.error || 'Storage is unavailable.',
      };
    }

    const blob = new Blob([JSON.stringify(normalized)], {
      type: 'application/json',
    });

    let { error } = await supabase.storage
      .from(resolved.bucket)
      .upload(STORAGE_PATH, blob, {
        contentType: 'application/json',
        upsert: true,
        cacheControl: '0',
      });

    if (error) {
      await supabase.storage.from(resolved.bucket).remove([STORAGE_PATH]);
      const retry = await supabase.storage
        .from(resolved.bucket)
        .upload(STORAGE_PATH, blob, {
          contentType: 'application/json',
          upsert: false,
          cacheControl: '0',
        });
      error = retry.error;
    }

    if (error) {
      return {
        ok: false,
        store: normalized,
        error: sanitizeErrorMessage(error.message, 'Unable to save block status.'),
      };
    }

    broadcastBlockedChange();
    return { ok: true, store: normalized };
  } catch (err) {
    return {
      ok: false,
      store: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save block status.'
      ),
    };
  }
}

export function isStudentBlockedInStore(
  store: BlockedStudentsStore,
  id?: string | number,
  email?: string,
  profileBlockedFlag?: boolean
): boolean {
  if (profileBlockedFlag === true) return true;
  const cleanId = id !== undefined && id !== null ? String(id).trim() : '';
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanId && !cleanEmail) return false;
  return store.entries.some(
    (entry) =>
      (cleanId && entry.id === cleanId) ||
      (cleanEmail && entry.email === cleanEmail)
  );
}

/**
 * Backend/API guard: verifies the current authenticated student is NOT blocked
 * before allowing content/PDF queries or signed URLs.
 */
export async function isCurrentSessionBlockedStudent(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: authData } = await supabase.auth.getUser();
    const user = authData?.user;
    if (!user) return false;

    const { data: profileRow } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const row = (profileRow || {}) as Record<string, unknown>;
    const role = typeof row.role === 'string' ? row.role.trim().toLowerCase() : '';
    if (role === 'admin' || role === 'super_admin') {
      return false;
    }
    if (row.is_blocked === true) {
      return true;
    }

    const { store } = await fetchBlockedStudents();
    return isStudentBlockedInStore(store, user.id, user.email || '');
  } catch {
    return false;
  }
}

export async function recordAdminAuditLog(entry: {
  action: AdminAuditAction;
  targetStudentId?: string | number;
  targetStudentEmail?: string;
  targetStudentName?: string;
  details: string;
}): Promise<void> {
  const adminEmail =
    supabase
      ? (await supabase.auth.getUser()).data?.user?.email?.trim().toLowerCase() || 'Admin'
      : 'Admin';
  const adminId =
    supabase
      ? (await supabase.auth.getUser()).data?.user?.id || undefined
      : undefined;

  const newLog: AdminAuditLogEntry = {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    adminId,
    adminEmail,
    action: entry.action,
    targetStudentId:
      entry.targetStudentId !== undefined && entry.targetStudentId !== null
        ? String(entry.targetStudentId)
        : undefined,
    targetStudentEmail: (entry.targetStudentEmail || '').trim().toLowerCase(),
    targetStudentName: (entry.targetStudentName || '').trim() || 'Student',
    details: entry.details,
    createdAt: new Date().toISOString(),
  };

  // Persist to local cache
  if (typeof window !== 'undefined') {
    try {
      const existing = readLocalAuditLogs();
      window.localStorage.setItem(
        LOCAL_AUDIT_KEY,
        JSON.stringify([newLog, ...existing].slice(0, 200))
      );
    } catch {
      // Ignore storage errors
    }
  }

  if (!supabase) return;

  // Attempt DB insert if table exists
  try {
    await supabase.from('admin_audit_logs').insert([
      {
        admin_id: adminId || null,
        admin_email: adminEmail,
        action: entry.action,
        target_student_id: newLog.targetStudentId || null,
        target_student_email: newLog.targetStudentEmail,
        target_student_name: newLog.targetStudentName,
        details: newLog.details,
      },
    ]);
  } catch {
    // Fallback gracefully to storage log
  }

  // Also mirror to storage audit log file
  try {
    const resolved = await resolveStorageBucket();
    if (resolved.bucket) {
      const existing = await fetchAdminAuditLogsFromStorage(resolved.bucket);
      const next = [newLog, ...existing].slice(0, 200);
      const blob = new Blob([JSON.stringify(next)], { type: 'application/json' });
      const { error } = await supabase.storage
        .from(resolved.bucket)
        .upload(AUDIT_STORAGE_PATH, blob, {
          contentType: 'application/json',
          upsert: true,
          cacheControl: '0',
        });
      if (error) {
        await supabase.storage.from(resolved.bucket).remove([AUDIT_STORAGE_PATH]);
        await supabase.storage
          .from(resolved.bucket)
          .upload(AUDIT_STORAGE_PATH, blob, {
            contentType: 'application/json',
            upsert: false,
            cacheControl: '0',
          });
      }
    }
  } catch {
    // Best-effort storage audit mirror
  }
}

function readLocalAuditLogs(): AdminAuditLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminAuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

async function fetchAdminAuditLogsFromStorage(
  bucket: string
): Promise<AdminAuditLogEntry[]> {
  if (!supabase) return [];
  try {
    const { data: blob, error } = await supabase.storage
      .from(bucket)
      .download(AUDIT_STORAGE_PATH);
    if (!error && blob) {
      const parsed = JSON.parse(await blob.text());
      return Array.isArray(parsed) ? (parsed as AdminAuditLogEntry[]) : [];
    }
  } catch {
    // Ignore missing audit file
  }
  return [];
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLogEntry[]> {
  const local = readLocalAuditLogs();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (!error && Array.isArray(data) && data.length > 0) {
      return (data as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id ?? ''),
        adminId: row.admin_id ? String(row.admin_id) : undefined,
        adminEmail: typeof row.admin_email === 'string' ? row.admin_email : 'Admin',
        action: (typeof row.action === 'string' ? row.action : 'edit') as AdminAuditAction,
        targetStudentId: row.target_student_id ? String(row.target_student_id) : undefined,
        targetStudentEmail:
          typeof row.target_student_email === 'string' ? row.target_student_email : '',
        targetStudentName:
          typeof row.target_student_name === 'string' ? row.target_student_name : 'Student',
        details: typeof row.details === 'string' ? row.details : '',
        createdAt:
          typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
      }));
    }
  } catch {
    // Fallback to storage audit log
  }

  try {
    const buckets = await resolveReadBuckets();
    for (const bucket of buckets) {
      const fromStorage = await fetchAdminAuditLogsFromStorage(bucket);
      if (fromStorage.length > 0) return fromStorage;
    }
  } catch {
    // Return local fallback
  }

  return local;
}

export async function blockStudentAccount(params: {
  id?: string | number;
  email?: string;
  name?: string;
}): Promise<{ ok: boolean; store: BlockedStudentsStore; error?: string }> {
  const cleanId =
    params.id !== undefined && params.id !== null ? String(params.id).trim() : '';
  const cleanEmail = (params.email || '').trim().toLowerCase();

  let rpcUsed = false;
  if (supabase && cleanId) {
    try {
      const { error } = await supabase.rpc('admin_set_student_block', {
        p_student_id: cleanId,
        p_blocked: true,
      });
      if (!error) {
        rpcUsed = true;
      } else {
        // Attempt direct column update if RPC not deployed yet
        await supabase
          .from('profiles')
          .update({ is_blocked: true, blocked_at: new Date().toISOString() })
          .eq('id', cleanId);
      }
    } catch {
      // Fallback to storage block store below
    }
  }

  const { store } = await fetchBlockedStudents();
  const res = isStudentBlockedInStore(store, cleanId, cleanEmail)
    ? { ok: true, store }
    : await saveBlockedStudentsStore({
        entries: [
          ...store.entries,
          {
            id: cleanId,
            email: cleanEmail,
            blockedAt: new Date().toISOString(),
          },
        ],
      });

  if (res.ok && !rpcUsed) {
    void recordAdminAuditLog({
      action: 'block',
      targetStudentId: cleanId,
      targetStudentEmail: cleanEmail,
      targetStudentName: params.name || cleanEmail || 'Student',
      details: 'Student account blocked by Admin',
    });
  }

  return res;
}

export async function unblockStudentAccount(params: {
  id?: string | number;
  email?: string;
  name?: string;
}): Promise<{ ok: boolean; store: BlockedStudentsStore; error?: string }> {
  const cleanId =
    params.id !== undefined && params.id !== null ? String(params.id).trim() : '';
  const cleanEmail = (params.email || '').trim().toLowerCase();

  let rpcUsed = false;
  if (supabase && cleanId) {
    try {
      const { error } = await supabase.rpc('admin_set_student_block', {
        p_student_id: cleanId,
        p_blocked: false,
      });
      if (!error) {
        rpcUsed = true;
      } else {
        await supabase
          .from('profiles')
          .update({ is_blocked: false, blocked_at: null, blocked_by: null })
          .eq('id', cleanId);
      }
    } catch {
      // Fallback to storage block store below
    }
  }

  const { store } = await fetchBlockedStudents();
  const nextEntries = store.entries.filter(
    (entry) =>
      !(
        (cleanId && entry.id === cleanId) ||
        (cleanEmail && entry.email === cleanEmail)
      )
  );

  const res = await saveBlockedStudentsStore({ entries: nextEntries });

  if (res.ok && !rpcUsed) {
    void recordAdminAuditLog({
      action: 'unblock',
      targetStudentId: cleanId,
      targetStudentEmail: cleanEmail,
      targetStudentName: params.name || cleanEmail || 'Student',
      details: 'Student account unblocked by Admin',
    });
  }

  return res;
}

export function subscribeBlockedStudents(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_BLOCKED_KEY) trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BLOCKED_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  window.addEventListener(BLOCKED_EVENT, trigger);
  window.addEventListener('storage', handleStorage);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(BLOCKED_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    }
  };
}
