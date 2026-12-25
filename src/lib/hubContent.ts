import { supabase } from './supabase';
import { CANDIDATE_BUCKETS, resolveStorageBucket, stripPdfExtension } from './subjectResources';
import { createApprovedAnnouncement } from './announcements';
import { sanitizeErrorMessage } from './errorUtils';
import { isCurrentSessionAdmin, isCurrentSessionBlockedStudent } from './blockedStudents';
import {
  getPdfMemoryEntry,
  validatePdfFile,
  resolveReliableStorageViewUrl,
} from './pdfUtils';
import { compressPdfSmart, type PdfCompressionResult } from './pdfCompressor';
import {
  isVideoFile,
  isVideoFilePath,
  isOptimizableImageFile,
  optimizeImageForWeb,
  stripMediaExtension,
  uploadVideoWithAutoOptimize,
  type MediaUploadProgress,
} from './mediaOptimizer';
import { buildContentWithLink, parseContentWithLink } from './urlUtils';

export { isVideoFile, isVideoFilePath, stripMediaExtension };

export type EvsItemType = 'instruction' | 'file';

export interface EvsProjectItem {
  id: string;
  item_type: EvsItemType;
  title: string;
  display_title: string;
  content: string;
  linkUrl?: string;
  file_path: string | null;
  file_name: string | null;
  storage_bucket?: string;
  display_order?: number;
  created_at: string;
}

export type ExamTimetableType = 'unit_test_2' | 'annual_exam';

export interface ExaminationTimetable {
  id: string;
  exam_type: ExamTimetableType;
  title: string;
  display_title: string;
  notes: string;
  file_path: string;
  file_name: string;
  storage_bucket?: string;
  created_at: string;
}

export interface ExamPortionItem {
  id: string;
  subject_id: string;
  title: string;
  display_title: string;
  instructions: string;
  linkUrl?: string;
  file_path: string | null;
  file_name: string | null;
  storage_bucket?: string;
  created_at: string;
}

export interface InsiderNewsRecord {
  id: string;
  title: string;
  content: string;
  is_deleted: boolean;
  created_at: string;
}

export interface StudentResultRecord {
  id: string;
  student_id: string;
  test_name: string;
  subject: string;
  marks_obtained: number;
  total_marks: number;
  test_date: string;
  attachment_path: string | null;
  attachment_name: string | null;
  created_at: string;
}

export type DoubtAttachmentType = 'image' | 'pdf';

export interface DoubtAdminReplyItem {
  id: string;
  text: string;
  created_at: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: DoubtAttachmentType | null;
  attachment_bucket: string | null;
}

export interface StudentQueryRecord {
  id: string;
  student_id: string;
  subject: string;
  message: string;
  admin_reply: string;
  admin_replies: DoubtAdminReplyItem[];
  admin_seen_at: string | null;
  replied_at: string | null;
  reply_seen_at: string | null;
  created_at: string;
  student_attachment_path: string | null;
  student_attachment_name: string | null;
  student_attachment_type: DoubtAttachmentType | null;
  student_attachment_bucket: string | null;
  admin_attachment_path: string | null;
  admin_attachment_name: string | null;
  admin_attachment_type: DoubtAttachmentType | null;
  admin_attachment_bucket: string | null;
}

export type StudentQueryStatus = 'Sent' | 'Seen' | 'Replied';

export function getStudentQueryStatus(q: StudentQueryRecord): StudentQueryStatus {
  if (
    q.admin_replies.length > 0 ||
    q.admin_reply.trim().length > 0 ||
    Boolean(q.replied_at) ||
    Boolean(q.admin_attachment_path)
  ) {
    return 'Replied';
  }
  if (q.admin_seen_at) {
    return 'Seen';
  }
  return 'Sent';
}

export const RESULT_SUBJECTS = [
  'English',
  'Economics',
  'OCM',
  'B.K.',
  'SP',
  'I.T.',
] as const;

export type ResultSubjectName = (typeof RESULT_SUBJECTS)[number];

export interface StudentSubjectResultRow {
  student_id: string;
  subject_name: ResultSubjectName;
  internal_marks: number;
  ut1_marks: number | null;
  terminal_marks: number | null;
  ut2_marks: number | null;
  annual_marks: number | null;
  edits_used: number;
}

export interface ResultAdminInstruction {
  id: string;
  title: string;
  content: string;
  created_at: string;
}

export function computeStudentSubjectTotals(row: StudentSubjectResultRow): {
  totalDisplay: string;
  percentDisplay: string;
  neededDisplay: string;
  totalNumeric: number | null;
  isPass: boolean;
} {
  const hasAnyExamMark =
    row.ut1_marks !== null ||
    row.terminal_marks !== null ||
    row.ut2_marks !== null ||
    row.annual_marks !== null;

  if (!hasAnyExamMark) {
    return {
      totalDisplay: '--',
      percentDisplay: '--',
      neededDisplay: '--',
      totalNumeric: null,
      isPass: false,
    };
  }

  const total =
    (row.ut1_marks ?? 0) +
    (row.terminal_marks ?? 0) +
    (row.ut2_marks ?? 0) +
    (row.annual_marks ?? 0) +
    (Number.isFinite(row.internal_marks) ? row.internal_marks : 15);

  const percent = ((total / 200) * 100).toFixed(1) + '%';
  const isPass = total >= 70;
  const neededDisplay = isPass ? 'PASS' : String(70 - total);

  return {
    totalDisplay: String(total),
    percentDisplay: percent,
    neededDisplay,
    totalNumeric: total,
    isPass,
  };
}

function sanitizeStorageFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || `file_${Date.now()}.pdf`;
}

function sanitizeUiError(message?: string): string {
  return sanitizeErrorMessage(message, 'Unable to complete this action. Please try again.');
}

async function hasActiveAuthSession(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    return !error && Boolean(data?.session?.user);
  } catch {
    return false;
  }
}

function isMissingRelationOrColumn(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    code === '42883' ||
    code === '42703' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

async function uploadHubFile(
  folder: string,
  file: File,
  onProgress?: (progress: MediaUploadProgress) => void
): Promise<{
  ok: boolean;
  path?: string;
  fileName?: string;
  bucket?: string;
  mimeType?: string;
  compression?: PdfCompressionResult;
  didOptimizeMedia?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Service is currently unavailable.' };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty or corrupted.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }

  // 1. Videos: permanent automatic 720p H.264 +faststart resize/compression & chunked fallback
  if (isVideoFile(file)) {
    const videoRes = await uploadVideoWithAutoOptimize({
      folder,
      bucket: resolved.bucket,
      file,
      onProgress,
    });
    if (!videoRes.ok || !videoRes.filePath) {
      return { ok: false, error: videoRes.error || 'Unable to upload video file.' };
    }
    return {
      ok: true,
      path: videoRes.filePath,
      fileName: videoRes.fileName || file.name,
      bucket: videoRes.bucket || resolved.bucket,
      mimeType: videoRes.mimeType || 'video/mp4',
      didOptimizeMedia: videoRes.didOptimize,
    };
  }

  let fileToUpload = file;
  let compression: PdfCompressionResult | undefined;
  let didOptimizeMedia = false;

  const isPdfCandidate =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf');
  if (isPdfCandidate) {
    onProgress?.({ stage: 'optimizing', percent: 25, label: 'Optimizing PDF size & quality...' });
    const pdfCheck = await validatePdfFile(file);
    if (!pdfCheck.valid) {
      return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
    }
    compression = await compressPdfSmart(file, file.name);
    if (compression.ok) {
      fileToUpload = compression.file;
      didOptimizeMedia = compression.didShrink;
    }
  } else if (isOptimizableImageFile(file)) {
    // 2. Images: automatic resize/compress while keeping crisp resolution
    onProgress?.({ stage: 'optimizing', percent: 25, label: 'Optimizing image quality...' });
    const imgOpt = await optimizeImageForWeb(file);
    fileToUpload = imgOpt.file;
    didOptimizeMedia = imgOpt.didOptimize;
  }

  onProgress?.({ stage: 'uploading', percent: 65, label: 'Uploading file securely...' });

  const safeName = sanitizeStorageFileName(fileToUpload.name || file.name);
  const path = `${folder}/${Date.now()}_${safeName}`;
  const contentType =
    fileToUpload.type ||
    file.type ||
    (safeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, fileToUpload, {
    contentType,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  onProgress?.({ stage: 'saving', percent: 98, label: 'Saving...' });

  return {
    ok: true,
    path,
    fileName: fileToUpload.name || file.name || safeName,
    bucket: resolved.bucket,
    mimeType: contentType,
    compression,
    didOptimizeMedia,
  };
}

async function removeHubFile(
  path: string | null | undefined,
  storageBucket?: string
): Promise<void> {
  if (!supabase || !path) return;
  const resolved = await resolveStorageBucket();
  const buckets = Array.from(
    new Set([storageBucket, resolved.bucket, ...CANDIDATE_BUCKETS].filter(Boolean) as string[])
  );
  const pathsToRemove: string[] = [path];

  // If removing a chunked video manifest, also remove all associated .partNNN segments
  if (path.endsWith('.gcmanifest.json')) {
    for (const bucket of buckets) {
      try {
        const { data } = await supabase.storage.from(bucket).download(path);
        if (data) {
          const parsed = JSON.parse(await data.text()) as { parts?: unknown };
          if (Array.isArray(parsed.parts)) {
            for (const p of parsed.parts) {
              if (typeof p === 'string' && p.trim()) pathsToRemove.push(p.trim());
            }
          }
          break;
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }

  const uniquePaths = Array.from(new Set(pathsToRemove));
  for (const bucket of buckets) {
    await supabase.storage.from(bucket).remove(uniquePaths);
  }
}

async function resolveFileBucket(
  filePath: string,
  preferredBucket?: string
): Promise<string | null> {
  if (!supabase) return null;
  if (preferredBucket) return preferredBucket;

  const resolved = await resolveStorageBucket();
  const candidates = Array.from(
    new Set([resolved.bucket, ...CANDIDATE_BUCKETS].filter(Boolean) as string[])
  );
  if (candidates.length <= 1) return candidates[0] || null;

  const slashIdx = filePath.lastIndexOf('/');
  const folder = slashIdx >= 0 ? filePath.slice(0, slashIdx) : '';
  const targetName = slashIdx >= 0 ? filePath.slice(slashIdx + 1) : filePath;

  for (const bucket of candidates) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, {
      limit: 200,
      search: targetName,
    });
    if (!error && data && data.some((obj) => obj.name === targetName)) {
      return bucket;
    }
  }

  return resolved.bucket || 'fyfc-files';
}

export async function getHubFileViewUrl(
  filePath: string,
  storageBucket?: string,
  options?: { bypassCache?: boolean; preferBlob?: boolean }
): Promise<{ url: string | null; isImage?: boolean; error?: string }> {
  if (!supabase) {
    return { url: null, error: 'Service is currently unavailable.' };
  }

  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const resolved = await resolveStorageBucket();
  return resolveReliableStorageViewUrl({
    client: supabase,
    filePath,
    candidateBuckets: [storageBucket || '', resolved.bucket || '', ...CANDIDATE_BUCKETS],
    bypassCache: options?.bypassCache,
    preferBlob: options?.preferBlob,
  });
}

export async function downloadHubFile(
  filePath: string,
  fileName: string,
  storageBucket?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Service is currently unavailable.' };
  }
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Downloading PDFs is disabled for students.' };
  }
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const bucket = await resolveFileBucket(filePath, storageBucket);
  if (!bucket) {
    return { ok: false, error: 'Unable to download file.' };
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .download(filePath);

  if (!error && data) {
    const objectUrl = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName || 'document.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return { ok: true };
  }

  const viewRes = await getHubFileViewUrl(filePath, bucket);
  if (viewRes.url) {
    try {
      const mem = getPdfMemoryEntry(viewRes.url);
      if (mem?.bytes) {
        const copy = new Uint8Array(mem.bytes.byteLength);
        copy.set(mem.bytes);
        const blob = new Blob([copy], { type: mem.mimeType || 'application/pdf' });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = fileName || 'document.pdf';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return { ok: true };
      }
      const response = await fetch(viewRes.url);
      if (response.ok) {
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = fileName || 'document.pdf';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return { ok: true };
      }
    } catch {
      // Fallback below
    }
  }

  return { ok: false, error: 'Unable to download file.' };
}

// ============================================================================
// 1. EVS PROJECT
// ============================================================================
export async function fetchEvsProjectItems(): Promise<{
  ok: boolean;
  items: EvsProjectItem[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, items: [] };
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, items: [], error: 'Your Account is Blocked. Please contact Admin.' };
  }

  let hasDisplayOrderColumn = true;
  let fullQuery = await supabase
    .from('evs_project_items')
    .select('id, item_type, title, display_title, content, file_path, file_name, storage_bucket, display_order, created_at')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (isMissingRelationOrColumn(fullQuery.error.message, (fullQuery.error as { code?: string }).code)) {
      hasDisplayOrderColumn = false;
      const midQuery = await supabase
        .from('evs_project_items')
        .select('id, item_type, title, display_title, content, file_path, file_name, storage_bucket, created_at')
        .order('created_at', { ascending: false });
      if (midQuery.error) {
        if (isMissingRelationOrColumn(midQuery.error.message, (midQuery.error as { code?: string }).code)) {
          const legacy = await supabase
            .from('evs_project_items')
            .select('id, item_type, title, content, file_path, file_name, created_at')
            .order('created_at', { ascending: false });
          if (legacy.error) {
            if (isMissingRelationOrColumn(legacy.error.message, (legacy.error as { code?: string }).code)) {
              return { ok: true, items: [] };
            }
            return { ok: false, items: [], error: sanitizeUiError(legacy.error.message) };
          }
          rows = (legacy.data || []) as Record<string, unknown>[];
        } else {
          return { ok: false, items: [], error: sanitizeUiError(midQuery.error.message) };
        }
      } else {
        rows = (midQuery.data || []) as Record<string, unknown>[];
      }
    } else {
      return { ok: false, items: [], error: sanitizeUiError(fullQuery.error.message) };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  const items = rows.map((row) => {
    const rawTitle = typeof row.title === 'string' ? row.title : '';
    const rawDisplay = typeof row.display_title === 'string' && row.display_title.trim() ? row.display_title : rawTitle;
    const parsedContent = parseContentWithLink(typeof row.content === 'string' ? row.content : '');
    const orderNum =
      hasDisplayOrderColumn && typeof row.display_order === 'number' && Number.isFinite(row.display_order)
        ? row.display_order
        : undefined;
    return {
      id: String(row.id ?? ''),
      item_type: (row.item_type === 'file' ? 'file' : 'instruction') as EvsItemType,
      title: rawTitle,
      display_title: stripMediaExtension(rawDisplay) || 'Document',
      content: parsedContent.content,
      ...(parsedContent.linkUrl ? { linkUrl: parsedContent.linkUrl } : {}),
      file_path: typeof row.file_path === 'string' ? row.file_path : null,
      file_name: typeof row.file_name === 'string' ? row.file_name : null,
      storage_bucket: typeof row.storage_bucket === 'string' ? row.storage_bucket : undefined,
      ...(orderNum !== undefined ? { display_order: orderNum } : {}),
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    };
  });

  if (hasDisplayOrderColumn) {
    items.sort((a, b) => {
      const oa = a.display_order ?? Number.MAX_SAFE_INTEGER;
      const ob = b.display_order ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return (new Date(b.created_at).getTime() || 0) - (new Date(a.created_at).getTime() || 0);
    });
  }

  return { ok: true, items };
}

export async function saveEvsItemsDisplayOrder(
  orderedIds: string[]
): Promise<{ ok: boolean; persistedInTable: boolean; error?: string }> {
  const cleanIds = Array.from(
    new Set(
      orderedIds
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )
  );
  if (cleanIds.length === 0) return { ok: true, persistedInTable: true };
  if (!supabase) return { ok: false, persistedInTable: false, error: 'Service is unavailable.' };
  if (!(await hasActiveAuthSession())) {
    return { ok: false, persistedInTable: false, error: 'Your session has expired. Please sign in again.' };
  }

  // Primary: atomic SECURITY DEFINER RPC (updates display_order on evs_project_items)
  const rpcRes = await supabase.rpc('admin_reorder_evs_items', {
    p_ordered_ids: cleanIds,
  });

  if (!rpcRes.error) {
    return { ok: true, persistedInTable: true };
  }

  const rpcMsg = rpcRes.error.message || '';
  const rpcCode = (rpcRes.error as { code?: string }).code;

  // Fallback: direct display_order updates if RPC is missing but column already exists
  if (isMissingRelationOrColumn(rpcMsg, rpcCode)) {
    let anyFailed = false;
    let missingCol = false;
    const nowIso = new Date().toISOString();
    for (let idx = 0; idx < cleanIds.length; idx++) {
      const { error } = await supabase
        .from('evs_project_items')
        .update({ display_order: idx, updated_at: nowIso })
        .eq('id', cleanIds[idx]);
      if (error) {
        if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
          missingCol = true;
          break;
        }
        anyFailed = true;
      }
    }
    if (missingCol) {
      // Migration 053 not run yet — caller falls back to savePdfOrder('evs::all', cleanIds)
      return { ok: true, persistedInTable: false };
    }
    if (!anyFailed) {
      return { ok: true, persistedInTable: true };
    }
    return { ok: false, persistedInTable: false, error: 'Unable to save EVS item order.' };
  }

  return { ok: false, persistedInTable: false, error: sanitizeUiError(rpcMsg) };
}

export async function createEvsInstruction(params: {
  title?: string;
  content?: string;
  linkUrl?: string;
  file?: File | null;
  onProgress?: (progress: MediaUploadProgress) => void;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  let filePath: string | null = null;
  let fileName: string | null = null;
  let storageBucket: string | undefined;

  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file, params.onProgress);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    filePath = uploaded.path;
    fileName = uploaded.fileName || params.file.name;
    storageBucket = uploaded.bucket;
  }

  const rawTitle = (params.title || '').trim();
  const cleanTitle =
    stripMediaExtension(rawTitle) ||
    (fileName ? stripMediaExtension(fileName) : '') ||
    'EVS Project - Information';
  const storedContent = buildContentWithLink(params.content, params.linkUrl);
  const baseRow = {
    item_type: 'instruction',
    title: cleanTitle,
    content: storedContent,
    file_path: filePath,
    file_name: fileName,
  };

  let { error } = await supabase.from('evs_project_items').insert([
    {
      ...baseRow,
      display_title: cleanTitle,
      ...(storageBucket ? { storage_bucket: storageBucket } : {}),
    },
  ]);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('evs_project_items').insert([
      {
        item_type: 'instruction',
        title: cleanTitle,
        content: storedContent,
      },
    ]);
    error = retry.error;
  }

  if (error) {
    if (filePath) await removeHubFile(filePath, storageBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function updateEvsInstruction(
  id: string,
  params: {
    title?: string;
    content?: string;
    linkUrl?: string;
    file?: File | null;
    onProgress?: (progress: MediaUploadProgress) => void;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle = stripMediaExtension((params.title || '').trim()) || 'EVS Project - Information';
  const storedContent = buildContentWithLink(params.content, params.linkUrl);
  const patch: Record<string, unknown> = {
    title: cleanTitle,
    content: storedContent,
    updated_at: new Date().toISOString(),
  };

  let uploadedPath: string | undefined;
  let uploadedBucket: string | undefined;
  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file, params.onProgress);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    uploadedPath = uploaded.path;
    uploadedBucket = uploaded.bucket;
    patch.file_path = uploaded.path;
    patch.file_name = uploaded.fileName || params.file.name;
    if (uploaded.bucket) patch.storage_bucket = uploaded.bucket;
  }

  let { error } = await supabase
    .from('evs_project_items')
    .update({ ...patch, display_title: cleanTitle })
    .eq('id', id);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase
      .from('evs_project_items')
      .update({
        title: cleanTitle,
        content: storedContent,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    error = retry.error;
  }

  if (error) {
    if (uploadedPath) await removeHubFile(uploadedPath, uploadedBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function uploadEvsProjectFile(params: {
  title: string;
  content?: string;
  linkUrl?: string;
  file: File;
  onProgress?: (progress: MediaUploadProgress) => void;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const uploaded = await uploadHubFile('evs-project/files', params.file, params.onProgress);
  if (!uploaded.ok || !uploaded.path) {
    return { ok: false, error: uploaded.error || 'Upload failed.' };
  }

  const cleanTitle = stripMediaExtension(params.title.trim() || params.file.name.replace(/\.[^.]+$/, ''));
  const storedContent = buildContentWithLink(params.content, params.linkUrl);
  const baseRow = {
    item_type: 'file',
    title: cleanTitle,
    content: storedContent,
    file_path: uploaded.path,
    file_name: uploaded.fileName || params.file.name,
  };

  let { error } = await supabase.from('evs_project_items').insert([
    {
      ...baseRow,
      display_title: cleanTitle,
      storage_bucket: uploaded.bucket || 'fyfc-files',
    },
  ]);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('evs_project_items').insert([baseRow]);
    error = retry.error;
  }

  if (error) {
    await removeHubFile(uploaded.path, uploaded.bucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function createEvsFileFromExisting(params: {
  title: string;
  notes?: string;
  linkUrl?: string;
  filePath: string;
  fileName: string;
  storageBucket?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle = stripPdfExtension(params.title.trim() || params.fileName.replace(/\.[^.]+$/, ''));
  const storedContent = buildContentWithLink(params.notes, params.linkUrl);
  const baseRow = {
    item_type: 'file',
    title: cleanTitle,
    content: storedContent,
    file_path: params.filePath,
    file_name: params.fileName,
  };
  let { error } = await supabase.from('evs_project_items').insert([
    {
      ...baseRow,
      display_title: cleanTitle,
      storage_bucket: params.storageBucket || 'fyfc-files',
    },
  ]);
  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('evs_project_items').insert([baseRow]);
    error = retry.error;
  }
  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function updateEvsProjectFile(
  item: EvsProjectItem,
  params: {
    title: string;
    content?: string;
    linkUrl?: string;
    file?: File | null;
    onProgress?: (progress: MediaUploadProgress) => void;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  const cleanTitle = stripMediaExtension(
    params.title.trim() || item.title || item.file_name || 'Document'
  );
  if (!cleanTitle) {
    return { ok: false, error: 'Please enter a document title.' };
  }

  let newFilePath: string | undefined;
  let newFileName: string | undefined;
  let newBucket: string | undefined;

  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file, params.onProgress);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    newFilePath = uploaded.path;
    newFileName = uploaded.fileName || params.file.name;
    newBucket = uploaded.bucket;
  }

  const nextContentRaw = params.content !== undefined ? params.content : item.content;
  const nextLinkRaw = params.linkUrl !== undefined ? params.linkUrl : item.linkUrl;
  const basePatch: Record<string, unknown> = {
    title: cleanTitle,
    ...(params.content !== undefined || params.linkUrl !== undefined
      ? { content: buildContentWithLink(nextContentRaw, nextLinkRaw) }
      : {}),
    updated_at: new Date().toISOString(),
  };
  if (newFilePath !== undefined) {
    basePatch.file_path = newFilePath;
    basePatch.file_name = newFileName;
  }

  const extendedPatch: Record<string, unknown> = {
    ...basePatch,
    display_title: cleanTitle,
  };
  if (newBucket) {
    extendedPatch.storage_bucket = newBucket;
  }

  let { error } = await supabase
    .from('evs_project_items')
    .update(extendedPatch)
    .eq('id', item.id);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase
      .from('evs_project_items')
      .update(basePatch)
      .eq('id', item.id);
    error = retry.error;
  }

  if (error) {
    if (newFilePath) await removeHubFile(newFilePath, newBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  if (newFilePath && item.file_path && item.file_path !== newFilePath) {
    await removeHubFile(item.file_path, item.storage_bucket);
  }

  return { ok: true };
}

export async function deleteEvsProjectItem(
  item: EvsProjectItem
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const { error } = await supabase
    .from('evs_project_items')
    .delete()
    .eq('id', item.id);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  if (item.file_path) {
    await removeHubFile(item.file_path, item.storage_bucket);
  }
  return { ok: true };
}

export function subscribeEvsProjectItems(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`evs-project-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'evs_project_items' },
      () => onUpdate()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 2. EXAMINATION TIMETABLES
// ============================================================================
export async function fetchExaminationTimetables(): Promise<{
  ok: boolean;
  items: ExaminationTimetable[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, items: [] };
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, items: [], error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const fullQuery = await supabase
    .from('examination_timetables')
    .select('id, exam_type, title, display_title, notes, file_path, file_name, storage_bucket, created_at')
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (isMissingRelationOrColumn(fullQuery.error.message, (fullQuery.error as { code?: string }).code)) {
      const legacy = await supabase
        .from('examination_timetables')
        .select('id, exam_type, title, notes, file_path, file_name, created_at')
        .order('created_at', { ascending: false });
      if (legacy.error) {
        if (isMissingRelationOrColumn(legacy.error.message, (legacy.error as { code?: string }).code)) {
          return { ok: true, items: [] };
        }
        return { ok: false, items: [], error: sanitizeUiError(legacy.error.message) };
      }
      rows = (legacy.data || []) as Record<string, unknown>[];
    } else {
      return { ok: false, items: [], error: sanitizeUiError(fullQuery.error.message) };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  const items = rows.map((row) => {
    const rawTitle = typeof row.title === 'string' ? row.title : '';
    const rawDisplay = typeof row.display_title === 'string' && row.display_title.trim() ? row.display_title : rawTitle;
    const rawFilePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
    const rawFileName = typeof row.file_name === 'string' ? row.file_name.trim() : '';
    return {
      id: String(row.id ?? ''),
      exam_type: (row.exam_type === 'annual_exam'
        ? 'annual_exam'
        : 'unit_test_2') as ExamTimetableType,
      title: rawTitle,
      display_title: stripPdfExtension(rawDisplay) || 'Exam Time Table',
      notes: typeof row.notes === 'string' ? row.notes : '',
      file_path: rawFilePath,
      file_name: rawFilePath ? rawFileName || 'timetable.pdf' : '',
      storage_bucket: typeof row.storage_bucket === 'string' ? row.storage_bucket : undefined,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    };
  });

  return { ok: true, items };
}

export async function uploadExaminationTimetable(params: {
  examType: ExamTimetableType;
  title?: string;
  notes?: string;
  file?: File | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  let uploadedPath = '';
  let uploadedFileName = '';
  let uploadedBucket: string | undefined;

  if (params.file) {
    const pdfCheck = await validatePdfFile(params.file);
    if (!pdfCheck.valid) {
      return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
    }

    const uploaded = await uploadHubFile(`examination/${params.examType}`, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    uploadedPath = uploaded.path;
    uploadedFileName = uploaded.fileName || params.file.name;
    uploadedBucket = uploaded.bucket;
  }

  const cleanTitle =
    stripPdfExtension((params.title || '').trim()) ||
    (uploadedFileName ? stripPdfExtension(uploadedFileName) : '') ||
    (params.examType === 'annual_exam' ? 'Annual Exam Time Table' : '2nd Unit Test Time Table');
  const baseRow = {
    exam_type: params.examType,
    title: cleanTitle,
    notes: (params.notes || '').trim(),
    file_path: uploadedPath,
    file_name: uploadedFileName,
  };

  let { error } = await supabase.from('examination_timetables').insert([
    {
      ...baseRow,
      display_title: cleanTitle,
      storage_bucket: uploadedBucket || 'fyfc-files',
    },
  ]);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('examination_timetables').insert([baseRow]);
    error = retry.error;
  }

  if (error) {
    if (uploadedPath) await removeHubFile(uploadedPath, uploadedBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function updateExaminationTimetable(
  id: string,
  params: { title?: string; notes?: string; file?: File | null; existingItem?: ExaminationTimetable }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  let uploadedPath: string | undefined;
  let uploadedName: string | undefined;
  let uploadedBucket: string | undefined;

  if (params.file) {
    const pdfCheck = await validatePdfFile(params.file);
    if (!pdfCheck.valid) {
      return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
    }
    const examType = params.existingItem?.exam_type || 'unit_test_2';
    const uploaded = await uploadHubFile(`examination/${examType}`, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    uploadedPath = uploaded.path;
    uploadedName = uploaded.fileName || params.file.name;
    uploadedBucket = uploaded.bucket;
  }

  const cleanTitle =
    stripPdfExtension((params.title || '').trim()) ||
    (uploadedName ? stripPdfExtension(uploadedName) : '') ||
    params.existingItem?.title ||
    'Exam Time Table';

  const basePatch: Record<string, unknown> = {
    title: cleanTitle,
    notes: (params.notes || '').trim(),
    updated_at: new Date().toISOString(),
  };
  if (uploadedPath !== undefined) {
    basePatch.file_path = uploadedPath;
    basePatch.file_name = uploadedName || '';
  }

  const extendedPatch: Record<string, unknown> = {
    ...basePatch,
    display_title: cleanTitle,
  };
  if (uploadedBucket) {
    extendedPatch.storage_bucket = uploadedBucket;
  }

  let { error } = await supabase
    .from('examination_timetables')
    .update(extendedPatch)
    .eq('id', id);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase
      .from('examination_timetables')
      .update(basePatch)
      .eq('id', id);
    error = retry.error;
  }

  if (error) {
    if (uploadedPath) await removeHubFile(uploadedPath, uploadedBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  if (uploadedPath && params.existingItem?.file_path && params.existingItem.file_path !== uploadedPath) {
    await removeHubFile(params.existingItem.file_path, params.existingItem.storage_bucket);
  }
  return { ok: true };
}

export async function createExaminationTimetableFromExisting(params: {
  examType: ExamTimetableType;
  title?: string;
  notes?: string;
  filePath?: string;
  fileName?: string;
  storageBucket?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle =
    stripPdfExtension((params.title || '').trim()) ||
    (params.examType === 'annual_exam' ? 'Annual Exam Time Table' : '2nd Unit Test Time Table');
  const baseRow = {
    exam_type: params.examType,
    title: cleanTitle,
    notes: (params.notes || '').trim(),
    file_path: (params.filePath || '').trim(),
    file_name: (params.fileName || '').trim(),
  };
  let { error } = await supabase.from('examination_timetables').insert([
    {
      ...baseRow,
      display_title: cleanTitle,
      storage_bucket: params.storageBucket || 'fyfc-files',
    },
  ]);
  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('examination_timetables').insert([baseRow]);
    error = retry.error;
  }
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  return { ok: true };
}

export async function deleteExaminationTimetable(
  item: ExaminationTimetable
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const { error } = await supabase
    .from('examination_timetables')
    .delete()
    .eq('id', item.id);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  if (item.file_path) {
    await removeHubFile(item.file_path, item.storage_bucket);
  }
  return { ok: true };
}

export function subscribeExaminationTimetables(onUpdate: () => void): () => void {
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
    .channel(`exam-timetables-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'examination_timetables' },
      trigger
    )
    .subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 3. EXAM PORTION (ALL 8 SUBJECTS)
// ============================================================================
export async function fetchExamPortions(subjectId: string): Promise<{
  ok: boolean;
  items: ExamPortionItem[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, items: [] };
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, items: [], error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const fullQuery = await supabase
    .from('exam_portions')
    .select('id, subject_id, title, display_title, instructions, file_path, file_name, storage_bucket, created_at')
    .eq('subject_id', subjectId)
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (isMissingRelationOrColumn(fullQuery.error.message, (fullQuery.error as { code?: string }).code)) {
      const legacy = await supabase
        .from('exam_portions')
        .select('id, subject_id, title, instructions, file_path, file_name, created_at')
        .eq('subject_id', subjectId)
        .order('created_at', { ascending: false });
      if (legacy.error) {
        if (isMissingRelationOrColumn(legacy.error.message, (legacy.error as { code?: string }).code)) {
          return { ok: true, items: [] };
        }
        return { ok: false, items: [], error: sanitizeUiError(legacy.error.message) };
      }
      rows = (legacy.data || []) as Record<string, unknown>[];
    } else {
      return { ok: false, items: [], error: sanitizeUiError(fullQuery.error.message) };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  const items = rows.map((row) => {
    const rawTitle = typeof row.title === 'string' ? row.title : '';
    const rawDisplay = typeof row.display_title === 'string' && row.display_title.trim() ? row.display_title : rawTitle;
    const parsedInstr = parseContentWithLink(typeof row.instructions === 'string' ? row.instructions : '');
    return {
      id: String(row.id ?? ''),
      subject_id: typeof row.subject_id === 'string' ? row.subject_id : subjectId,
      title: rawTitle,
      display_title: stripPdfExtension(rawDisplay) || 'Exam Portion',
      instructions: parsedInstr.content,
      ...(parsedInstr.linkUrl ? { linkUrl: parsedInstr.linkUrl } : {}),
      file_path: typeof row.file_path === 'string' ? row.file_path : null,
      file_name: typeof row.file_name === 'string' ? row.file_name : null,
      storage_bucket: typeof row.storage_bucket === 'string' ? row.storage_bucket : undefined,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    };
  });

  return { ok: true, items };
}

export async function saveExamPortion(params: {
  id?: string;
  subjectId: string;
  title: string;
  instructions: string;
  linkUrl?: string;
  file?: File | null;
}): Promise<{ ok: boolean; error?: string; compression?: PdfCompressionResult }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  let filePath: string | null | undefined = undefined;
  let fileName: string | null | undefined = undefined;
  let storageBucket: string | undefined = undefined;
  let compression: PdfCompressionResult | undefined;

  if (params.file) {
    const uploaded = await uploadHubFile(`exam-portion/${params.subjectId}`, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    filePath = uploaded.path;
    fileName = uploaded.fileName || params.file.name;
    storageBucket = uploaded.bucket;
    compression = uploaded.compression;
  }

  const cleanTitle =
    stripPdfExtension(params.title.trim()) ||
    (fileName ? stripPdfExtension(fileName) : '') ||
    'Details';
  const storedInstructions = buildContentWithLink(params.instructions, params.linkUrl);

  if (params.id) {
    const basePatch: Record<string, unknown> = {
      title: cleanTitle,
      instructions: storedInstructions,
      updated_at: new Date().toISOString(),
    };
    if (filePath !== undefined) {
      basePatch.file_path = filePath;
      basePatch.file_name = fileName;
    }

    const extendedPatch: Record<string, unknown> = {
      ...basePatch,
      display_title: cleanTitle,
    };
    if (storageBucket) {
      extendedPatch.storage_bucket = storageBucket;
    }

    let { error } = await supabase
      .from('exam_portions')
      .update(extendedPatch)
      .eq('id', params.id);

    if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      const retry = await supabase
        .from('exam_portions')
        .update(basePatch)
        .eq('id', params.id);
      error = retry.error;
    }

    if (error) {
      if (filePath) await removeHubFile(filePath, storageBucket);
      return { ok: false, error: sanitizeUiError(error.message) };
    }
    return { ok: true, compression };
  }

  const baseInsert = {
    subject_id: params.subjectId,
    title: cleanTitle,
    instructions: storedInstructions,
    file_path: filePath ?? null,
    file_name: fileName ?? null,
  };

  let { error } = await supabase.from('exam_portions').insert([
    {
      ...baseInsert,
      display_title: cleanTitle,
      storage_bucket: storageBucket || 'fyfc-files',
    },
  ]);

  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('exam_portions').insert([baseInsert]);
    error = retry.error;
  }

  if (error) {
    if (filePath) await removeHubFile(filePath, storageBucket);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true, compression };
}

export async function saveExamPortionFromExisting(params: {
  subjectId: string;
  title: string;
  instructions: string;
  filePath?: string | null;
  fileName?: string | null;
  storageBucket?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle =
    stripPdfExtension(params.title.trim()) ||
    (params.fileName ? stripPdfExtension(params.fileName) : '') ||
    'Details';
  const baseInsert = {
    subject_id: params.subjectId,
    title: cleanTitle,
    instructions: params.instructions.trim(),
    file_path: params.filePath ?? null,
    file_name: params.fileName ?? null,
  };
  let { error } = await supabase.from('exam_portions').insert([
    {
      ...baseInsert,
      display_title: cleanTitle,
      storage_bucket: params.storageBucket || 'fyfc-files',
    },
  ]);
  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('exam_portions').insert([baseInsert]);
    error = retry.error;
  }
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  return { ok: true };
}

export async function deleteExamPortion(
  item: ExamPortionItem
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const { error } = await supabase.from('exam_portions').delete().eq('id', item.id);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  if (item.file_path) {
    await removeHubFile(item.file_path, item.storage_bucket);
  }
  return { ok: true };
}

export function subscribeExamPortions(
  subjectId: string,
  onUpdate: () => void
): () => void {
  if (!supabase || !subjectId) return () => {};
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
    .channel(`exam-portions-${subjectId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'exam_portions',
        filter: `subject_id=eq.${subjectId}`,
      },
      trigger
    )
    .subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 4. MY RESULT (test_results)
// ============================================================================
export async function fetchMyResults(): Promise<{
  ok: boolean;
  results: StudentResultRecord[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, results: [] };

  const fullQuery = await supabase
    .from('test_results')
    .select(
      'id, student_id, test_name, subject, marks_obtained, total_marks, test_date, attachment_path, attachment_name, created_at'
    )
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (
      isMissingRelationOrColumn(
        fullQuery.error.message,
        (fullQuery.error as { code?: string }).code
      )
    ) {
      const legacy = await supabase
        .from('test_results')
        .select(
          'id, student_id, test_name, subject, marks_obtained, total_marks, test_date, created_at'
        )
        .order('created_at', { ascending: false });
      if (legacy.error) {
        if (
          isMissingRelationOrColumn(
            legacy.error.message,
            (legacy.error as { code?: string }).code
          )
        ) {
          return { ok: true, results: [] };
        }
        return {
          ok: false,
          results: [],
          error: sanitizeUiError(legacy.error.message),
        };
      }
      rows = (legacy.data || []) as Record<string, unknown>[];
    } else {
      return {
        ok: false,
        results: [],
        error: sanitizeUiError(fullQuery.error.message),
      };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  return {
    ok: true,
    results: rows.map((row) => ({
      id: String(row.id ?? ''),
      student_id: String(row.student_id ?? ''),
      test_name: typeof row.test_name === 'string' ? row.test_name : '',
      subject: typeof row.subject === 'string' ? row.subject : '',
      marks_obtained: Number(row.marks_obtained ?? 0),
      total_marks: Math.max(1, Number(row.total_marks ?? 100)),
      test_date:
        typeof row.test_date === 'string'
          ? row.test_date
          : new Date().toISOString().slice(0, 10),
      attachment_path:
        typeof row.attachment_path === 'string' ? row.attachment_path : null,
      attachment_name:
        typeof row.attachment_name === 'string' ? row.attachment_name : null,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    })),
  };
}

// ============================================================================
// 4B. MY RESULTS TAB 1 (CALCULATOR WITH 3-EDIT LOCK) & TAB 2 (ADMIN INSTRUCTIONS)
// ============================================================================
const DEMO_SUBJECT_RESULTS_KEY = 'fyjc_student_subject_results_v1';
const DEMO_RESULT_INSTRUCTIONS_KEY = 'fyjc_result_admin_instructions_v1';

export function buildDefaultResultRows(studentId: string): StudentSubjectResultRow[] {
  return RESULT_SUBJECTS.map((subj) => ({
    student_id: studentId,
    subject_name: subj,
    internal_marks: 15,
    ut1_marks: null,
    terminal_marks: null,
    ut2_marks: null,
    annual_marks: null,
    edits_used: 0,
  }));
}

function readLocalSubjectResults(studentId: string): StudentSubjectResultRow[] {
  if (typeof window === 'undefined') return buildDefaultResultRows(studentId);
  try {
    const raw = window.localStorage.getItem(`${DEMO_SUBJECT_RESULTS_KEY}:${studentId}`);
    if (!raw) return buildDefaultResultRows(studentId);
    const parsed = JSON.parse(raw) as Partial<StudentSubjectResultRow>[];
    if (!Array.isArray(parsed)) return buildDefaultResultRows(studentId);
    const maxEdits = parsed.reduce(
      (max, item) => Math.max(max, Number(item.edits_used ?? 0)),
      0
    );
    return RESULT_SUBJECTS.map((subj) => {
      const found = parsed.find((item) => item.subject_name === subj);
      return {
        student_id: studentId,
        subject_name: subj,
        internal_marks:
          typeof found?.internal_marks === 'number' && Number.isFinite(found.internal_marks)
            ? found.internal_marks
            : 15,
        ut1_marks:
          typeof found?.ut1_marks === 'number' && Number.isFinite(found.ut1_marks)
            ? found.ut1_marks
            : null,
        terminal_marks:
          typeof found?.terminal_marks === 'number' && Number.isFinite(found.terminal_marks)
            ? found.terminal_marks
            : null,
        ut2_marks:
          typeof found?.ut2_marks === 'number' && Number.isFinite(found.ut2_marks)
            ? found.ut2_marks
            : null,
        annual_marks:
          typeof found?.annual_marks === 'number' && Number.isFinite(found.annual_marks)
            ? found.annual_marks
            : null,
        edits_used: Math.min(3, Math.max(0, maxEdits)),
      };
    });
  } catch {
    return buildDefaultResultRows(studentId);
  }
}

function writeLocalSubjectResults(studentId: string, rows: StudentSubjectResultRow[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${DEMO_SUBJECT_RESULTS_KEY}:${studentId}`, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchStudentSubjectResults(
  studentId: string,
  isDemo = false
): Promise<{ ok: boolean; rows: StudentSubjectResultRow[]; error?: string }> {
  const safeId = studentId || 'student';
  if (!supabase || isDemo) {
    return { ok: true, rows: readLocalSubjectResults(safeId) };
  }

  const { data, error } = await supabase
    .from('student_subject_results')
    .select(
      'student_id, subject_name, internal_marks, ut1_marks, terminal_marks, ut2_marks, annual_marks, edits_used'
    )
    .eq('student_id', safeId);

  if (error) {
    if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      return { ok: true, rows: readLocalSubjectResults(safeId) };
    }
    return { ok: false, rows: buildDefaultResultRows(safeId), error: sanitizeUiError(error.message) };
  }

  const dbRows = (data || []) as Record<string, unknown>[];
  const maxEdits = dbRows.reduce(
    (max, r) => Math.max(max, Number(r.edits_used ?? 0)),
    0
  );

  const merged = RESULT_SUBJECTS.map((subj) => {
    const found = dbRows.find((r) => String(r.subject_name ?? '').trim() === subj);
    return {
      student_id: safeId,
      subject_name: subj,
      internal_marks:
        found && found.internal_marks !== null && found.internal_marks !== undefined
          ? Number(found.internal_marks)
          : 15,
      ut1_marks:
        found && found.ut1_marks !== null && found.ut1_marks !== undefined
          ? Number(found.ut1_marks)
          : null,
      terminal_marks:
        found && found.terminal_marks !== null && found.terminal_marks !== undefined
          ? Number(found.terminal_marks)
          : null,
      ut2_marks:
        found && found.ut2_marks !== null && found.ut2_marks !== undefined
          ? Number(found.ut2_marks)
          : null,
      annual_marks:
        found && found.annual_marks !== null && found.annual_marks !== undefined
          ? Number(found.annual_marks)
          : null,
      edits_used: Math.min(3, Math.max(0, maxEdits)),
    };
  });

  return { ok: true, rows: merged };
}

export async function saveStudentSubjectResults(
  studentId: string,
  rows: StudentSubjectResultRow[],
  isDemo = false
): Promise<{ ok: boolean; editsUsed?: number; error?: string }> {
  const safeId = studentId || 'student';
  const normalized = RESULT_SUBJECTS.map((subj) => {
    const match = rows.find((r) => r.subject_name === subj);
    return {
      subject_name: subj,
      ut1_marks: match?.ut1_marks ?? null,
      terminal_marks: match?.terminal_marks ?? null,
    };
  });

  if (!supabase || isDemo) {
    const current = readLocalSubjectResults(safeId);
    const currentEdits = current.reduce((m, r) => Math.max(m, r.edits_used), 0);
    if (currentEdits >= 3) {
      return {
        ok: false,
        error: 'You have used all 3 edit chances. Please contact Admin for further changes.',
      };
    }
    const nextEdits = Math.min(3, currentEdits + 1);
    const nextRows = current.map((existing) => {
      const incoming = normalized.find((n) => n.subject_name === existing.subject_name);
      return {
        ...existing,
        ut1_marks: incoming?.ut1_marks ?? null,
        terminal_marks: incoming?.terminal_marks ?? null,
        edits_used: nextEdits,
      };
    });
    writeLocalSubjectResults(safeId, nextRows);
    return { ok: true, editsUsed: nextEdits };
  }

  const { data, error } = await supabase.rpc('save_student_subject_results', {
    p_rows: normalized,
  });

  if (error) {
    if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      const current = readLocalSubjectResults(safeId);
      const currentEdits = current.reduce((m, r) => Math.max(m, r.edits_used), 0);
      if (currentEdits >= 3) {
        return {
          ok: false,
          error: 'You have used all 3 edit chances. Please contact Admin for further changes.',
        };
      }
      const nextEdits = Math.min(3, currentEdits + 1);
      const nextRows = current.map((existing) => {
        const incoming = normalized.find((n) => n.subject_name === existing.subject_name);
        return {
          ...existing,
          ut1_marks: incoming?.ut1_marks ?? null,
          terminal_marks: incoming?.terminal_marks ?? null,
          edits_used: nextEdits,
        };
      });
      writeLocalSubjectResults(safeId, nextRows);
      return { ok: true, editsUsed: nextEdits };
    }
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  const editsUsed =
    data && typeof data === 'object' && 'edits_used' in data
      ? Number((data as { edits_used?: unknown }).edits_used ?? 0)
      : undefined;

  return { ok: true, editsUsed };
}

export async function resetStudentResultEdits(
  studentId: string,
  isDemo = false
): Promise<{ ok: boolean; error?: string }> {
  const safeId = studentId || 'student';
  const current = readLocalSubjectResults(safeId);
  writeLocalSubjectResults(
    safeId,
    current.map((r) => ({ ...r, edits_used: 0 }))
  );

  if (!supabase || isDemo) {
    return { ok: true };
  }

  const { error } = await supabase.rpc('reset_student_result_edits', {
    p_student_id: safeId,
  });

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function superAdminUpdateStudentSubjectResults(
  studentId: string,
  rows: StudentSubjectResultRow[],
  isDemo = false
): Promise<{ ok: boolean; error?: string }> {
  const safeId = studentId || 'student';
  if (!supabase || isDemo) {
    writeLocalSubjectResults(safeId, rows);
    return { ok: true };
  }

  const { error } = await supabase.rpc('super_admin_update_student_subject_results', {
    p_student_id: safeId,
    p_rows: rows.map((r) => ({
      subject_name: r.subject_name,
      internal_marks: r.internal_marks,
      ut1_marks: r.ut1_marks,
      terminal_marks: r.terminal_marks,
      ut2_marks: r.ut2_marks,
      annual_marks: r.annual_marks,
    })),
  });

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

function readLocalResultInstructions(): ResultAdminInstruction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEMO_RESULT_INSTRUCTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ResultAdminInstruction[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalResultInstructions(items: ResultAdminInstruction[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_RESULT_INSTRUCTIONS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchResultAdminInstructions(): Promise<{
  ok: boolean;
  items: ResultAdminInstruction[];
  error?: string;
}> {
  if (!supabase) return { ok: true, items: readLocalResultInstructions() };

  const { data, error } = await supabase
    .from('result_admin_instructions')
    .select('id, title, content, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      return { ok: true, items: readLocalResultInstructions() };
    }
    return { ok: false, items: [], error: sanitizeUiError(error.message) };
  }

  return {
    ok: true,
    items: ((data || []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id ?? ''),
      title: typeof row.title === 'string' ? row.title : '',
      content: typeof row.content === 'string' ? row.content : '',
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    })),
  };
}

export async function saveResultAdminInstruction(params: {
  id?: string;
  title: string;
  content: string;
}): Promise<{ ok: boolean; error?: string }> {
  const rawTitle = params.title.trim();
  const cleanContent = params.content.trim();
  if (!rawTitle && !cleanContent) {
    return { ok: false, error: 'Please enter a Title or Instruction.' };
  }
  const cleanTitle = rawTitle || 'Result Instruction';

  if (!supabase) {
    const current = readLocalResultInstructions();
    if (params.id) {
      writeLocalResultInstructions(
        current.map((item) =>
          item.id === params.id ? { ...item, title: cleanTitle, content: cleanContent } : item
        )
      );
    } else {
      writeLocalResultInstructions([
        {
          id: `res-inst-${Date.now()}`,
          title: cleanTitle,
          content: cleanContent,
          created_at: new Date().toISOString(),
        },
        ...current,
      ]);
    }
    return { ok: true };
  }

  if (params.id) {
    const { error } = await supabase
      .from('result_admin_instructions')
      .update({
        title: cleanTitle,
        content: cleanContent,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id);
    if (error) return { ok: false, error: sanitizeUiError(error.message) };
    return { ok: true };
  }

  const { error } = await supabase.from('result_admin_instructions').insert([
    {
      title: cleanTitle,
      content: cleanContent,
    },
  ]);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  return { ok: true };
}

export async function deleteResultAdminInstruction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    writeLocalResultInstructions(
      readLocalResultInstructions().filter((item) => item.id !== id)
    );
    return { ok: true };
  }

  const { error } = await supabase
    .from('result_admin_instructions')
    .delete()
    .eq('id', id);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  return { ok: true };
}

export function subscribeResultAdminInstructions(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`result-instructions-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'result_admin_instructions' },
      () => onUpdate()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function saveStudentResultRecord(params: {
  id?: string;
  studentId: string;
  testName: string;
  subject: string;
  marksObtained: number;
  totalMarks: number;
  testDate: string;
  file?: File | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  if (
    !Number.isFinite(params.marksObtained) ||
    !Number.isFinite(params.totalMarks) ||
    params.totalMarks <= 0 ||
    params.marksObtained < 0 ||
    params.marksObtained > params.totalMarks
  ) {
    return {
      ok: false,
      error: 'Marks obtained must be between 0 and Total marks.',
    };
  }

  let filePath: string | null | undefined = undefined;
  let fileName: string | null | undefined = undefined;

  if (params.file) {
    const uploaded = await uploadHubFile(`results/${params.studentId}`, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    filePath = uploaded.path;
    fileName = uploaded.fileName || params.file.name;
  }

  if (params.id) {
    const patch: Record<string, unknown> = {
      student_id: params.studentId,
      test_name: params.testName.trim(),
      subject: params.subject.trim(),
      marks_obtained: params.marksObtained,
      total_marks: params.totalMarks,
      test_date: params.testDate || new Date().toISOString().slice(0, 10),
    };
    if (filePath !== undefined) {
      patch.attachment_path = filePath;
      patch.attachment_name = fileName;
    }

    const { error } = await supabase
      .from('test_results')
      .update(patch)
      .eq('id', params.id);
    if (error) {
      if (filePath) await removeHubFile(filePath);
      return { ok: false, error: sanitizeUiError(error.message) };
    }
    return { ok: true };
  }

  const rowPayload: Record<string, unknown> = {
    student_id: params.studentId,
    test_name: params.testName.trim(),
    subject: params.subject.trim(),
    marks_obtained: params.marksObtained,
    total_marks: params.totalMarks,
    test_date: params.testDate || new Date().toISOString().slice(0, 10),
  };
  if (filePath !== undefined) {
    rowPayload.attachment_path = filePath;
    rowPayload.attachment_name = fileName;
  }

  const { error } = await supabase.from('test_results').insert([rowPayload]);
  if (error) {
    if (filePath) await removeHubFile(filePath);
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function deleteStudentResultRecord(
  record: StudentResultRecord
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const { error } = await supabase.from('test_results').delete().eq('id', record.id);
  if (error) return { ok: false, error: sanitizeUiError(error.message) };
  if (record.attachment_path) {
    await removeHubFile(record.attachment_path);
  }
  return { ok: true };
}

// ============================================================================
// 5. MY QUERIES (100% PRIVATE 1-TO-1 WITH SUPER ADMIN ONLY — PERMANENT HISTORY)
// ============================================================================
const DOUBT_ATT_MARKER_PREFIX = '[[fyjc_qatt:';
const DOUBT_ATT_MARKER_REGEX = /\n?\[\[fyjc_qatt:(\{[^\n]*?\})\]\]\s*$/;
const DOUBT_REPLIES_ENVELOPE_PREFIX = '[[fyjc_qreplies_v1:';
const DOUBT_REPLIES_ENVELOPE_SUFFIX = ']]';

const STUDENT_QUERY_FULL_COLUMNS =
  'id, student_id, subject, message, admin_reply, admin_replies, admin_seen_at, replied_at, reply_seen_at, created_at, student_attachment_path, student_attachment_name, student_attachment_type, student_attachment_bucket, admin_attachment_path, admin_attachment_name, admin_attachment_type, admin_attachment_bucket';
const STUDENT_QUERY_ATT_COLUMNS =
  'id, student_id, subject, message, admin_reply, admin_seen_at, replied_at, reply_seen_at, created_at, student_attachment_path, student_attachment_name, student_attachment_type, student_attachment_bucket, admin_attachment_path, admin_attachment_name, admin_attachment_type, admin_attachment_bucket';
const STUDENT_QUERY_LEGACY_COLUMNS =
  'id, student_id, subject, message, admin_reply, admin_seen_at, replied_at, reply_seen_at, created_at';
const STUDENT_QUERY_MINIMAL_COLUMNS =
  'id, student_id, subject, message, admin_reply, replied_at, created_at';

interface EmbeddedDoubtAttachmentMeta {
  p: string;
  n: string;
  t: DoubtAttachmentType;
  b?: string;
}

export function normalizeDoubtTextInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 0x0000 || code === 0xfeff) continue;
    // Strip unpaired UTF-16 surrogates that can appear in copied HTML/rich text and break Postgres UTF-8
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < raw.length ? raw.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        cleaned += raw[i] + raw[i + 1];
        i += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) continue;
    cleaned += raw[i];
  }
  return cleaned.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

function encodeDoubtTextWithAttachment(
  text: string,
  att: {
    path?: string | null;
    name?: string | null;
    type?: DoubtAttachmentType | null;
    bucket?: string | null;
  } | null
): string {
  const cleanText = normalizeDoubtTextInput(text).replace(DOUBT_ATT_MARKER_REGEX, '').trim();
  if (!att?.path) return cleanText;
  const meta: EmbeddedDoubtAttachmentMeta = {
    p: att.path,
    n: att.name || 'Attachment',
    t: att.type === 'pdf' ? 'pdf' : 'image',
    ...(att.bucket ? { b: att.bucket } : {}),
  };
  return cleanText
    ? `${cleanText}\n${DOUBT_ATT_MARKER_PREFIX}${JSON.stringify(meta)}]]`
    : `${DOUBT_ATT_MARKER_PREFIX}${JSON.stringify(meta)}]]`;
}

function decodeDoubtTextAndAttachment(rawText: unknown): {
  text: string;
  path: string | null;
  name: string | null;
  type: DoubtAttachmentType | null;
  bucket: string | null;
} {
  const raw = typeof rawText === 'string' ? rawText : '';
  const match = DOUBT_ATT_MARKER_REGEX.exec(raw);
  if (!match) {
    return {
      text: raw,
      path: null,
      name: null,
      type: null,
      bucket: null,
    };
  }
  const strippedText = raw.slice(0, match.index).trim();
  try {
    const parsed = JSON.parse(match[1]) as Partial<EmbeddedDoubtAttachmentMeta>;
    const path = typeof parsed.p === 'string' && parsed.p.trim() ? parsed.p.trim() : null;
    if (!path) {
      return { text: strippedText, path: null, name: null, type: null, bucket: null };
    }
    return {
      text: strippedText,
      path,
      name: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim() : 'Attachment',
      type: parsed.t === 'pdf' ? 'pdf' : 'image',
      bucket: typeof parsed.b === 'string' && parsed.b.trim() ? parsed.b.trim() : null,
    };
  } catch {
    return { text: strippedText, path: null, name: null, type: null, bucket: null };
  }
}

function sanitizeReplyItem(
  item: unknown,
  fallbackIndex: number,
  fallbackCreatedAt: string
): DoubtAdminReplyItem | null {
  if (!item || typeof item !== 'object') return null;
  const rec = item as Record<string, unknown>;
  const text = normalizeDoubtTextInput(typeof rec.text === 'string' ? rec.text : '');
  const attPath =
    typeof rec.attachment_path === 'string' && rec.attachment_path.trim()
      ? rec.attachment_path.trim()
      : null;
  if (!text && !attPath) return null;
  const attType: DoubtAttachmentType | null = attPath
    ? rec.attachment_type === 'pdf'
      ? 'pdf'
      : 'image'
    : null;
  return {
    id:
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim()
        : `reply-${fallbackIndex}-${Date.now()}`,
    text,
    created_at:
      typeof rec.created_at === 'string' && rec.created_at.trim()
        ? rec.created_at.trim()
        : fallbackCreatedAt,
    attachment_path: attPath,
    attachment_name: attPath
      ? typeof rec.attachment_name === 'string' && rec.attachment_name.trim()
        ? rec.attachment_name.trim()
        : 'Attachment'
      : null,
    attachment_type: attType,
    attachment_bucket:
      attPath && typeof rec.attachment_bucket === 'string' && rec.attachment_bucket.trim()
        ? rec.attachment_bucket.trim()
        : null,
  };
}

export function encodeAdminRepliesEnvelope(replies: DoubtAdminReplyItem[]): string {
  if (replies.length === 0) return '';
  if (replies.length === 1) {
    const single = replies[0];
    if (single.attachment_path) {
      return encodeDoubtTextWithAttachment(single.text, {
        path: single.attachment_path,
        name: single.attachment_name,
        type: single.attachment_type,
        bucket: single.attachment_bucket,
      });
    }
    return normalizeDoubtTextInput(single.text);
  }
  return `${DOUBT_REPLIES_ENVELOPE_PREFIX}${JSON.stringify(replies)}${DOUBT_REPLIES_ENVELOPE_SUFFIX}`;
}

export function decodeAdminRepliesFromRow(row: Record<string, unknown>): DoubtAdminReplyItem[] {
  const fallbackCreatedAt =
    typeof row.replied_at === 'string' && row.replied_at.trim()
      ? row.replied_at
      : typeof row.created_at === 'string' && row.created_at.trim()
      ? row.created_at
      : new Date().toISOString();

  // 1. Check structured admin_replies JSONB column first if present
  let fromColumn: DoubtAdminReplyItem[] = [];
  if (Array.isArray(row.admin_replies)) {
    fromColumn = row.admin_replies
      .map((entry, idx) => sanitizeReplyItem(entry, idx, fallbackCreatedAt))
      .filter((entry): entry is DoubtAdminReplyItem => entry !== null);
  }

  // 2. Check encoded envelope inside admin_reply column
  const rawAdminReply = typeof row.admin_reply === 'string' ? row.admin_reply.trim() : '';
  let fromEnvelope: DoubtAdminReplyItem[] = [];
  if (
    rawAdminReply.startsWith(DOUBT_REPLIES_ENVELOPE_PREFIX) &&
    rawAdminReply.endsWith(DOUBT_REPLIES_ENVELOPE_SUFFIX)
  ) {
    const inner = rawAdminReply.slice(
      DOUBT_REPLIES_ENVELOPE_PREFIX.length,
      rawAdminReply.length - DOUBT_REPLIES_ENVELOPE_SUFFIX.length
    );
    try {
      const parsed = JSON.parse(inner);
      if (Array.isArray(parsed)) {
        fromEnvelope = parsed
          .map((entry, idx) => sanitizeReplyItem(entry, idx, fallbackCreatedAt))
          .filter((entry): entry is DoubtAdminReplyItem => entry !== null);
      }
    } catch {
      fromEnvelope = [];
    }
  }

  if (fromColumn.length > 0 || fromEnvelope.length > 0) {
    // Prefer whichever list has more entries (never lose any reply)
    return fromColumn.length >= fromEnvelope.length ? fromColumn : fromEnvelope;
  }

  // 3. Legacy single-reply format (plain admin_reply + optional admin_attachment_* columns/marker)
  const decodedAdmin = decodeDoubtTextAndAttachment(row.admin_reply);
  const aPath =
    typeof row.admin_attachment_path === 'string' && row.admin_attachment_path.trim()
      ? row.admin_attachment_path.trim()
      : decodedAdmin.path;
  const aName =
    typeof row.admin_attachment_name === 'string' && row.admin_attachment_name.trim()
      ? row.admin_attachment_name.trim()
      : decodedAdmin.name;
  const aType: DoubtAttachmentType | null =
    row.admin_attachment_type === 'pdf' || row.admin_attachment_type === 'image'
      ? row.admin_attachment_type
      : decodedAdmin.type;
  const aBucket =
    typeof row.admin_attachment_bucket === 'string' && row.admin_attachment_bucket.trim()
      ? row.admin_attachment_bucket.trim()
      : decodedAdmin.bucket;

  if (!decodedAdmin.text.trim() && !aPath) {
    return [];
  }

  return [
    {
      id: `legacy-${String(row.id ?? '0')}`,
      text: decodedAdmin.text,
      created_at: fallbackCreatedAt,
      attachment_path: aPath,
      attachment_name: aName,
      attachment_type: aType,
      attachment_bucket: aBucket,
    },
  ];
}

export function mapStudentQueryRow(row: Record<string, unknown>): StudentQueryRecord {
  const decodedStudent = decodeDoubtTextAndAttachment(row.message);
  const adminReplies = decodeAdminRepliesFromRow(row);
  const combinedReplyText = adminReplies
    .map((r) => r.text)
    .filter(Boolean)
    .join('\n\n');

  const sPath =
    typeof row.student_attachment_path === 'string' && row.student_attachment_path.trim()
      ? row.student_attachment_path.trim()
      : decodedStudent.path;
  const sName =
    typeof row.student_attachment_name === 'string' && row.student_attachment_name.trim()
      ? row.student_attachment_name.trim()
      : decodedStudent.name;
  const sType: DoubtAttachmentType | null =
    row.student_attachment_type === 'pdf' || row.student_attachment_type === 'image'
      ? row.student_attachment_type
      : decodedStudent.type;
  const sBucket =
    typeof row.student_attachment_bucket === 'string' && row.student_attachment_bucket.trim()
      ? row.student_attachment_bucket.trim()
      : decodedStudent.bucket;

  const firstWithAtt = adminReplies.find((r) => Boolean(r.attachment_path)) || null;
  const aPath =
    firstWithAtt?.attachment_path ||
    (typeof row.admin_attachment_path === 'string' && row.admin_attachment_path.trim()
      ? row.admin_attachment_path.trim()
      : null);
  const aName =
    firstWithAtt?.attachment_name ||
    (typeof row.admin_attachment_name === 'string' && row.admin_attachment_name.trim()
      ? row.admin_attachment_name.trim()
      : null);
  const aType: DoubtAttachmentType | null =
    firstWithAtt?.attachment_type ||
    (row.admin_attachment_type === 'pdf' || row.admin_attachment_type === 'image'
      ? row.admin_attachment_type
      : null);
  const aBucket =
    firstWithAtt?.attachment_bucket ||
    (typeof row.admin_attachment_bucket === 'string' && row.admin_attachment_bucket.trim()
      ? row.admin_attachment_bucket.trim()
      : null);

  return {
    id: String(row.id ?? ''),
    student_id: String(row.student_id ?? ''),
    subject: typeof row.subject === 'string' ? row.subject : '',
    message: decodedStudent.text,
    admin_reply: combinedReplyText,
    admin_replies: adminReplies,
    admin_seen_at: typeof row.admin_seen_at === 'string' ? row.admin_seen_at : null,
    replied_at: typeof row.replied_at === 'string' ? row.replied_at : null,
    reply_seen_at: typeof row.reply_seen_at === 'string' ? row.reply_seen_at : null,
    created_at:
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    student_attachment_path: sPath,
    student_attachment_name: sName,
    student_attachment_type: sType,
    student_attachment_bucket: sBucket,
    admin_attachment_path: aPath,
    admin_attachment_name: aName,
    admin_attachment_type: aType,
    admin_attachment_bucket: aBucket,
  };
}

export function sortStudentQueriesChronological(
  list: StudentQueryRecord[]
): StudentQueryRecord[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.created_at).getTime();
    const tB = new Date(b.created_at).getTime();
    const validA = Number.isFinite(tA) ? tA : 0;
    const validB = Number.isFinite(tB) ? tB : 0;
    if (validA !== validB) return validA - validB;
    const idA = Number(a.id);
    const idB = Number(b.id);
    if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
      return idA - idB;
    }
    return a.id.localeCompare(b.id);
  });
}

export function upsertStudentQueryRecord(
  existing: StudentQueryRecord[],
  incoming: StudentQueryRecord | undefined
): StudentQueryRecord[] {
  if (!incoming || !incoming.id) return existing;
  const idx = existing.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return [...existing, incoming];
  }
  const next = [...existing];
  next[idx] = incoming;
  return next;
}

export async function validateDoubtAttachmentFile(
  file: File | null | undefined
): Promise<{ valid: boolean; kind?: DoubtAttachmentType; error?: string }> {
  if (!file) {
    return { valid: false, error: 'Please select a JPG, PNG, or PDF file.' };
  }
  const lower = (file.name || '').toLowerCase();
  const isPdf =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    lower.endsWith('.pdf');
  const isJpg =
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg');
  const isPng = file.type === 'image/png' || lower.endsWith('.png');

  if (!isPdf && !isJpg && !isPng) {
    return {
      valid: false,
      error: 'Only JPG, PNG images and PDF files are allowed in Doubt Desk.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty or corrupted.' };
  }

  if (isPdf) {
    const pdfCheck = await validatePdfFile(file);
    if (!pdfCheck.valid) return { valid: false, error: pdfCheck.error };
    return { valid: true, kind: 'pdf' };
  }

  if (file.size > 25 * 1024 * 1024) {
    return { valid: false, error: 'Image size must be 25 MB or less.' };
  }

  try {
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const validPng =
      header.length >= 4 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47;
    const validJpg =
      header.length >= 2 && header[0] === 0xff && header[1] === 0xd8;
    if (!validPng && !validJpg) {
      return {
        valid: false,
        error: 'The selected image is invalid or corrupted. Please choose a JPG or PNG image.',
      };
    }
  } catch {
    return { valid: false, error: 'Unable to verify image file. Please try again.' };
  }

  return { valid: true, kind: 'image' };
}

export async function uploadDoubtAttachment(
  file: File,
  studentId?: string
): Promise<{
  ok: boolean;
  path?: string;
  fileName?: string;
  attachmentType?: DoubtAttachmentType;
  bucket?: string;
  error?: string;
}> {
  if (!supabase) return { ok: false, error: 'Service is currently unavailable.' };
  const validation = await validateDoubtAttachmentFile(file);
  if (!validation.valid || !validation.kind) {
    return { ok: false, error: validation.error || 'Unsupported attachment file.' };
  }

  const safeStudentFolder = (studentId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const targetFolder = safeStudentFolder
    ? `doubt-desk/attachments/${safeStudentFolder}`
    : 'doubt-desk/attachments';

  const uploaded = await uploadHubFile(targetFolder, file);
  if (!uploaded.ok || !uploaded.path) {
    return { ok: false, error: uploaded.error || 'Failed to upload attachment.' };
  }

  return {
    ok: true,
    path: uploaded.path,
    fileName: uploaded.fileName || file.name,
    attachmentType: validation.kind,
    bucket: uploaded.bucket,
  };
}

export async function getDoubtAttachmentViewUrl(
  filePath: string,
  storageBucket?: string | null,
  options?: { bypassCache?: boolean; preferBlob?: boolean }
): Promise<{ url: string | null; isImage?: boolean; error?: string }> {
  return getHubFileViewUrl(filePath, storageBucket || undefined, options);
}

export async function fetchPrivateQueries(): Promise<{
  ok: boolean;
  queries: StudentQueryRecord[];
  error?: string;
}> {
  if (!supabase) return { ok: false, queries: [], error: 'Service is currently unavailable.' };
  if (!(await hasActiveAuthSession())) {
    return { ok: false, queries: [], error: 'Session refreshing.' };
  }

  const columnVariants = [
    STUDENT_QUERY_FULL_COLUMNS,
    STUDENT_QUERY_ATT_COLUMNS,
    STUDENT_QUERY_LEGACY_COLUMNS,
    STUDENT_QUERY_MINIMAL_COLUMNS,
  ];

  let rows: Record<string, unknown>[] | null = null;
  let lastError: string | undefined;

  for (const cols of columnVariants) {
    const res = await supabase
      .from('student_queries')
      .select(cols)
      .order('created_at', { ascending: false });

    if (!res.error) {
      rows = ((res.data || []) as unknown) as Record<string, unknown>[];
      break;
    }

    if (
      !isMissingRelationOrColumn(res.error.message, (res.error as { code?: string }).code)
    ) {
      lastError = sanitizeUiError(res.error.message);
      break;
    }
    lastError = sanitizeUiError(res.error.message);
  }

  if (rows === null) {
    return {
      ok: false,
      queries: [],
      error: lastError || 'Unable to load messages.',
    };
  }

  return {
    ok: true,
    queries: rows.map(mapStudentQueryRow),
  };
}

async function fetchSingleStudentQueryRow(
  queryId: string
): Promise<Record<string, unknown> | null> {
  if (!supabase) return null;
  const columnVariants = [
    STUDENT_QUERY_FULL_COLUMNS,
    STUDENT_QUERY_ATT_COLUMNS,
    STUDENT_QUERY_LEGACY_COLUMNS,
    STUDENT_QUERY_MINIMAL_COLUMNS,
  ];
  for (const cols of columnVariants) {
    const res = await supabase
      .from('student_queries')
      .select(cols)
      .eq('id', queryId)
      .maybeSingle();
    if (!res.error) {
      return ((res.data as unknown) as Record<string, unknown> | null) || null;
    }
    if (!isMissingRelationOrColumn(res.error.message, (res.error as { code?: string }).code)) {
      return null;
    }
  }
  return null;
}

export async function sendPrivateStudentQuery(params: {
  studentId: string;
  subject?: string;
  message?: string;
  file?: File | null;
}): Promise<{ ok: boolean; query?: StudentQueryRecord; error?: string }> {
  if (!supabase) return { ok: false, error: 'Query service is currently offline.' };
  const trimmed = normalizeDoubtTextInput(params.message || '');
  if (!trimmed && !params.file) {
    return { ok: false, error: 'Please type a message or attach a JPG, PNG, or PDF file.' };
  }

  let uploadedAtt: {
    path: string;
    name: string;
    type: DoubtAttachmentType;
    bucket?: string;
  } | null = null;

  if (params.file) {
    const up = await uploadDoubtAttachment(params.file, params.studentId);
    if (!up.ok || !up.path || !up.attachmentType) {
      return { ok: false, error: up.error || 'Failed to upload attachment.' };
    }
    uploadedAtt = {
      path: up.path,
      name: up.fileName || params.file.name,
      type: up.attachmentType,
      bucket: up.bucket,
    };
  }

  const baseMessage = trimmed || (uploadedAtt ? `Shared attachment: ${uploadedAtt.name}` : '');
  const cleanSubject = normalizeDoubtTextInput(params.subject || '') || 'General';
  const fullPayload: Record<string, unknown> = {
    student_id: params.studentId,
    subject: cleanSubject,
    message: baseMessage,
  };
  if (uploadedAtt) {
    fullPayload.student_attachment_path = uploadedAtt.path;
    fullPayload.student_attachment_name = uploadedAtt.name;
    fullPayload.student_attachment_type = uploadedAtt.type;
    if (uploadedAtt.bucket) {
      fullPayload.student_attachment_bucket = uploadedAtt.bucket;
    }
  }

  const inserted = await supabase
    .from('student_queries')
    .insert([fullPayload])
    .select(STUDENT_QUERY_ATT_COLUMNS)
    .maybeSingle();

  if (inserted.error) {
    if (
      isMissingRelationOrColumn(
        inserted.error.message,
        (inserted.error as { code?: string }).code
      )
    ) {
      const encodedMsg = uploadedAtt
        ? encodeDoubtTextWithAttachment(baseMessage, uploadedAtt)
        : baseMessage;
      const fallback = await supabase
        .from('student_queries')
        .insert([
          {
            student_id: params.studentId,
            subject: cleanSubject,
            message: encodedMsg,
          },
        ])
        .select(STUDENT_QUERY_MINIMAL_COLUMNS)
        .maybeSingle();
      if (fallback.error) {
        return { ok: false, error: sanitizeUiError(fallback.error.message) };
      }
      return {
        ok: true,
        query: fallback.data
          ? mapStudentQueryRow((fallback.data as unknown) as Record<string, unknown>)
          : undefined,
      };
    }
    return { ok: false, error: sanitizeUiError(inserted.error.message) };
  }
  return {
    ok: true,
    query: inserted.data
      ? mapStudentQueryRow((inserted.data as unknown) as Record<string, unknown>)
      : undefined,
  };
}

export async function replyToStudentQuery(
  queryId: string,
  replyText: string,
  file?: File | null,
  studentId?: string
): Promise<{ ok: boolean; query?: StudentQueryRecord; error?: string }> {
  if (!supabase) return { ok: false, error: 'Query service is currently offline.' };
  const trimmed = normalizeDoubtTextInput(replyText);
  if (!trimmed && !file) {
    return { ok: false, error: 'Reply message or attachment cannot be empty.' };
  }

  // Always read latest saved row first so consecutive replies NEVER overwrite prior messages
  const existingRow = await fetchSingleStudentQueryRow(queryId);
  if (!existingRow) {
    return { ok: false, error: 'Unable to locate this conversation message. Please refresh and try again.' };
  }

  const resolvedStudentId =
    studentId ||
    (typeof existingRow.student_id === 'string' ? existingRow.student_id : '');

  let uploadedAtt: {
    path: string;
    name: string;
    type: DoubtAttachmentType;
    bucket?: string;
  } | null = null;

  if (file) {
    const up = await uploadDoubtAttachment(file, resolvedStudentId || undefined);
    if (!up.ok || !up.path || !up.attachmentType) {
      return { ok: false, error: up.error || 'Failed to upload attachment.' };
    }
    uploadedAtt = {
      path: up.path,
      name: up.fileName || file.name,
      type: up.attachmentType,
      bucket: up.bucket,
    };
  }

  const baseReply = trimmed || (uploadedAtt ? `Shared attachment: ${uploadedAtt.name}` : '');
  const nowIso = new Date().toISOString();
  const existingReplies = decodeAdminRepliesFromRow(existingRow);

  const newReplyEntry: DoubtAdminReplyItem = {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: baseReply,
    created_at: nowIso,
    attachment_path: uploadedAtt?.path || null,
    attachment_name: uploadedAtt?.name || null,
    attachment_type: uploadedAtt?.type || null,
    attachment_bucket: uploadedAtt?.bucket || null,
  };

  const nextReplies = [...existingReplies, newReplyEntry];
  const encodedAdminReply = encodeAdminRepliesEnvelope(nextReplies);

  const existingAttPath =
    typeof existingRow.admin_attachment_path === 'string' &&
    existingRow.admin_attachment_path.trim()
      ? existingRow.admin_attachment_path.trim()
      : null;

  const patchWithRepliesColumn: Record<string, unknown> = {
    admin_reply: encodedAdminReply,
    admin_replies: nextReplies,
    admin_seen_at:
      typeof existingRow.admin_seen_at === 'string' && existingRow.admin_seen_at
        ? existingRow.admin_seen_at
        : nowIso,
    replied_at: nowIso,
    reply_seen_at: null,
  };

  // Preserve existing attachment column if already set; populate on first attachment
  if (!existingAttPath && uploadedAtt) {
    patchWithRepliesColumn.admin_attachment_path = uploadedAtt.path;
    patchWithRepliesColumn.admin_attachment_name = uploadedAtt.name;
    patchWithRepliesColumn.admin_attachment_type = uploadedAtt.type;
    if (uploadedAtt.bucket) {
      patchWithRepliesColumn.admin_attachment_bucket = uploadedAtt.bucket;
    }
  }

  const primaryRes = await supabase
    .from('student_queries')
    .update(patchWithRepliesColumn)
    .eq('id', queryId)
    .select(STUDENT_QUERY_FULL_COLUMNS)
    .maybeSingle();

  if (!primaryRes.error) {
    return {
      ok: true,
      query: primaryRes.data
        ? mapStudentQueryRow((primaryRes.data as unknown) as Record<string, unknown>)
        : undefined,
    };
  }

  if (
    isMissingRelationOrColumn(
      primaryRes.error.message,
      (primaryRes.error as { code?: string }).code
    )
  ) {
    const patchWithoutRepliesCol: Record<string, unknown> = {
      admin_reply: encodedAdminReply,
      admin_seen_at: patchWithRepliesColumn.admin_seen_at,
      replied_at: nowIso,
      reply_seen_at: null,
    };
    if (!existingAttPath && uploadedAtt) {
      patchWithoutRepliesCol.admin_attachment_path = uploadedAtt.path;
      patchWithoutRepliesCol.admin_attachment_name = uploadedAtt.name;
      patchWithoutRepliesCol.admin_attachment_type = uploadedAtt.type;
      if (uploadedAtt.bucket) {
        patchWithoutRepliesCol.admin_attachment_bucket = uploadedAtt.bucket;
      }
    }

    const attFallback = await supabase
      .from('student_queries')
      .update(patchWithoutRepliesCol)
      .eq('id', queryId)
      .select(STUDENT_QUERY_ATT_COLUMNS)
      .maybeSingle();

    if (!attFallback.error) {
      return {
        ok: true,
        query: attFallback.data
          ? mapStudentQueryRow((attFallback.data as unknown) as Record<string, unknown>)
          : undefined,
      };
    }

    if (
      isMissingRelationOrColumn(
        attFallback.error.message,
        (attFallback.error as { code?: string }).code
      )
    ) {
      const minimalFallback = await supabase
        .from('student_queries')
        .update({
          admin_reply: encodedAdminReply,
          replied_at: nowIso,
        })
        .eq('id', queryId)
        .select(STUDENT_QUERY_MINIMAL_COLUMNS)
        .maybeSingle();
      if (minimalFallback.error) {
        return { ok: false, error: sanitizeUiError(minimalFallback.error.message) };
      }
      return {
        ok: true,
        query: minimalFallback.data
          ? mapStudentQueryRow((minimalFallback.data as unknown) as Record<string, unknown>)
          : undefined,
      };
    }
    return { ok: false, error: sanitizeUiError(attFallback.error.message) };
  }

  return { ok: false, error: sanitizeUiError(primaryRes.error.message) };
}

export async function updateDoubtQueryAttachmentAdmin(params: {
  query: StudentQueryRecord;
  replyId?: string;
  file: File;
}): Promise<{ ok: boolean; query?: StudentQueryRecord; error?: string }> {
  if (!supabase) return { ok: false, error: 'Query service is currently offline.' };
  const { query, replyId, file } = params;

  const existingRow = await fetchSingleStudentQueryRow(query.id);
  if (!existingRow) {
    return { ok: false, error: 'Unable to locate this conversation message.' };
  }

  const up = await uploadDoubtAttachment(file, query.student_id);
  if (!up.ok || !up.path || !up.attachmentType) {
    return { ok: false, error: up.error || 'Failed to upload attachment.' };
  }

  const existingReplies = decodeAdminRepliesFromRow(existingRow);
  const targetIdx = replyId
    ? existingReplies.findIndex((r) => r.id === replyId && !r.attachment_path)
    : existingReplies.findIndex((r) => !r.attachment_path);

  let nextReplies: DoubtAdminReplyItem[];
  if (targetIdx >= 0) {
    nextReplies = existingReplies.map((r, idx) =>
      idx === targetIdx
        ? {
            ...r,
            attachment_path: up.path!,
            attachment_name: up.fileName || file.name,
            attachment_type: up.attachmentType!,
            attachment_bucket: up.bucket || null,
          }
        : r
    );
  } else {
    nextReplies = [
      ...existingReplies,
      {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: `Shared attachment: ${up.fileName || file.name}`,
        created_at: new Date().toISOString(),
        attachment_path: up.path,
        attachment_name: up.fileName || file.name,
        attachment_type: up.attachmentType,
        attachment_bucket: up.bucket || null,
      },
    ];
  }

  const encodedAdminReply = encodeAdminRepliesEnvelope(nextReplies);
  const existingAttPath =
    typeof existingRow.admin_attachment_path === 'string' &&
    existingRow.admin_attachment_path.trim()
      ? existingRow.admin_attachment_path.trim()
      : null;

  const patch: Record<string, unknown> = {
    admin_reply: encodedAdminReply,
    admin_replies: nextReplies,
    replied_at: query.replied_at || new Date().toISOString(),
  };
  if (!existingAttPath) {
    patch.admin_attachment_path = up.path;
    patch.admin_attachment_name = up.fileName || file.name;
    patch.admin_attachment_type = up.attachmentType;
    if (up.bucket) {
      patch.admin_attachment_bucket = up.bucket;
    }
  }

  const res = await supabase
    .from('student_queries')
    .update(patch)
    .eq('id', query.id)
    .select(STUDENT_QUERY_FULL_COLUMNS)
    .maybeSingle();

  if (!res.error) {
    return {
      ok: true,
      query: res.data ? mapStudentQueryRow((res.data as unknown) as Record<string, unknown>) : undefined,
    };
  }

  if (isMissingRelationOrColumn(res.error.message, (res.error as { code?: string }).code)) {
    const fallbackPatch: Record<string, unknown> = {
      admin_reply: encodedAdminReply,
      replied_at: query.replied_at || new Date().toISOString(),
    };
    if (!existingAttPath) {
      fallbackPatch.admin_attachment_path = up.path;
      fallbackPatch.admin_attachment_name = up.fileName || file.name;
      fallbackPatch.admin_attachment_type = up.attachmentType;
      if (up.bucket) fallbackPatch.admin_attachment_bucket = up.bucket;
    }
    const fallback = await supabase
      .from('student_queries')
      .update(fallbackPatch)
      .eq('id', query.id)
      .select(STUDENT_QUERY_ATT_COLUMNS)
      .maybeSingle();
    if (fallback.error) {
      return { ok: false, error: sanitizeUiError(fallback.error.message) };
    }
    return {
      ok: true,
      query: fallback.data
        ? mapStudentQueryRow((fallback.data as unknown) as Record<string, unknown>)
        : undefined,
    };
  }

  return { ok: false, error: sanitizeUiError(res.error.message) };
}

export async function markStudentQueryAdminSeen(
  queryId: string
): Promise<void> {
  if (!supabase) return;
  const numericId = Number(queryId);
  if (!Number.isFinite(numericId)) return;
  const { error } = await supabase.rpc('mark_query_admin_seen', {
    p_query_id: numericId,
  });
  if (error && isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
    await supabase
      .from('student_queries')
      .update({ admin_seen_at: new Date().toISOString() })
      .eq('id', numericId);
  }
}

export async function markStudentQueryReplySeen(
  queryId: string
): Promise<void> {
  if (!supabase) return;
  const numericId = Number(queryId);
  if (!Number.isFinite(numericId)) return;
  await supabase.rpc('mark_query_reply_seen', {
    p_query_id: numericId,
  });
}

export function subscribePrivateQueries(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`student-queries-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'student_queries' },
      () => onUpdate()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 6. INSIDER NEWS (LIVE SUPABASE + SOFT DELETE + APPROVED ANNOUNCEMENT)
// ============================================================================
const INSIDER_NEWS_EVENT = 'fyjc-insider-news-changed';

function notifyInsiderNewsChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(INSIDER_NEWS_EVENT));
  }
}

export async function fetchInsiderNews(): Promise<{
  ok: boolean;
  items: InsiderNewsRecord[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, items: [] };

  const fullQuery = await supabase
    .from('insider_news')
    .select('id, title, content, is_deleted, created_at')
    .eq('is_deleted', false)
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (isMissingRelationOrColumn(fullQuery.error.message, (fullQuery.error as { code?: string }).code)) {
      const legacy = await supabase
        .from('insider_news')
        .select('*')
        .order('created_at', { ascending: false });
      if (legacy.error) {
        if (isMissingRelationOrColumn(legacy.error.message, (legacy.error as { code?: string }).code)) {
          return { ok: true, items: [] };
        }
        return { ok: false, items: [], error: sanitizeUiError(legacy.error.message) };
      }
      rows = ((legacy.data || []) as Record<string, unknown>[]).filter(
        (r) => r.is_deleted !== true
      );
    } else {
      return { ok: false, items: [], error: sanitizeUiError(fullQuery.error.message) };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  return {
    ok: true,
    items: rows.map((row, idx) => ({
      id: String(row.id ?? `news-${idx}`),
      title: typeof row.title === 'string' ? row.title : '',
      content:
        typeof row.content === 'string' && row.content.trim()
          ? row.content
          : typeof row.subtitle === 'string'
          ? row.subtitle
          : typeof row.description === 'string'
          ? row.description
          : '',
      is_deleted: row.is_deleted === true,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    })),
  };
}

export async function publishInsiderNews(params: {
  title: string;
  content: string;
  createAnnouncement?: boolean;
  announcementMessage?: string;
}): Promise<{ ok: boolean; announcementWarning?: string; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const rawTitle = params.title.trim();
  const cleanContent = params.content.trim();
  if (!rawTitle && !cleanContent) {
    return { ok: false, error: 'Please enter a Title or Content before publishing.' };
  }
  const cleanTitle = rawTitle || 'Notice';

  const { error } = await supabase.from('insider_news').insert([
    {
      title: cleanTitle,
      content: cleanContent,
      is_deleted: false,
    },
  ]);

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  let announcementWarning: string | undefined;
  if (params.createAnnouncement) {
    const annRes = await createApprovedAnnouncement({
      section_name: 'Insider News',
      title: cleanTitle,
      target_tab: 'news',
      message:
        (params.announcementMessage || '').trim() ||
        'New Insider News Arrived - Check Insider News Tab',
    });
    if (!annRes.ok) {
      announcementWarning =
        annRes.error || 'Content published, but announcement broadcast failed.';
    }
  }

  notifyInsiderNewsChange();
  return { ok: true, announcementWarning };
}

export async function softDeleteInsiderNews(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const { error } = await supabase
    .from('insider_news')
    .update({ is_deleted: true })
    .eq('id', id);

  if (error) {
    if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      const del = await supabase.from('insider_news').delete().eq('id', id);
      if (del.error) return { ok: false, error: sanitizeUiError(del.error.message) };
      notifyInsiderNewsChange();
      return { ok: true };
    }
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  notifyInsiderNewsChange();
  return { ok: true };
}

export function subscribeInsiderNews(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`insider-news-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'insider_news' },
      () => onUpdate()
    )
    .subscribe();

  const onLocalEvent = () => onUpdate();
  window.addEventListener(INSIDER_NEWS_EVENT, onLocalEvent);

  return () => {
    window.removeEventListener(INSIDER_NEWS_EVENT, onLocalEvent);
    void client.removeChannel(channel);
  };
}

