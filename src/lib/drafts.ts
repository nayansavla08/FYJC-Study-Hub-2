import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { resolveStorageBucket } from './subjectResources';
import { compressPdfSmart } from './pdfCompressor';
import {
  isVideoFile,
  isOptimizableImageFile,
  optimizeImageForWeb,
  uploadVideoWithAutoOptimize,
} from './mediaOptimizer';

export type DraftSectionType =
  | 'paper_pyq'
  | 'paper_sample'
  | 'exam_portion'
  | 'evs_instruction'
  | 'evs_file'
  | 'exam_timetable'
  | 'holiday'
  | 'insider_news'
  | 'rule'
  | 'mcq_test';

export interface ContentDraftRecord {
  id: string;
  section_type: DraftSectionType;
  section_label: string;
  subject_id: string | null;
  subject_name: string | null;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  announcement_message: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const DRAFTS_EVENT = 'fyjc-content-drafts-changed';

export function notifyDraftsChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DRAFTS_EVENT));
  }
}

function isMissingDraftsTable(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

function sanitizeDraftFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || `draft_${Date.now()}.pdf`;
}

export async function uploadDraftFile(
  folder: string,
  file: File
): Promise<{ ok: boolean; path?: string; fileName?: string; bucket?: string; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'File storage service is currently unavailable.' };
  }
  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }
  const safeName = sanitizeDraftFileName(file.name);
  if (isVideoFile(file)) {
    const vidRes = await uploadVideoWithAutoOptimize({
      folder,
      bucket: resolved.bucket,
      file,
    });
    if (!vidRes.ok || !vidRes.filePath) {
      return { ok: false, error: vidRes.error || 'Unable to save video to draft.' };
    }
    return {
      ok: true,
      path: vidRes.filePath,
      fileName: vidRes.fileName || file.name,
      bucket: vidRes.bucket || resolved.bucket,
    };
  }

  let fileToUpload = file;
  const isPdf =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf');
  if (isPdf) {
    const comp = await compressPdfSmart(file, file.name);
    if (comp.ok) {
      fileToUpload = comp.file;
    }
  } else if (isOptimizableImageFile(file)) {
    const imgOpt = await optimizeImageForWeb(file);
    fileToUpload = imgOpt.file;
  }

  const effectiveSafeName = sanitizeDraftFileName(fileToUpload.name || file.name);
  const path = `${folder}/${Date.now()}_${effectiveSafeName}`;
  const contentType =
    fileToUpload.type ||
    file.type ||
    (effectiveSafeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, fileToUpload, {
    contentType,
    upsert: false,
  });

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save file to draft.') };
  }
  return { ok: true, path, fileName: fileToUpload.name || file.name || safeName, bucket: resolved.bucket };
}

function normalizeDraftRow(row: Record<string, unknown>): ContentDraftRecord {
  const rawMeta = row.metadata;
  const metadata =
    rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)
      ? (rawMeta as Record<string, unknown>)
      : {};

  return {
    id: String(row.id ?? ''),
    section_type: (typeof row.section_type === 'string'
      ? row.section_type
      : 'insider_news') as DraftSectionType,
    section_label:
      typeof row.section_label === 'string' ? row.section_label : 'Draft',
    subject_id: typeof row.subject_id === 'string' ? row.subject_id : null,
    subject_name: typeof row.subject_name === 'string' ? row.subject_name : null,
    title: typeof row.title === 'string' ? row.title : '',
    content: typeof row.content === 'string' ? row.content : '',
    metadata,
    announcement_message:
      typeof row.announcement_message === 'string' ? row.announcement_message : '',
    created_by: typeof row.created_by === 'string' ? row.created_by : null,
    created_at:
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at:
      typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

export async function fetchContentDrafts(): Promise<{
  ok: boolean;
  drafts: ContentDraftRecord[];
  error?: string;
}> {
  if (!supabase) {
    return { ok: true, drafts: [] };
  }

  const { data, error } = await supabase
    .from('content_drafts')
    .select(
      'id, section_type, section_label, subject_id, subject_name, title, content, metadata, announcement_message, created_by, created_at, updated_at'
    )
    .order('updated_at', { ascending: false });

  if (error) {
    if (isMissingDraftsTable(error.message, (error as { code?: string }).code)) {
      return { ok: true, drafts: [] };
    }
    return {
      ok: false,
      drafts: [],
      error: sanitizeErrorMessage(error.message, 'Unable to load saved drafts.'),
    };
  }

  const rows = (data || []) as Record<string, unknown>[];
  return {
    ok: true,
    drafts: rows.map(normalizeDraftRow),
  };
}

export async function saveContentDraft(params: {
  sectionType: DraftSectionType;
  sectionLabel: string;
  subjectId?: string | null;
  subjectName?: string | null;
  title: string;
  content?: string;
  metadata?: Record<string, unknown>;
  announcementMessage?: string;
}): Promise<{ ok: boolean; draft?: ContentDraftRecord; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Draft service is currently unavailable.' };
  }

  const { data: authData } = await supabase.auth.getUser();
  const payload = {
    section_type: params.sectionType,
    section_label: params.sectionLabel.trim(),
    subject_id: params.subjectId ?? null,
    subject_name: params.subjectName ?? null,
    title: params.title.trim() || 'Untitled Draft',
    content: (params.content || '').trim(),
    metadata: params.metadata || {},
    announcement_message: (params.announcementMessage || '').trim(),
    created_by: authData?.user?.id ?? null,
  };

  const { data, error } = await supabase
    .from('content_drafts')
    .insert([payload])
    .select()
    .maybeSingle();

  if (error) {
    if (isMissingDraftsTable(error.message, (error as { code?: string }).code)) {
      return {
        ok: false,
        error: 'Draft storage is not yet enabled. Please apply the latest SQL migration first.',
      };
    }
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to save draft.'),
    };
  }

  notifyDraftsChange();
  return {
    ok: true,
    draft: data ? normalizeDraftRow(data as Record<string, unknown>) : undefined,
  };
}

export async function updateContentDraft(
  id: string,
  patch: {
    title?: string;
    content?: string;
    announcement_message?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Draft service is currently unavailable.' };
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.title !== undefined) updatePayload.title = patch.title.trim();
  if (patch.content !== undefined) updatePayload.content = patch.content.trim();
  if (patch.announcement_message !== undefined) {
    updatePayload.announcement_message = patch.announcement_message.trim();
  }
  if (patch.metadata !== undefined) updatePayload.metadata = patch.metadata;

  const { error } = await supabase
    .from('content_drafts')
    .update(updatePayload)
    .eq('id', id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to update draft.'),
    };
  }

  notifyDraftsChange();
  return { ok: true };
}

export async function deleteContentDraft(
  draft: ContentDraftRecord,
  options?: { keepStorageFile?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Draft service is currently unavailable.' };
  }

  const { error } = await supabase
    .from('content_drafts')
    .delete()
    .eq('id', draft.id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to delete draft.'),
    };
  }

  if (!options?.keepStorageFile) {
    const bucketPaths = new Map<string, string[]>();
    const pushPath = (bucket: unknown, path: unknown) => {
      if (typeof bucket === 'string' && typeof path === 'string' && bucket && path) {
        const list = bucketPaths.get(bucket) || [];
        list.push(path);
        bucketPaths.set(bucket, list);
      }
    };

    pushPath(draft.metadata.storage_bucket, draft.metadata.file_path);

    if (Array.isArray(draft.metadata.files)) {
      for (const entry of draft.metadata.files) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          pushPath(rec.storage_bucket, rec.file_path);
        }
      }
    }

    for (const [bucket, paths] of bucketPaths.entries()) {
      await supabase.storage.from(bucket).remove(paths);
    }
  }

  notifyDraftsChange();
  return { ok: true };
}

export function subscribeContentDrafts(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 150);
  };

  const channel = client
    .channel(`content-drafts-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'content_drafts' },
      trigger
    )
    .subscribe();

  window.addEventListener(DRAFTS_EVENT, trigger);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(DRAFTS_EVENT, trigger);
    void client.removeChannel(channel);
  };
}
