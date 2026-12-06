import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { resolveStorageBucket } from './subjectResources';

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
  if (!resolved.bucket) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }

  const safeName = sanitizeAttachmentFileName(file.name);
  const path = `announcements/${Date.now()}_${safeName}`;
  const contentType = file.type || 'application/octet-stream';

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, file, {
    contentType,
    upsert: false,
  });

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to upload attachment.'),
    };
  }

  return {
    ok: true,
    path,
    fileName: file.name || safeName,
    bucket: resolved.bucket,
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
    res = await supabase
      .from('announcements')
      .select(
        'id, section_name, message, title, subject_name, target_tab, target_subject_id, status, created_at'
      )
      .eq('status', 'approved')
      .order('created_at', { ascending: false }) as typeof res;
  }

  if (
    res.error &&
    isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
  ) {
    res = await supabase
      .from('announcements')
      .select('id, section_name, message, status, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false }) as typeof res;
  }

  if (res.error) {
    if (isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)) {
      return { ok: true, announcements: [] };
    }
    return {
      ok: false,
      announcements: [],
      error: sanitizeErrorMessage(res.error.message, 'Unable to load announcements.'),
    };
  }

  const rows = (res.data || []) as Record<string, unknown>[];
  return {
    ok: true,
    announcements: rows.map((row, idx) => normalizeAnnouncementRow(row, idx)),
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
    res = await supabase
      .from('announcements')
      .select(
        'id, section_name, message, title, subject_name, target_tab, target_subject_id, status, created_at'
      )
      .order('created_at', { ascending: false }) as typeof res;
  }

  if (
    res.error &&
    isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)
  ) {
    res = await supabase
      .from('announcements')
      .select('id, section_name, message, status, created_at')
      .order('created_at', { ascending: false }) as typeof res;
  }

  if (res.error) {
    if (isMissingTableOrColumnError(res.error.message, (res.error as { code?: string }).code)) {
      return { ok: true, announcements: [] };
    }
    return {
      ok: false,
      announcements: [],
      error: sanitizeErrorMessage(res.error.message, 'Unable to load announcements.'),
    };
  }

  const rows = (res.data || []) as Record<string, unknown>[];
  return {
    ok: true,
    announcements: rows.map((row, idx) => normalizeAnnouncementRow(row, idx)),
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

  const baseRow = {
    section_name: payload.section_name.trim(),
    message: payload.message.trim(),
    status: 'pending' as const,
  };

  let { error } = await supabase.from('announcements').insert([
    {
      ...baseRow,
      ...(payload.title ? { title: payload.title.trim() } : {}),
      ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
      ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
      ...(payload.target_subject_id
        ? { target_subject_id: payload.target_subject_id.trim() }
        : {}),
    },
  ]);

  if (error && isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('announcements').insert([baseRow]);
    error = retry.error;
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save announcement.') };
  }

  notifyAnnouncementChange();
  return { ok: true };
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

  const baseRow = {
    section_name: payload.section_name.trim(),
    message: trimmedMessage,
    status: 'approved' as const,
  };

  const metadataRow = {
    ...baseRow,
    ...(payload.title ? { title: payload.title.trim() } : {}),
    ...(payload.subject_name ? { subject_name: payload.subject_name.trim() } : {}),
    ...(payload.target_tab ? { target_tab: payload.target_tab.trim() } : {}),
    ...(payload.target_subject_id
      ? { target_subject_id: payload.target_subject_id.trim() }
      : {}),
  };

  let { error } = await supabase.from('announcements').insert([
    {
      ...metadataRow,
      ...(uploadedAttachment
        ? {
            attachment_path: uploadedAttachment.path,
            attachment_name: uploadedAttachment.name,
            attachment_bucket: uploadedAttachment.bucket || 'fyfc-files',
          }
        : {}),
    },
  ]);

  if (error && isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
    const fallbackWithMarker = {
      ...metadataRow,
      ...(!payload.target_subject_id && uploadedAttachment
        ? {
            target_subject_id: encodeAttachmentMarker(uploadedAttachment),
          }
        : {}),
    };
    const retryMeta = await supabase.from('announcements').insert([fallbackWithMarker]);
    error = retryMeta.error;

    if (
      error &&
      isMissingTableOrColumnError(error.message, (error as { code?: string }).code)
    ) {
      const retryBase = await supabase.from('announcements').insert([baseRow]);
      error = retryBase.error;
    }
  }

  if (error) {
    if (uploadedAttachment) {
      await removeAnnouncementStorageFile(uploadedAttachment.path, uploadedAttachment.bucket);
    }
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to publish announcement.'),
    };
  }

  notifyAnnouncementChange();
  return { ok: true };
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

  if (error && isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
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
      isMissingTableOrColumnError(error.message, (error as { code?: string }).code)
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
    // Ignore quota errors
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

  if (supabase && safeKey) {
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
        console.error('[Announcements] mark read error:', error.message);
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

  if (supabase && safeKey) {
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('announcement_reads').upsert(
      cleanIds.map((id) => ({
        announcement_id: id,
        student_id: safeKey,
        read_at: nowIso,
      })),
      { onConflict: 'announcement_id,student_id', ignoreDuplicates: true }
    );
    if (error && !isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      if (import.meta.env.DEV) {
        console.error('[Announcements] mark all read error:', error.message);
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

  window.addEventListener(ANNOUNCEMENT_EVENT, trigger);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(ANNOUNCEMENT_EVENT, trigger);
    void client.removeChannel(channel);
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
