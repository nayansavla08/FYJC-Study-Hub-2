import { supabase } from './supabase';
import { resolveStorageBucket, stripPdfExtension } from './subjectResources';
import { createApprovedAnnouncement } from './announcements';
import { sanitizeErrorMessage } from './errorUtils';
import { isCurrentSessionBlockedStudent } from './blockedStudents';
import { validatePdfFile, resolveReliableStorageViewUrl } from './pdfUtils';

export type EvsItemType = 'instruction' | 'file';

export interface EvsProjectItem {
  id: string;
  item_type: EvsItemType;
  title: string;
  display_title: string;
  content: string;
  file_path: string | null;
  file_name: string | null;
  storage_bucket?: string;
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

export interface StudentQueryRecord {
  id: string;
  student_id: string;
  subject: string;
  message: string;
  admin_reply: string;
  admin_seen_at: string | null;
  replied_at: string | null;
  reply_seen_at: string | null;
  created_at: string;
}

export type StudentQueryStatus = 'Sent' | 'Seen' | 'Replied';

export function getStudentQueryStatus(q: StudentQueryRecord): StudentQueryStatus {
  if (q.admin_reply.trim().length > 0 || Boolean(q.replied_at)) {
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
  file: File
): Promise<{ ok: boolean; path?: string; fileName?: string; bucket?: string; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Service is currently unavailable.' };
  }

  const isPdfCandidate =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf');
  if (isPdfCandidate) {
    const pdfCheck = await validatePdfFile(file);
    if (!pdfCheck.valid) {
      return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
    }
  } else if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty or corrupted.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }

  const safeName = sanitizeStorageFileName(file.name);
  const path = `${folder}/${Date.now()}_${safeName}`;
  const contentType =
    file.type || (safeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, file, {
    contentType,
    upsert: false,
  });

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }

  return { ok: true, path, fileName: file.name || safeName, bucket: resolved.bucket };
}

async function removeHubFile(
  path: string | null | undefined,
  storageBucket?: string
): Promise<void> {
  if (!supabase || !path) return;
  const resolved = await resolveStorageBucket();
  const buckets = Array.from(
    new Set([storageBucket, resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
  for (const bucket of buckets) {
    await supabase.storage.from(bucket).remove([path]);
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
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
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
  options?: { bypassCache?: boolean }
): Promise<{ url: string | null; error?: string }> {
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
    candidateBuckets: [storageBucket || '', resolved.bucket || '', 'fyfc-files', 'papers'],
    bypassCache: options?.bypassCache,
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

  const fullQuery = await supabase
    .from('evs_project_items')
    .select('id, item_type, title, display_title, content, file_path, file_name, storage_bucket, created_at')
    .order('created_at', { ascending: false });

  let rows: Record<string, unknown>[] = [];
  if (fullQuery.error) {
    if (isMissingRelationOrColumn(fullQuery.error.message, (fullQuery.error as { code?: string }).code)) {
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
      return { ok: false, items: [], error: sanitizeUiError(fullQuery.error.message) };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  const items = rows.map((row) => {
    const rawTitle = typeof row.title === 'string' ? row.title : '';
    const rawDisplay = typeof row.display_title === 'string' && row.display_title.trim() ? row.display_title : rawTitle;
    return {
      id: String(row.id ?? ''),
      item_type: (row.item_type === 'file' ? 'file' : 'instruction') as EvsItemType,
      title: rawTitle,
      display_title: stripPdfExtension(rawDisplay) || 'Document',
      content: typeof row.content === 'string' ? row.content : '',
      file_path: typeof row.file_path === 'string' ? row.file_path : null,
      file_name: typeof row.file_name === 'string' ? row.file_name : null,
      storage_bucket: typeof row.storage_bucket === 'string' ? row.storage_bucket : undefined,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    };
  });

  return { ok: true, items };
}

export async function createEvsInstruction(params: {
  title?: string;
  content?: string;
  file?: File | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  let filePath: string | null = null;
  let fileName: string | null = null;
  let storageBucket: string | undefined;

  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    filePath = uploaded.path;
    fileName = uploaded.fileName || params.file.name;
    storageBucket = uploaded.bucket;
  }

  const rawTitle = (params.title || '').trim();
  const cleanTitle =
    stripPdfExtension(rawTitle) ||
    (fileName ? stripPdfExtension(fileName) : '') ||
    'EVS Project - Information';
  const baseRow = {
    item_type: 'instruction',
    title: cleanTitle,
    content: (params.content || '').trim(),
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
        content: (params.content || '').trim(),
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
  params: { title?: string; content?: string; file?: File | null }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle = stripPdfExtension((params.title || '').trim()) || 'EVS Project - Information';
  const patch: Record<string, unknown> = {
    title: cleanTitle,
    content: (params.content || '').trim(),
    updated_at: new Date().toISOString(),
  };

  let uploadedPath: string | undefined;
  let uploadedBucket: string | undefined;
  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file);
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
        content: (params.content || '').trim(),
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
  file: File;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const uploaded = await uploadHubFile('evs-project/files', params.file);
  if (!uploaded.ok || !uploaded.path) {
    return { ok: false, error: uploaded.error || 'Upload failed.' };
  }

  const cleanTitle = stripPdfExtension(params.title.trim() || params.file.name.replace(/\.[^.]+$/, ''));
  const baseRow = {
    item_type: 'file',
    title: cleanTitle,
    content: '',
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
  filePath: string;
  fileName: string;
  storageBucket?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };
  const cleanTitle = stripPdfExtension(params.title.trim() || params.fileName.replace(/\.[^.]+$/, ''));
  const baseRow = {
    item_type: 'file',
    title: cleanTitle,
    content: '',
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
  params: { title: string; file?: File | null }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  const cleanTitle = stripPdfExtension(
    params.title.trim() || item.title || item.file_name || 'Document'
  );
  if (!cleanTitle) {
    return { ok: false, error: 'Please enter a document title.' };
  }

  let newFilePath: string | undefined;
  let newFileName: string | undefined;
  let newBucket: string | undefined;

  if (params.file) {
    const uploaded = await uploadHubFile('evs-project/files', params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    newFilePath = uploaded.path;
    newFileName = uploaded.fileName || params.file.name;
    newBucket = uploaded.bucket;
  }

  const basePatch: Record<string, unknown> = {
    title: cleanTitle,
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
    return {
      id: String(row.id ?? ''),
      subject_id: typeof row.subject_id === 'string' ? row.subject_id : subjectId,
      title: rawTitle,
      display_title: stripPdfExtension(rawDisplay) || 'Exam Portion',
      instructions: typeof row.instructions === 'string' ? row.instructions : '',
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
  file?: File | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Service is unavailable.' };

  let filePath: string | null | undefined = undefined;
  let fileName: string | null | undefined = undefined;
  let storageBucket: string | undefined = undefined;

  if (params.file) {
    const uploaded = await uploadHubFile(`exam-portion/${params.subjectId}`, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return { ok: false, error: uploaded.error || 'Upload failed.' };
    }
    filePath = uploaded.path;
    fileName = uploaded.fileName || params.file.name;
    storageBucket = uploaded.bucket;
  }

  const cleanTitle =
    stripPdfExtension(params.title.trim()) ||
    (fileName ? stripPdfExtension(fileName) : '') ||
    'Details';

  if (params.id) {
    const basePatch: Record<string, unknown> = {
      title: cleanTitle,
      instructions: params.instructions.trim(),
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
    return { ok: true };
  }

  const baseInsert = {
    subject_id: params.subjectId,
    title: cleanTitle,
    instructions: params.instructions.trim(),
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
  return { ok: true };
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
  const safeId = studentId || 'demo-student';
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
  const safeId = studentId || 'demo-student';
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
  const safeId = studentId || 'demo-student';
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
  const safeId = studentId || 'demo-student';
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
// 5. MY QUERIES (100% PRIVATE 1-TO-1 WITH SUPER ADMIN ONLY)
// ============================================================================
export async function fetchPrivateQueries(): Promise<{
  ok: boolean;
  queries: StudentQueryRecord[];
  error?: string;
}> {
  if (!supabase || !(await hasActiveAuthSession())) return { ok: true, queries: [] };

  const fullQuery = await supabase
    .from('student_queries')
    .select(
      'id, student_id, subject, message, admin_reply, admin_seen_at, replied_at, reply_seen_at, created_at'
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
        .from('student_queries')
        .select(
          'id, student_id, subject, message, admin_reply, replied_at, created_at'
        )
        .order('created_at', { ascending: false });
      if (legacy.error) {
        return {
          ok: false,
          queries: [],
          error: sanitizeUiError(legacy.error.message),
        };
      }
      rows = (legacy.data || []) as Record<string, unknown>[];
    } else {
      return {
        ok: false,
        queries: [],
        error: sanitizeUiError(fullQuery.error.message),
      };
    }
  } else {
    rows = (fullQuery.data || []) as Record<string, unknown>[];
  }

  return {
    ok: true,
    queries: rows.map((row) => ({
      id: String(row.id ?? ''),
      student_id: String(row.student_id ?? ''),
      subject: typeof row.subject === 'string' ? row.subject : '',
      message: typeof row.message === 'string' ? row.message : '',
      admin_reply: typeof row.admin_reply === 'string' ? row.admin_reply : '',
      admin_seen_at:
        typeof row.admin_seen_at === 'string' ? row.admin_seen_at : null,
      replied_at: typeof row.replied_at === 'string' ? row.replied_at : null,
      reply_seen_at:
        typeof row.reply_seen_at === 'string' ? row.reply_seen_at : null,
      created_at:
        typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    })),
  };
}

export async function sendPrivateStudentQuery(params: {
  studentId: string;
  subject?: string;
  message: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Query service is currently offline.' };
  const trimmed = params.message.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter your query.' };
  }

  const { error } = await supabase.from('student_queries').insert([
    {
      student_id: params.studentId,
      subject: (params.subject || 'General').trim(),
      message: trimmed,
    },
  ]);

  if (error) {
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
}

export async function replyToStudentQuery(
  queryId: string,
  replyText: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Query service is currently offline.' };
  const trimmed = replyText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Reply message cannot be empty.' };
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    admin_reply: trimmed,
    admin_seen_at: nowIso,
    replied_at: nowIso,
    reply_seen_at: null,
  };

  const { error } = await supabase
    .from('student_queries')
    .update(patch)
    .eq('id', queryId);

  if (error) {
    if (isMissingRelationOrColumn(error.message, (error as { code?: string }).code)) {
      const fallback = await supabase
        .from('student_queries')
        .update({
          admin_reply: trimmed,
          replied_at: nowIso,
        })
        .eq('id', queryId);
      if (fallback.error) {
        return { ok: false, error: sanitizeUiError(fallback.error.message) };
      }
      return { ok: true };
    }
    return { ok: false, error: sanitizeUiError(error.message) };
  }
  return { ok: true };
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

