import { getSavedSession, supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { resolveStorageBucket } from './subjectResources';
import { compressPdfSmart } from './pdfCompressor';
import {
  isVideoFile,
  isOptimizableImageFile,
  optimizeImageForWeb,
  uploadVideoWithAutoOptimize,
} from './mediaOptimizer';

export type AnnouncementStatus = 'pending' | 'approved' | 'rejected';

export interface AnnouncementRecord {
  id: string;
  section_name: string;
  message: string;
  title?: string;
  subject_name?: string;
  target_tab?: string;
  target_subject_id?: string;
  attachment_path?: string;
  attachment_name?: string;
  attachment_bucket?: string;
  status: AnnouncementStatus;
  created_at: string;
}

const ANNOUNCEMENT_EVENT = 'fyjc-announcements-changed';
const ANNOUNCEMENT_READS_EVENT = 'fyjc-announcement-reads-changed';
const LOCAL_READS_PREFIX = 'fyjc_announcement_reads_v1';
const ATTACHMENT_MARKER_PREFIX = '__att__:';

// RLS-protected fallback store constants (used automatically if public.announcements
// table/columns/constraints reject a valid Admin publish)
const FALLBACK_BLOCK_KEY = 'portal_announcements_store_v1';
const FALLBACK_EXAM_PORTION_KEY = '__portal_announcements_store_v1__';
const FALLBACK_STORAGE_FOLDER = 'config';
const FALLBACK_STORAGE_FILE = 'portal_announcements_store.json';
const FALLBACK_STORAGE_PATH = `${FALLBACK_STORAGE_FOLDER}/${FALLBACK_STORAGE_FILE}`;
const FALLBACK_LOCAL_KEY = 'fyjc_announcements_fallback_store_v1';
const FALLBACK_BROADCAST_CHANNEL = 'fyjc_announcements_fallback_updates';
const FALLBACK_REALTIME_TOPIC = 'fyjc-announcements-fallback-live';
const FALLBACK_ID_PREFIX = 'ann_fb_';

interface FallbackAnnouncementsStore {
  items: AnnouncementRecord[];
  updatedAt: string;
}

function createFallbackAnnouncementId(): string {
  return `${FALLBACK_ID_PREFIX}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isFallbackAnnouncementId(id: string): boolean {
  return id.startsWith(FALLBACK_ID_PREFIX);
}

function encodeAttachmentMarker(meta: {
  path: string;
  name: string;
  bucket?: string;
}): string {
  return `${ATTACHMENT_MARKER_PREFIX}${JSON.stringify({
    p: meta.path,
    n: meta.name,
    b: meta.bucket || '',
  })}`;
}

function decodeAttachmentMarker(raw: unknown): {
  attachment_path?: string;
  attachment_name?: string;
  attachment_bucket?: string;
} | null {
  if (typeof raw !== 'string' || !raw.startsWith(ATTACHMENT_MARKER_PREFIX)) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw.slice(ATTACHMENT_MARKER_PREFIX.length)) as {
      p?: unknown;
      n?: unknown;
      b?: unknown;
    };
    const path = typeof parsed.p === 'string' && parsed.p.trim() ? parsed.p.trim() : undefined;
    if (!path) return null;
    return {
      attachment_path: path,
      attachment_name:
        typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim() : 'Attachment',
      attachment_bucket:
        typeof parsed.b === 'string' && parsed.b.trim() ? parsed.b.trim() : undefined,
    };
  } catch {
    return null;
  }
}

function sanitizeAttachmentFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || `attachment_${Date.now()}`;
}

export async function uploadAnnouncementAttachment(
  file: File
): Promise<{
  ok: boolean;
  path?: string;
  fileName?: string;
  bucket?: string;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Announcement storage service is unavailable.' };
  }
  const resolved = await resolveStorageBucket();
  const buckets = Array.from(
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
  if (buckets.length === 0) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }

  if (isVideoFile(file)) {
    const vidRes = await uploadVideoWithAutoOptimize({
      folder: 'announcements',
      bucket: buckets[0],
      file,
    });
    if (!vidRes.ok || !vidRes.filePath) {
      return { ok: false, error: vidRes.error || 'Unable to upload video attachment.' };
    }
    return {
      ok: true,
      path: vidRes.filePath,
      fileName: vidRes.fileName || file.name,
      bucket: vidRes.bucket || buckets[0],
    };
  }

  let fileToUpload = file;
  const isPdf =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf');
  if (isPdf) {
    const comp = await compressPdfSmart(file, file.name);
    if (comp.ok) fileToUpload = comp.file;
  } else if (isOptimizableImageFile(file)) {
    const imgOpt = await optimizeImageForWeb(file);
    fileToUpload = imgOpt.file;
  }

  const safeName = sanitizeAttachmentFileName(fileToUpload.name || file.name);
  const path = `announcements/${Date.now()}_${safeName}`;
  const contentType = fileToUpload.type || file.type || 'application/octet-stream';

  let lastError: { message: string } | null = null;
  for (const bucket of buckets) {
    const { error } = await supabase.storage.from(bucket).upload(path, fileToUpload, {
      contentType,
      upsert: false,
    });
    if (!error) {
      return {
        ok: true,
        path,
        fileName: fileToUpload.name || file.name || safeName,
        bucket,
      };
    }
    lastError = error;
  }

  return {
    ok: false,
    error: sanitizeErrorMessage(lastError?.message, 'Unable to upload attachment.'),
  };
}

export async function removeAnnouncementStorageFile(
  path?: string | null,
  bucket?: string
): Promise<void> {
  if (!supabase || !path) return;
  const resolved = await resolveStorageBucket();
  const buckets = Array.from(
    new Set([bucket, resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
  for (const b of buckets) {
    await supabase.storage.from(b).remove([path]);
  }
}

function notifyAnnouncementChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ANNOUNCEMENT_EVENT));
  }
}

function notifyAnnouncementReadsChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ANNOUNCEMENT_READS_EVENT));
  }
}

function isMissingTableOrColumnError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === '42703' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist') ||
    lower.includes('column')
  );
}

function isSchemaOrConstraintError(message: string, code?: string): boolean {
  if (isMissingTableOrColumnError(message, code)) return true;
  const lower = message.toLowerCase();
  return (
    code === '23502' ||
    code === '23514' ||
    code === '22P02' ||
    code === '23503' ||
    lower.includes('not-null') ||
    lower.includes('check constraint') ||
    lower.includes('invalid input syntax') ||
    lower.includes('violates')
  );
}

function isAuthSessionError(message: string): boolean {
  return /jwt expired|invalid jwt|session expired|not authenticated|refresh token/i.test(
    message
  );
}

function normalizeAnnouncementRow(
  row: Record<string, unknown>,
  index: number
): AnnouncementRecord {
  const rawStatus =
    typeof row.status === 'string' ? row.status.trim().toLowerCase() : 'pending';
  const status: AnnouncementStatus =
    rawStatus === 'approved'
      ? 'approved'
      : rawStatus === 'rejected'
      ? 'rejected'
      : 'pending';

  const rawTargetSubjectId =
    typeof row.target_subject_id === 'string' && row.target_subject_id.trim()
      ? row.target_subject_id.trim()
      : undefined;
  const decodedFromTarget = decodeAttachmentMarker(rawTargetSubjectId);

  const attachment_path =
    (typeof row.attachment_path === 'string' && row.attachment_path.trim()
      ? row.attachment_path.trim()
      : undefined) ?? decodedFromTarget?.attachment_path;
  const attachment_name =
    (typeof row.attachment_name === 'string' && row.attachment_name.trim()
      ? row.attachment_name.trim()
      : undefined) ?? decodedFromTarget?.attachment_name;
  const attachment_bucket =
    (typeof row.attachment_bucket === 'string' && row.attachment_bucket.trim()
      ? row.attachment_bucket.trim()
      : undefined) ?? decodedFromTarget?.attachment_bucket;

  return {
    id: String(row.id ?? `ann-${index}`),
    section_name:
      typeof row.section_name === 'string' ? row.section_name.trim() : '',
    message: typeof row.message === 'string' ? row.message.trim() : '',
    title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : undefined,
    subject_name:
      typeof row.subject_name === 'string' && row.subject_name.trim()
        ? row.subject_name.trim()
        : undefined,
    target_tab:
      typeof row.target_tab === 'string' && row.target_tab.trim()
        ? row.target_tab.trim()
        : undefined,
    target_subject_id: decodedFromTarget ? undefined : rawTargetSubjectId,
    attachment_path,
    attachment_name,
    attachment_bucket,
    status,
    created_at:
      typeof row.created_at === 'string'
        ? row.created_at
        : new Date().toISOString(),
  };
}

function normalizeFallbackStore(raw: unknown): FallbackAnnouncementsStore {
  if (!raw || typeof raw !== 'object') {
    return { items: [], updatedAt: '' };
  }
  const rec = raw as { items?: unknown; updatedAt?: unknown };
  const seen = new Set<string>();
  const items: AnnouncementRecord[] = [];
  if (Array.isArray(rec.items)) {
    for (let i = 0; i < rec.items.length; i++) {
      const entry = rec.items[i];
      if (!entry || typeof entry !== 'object') continue;
      const normalized = normalizeAnnouncementRow(entry as Record<string, unknown>, i);
      if (!normalized.id || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      items.push(normalized);
    }
  }
  items.sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  return {
    items,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
  };
}

function readLocalFallbackStore(): FallbackAnnouncementsStore {
  if (typeof window === 'undefined') return { items: [], updatedAt: '' };
  try {
    const raw = window.localStorage.getItem(FALLBACK_LOCAL_KEY);
    if (!raw) return { items: [], updatedAt: '' };
    return normalizeFallbackStore(JSON.parse(raw));
  } catch {
    return { items: [], updatedAt: '' };
  }
}

function writeLocalFallbackStore(store: FallbackAnnouncementsStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_LOCAL_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

async function resolveFallbackReadBuckets(): Promise<string[]> {
  try {
    const resolved = await resolveStorageBucket();
    return Array.from(
      new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
    );
  } catch {
    return ['fyfc-files', 'papers'];
  }
}

async function fetchFallbackAnnouncementsStore(): Promise<FallbackAnnouncementsStore> {
  const localCached = readLocalFallbackStore();
  if (!supabase) return localCached;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) {
      // 1. Primary fallback table: portal_content_blocks
      const { data: blockRow, error: blockErr } = await supabase
        .from('portal_content_blocks')
        .select('payload, updated_at')
        .eq('key', FALLBACK_BLOCK_KEY)
        .maybeSingle();

      if (!blockErr && blockRow?.payload) {
        const normalized = normalizeFallbackStore(blockRow.payload);
        if (!normalized.updatedAt && typeof blockRow.updated_at === 'string') {
          normalized.updatedAt = blockRow.updated_at;
        }
        writeLocalFallbackStore(normalized);
        return normalized;
      }

      // 2. Secondary fallback table: exam_portions sentinel
      const { data: rows, error: sentinelErr } = await supabase
        .from('exam_portions')
        .select('instructions, updated_at')
        .eq('subject_id', FALLBACK_EXAM_PORTION_KEY)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (!sentinelErr && Array.isArray(rows) && rows.length > 0 && rows[0]?.instructions) {
        try {
          const normalized = normalizeFallbackStore(JSON.parse(String(rows[0].instructions)));
          writeLocalFallbackStore(normalized);
          return normalized;
        } catch {
          // Fall through to storage mirror
        }
      }
    }
  } catch {
    // Fall through to storage mirror
  }

  // 3. Storage JSON mirror
  try {
    const buckets = await resolveFallbackReadBuckets();
    for (const bucket of buckets) {
      const { data: listed, error: listErr } = await supabase.storage
        .from(bucket)
        .list(FALLBACK_STORAGE_FOLDER, { limit: 30, search: FALLBACK_STORAGE_FILE });

      if (listErr || !listed || !listed.some((obj) => obj.name === FALLBACK_STORAGE_FILE)) {
        continue;
      }

      const { data: blob, error: dlErr } = await supabase.storage
        .from(bucket)
        .download(FALLBACK_STORAGE_PATH);

      if (!dlErr && blob) {
        const normalized = normalizeFallbackStore(JSON.parse(await blob.text()));
        writeLocalFallbackStore(normalized);
        return normalized;
      }
    }
  } catch {
    // Graceful fallback
  }

  return localCached;
}

async function saveFallbackAnnouncementsStore(
  items: AnnouncementRecord[]
): Promise<{ ok: boolean; error?: string }> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return { ok: false, error: 'You do not have permission to perform this action.' };
  }

  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const uid = sessionData?.session?.user?.id;
  if (sessionErr || !uid) {
    return {
      ok: false,
      error: 'Your Admin session expired. Please sign in again.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = normalizeFallbackStore({ items, updatedAt: nowIso });
  const serialized = JSON.stringify(normalized);

  let dbSaved = false;
  let storageSaved = false;
  let lastError: string | undefined;

  // 1. Save to portal_content_blocks (enforces public.is_admin() via RLS)
  try {
    const { error: blockErr } = await supabase
      .from('portal_content_blocks')
      .upsert(
        [
          {
            key: FALLBACK_BLOCK_KEY,
            payload: normalized,
            updated_by: uid,
            updated_at: nowIso,
          },
        ],
        { onConflict: 'key' }
      );
    if (!blockErr) {
      dbSaved = true;
    } else {
      lastError = sanitizeErrorMessage(
        blockErr.message,
        'Unable to publish announcement.'
      );
    }
  } catch {
    // Try secondary table
  }

  // 2. Save to exam_portions sentinel (enforces public.is_admin() via RLS)
  try {
    const { data: existing, error: selErr } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', FALLBACK_EXAM_PORTION_KEY)
      .limit(1);

    if (!selErr) {
      const summaryTitle = `announcements_store:${normalized.items.length}_items`;
      if (Array.isArray(existing) && existing.length > 0 && existing[0]?.id) {
        const { error: updErr } = await supabase
          .from('exam_portions')
          .update({
            title: summaryTitle,
            instructions: serialized,
            updated_at: nowIso,
          })
          .eq('id', existing[0].id);
        if (!updErr) {
          dbSaved = true;
        } else if (!dbSaved) {
          lastError = sanitizeErrorMessage(
            updErr.message,
            'Unable to publish announcement.'
          );
        }
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: FALLBACK_EXAM_PORTION_KEY,
            title: summaryTitle,
            instructions: serialized,
            file_path: null,
            file_name: null,
            created_by: uid,
          },
        ]);
        if (!insErr) {
          dbSaved = true;
        } else if (!dbSaved) {
          lastError = sanitizeErrorMessage(
            insErr.message,
            'Unable to publish announcement.'
          );
        }
      }
    }
  } catch {
    // Try storage mirror
  }

  // 3. Mirror to Storage JSON (enforces public.is_admin() via storage RLS)
  try {
    const resolved = await resolveStorageBucket();
    if (resolved.bucket) {
      const blob = new Blob([serialized], { type: 'application/json' });
      let { error: upErr } = await supabase.storage
        .from(resolved.bucket)
        .upload(FALLBACK_STORAGE_PATH, blob, {
          contentType: 'application/json',
          upsert: true,
          cacheControl: '0',
        });
      if (upErr) {
        await supabase.storage.from(resolved.bucket).remove([FALLBACK_STORAGE_PATH]);
        const retry = await supabase.storage
          .from(resolved.bucket)
          .upload(FALLBACK_STORAGE_PATH, blob, {
            contentType: 'application/json',
            upsert: false,
            cacheControl: '0',
          });
        upErr = retry.error;
      }
      if (!upErr) {
        storageSaved = true;
      } else if (!dbSaved) {
        lastError = sanitizeErrorMessage(
          upErr.message,
          'Unable to publish announcement.'
        );
      }
    }
  } catch {
    // Graceful mirror failure
  }

  if (!dbSaved && !storageSaved) {
    return {
      ok: false,
      error: lastError || 'Unable to publish announcement.',
    };
  }

  writeLocalFallbackStore(normalized);
  notifyAnnouncementChange();

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(FALLBACK_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'announcements-fallback-updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }

  try {
    const broadcastChan = supabase.channel(FALLBACK_REALTIME_TOPIC);
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = window.setTimeout(finish, 750);
      broadcastChan.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          window.clearTimeout(timer);
          try {
            await broadcastChan.send({
              type: 'broadcast',
              event: 'announcements-fallback-updated',
              payload: { updatedAt: nowIso },
            });
          } catch {
            // Ignore broadcast errors
          }
          finish();
        }
      });
    });
    void supabase.removeChannel(broadcastChan);
  } catch {
    // Ignore broadcast failures
  }

  return { ok: true };
}

function mergeAnnouncementLists(
  primary: AnnouncementRecord[],
  fallbackItems: AnnouncementRecord[]
): AnnouncementRecord[] {
  const byId = new Map<string, AnnouncementRecord>();
  for (const item of fallbackItems) {
    byId.set(item.id, item);
  }
  for (const item of primary) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
  );
}

export async function fetchApprovedAnnouncements(): Promise<{
  ok: boolean;
  announcements: AnnouncementRecord[];
  error?: string;
}> {
  if (!supabase) {
    return { ok: true, announcements: [] };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, announcements: [] };
  }

  const [dbResult, fallbackStore] = await Promise.all([
    (async () => {
      if (!supabase) return { ok: true as const, rows: [] as Record<string, unknown>[] };
      let res = await supabase
        .from('announcements')
        .select(
          'id, section_name, message, title, subject_name, target_tab, target_subject_id, attachment_path, attachment_name, attachment_bucket, status, created_at'
        )
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (
        res.error &&
        isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
      ) {
        res = (await supabase
          .from('announcements')
          .select(
            'id, section_name, message, title, subject_name, target_tab, target_subject_id, status, created_at'
          )
          .eq('status', 'approved')
          .order('created_at', { ascending: false })) as typeof res;
      }

      if (
        res.error &&
        isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
      ) {
        res = (await supabase
          .from('announcements')
          .select('id, section_name, message, status, created_at')
          .eq('status', 'approved')
          .order('created_at', { ascending: false })) as typeof res;
      }

      if (res.error) {
        if (isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)) {
          return { ok: true as const, rows: [] as Record<string, unknown>[] };
        }
        return {
          ok: false as const,
          rows: [] as Record<string, unknown>[],
          error: sanitizeErrorMessage(res.error.message, 'Unable to load announcements.'),
        };
      }

      return { ok: true as const, rows: (res.data || []) as Record<string, unknown>[] };
    })(),
    fetchFallbackAnnouncementsStore(),
  ]);

  const approvedFallback = fallbackStore.items.filter((a) => a.status === 'approved');
  const primaryItems = dbResult.rows.map((row, idx) => normalizeAnnouncementRow(row, idx));
  const merged = mergeAnnouncementLists(primaryItems, approvedFallback);

  if (!dbResult.ok && merged.length === 0) {
    return {
      ok: false,
      announcements: [],
      error: dbResult.error,
    };
  }

  return {
    ok: true,
    announcements: merged,
  };
}

export async function fetchAllAnnouncements(): Promise<{
  ok: boolean;
  announcements: AnnouncementRecord[];
  error?: string;
}> {
  if (!supabase) {
    return { ok: true, announcements: [] };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, announcements: [] };
  }

  const [dbResult, fallbackStore] = await Promise.all([
    (async () => {
      if (!supabase) return { ok: true as const, rows: [] as Record<string, unknown>[] };
      let res = await supabase
        .from('announcements')
        .select(
          'id, section_name, message, title, subject_name, target_tab, target_subject_id, attachment_path, attachment_name, attachment_bucket, status, created_at'
        )
        .order('created_at', { ascending: false });

      if (
        res.error &&
        isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
      ) {
        res = (await supabase
          .from('announcements')
          .select(
            'id, section_name, message, title, subject_name, target_tab, target_subject_id, status, created_at'
          )
          .order('created_at', { ascending: false })) as typeof res;
      }

      if (
        res.error &&
        isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
      ) {
        res = (await supabase
          .from('announcements')
          .select('id, section_name, message, status, created_at')
          .order('created_at', { ascending: false })) as typeof res;
      }

      if (res.error) {
        if (isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)) {
          return { ok: true as const, rows: [] as Record<string, unknown>[] };
        }
        return {
          ok: false as const,
          rows: [] as Record<string, unknown>[],
          error: sanitizeErrorMessage(res.error.message, 'Unable to load announcements.'),
        };
      }

      return { ok: true as const, rows: (res.data || []) as Record<string, unknown>[] };
    })(),
    fetchFallbackAnnouncementsStore(),
  ]);

  const primaryItems = dbResult.rows.map((row, idx) => normalizeAnnouncementRow(row, idx));
  const merged = mergeAnnouncementLists(primaryItems, fallbackStore.items);

  if (!dbResult.ok && merged.length === 0) {
    return {
      ok: false,
      announcements: [],
      error: dbResult.error,
    };
  }

  return {
    ok: true,
    announcements: merged,
  };
}

export async function createPendingAnnouncement(payload: {
  section_name: string;
  message: string;
  title?: string;
  subject_name?: string;
  target_tab?: string;
  target_subject_id?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const uid = sessionData?.session?.user?.id;
  if (sessionErr || !uid) {
    return { ok: false, error: 'Your session expired. Please sign in again.' };
  }

  const baseRow = {
    section_name: payload.section_name.trim(),
    message: payload.message.trim(),
    status: 'pending' as const,
  };

  const candidates: Array<Record<string, unknown>> = [
    {
      ...baseRow,
      created_by: uid,
      ...(payload.title ? { title: payload.title.trim() } : {}),
      ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
      ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
      ...(payload.target_subject_id
        ? { target_subject_id: payload.target_subject_id.trim() }
        : {}),
    },
    {
      ...baseRow,
      ...(payload.title ? { title: payload.title.trim() } : {}),
      ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
      ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
      ...(payload.target_subject_id
        ? { target_subject_id: payload.target_subject_id.trim() }
        : {}),
    },
    { ...baseRow, created_by: uid },
    baseRow,
  ];

  let lastErr: { message: string; code?: string } | null = null;
  for (const row of candidates) {
    const { error } = await supabase.from('announcements').insert([row]);
    if (!error) {
      notifyAnnouncementChange();
      return { ok: true };
    }
    lastErr = error as { message: string; code?: string };
    if (!isSchemaOrConstraintError(lastErr.message, lastErr.code)) {
      break;
    }
  }

  return {
    ok: false,
    error: sanitizeErrorMessage(lastErr?.message, 'Unable to save announcement.'),
  };
}

export async function createApprovedAnnouncement(payload: {
  section_name: string;
  message: string;
  title?: string;
  subject_name?: string;
  target_tab?: string;
  target_subject_id?: string;
  attachment_file?: File | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const uid = sessionData?.session?.user?.id;
  if (sessionErr || !uid) {
    return {
      ok: false,
      error: 'Your Admin session expired. Please sign in again.',
    };
  }

  const rawMessage = payload.message.trim();
  const rawTitle = payload.title?.trim() || '';
  if (!rawMessage && !rawTitle && !payload.attachment_file) {
    return { ok: false, error: 'Please write a message or attach a file.' };
  }

  let uploadedAttachment: {
    path: string;
    name: string;
    bucket?: string;
  } | null = null;

  if (payload.attachment_file) {
    const up = await uploadAnnouncementAttachment(payload.attachment_file);
    if (!up.ok || !up.path) {
      return { ok: false, error: up.error || 'Unable to upload attachment.' };
    }
    uploadedAttachment = {
      path: up.path,
      name: up.fileName || payload.attachment_file.name,
      bucket: up.bucket,
    };
  }

  const trimmedMessage =
    rawMessage || rawTitle || (uploadedAttachment ? uploadedAttachment.name : '');
  const cleanSection = payload.section_name.trim() || 'Announcement';
  const fallbackTitle = rawTitle || trimmedMessage.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Announcement';

  const baseRow = {
    section_name: cleanSection,
    message: trimmedMessage,
    status: 'approved' as const,
  };

  const metadataRow: Record<string, unknown> = {
    ...baseRow,
    ...(rawTitle ? { title: rawTitle } : {}),
    ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
    ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
    ...(payload.target_subject_id
      ? { target_subject_id: payload.target_subject_id.trim() }
      : {}),
  };

  const attachmentFields = uploadedAttachment
    ? {
        attachment_path: uploadedAttachment.path,
        attachment_name: uploadedAttachment.name,
        attachment_bucket: uploadedAttachment.bucket || 'fyfc-files',
      }
    : {};

  const insertCandidates: Array<Record<string, unknown>> = [
    { ...metadataRow, created_by: uid, ...attachmentFields },
    { ...metadataRow, ...attachmentFields },
  ];

  if (uploadedAttachment) {
    const markerFields = !payload.target_subject_id
      ? { target_subject_id: encodeAttachmentMarker(uploadedAttachment) }
      : {};
    insertCandidates.push({ ...metadataRow, created_by: uid, ...markerFields });
    insertCandidates.push({ ...metadataRow, ...markerFields });
  }

  // Handle DBs where title or created_by is NOT NULL or extra metadata columns don't exist
  insertCandidates.push({ ...metadataRow, title: fallbackTitle, created_by: uid });
  insertCandidates.push({ ...metadataRow, title: fallbackTitle });
  insertCandidates.push({ ...baseRow, created_by: uid });
  insertCandidates.push({ ...baseRow, title: fallbackTitle, created_by: uid });
  insertCandidates.push({ ...baseRow, title: fallbackTitle });
  insertCandidates.push(baseRow);

  let lastError: { message: string; code?: string } | null = null;
  let inserted = false;

  for (const candidate of insertCandidates) {
    const { error } = await supabase.from('announcements').insert([candidate]);
    if (!error) {
      inserted = true;
      break;
    }
    lastError = error as { message: string; code?: string };
    if (import.meta.env.DEV) {
      console.warn('[Announcements] insert attempt failed:', lastError.code, lastError.message);
    }
    if (isAuthSessionError(lastError.message)) {
      break;
    }
    if (!isSchemaOrConstraintError(lastError.message, lastError.code)) {
      // e.g. RLS or network error — stop hammering announcements table and try RLS-verified fallback if admin
      break;
    }
  }

  if (inserted) {
    notifyAnnouncementChange();
    return { ok: true };
  }

  // If public.announcements table/schema/policy failed while an authenticated Admin is active,
  // persist via RLS-verified Admin fallback store (portal_content_blocks / exam_portions / storage)
  const savedSession = getSavedSession();
  if (
    savedSession?.role === 'admin' &&
    lastError &&
    !isAuthSessionError(lastError.message)
  ) {
    const existingStore = await fetchFallbackAnnouncementsStore();
    const fallbackRecord: AnnouncementRecord = {
      id: createFallbackAnnouncementId(),
      section_name: cleanSection,
      message: trimmedMessage,
      ...(rawTitle ? { title: rawTitle } : {}),
      ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
      ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
      ...(payload.target_subject_id
        ? { target_subject_id: payload.target_subject_id.trim() }
        : {}),
      ...(uploadedAttachment
        ? {
            attachment_path: uploadedAttachment.path,
            attachment_name: uploadedAttachment.name,
            attachment_bucket: uploadedAttachment.bucket || 'fyfc-files',
          }
        : {}),
      status: 'approved',
      created_at: new Date().toISOString(),
    };

    const saveRes = await saveFallbackAnnouncementsStore([
      fallbackRecord,
      ...existingStore.items,
    ]);
    if (saveRes.ok) {
      return { ok: true };
    }

    if (uploadedAttachment) {
      await removeAnnouncementStorageFile(uploadedAttachment.path, uploadedAttachment.bucket);
    }
    return {
      ok: false,
      error:
        saveRes.error ||
        sanitizeErrorMessage(lastError.message, 'Unable to publish announcement.'),
    };
  }

  if (uploadedAttachment) {
    await removeAnnouncementStorageFile(uploadedAttachment.path, uploadedAttachment.bucket);
  }
  return {
    ok: false,
    error: sanitizeErrorMessage(lastError?.message, 'Unable to publish announcement.'),
  };
}

export async function approveAnnouncement(
  id: string,
  editedMessage: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const trimmedMessage = editedMessage.trim();
  if (!trimmedMessage) {
    return { ok: false, error: 'Announcement message cannot be empty.' };
  }

  if (isFallbackAnnouncementId(id)) {
    const store = await fetchFallbackAnnouncementsStore();
    const exists = store.items.some((item) => item.id === id);
    if (!exists) {
      return { ok: false, error: 'Announcement not found.' };
    }
    const nextItems = store.items.map((item) =>
      item.id === id
        ? { ...item, message: trimmedMessage, status: 'approved' as const }
        : item
    );
    return saveFallbackAnnouncementsStore(nextItems);
  }

  const { error } = await supabase
    .from('announcements')
    .update({
      message: trimmedMessage,
      status: 'approved',
    })
    .eq('id', id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to approve announcement.'),
    };
  }

  notifyAnnouncementChange();
  return { ok: true };
}

export async function updateAnnouncementMessage(
  id: string,
  editedMessage: string,
  options?: {
    title?: string;
    attachmentFile?: File | null;
    removeAttachment?: boolean;
    existingItem?: AnnouncementRecord;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const rawMessage = editedMessage.trim();
  const hasAttachmentAfterEdit =
    Boolean(options?.attachmentFile) ||
    (Boolean(options?.existingItem?.attachment_path) && !options?.removeAttachment);
  const hasTitleAfterEdit =
    options?.title !== undefined
      ? Boolean(options.title.trim())
      : Boolean(options?.existingItem?.title?.trim());

  if (!rawMessage && !hasAttachmentAfterEdit && !hasTitleAfterEdit) {
    return { ok: false, error: 'Please write a message or attach a file.' };
  }

  let newAttachment: {
    path: string;
    name: string;
    bucket?: string;
  } | null = null;

  if (options?.attachmentFile) {
    const up = await uploadAnnouncementAttachment(options.attachmentFile);
    if (!up.ok || !up.path) {
      return { ok: false, error: up.error || 'Unable to upload attachment.' };
    }
    newAttachment = {
      path: up.path,
      name: up.fileName || options.attachmentFile.name,
      bucket: up.bucket,
    };
  }

  const trimmedMessage =
    rawMessage ||
    (options?.title !== undefined ? options.title.trim() : options?.existingItem?.title?.trim()) ||
    newAttachment?.name ||
    options?.existingItem?.attachment_name ||
    '';

  if (isFallbackAnnouncementId(id)) {
    const store = await fetchFallbackAnnouncementsStore();
    const nextItems = store.items.map((item) => {
      if (item.id !== id) return item;
      const next: AnnouncementRecord = {
        ...item,
        message: trimmedMessage,
      };
      if (options?.title !== undefined) {
        next.title = options.title.trim() || undefined;
      }
      if (newAttachment) {
        next.attachment_path = newAttachment.path;
        next.attachment_name = newAttachment.name;
        next.attachment_bucket = newAttachment.bucket || 'fyfc-files';
      } else if (options?.removeAttachment) {
        delete next.attachment_path;
        delete next.attachment_name;
        delete next.attachment_bucket;
      }
      return next;
    });
    const saveRes = await saveFallbackAnnouncementsStore(nextItems);
    if (!saveRes.ok) {
      if (newAttachment) {
        await removeAnnouncementStorageFile(newAttachment.path, newAttachment.bucket);
      }
      return { ok: false, error: saveRes.error || 'Unable to update announcement.' };
    }
    if (
      (newAttachment || options?.removeAttachment) &&
      options?.existingItem?.attachment_path
    ) {
      await removeAnnouncementStorageFile(
        options.existingItem.attachment_path,
        options.existingItem.attachment_bucket
      );
    }
    return { ok: true };
  }

  const basePatch: Record<string, unknown> = {
    message: trimmedMessage,
  };
  if (options?.title !== undefined) {
    basePatch.title = options.title.trim() || null;
  }

  const fullPatch: Record<string, unknown> = { ...basePatch };
  if (newAttachment) {
    fullPatch.attachment_path = newAttachment.path;
    fullPatch.attachment_name = newAttachment.name;
    fullPatch.attachment_bucket = newAttachment.bucket || 'fyfc-files';
  } else if (options?.removeAttachment) {
    fullPatch.attachment_path = null;
    fullPatch.attachment_name = null;
    fullPatch.attachment_bucket = null;
  }

  let { error } = await supabase
    .from('announcements')
    .update(fullPatch)
    .eq('id', id);

  if (error && isSchemaOrConstraintError(error.message, (error as { code?: string }).code)) {
    const fallbackPatch: Record<string, unknown> = { ...basePatch };
    if (newAttachment && !options?.existingItem?.target_subject_id) {
      fallbackPatch.target_subject_id = encodeAttachmentMarker(newAttachment);
    } else if (options?.removeAttachment && !options?.existingItem?.target_subject_id) {
      fallbackPatch.target_subject_id = null;
    }
    const retry = await supabase
      .from('announcements')
      .update(fallbackPatch)
      .eq('id', id);
    error = retry.error;

    if (
      error &&
      isSchemaOrConstraintError(error.message, (error as { code?: string }).code)
    ) {
      const retryMsg = await supabase
        .from('announcements')
        .update({ message: trimmedMessage })
        .eq('id', id);
      error = retryMsg.error;
    }
  }

  if (error) {
    if (newAttachment) {
      await removeAnnouncementStorageFile(newAttachment.path, newAttachment.bucket);
    }
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to update announcement.'),
    };
  }

  if (
    (newAttachment || options?.removeAttachment) &&
    options?.existingItem?.attachment_path
  ) {
    await removeAnnouncementStorageFile(
      options.existingItem.attachment_path,
      options.existingItem.attachment_bucket
    );
  }

  notifyAnnouncementChange();
  return { ok: true };
}

export async function deleteAnnouncement(
  item: AnnouncementRecord | string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  const id = typeof item === 'string' ? item : item.id;
  const attachmentPath = typeof item === 'string' ? undefined : item.attachment_path;
  const attachmentBucket = typeof item === 'string' ? undefined : item.attachment_bucket;

  if (isFallbackAnnouncementId(id)) {
    const store = await fetchFallbackAnnouncementsStore();
    const target = store.items.find((entry) => entry.id === id);
    const nextItems = store.items.filter((entry) => entry.id !== id);
    const saveRes = await saveFallbackAnnouncementsStore(nextItems);
    if (!saveRes.ok) {
      return { ok: false, error: saveRes.error || 'Unable to delete announcement.' };
    }
    const pathToRemove = attachmentPath ?? target?.attachment_path;
    const bucketToRemove = attachmentBucket ?? target?.attachment_bucket;
    if (pathToRemove) {
      await removeAnnouncementStorageFile(pathToRemove, bucketToRemove);
    }
    return { ok: true };
  }

  const { error } = await supabase.from('announcements').delete().eq('id', id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to delete announcement.'),
    };
  }

  if (attachmentPath) {
    await removeAnnouncementStorageFile(attachmentPath, attachmentBucket);
  }

  notifyAnnouncementChange();
  return { ok: true };
}

export async function rejectAnnouncement(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Announcement service is currently unavailable.' };
  }

  if (isFallbackAnnouncementId(id)) {
    const store = await fetchFallbackAnnouncementsStore();
    const exists = store.items.some((item) => item.id === id);
    if (!exists) {
      return { ok: false, error: 'Announcement not found.' };
    }
    const nextItems = store.items.map((item) =>
      item.id === id ? { ...item, status: 'rejected' as const } : item
    );
    return saveFallbackAnnouncementsStore(nextItems);
  }

  const { error } = await supabase
    .from('announcements')
    .update({ status: 'rejected' })
    .eq('id', id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to update announcement.'),
    };
  }

  notifyAnnouncementChange();
  return { ok: true };
}

export const revokeAnnouncement = rejectAnnouncement;

function readLocalReadIds(studentKey: string): string[] {
  if (typeof window === 'undefined' || !studentKey) return [];
  try {
    const raw = window.localStorage.getItem(`${LOCAL_READS_PREFIX}:${studentKey}`);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeLocalReadIds(studentKey: string, ids: string[]): void {
  if (typeof window === 'undefined' || !studentKey) return;
  try {
    window.localStorage.setItem(
      `${LOCAL_READS_PREFIX}:${studentKey}`,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchMyReadAnnouncementIds(
  studentId?: string
): Promise<{ ok: boolean; readIds: string[] }> {
  const safeKey = (studentId || '').trim();
  const localIds = readLocalReadIds(safeKey);

  if (!supabase || !safeKey) {
    return { ok: true, readIds: localIds };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, readIds: localIds };
  }

  const { data, error } = await supabase
    .from('announcement_reads')
    .select('announcement_id')
    .eq('student_id', safeKey);

  if (error) {
    return { ok: true, readIds: localIds };
  }

  const dbIds = ((data || []) as Array<{ announcement_id?: unknown }>).map((row) =>
    String(row.announcement_id ?? '')
  );
  const merged = Array.from(new Set([...localIds, ...dbIds].filter(Boolean)));
  writeLocalReadIds(safeKey, merged);
  return { ok: true, readIds: merged };
}

export async function markAnnouncementRead(
  announcementId: string,
  studentId?: string
): Promise<void> {
  const cleanId = announcementId.trim();
  const safeKey = (studentId || '').trim();
  if (!cleanId) return;

  if (safeKey) {
    const existing = readLocalReadIds(safeKey);
    if (!existing.includes(cleanId)) {
      writeLocalReadIds(safeKey, [...existing, cleanId]);
    }
  }

  if (supabase && safeKey && !isFallbackAnnouncementId(cleanId)) {
    const { error } = await supabase.from('announcement_reads').upsert(
      [
        {
          announcement_id: cleanId,
          student_id: safeKey,
          read_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'announcement_id,student_id', ignoreDuplicates: true }
    );
    if (error && !isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      if (import.meta.env.DEV) {
        console.warn('[Announcements] mark read error:', error.message);
      }
    }
  }

  notifyAnnouncementReadsChange();
}

export async function markAllAnnouncementsRead(
  announcementIds: string[],
  studentId?: string
): Promise<void> {
  const cleanIds = Array.from(
    new Set(announcementIds.map((id) => id.trim()).filter(Boolean))
  );
  const safeKey = (studentId || '').trim();
  if (cleanIds.length === 0) return;

  if (safeKey) {
    const existing = readLocalReadIds(safeKey);
    writeLocalReadIds(safeKey, [...existing, ...cleanIds]);
  }

  const dbIds = cleanIds.filter((id) => !isFallbackAnnouncementId(id));
  if (supabase && safeKey && dbIds.length > 0) {
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('announcement_reads').upsert(
      dbIds.map((id) => ({
        announcement_id: id,
        student_id: safeKey,
        read_at: nowIso,
      })),
      { onConflict: 'announcement_id,student_id', ignoreDuplicates: true }
    );
    if (error && !isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      if (import.meta.env.DEV) {
        console.warn('[Announcements] mark all read error:', error.message);
      }
    }
  }

  notifyAnnouncementReadsChange();
}

export function subscribeAnnouncements(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 150);
  };

  const channel = client
    .channel(`announcements-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'announcements' },
      trigger
    )
    .subscribe();

  const fallbackBlocksChannel = client
    .channel(`announcements-fb-blocks-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_content_blocks',
        filter: `key=eq.${FALLBACK_BLOCK_KEY}`,
      },
      trigger
    )
    .subscribe();

  const fallbackDbChannel = client
    .channel(`announcements-fb-db-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'exam_portions',
        filter: `subject_id=eq.${FALLBACK_EXAM_PORTION_KEY}`,
      },
      trigger
    )
    .subscribe();

  const fallbackBroadcastChannel = client
    .channel(FALLBACK_REALTIME_TOPIC)
    .on('broadcast', { event: 'announcements-fallback-updated' }, trigger)
    .subscribe();

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(FALLBACK_BROADCAST_CHANNEL);
      bc.onmessage = trigger;
    } catch {
      bc = null;
    }
  }

  window.addEventListener(ANNOUNCEMENT_EVENT, trigger);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(ANNOUNCEMENT_EVENT, trigger);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore close errors
      }
    }
    void client.removeChannel(channel);
    void client.removeChannel(fallbackBlocksChannel);
    void client.removeChannel(fallbackDbChannel);
    void client.removeChannel(fallbackBroadcastChannel);
  };
}

export function subscribeAnnouncementReads(
  studentId: string | undefined,
  onUpdate: () => void
): () => void {
  if (!supabase || !studentId) return () => {};
  const client = supabase;

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 150);
  };

  const channel = client
    .channel(`announcement-reads-${studentId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'announcement_reads',
        filter: `student_id=eq.${studentId}`,
      },
      trigger
    )
    .subscribe();

  window.addEventListener(ANNOUNCEMENT_READS_EVENT, trigger);
  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(ANNOUNCEMENT_READS_EVENT, trigger);
    void client.removeChannel(channel);
  };
}
