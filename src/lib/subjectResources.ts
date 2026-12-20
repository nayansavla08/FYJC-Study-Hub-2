import { type SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { isCurrentSessionAdmin, isCurrentSessionBlockedStudent } from './blockedStudents';
import { validatePdfFile, resolveReliableStorageViewUrl } from './pdfUtils';
import { compressPdfSmart, type PdfCompressionResult } from './pdfCompressor';

export type PaperCategory = 'pyq' | 'sample';

export interface SubjectPaper {
  id: string;
  subjectId: string;
  category: PaperCategory;
  title: string;
  year?: string;
  fileName: string;
  path: string;
  bucket: string;
  fileSize?: number;
  createdAt?: string;
}

export type McqDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface McqDifficultyBucket {
  total: number;
  correct: number;
}

export interface McqDifficultyBreakdown {
  easy: McqDifficultyBucket;
  medium: McqDifficultyBucket;
  hard: McqDifficultyBucket;
}

export interface McqSavedProgress {
  answers: Record<string, number>;
  currentQuestionIndex: number;
  remainingSeconds: number;
  savedAt: string;
}

export interface McqQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  // Present only while admin creates/edits a test; never returned to test-takers before submit
  correctIndex?: 0 | 1 | 2 | 3;
  difficulty?: McqDifficulty;
  explanation?: string;
}

export interface McqTest {
  id: string;
  subjectId: string;
  title: string;
  timeLimitMinutes: number;
  isActive: boolean;
  questions: McqQuestion[];
  createdAt: string;
}

export interface McqQuestionSubmissionResult {
  chosenIndex: number | null;
  correctIndex: 0 | 1 | 2 | 3;
  isCorrect: boolean;
  difficulty?: McqDifficulty;
  explanation?: string;
}

export interface McqSubmissionResult {
  correct: number;
  wrong: number;
  attempted: number;
  total: number;
  percent: number;
  passed: boolean;
  timeTakenSeconds: number;
  attemptedAt?: string;
  duplicateSuppressed?: boolean;
  alreadyAttempted?: boolean;
  difficultyBreakdown?: McqDifficultyBreakdown;
  questionResults: Record<string, McqQuestionSubmissionResult>;
}

export interface StudentMcqLockRecord {
  testKey: string;
  subjectId: string;
  testTitle: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  wrongCount: number;
  scorePercent: number;
  passed: boolean;
  timeTakenSeconds: number;
  difficultyBreakdown?: McqDifficultyBreakdown;
  questionResults: Record<string, McqQuestionSubmissionResult>;
  attempted: boolean;
  attemptedAt: string;
}

export interface McqAttemptRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subjectId: string;
  testKey: string;
  testTitle: string;
  marksObtained: number;
  totalMarks: number;
  percent: number;
  questionResults: Record<string, McqQuestionSubmissionResult>;
  submittedAt: string;
}

export interface McqResultRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  division: string;
  rollNo: string;
  subjectId: string;
  testKey: string;
  testTitle: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  wrongCount: number;
  scorePercent: number;
  passed: boolean;
  timeTakenSeconds: number;
  submittedAt: string;
}

export const MCQ_SUBJECT_OPTIONS = [
  { id: 'english', label: 'English' },
  { id: 'economics', label: 'Economics' },
  { id: 'ocm', label: 'Organisation of Commerce and Management (OCM)' },
  { id: 'book-keeping', label: 'Book Keeping & Accountancy (B.K.)' },
  { id: 'sp', label: 'Secretarial Practice (S.P.)' },
  { id: 'it', label: 'Information Technology (I.T.)' },
  { id: 'mathematics', label: 'Mathematics' },
  { id: 'physical-education', label: 'Physical Education' },
] as const;

export function getMcqSubjectLabel(subjectId: string): string {
  const norm = normalizeMcqSubjectKey(subjectId);
  const found = MCQ_SUBJECT_OPTIONS.find((item) => item.id === norm);
  return found ? found.label : subjectId || 'General';
}

const DEFAULT_BUCKET = 'fyfc-files';
export const CANDIDATE_BUCKETS = [
  'fyfc-files',
  'papers',
  'subject-pdfs',
  'study-materials',
  'pdfs',
  'fyjc-study-hub',
  'files',
  'public',
];

export function stripPdfExtension(name: string): string {
  return (name || '').replace(/\.pdf$/i, '').trim();
}

const MCQ_EVENT = 'fyjc-mcq-tests-changed';
const PAPERS_EVENT = 'fyjc-subject-papers-changed';

function notifyMcqTestsChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MCQ_EVENT));
  }
}

export function notifySubjectPapersChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PAPERS_EVENT));
  }
}

export function subscribeSubjectPapers(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 150);
  };
  window.addEventListener(PAPERS_EVENT, trigger);
  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(PAPERS_EVENT, trigger);
  };
}

let cachedBucket: string | null = null;
let bucketResolveInFlight: Promise<{ bucket: string | null; error?: string }> | null = null;

function encodeMeta(meta: { title: string; year?: string }): string {
  const json = JSON.stringify(meta);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeMeta(encoded: string): { title?: string; year?: string } | null {
  try {
    let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) base64 += '=';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as { title?: unknown; year?: unknown };
    return {
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      year: typeof parsed.year === 'string' ? parsed.year : undefined,
    };
  } catch {
    return null;
  }
}

export async function resolveStorageBucket(): Promise<{
  bucket: string | null;
  error?: string;
}> {
  if (!supabase) {
    return {
      bucket: null,
      error: 'File service is currently unavailable.',
    };
  }

  if (cachedBucket) {
    return { bucket: cachedBucket };
  }

  if (bucketResolveInFlight) {
    return bucketResolveInFlight;
  }

  bucketResolveInFlight = (async () => {
    try {
      const client = supabase;
      if (!client) {
        return { bucket: null, error: 'File service is currently unavailable.' };
      }

      // Ensure auth session is fresh before probing private buckets
      try {
        const { data: sessData } = await client.auth.getSession();
        const expMs = sessData?.session?.expires_at ? sessData.session.expires_at * 1000 : 0;
        if (!sessData?.session || (expMs > 0 && expMs - Date.now() < 60_000)) {
          await client.auth.refreshSession().catch(() => undefined);
        }
      } catch {
        // Continue probing
      }

      // 1. Check listBuckets() if permitted (admin/elevated sessions)
      try {
        const { data: buckets } = await client.storage.listBuckets();
        if (buckets && buckets.length > 0) {
          for (const candidate of CANDIDATE_BUCKETS) {
            const found = buckets.find((b) => b.name === candidate || b.id === candidate);
            if (found) {
              cachedBucket = found.name;
              return { bucket: cachedBucket };
            }
          }
        }
      } catch {
        // Non-fatal: listBuckets is often restricted for students
      }

      // 2. Probe primary buckets directly (works for approved students on private buckets)
      for (const candidate of CANDIDATE_BUCKETS) {
        try {
          const { error } = await client.storage.from(candidate).list('', { limit: 1 });
          if (!error) {
            cachedBucket = candidate;
            return { bucket: cachedBucket };
          }
        } catch {
          // Try next bucket
        }
      }

      // 3. Fallback to default primary bucket if user is authenticated (list('') can be restricted while object reads still succeed)
      const { data: activeSess } = await client.auth.getSession();
      if (activeSess?.session?.user) {
        return { bucket: DEFAULT_BUCKET };
      }

      return {
        bucket: null,
        error: 'File storage is currently unavailable. Please contact an administrator.',
      };
    } finally {
      bucketResolveInFlight = null;
    }
  })();

  return bucketResolveInFlight;
}

export async function fetchSubjectPapers(
  subjectId: string,
  category: PaperCategory
): Promise<{ ok: boolean; papers: SubjectPaper[]; error?: string }> {
  if (!supabase) {
    return { ok: false, papers: [], error: 'File service is currently unavailable.' };
  }

  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, papers: [], error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, papers: [], error: resolved.error };
  }

  const bucketsToRead = Array.from(new Set([resolved.bucket, 'fyfc-files', 'papers']));
  const folder = `${subjectId}/${category}`;
  const seenIds = new Set<string>();
  const papers: SubjectPaper[] = [];
  let firstError: string | undefined;

  for (const bucketName of bucketsToRead) {
    const { data, error } = await supabase.storage.from(bucketName).list(folder, {
      limit: 200,
      sortBy: { column: 'created_at', order: 'desc' },
    });

    if (error) {
      if (!firstError) firstError = error.message;
      continue;
    }

    const allowAllFormats = subjectId.toLowerCase() === 'physical-education';
    for (const item of data || []) {
      const lowerName = item.name.toLowerCase();
      if (!allowAllFormats && !lowerName.endsWith('.pdf')) continue;
      if (allowAllFormats && (lowerName.endsWith('.keep') || item.name.startsWith('.'))) continue;
      const itemPath = `${folder}/${item.name}`;
      if (seenIds.has(itemPath)) continue;
      seenIds.add(itemPath);

      const extMatch = item.name.match(/(\.[a-zA-Z0-9]{1,10})$/);
      const fileExt = extMatch ? extMatch[1] : '.pdf';
      const base = extMatch ? item.name.slice(0, -fileExt.length) : item.name;
      const parts = base.split('__');
      let title = base.replace(/[_-]+/g, ' ');
      let year: string | undefined;

      if (parts.length >= 2) {
        const decoded = decodeMeta(parts[1]);
        if (decoded?.title) {
          title = decoded.title;
          year = decoded.year;
        }
      }

      const metaObj = (item.metadata && typeof item.metadata === 'object'
        ? (item.metadata as Record<string, unknown>)
        : null);
      const rawSize = metaObj && typeof metaObj.size === 'number' ? metaObj.size : undefined;
      const cleanTitle = stripPdfExtension(title);

      papers.push({
        id: itemPath,
        subjectId,
        category,
        title: cleanTitle,
        year,
        fileName: `${cleanTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}${fileExt}`,
        path: itemPath,
        bucket: bucketName,
        fileSize: rawSize,
        createdAt: item.created_at ?? undefined,
      });
    }
  }

  if (papers.length === 0 && firstError && bucketsToRead.length === 1) {
    return {
      ok: false,
      papers: [],
      error: sanitizeErrorMessage(firstError, 'Unable to load papers right now.'),
    };
  }

  papers.sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    return tb - ta;
  });

  return { ok: true, papers };
}

export async function uploadSubjectPaper(params: {
  subjectId: string;
  category: PaperCategory;
  title: string;
  year?: string;
  file: File;
}): Promise<{ ok: boolean; error?: string; compression?: PdfCompressionResult }> {
  if (!supabase) {
    return { ok: false, error: 'File service is currently unavailable.' };
  }

  const { file, subjectId, category, title, year } = params;
  const allowAllFormats = subjectId.toLowerCase() === 'physical-education';
  const isPdfCandidate =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf');

  let uploadFile: File = file;
  let compression: PdfCompressionResult | undefined;

  if (!allowAllFormats || isPdfCandidate) {
    const pdfCheck = await validatePdfFile(file);
    if (!pdfCheck.valid) {
      return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
    }
    compression = await compressPdfSmart(file, file.name);
    if (compression.ok) uploadFile = compression.file;
  } else if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty or corrupted.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: resolved.error };
  }

  const rawExtMatch = (file.name || '').match(/(\.[a-zA-Z0-9]{1,10})$/);
  const fileExt = allowAllFormats && !isPdfCandidate && rawExtMatch ? rawExtMatch[1].toLowerCase() : '.pdf';
  const baseName = stripPdfExtension(title.trim()) ||
    stripPdfExtension(file.name.replace(/\.[a-zA-Z0-9]{1,10}$/, '')) ||
    'Question Paper';

  const encoded = encodeMeta({
    title: baseName,
    year: year?.trim() || undefined,
  });
  const path = `${subjectId}/${category}/${Date.now()}__${encoded}${fileExt}`;
  const contentType = isPdfCandidate
    ? 'application/pdf'
    : file.type || 'application/octet-stream';

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, uploadFile, {
    contentType,
    upsert: false,
  });

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to upload file.') };
  }

  notifySubjectPapersChange();
  return { ok: true, compression };
}

export async function publishSubjectPaperFromDraft(params: {
  subjectId: string;
  category: PaperCategory;
  title: string;
  year?: string;
  draftPath: string;
  draftBucket: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'File service is currently unavailable.' };
  }
  const encoded = encodeMeta({
    title: params.title.trim(),
    year: params.year?.trim() || undefined,
  });
  const targetPath = `${params.subjectId}/${params.category}/${Date.now()}__${encoded}.pdf`;
  const { error: moveError } = await supabase.storage
    .from(params.draftBucket)
    .move(params.draftPath, targetPath);

  if (moveError) {
    const dl = await supabase.storage.from(params.draftBucket).download(params.draftPath);
    if (dl.error || !dl.data) {
      return {
        ok: false,
        error: sanitizeErrorMessage(moveError.message, 'Unable to publish draft PDF.'),
      };
    }
    const up = await supabase.storage
      .from(params.draftBucket)
      .upload(targetPath, dl.data, { contentType: 'application/pdf', upsert: false });
    if (up.error) {
      return {
        ok: false,
        error: sanitizeErrorMessage(up.error.message, 'Unable to publish draft PDF.'),
      };
    }
    await supabase.storage.from(params.draftBucket).remove([params.draftPath]);
  }

  notifySubjectPapersChange();
  return { ok: true };
}

export async function updateSubjectPaper(
  paper: SubjectPaper,
  params: { title: string; year?: string; file?: File | null }
): Promise<{ ok: boolean; error?: string; compression?: PdfCompressionResult }> {
  if (!supabase) {
    return { ok: false, error: 'File service is currently unavailable.' };
  }

  const cleanTitle =
    stripPdfExtension(params.title) ||
    (params.file ? stripPdfExtension(params.file.name) : '') ||
    stripPdfExtension(paper.fileName) ||
    stripPdfExtension(paper.title) ||
    'Question Paper';

  const allowAllFormats = paper.subjectId.toLowerCase() === 'physical-education';
  const existingExtMatch = (paper.path || '').match(/(\.[a-zA-Z0-9]{1,10})$/);
  const existingExt = existingExtMatch ? existingExtMatch[1].toLowerCase() : '.pdf';

  let compression: PdfCompressionResult | undefined;
  let uploadFile: File | null | undefined = params.file;
  let targetExt = existingExt;
  let targetContentType = 'application/pdf';

  if (params.file) {
    const isPdfCandidate =
      params.file.type === 'application/pdf' ||
      params.file.type === 'application/x-pdf' ||
      (params.file.name || '').toLowerCase().endsWith('.pdf');
    if (!allowAllFormats || isPdfCandidate) {
      const pdfCheck = await validatePdfFile(params.file);
      if (!pdfCheck.valid) {
        return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
      }
      compression = await compressPdfSmart(params.file, params.file.name);
      uploadFile = compression.ok ? compression.file : params.file;
      targetExt = '.pdf';
      targetContentType = 'application/pdf';
    } else if (params.file.size <= 0) {
      return { ok: false, error: 'Selected file is empty or corrupted.' };
    } else {
      const rawExtMatch = (params.file.name || '').match(/(\.[a-zA-Z0-9]{1,10})$/);
      targetExt = rawExtMatch ? rawExtMatch[1].toLowerCase() : '';
      targetContentType = params.file.type || 'application/octet-stream';
    }
  }

  const encoded = encodeMeta({
    title: cleanTitle,
    year: params.year?.trim() || undefined,
  });
  const newPath = `${paper.subjectId}/${paper.category}/${Date.now()}__${encoded}${targetExt}`;

  if (uploadFile) {
    const { error: upError } = await supabase.storage
      .from(paper.bucket)
      .upload(newPath, uploadFile, {
        contentType: targetContentType,
        upsert: false,
      });

    if (upError) {
      return {
        ok: false,
        error: sanitizeErrorMessage(upError.message, 'Unable to update file.'),
      };
    }

    if (paper.path && paper.path !== newPath) {
      await supabase.storage.from(paper.bucket).remove([paper.path]);
    }

    notifySubjectPapersChange();
    return { ok: true, compression };
  }

  if (paper.path !== newPath) {
    const { error: moveError } = await supabase.storage
      .from(paper.bucket)
      .move(paper.path, newPath);

    if (moveError) {
      const dl = await supabase.storage.from(paper.bucket).download(paper.path);
      if (dl.error || !dl.data) {
        return {
          ok: false,
          error: sanitizeErrorMessage(moveError.message, 'Unable to update paper title.'),
        };
      }
      const up = await supabase.storage
        .from(paper.bucket)
        .upload(newPath, dl.data, { contentType: 'application/pdf', upsert: false });
      if (up.error) {
        return {
          ok: false,
          error: sanitizeErrorMessage(up.error.message, 'Unable to update paper title.'),
        };
      }
      await supabase.storage.from(paper.bucket).remove([paper.path]);
    }
  }

  notifySubjectPapersChange();
  return { ok: true };
}

export async function deleteSubjectPaper(
  paper: SubjectPaper
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'File service is currently unavailable.' };
  }

  const { error } = await supabase.storage
    .from(paper.bucket)
    .remove([paper.path]);

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete PDF.') };
  }

  notifySubjectPapersChange();
  return { ok: true };
}

export async function getPaperViewUrl(
  paper: SubjectPaper,
  options?: { bypassCache?: boolean; preferBlob?: boolean }
): Promise<{ url: string | null; isImage?: boolean; error?: string }> {
  if (!supabase) {
    return { url: null, error: 'File service is currently unavailable.' };
  }

  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const resolved = await resolveStorageBucket();
  return resolveReliableStorageViewUrl({
    client: supabase,
    filePath: paper.path,
    candidateBuckets: [paper.bucket, resolved.bucket || '', ...CANDIDATE_BUCKETS],
    bypassCache: options?.bypassCache,
    preferBlob: options?.preferBlob,
  });
}

export async function downloadSubjectPaper(
  paper: SubjectPaper
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'File service is currently unavailable.' };
  }
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Downloading PDFs is disabled for students.' };
  }
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const { data, error } = await supabase.storage
    .from(paper.bucket)
    .download(paper.path);

  if (!error && data) {
    const objectUrl = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = paper.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return { ok: true };
  }

  const viewRes = await getPaperViewUrl(paper);
  if (viewRes.url) {
    try {
      const response = await fetch(viewRes.url);
      if (response.ok) {
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = paper.fileName;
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

  return { ok: false, error: error?.message || 'Unable to download PDF.' };
}

function isMissingTableOrColumnError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === '42703' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

function isMissingRpcOrTableError(message: string, code?: string): boolean {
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

export function normalizeMcqSubjectKey(subjectId: string): string {
  const lower = (subjectId || '').trim().toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, '');
  if (
    lower === 'book-keeping' ||
    lower === 'book keeping' ||
    lower === 'bk' ||
    lower === 'b.k.' ||
    lower === 'b.k' ||
    lower === 'book keeping & accountancy' ||
    lower.includes('book keeping') ||
    lower.includes('book-keeping') ||
    lower.includes('bookkeeping') ||
    compact === 'bookkeeping' ||
    compact === 'bk'
  ) {
    return 'book-keeping';
  }
  if (
    lower === 'economics' ||
    lower === 'eco' ||
    lower === 'econ' ||
    compact === 'eco' ||
    lower.includes('economic')
  ) {
    return 'economics';
  }
  if (
    lower === 'ocm' ||
    lower === 'oc' ||
    lower === 'o.c.' ||
    lower === 'o.c' ||
    lower === 'o.c.m.' ||
    lower === 'o.c.m' ||
    lower === 'organisation of commerce & management' ||
    lower === 'organisation of commerce and management' ||
    lower === 'organisation-of-commerce-and-management' ||
    lower.includes('organisation of commerce') ||
    lower.includes('organization of commerce') ||
    compact === 'ocm' ||
    compact === 'oc'
  ) {
    return 'ocm';
  }
  if (
    lower === 'sp' ||
    lower === 's.p.' ||
    lower === 's.p' ||
    lower === 'secretarial practice' ||
    lower === 'secretarial-practice' ||
    lower.includes('secretarial') ||
    compact === 'sp'
  ) {
    return 'sp';
  }
  if (lower === 'mathematics' || lower === 'maths' || lower === 'math') return 'mathematics';
  if (lower === 'english' || lower === 'eng') return 'english';
  if (
    lower === 'it' ||
    lower === 'i.t.' ||
    lower === 'i.t' ||
    lower === '99' ||
    lower === 'it-99' ||
    lower === 'fyjc-it' ||
    lower === 'hsc-it' ||
    lower === 'information technology' ||
    lower === 'information-technology' ||
    lower === 'info-tech' ||
    lower.includes('information tech') ||
    compact === 'it' ||
    compact === 'it99' ||
    compact === 'fyjcit' ||
    compact === 'hscit'
  ) {
    return 'it';
  }
  if (
    lower === 'physical-education' ||
    lower === 'physical education' ||
    lower === 'pe' ||
    lower === 'p.e.'
  ) {
    return 'physical-education';
  }
  return lower;
}

function parseCorrectIndexValue(raw: unknown, opts?: [string, string, string, string]): 0 | 1 | 2 | 3 | undefined {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 3) {
    return raw as 0 | 1 | 2 | 3;
  }
  if (typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  if (upper === 'A' || upper === 'OPTION A' || upper === '0') return 0;
  if (upper === 'B' || upper === 'OPTION B' || upper === '1') return 1;
  if (upper === 'C' || upper === 'OPTION C' || upper === '2') return 2;
  if (upper === 'D' || upper === 'OPTION D' || upper === '3') return 3;
  if (opts) {
    const lower = raw.trim().toLowerCase();
    const matchIdx = opts.findIndex((o) => o.trim().toLowerCase() === lower);
    if (matchIdx >= 0 && matchIdx <= 3) return matchIdx as 0 | 1 | 2 | 3;
  }
  return undefined;
}

export function normalizeMcqDifficulty(
  raw: unknown,
  orderOrIndex?: number
): McqDifficulty {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'easy') return 'Easy';
    if (clean === 'hard') return 'Hard';
    if (clean === 'medium') return 'Medium';
  }
  const slot =
    typeof orderOrIndex === 'number' && Number.isFinite(orderOrIndex) && orderOrIndex > 0
      ? ((Math.round(orderOrIndex) - 1) % 10) + 1
      : 0;
  if (slot === 1 || slot === 2 || slot === 6) return 'Easy';
  if (slot === 8 || slot === 9 || slot === 10) return 'Hard';
  return 'Medium';
}

export function computeMcqDifficultyBreakdown(
  questions: readonly McqQuestion[],
  questionResults: Record<string, McqQuestionSubmissionResult>,
  rawBreakdown?: unknown
): McqDifficultyBreakdown {
  if (questions.length > 0) {
    const breakdown: McqDifficultyBreakdown = {
      easy: { total: 0, correct: 0 },
      medium: { total: 0, correct: 0 },
      hard: { total: 0, correct: 0 },
    };

    questions.forEach((q, idx) => {
      const qRes = questionResults[q.id];
      const diff = normalizeMcqDifficulty(qRes?.difficulty || q.difficulty, idx + 1);
      const isCorrect = qRes?.isCorrect === true;
      if (diff === 'Easy') {
        breakdown.easy.total += 1;
        if (isCorrect) breakdown.easy.correct += 1;
      } else if (diff === 'Hard') {
        breakdown.hard.total += 1;
        if (isCorrect) breakdown.hard.correct += 1;
      } else {
        breakdown.medium.total += 1;
        if (isCorrect) breakdown.medium.correct += 1;
      }
    });

    return breakdown;
  }

  return parseDifficultyBreakdown(rawBreakdown);
}

function parseDifficultyBreakdown(raw: unknown): McqDifficultyBreakdown {
  const empty: McqDifficultyBreakdown = {
    easy: { total: 0, correct: 0 },
    medium: { total: 0, correct: 0 },
    hard: { total: 0, correct: 0 },
  };
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Record<string, unknown>;
  const readBucket = (key: string): McqDifficultyBucket => {
    const b = obj[key];
    if (!b || typeof b !== 'object') return { total: 0, correct: 0 };
    const rec = b as Record<string, unknown>;
    return {
      total: Math.max(0, Number(rec.total ?? 0) || 0),
      correct: Math.max(0, Number(rec.correct ?? 0) || 0),
    };
  };
  return {
    easy: readBucket('easy'),
    medium: readBucket('medium'),
    hard: readBucket('hard'),
  };
}

function groupMcqRows(rawRows: Record<string, unknown>[], subjectId?: string): McqTest[] {
  const normReq = subjectId ? normalizeMcqSubjectKey(subjectId) : '';
  const filteredRows = normReq
    ? rawRows.filter((row) => {
        const rowSubject =
          typeof row.subject_id === 'string' ? row.subject_id.trim() : '';
        return !rowSubject || normalizeMcqSubjectKey(rowSubject) === normReq;
      })
    : rawRows;

  if (filteredRows.length === 0) {
    return [];
  }

  const groups = new Map<string, McqTest>();
  let fallbackBatchIndex = 0;
  let lastBatchTimeMs = 0;
  let lastBatchKey = '';

  for (let i = 0; i < filteredRows.length; i++) {
    const row = filteredRows[i];
    const rowId = String(row.id ?? `mcq-${i}`);
    const rawQuestion =
      typeof row.question === 'string'
        ? row.question
        : typeof row.question_text === 'string'
        ? row.question_text
        : '';
    const questionText = rawQuestion.trim();
    if (!questionText) continue;

    const options: [string, string, string, string] = [
      typeof row.option_a === 'string' ? row.option_a : '',
      typeof row.option_b === 'string' ? row.option_b : '',
      typeof row.option_c === 'string' ? row.option_c : '',
      typeof row.option_d === 'string' ? row.option_d : '',
    ];
    const createdAt =
      typeof row.created_at === 'string'
        ? row.created_at
        : new Date().toISOString();

    const rowSubjectNorm =
      normalizeMcqSubjectKey(
        typeof row.subject_id === 'string' ? row.subject_id : ''
      ) ||
      normReq ||
      'english';
    const explicitGroupId =
      typeof row.test_group_id === 'string' ? row.test_group_id.trim() : '';
    const explicitTitle =
      typeof row.test_title === 'string' ? row.test_title.trim() : '';
    const explicitLimit =
      typeof row.time_limit_minutes === 'number' &&
      Number.isFinite(row.time_limit_minutes) &&
      row.time_limit_minutes > 0
        ? Math.round(row.time_limit_minutes)
        : 15;
    const isActive = row.is_active === false ? false : true;
    const correctIndex = parseCorrectIndexValue(row.correct_answer, options);
    const explanation =
      typeof row.explanation === 'string' ? row.explanation.trim() : '';

    let groupKey = explicitGroupId || explicitTitle;
    if (!groupKey) {
      const ts = Date.parse(createdAt);
      const safeTs = Number.isFinite(ts) ? ts : Date.now();
      if (!lastBatchKey || Math.abs(lastBatchTimeMs - safeTs) > 5000) {
        fallbackBatchIndex += 1;
        lastBatchKey = `batch-${fallbackBatchIndex}`;
      }
      lastBatchTimeMs = safeTs;
      groupKey = lastBatchKey;
    }

    const mapKey = normReq ? groupKey : `${rowSubjectNorm}::${groupKey}`;
    const existing = groups.get(mapKey);
    const orderNum =
      typeof row.question_order === 'number' && Number.isFinite(row.question_order)
        ? row.question_order
        : (existing ? existing.questions.length : 0) + 1;
    const difficulty = normalizeMcqDifficulty(row.difficulty, orderNum);

    const questionItem: McqQuestion = {
      id: rowId,
      question: questionText,
      options,
      difficulty,
      ...(correctIndex !== undefined ? { correctIndex } : {}),
      ...(explanation ? { explanation } : {}),
    };

    if (existing) {
      existing.questions.push(questionItem);
      if (!isActive) existing.isActive = false;
    } else {
      groups.set(mapKey, {
        id: groupKey,
        subjectId: rowSubjectNorm,
        title: explicitTitle || 'Online MCQ Test',
        timeLimitMinutes: explicitLimit,
        isActive,
        questions: [questionItem],
        createdAt,
      });
    }
  }

  const grouped = Array.from(groups.values());
  const getSubjectChapterOrder = (
    id: string
  ): { subject: string; ch: number } | null => {
    const match = /^(ocm|economics|sp|book-keeping)-ch(\d+)-mcq$/i.exec(id.trim());
    return match
      ? { subject: match[1].toLowerCase(), ch: Number(match[2]) }
      : null;
  };
  grouped.sort((a, b) => {
    const ordA = getSubjectChapterOrder(a.id);
    const ordB = getSubjectChapterOrder(b.id);
    if (ordA && ordB && ordA.subject === ordB.subject) {
      return ordA.ch - ordB.ch;
    }
    return 0;
  });
  return grouped;
}

interface ChapterSeedMcqTest {
  testGroupId: string;
  subjectId: string;
  testTitle: string;
  timeLimitMinutes: number;
  questions: {
    question: string;
    options: [string, string, string, string];
    correctAnswer: 'A' | 'B' | 'C' | 'D';
    difficulty?: McqDifficulty;
    explanation: string;
  }[];
}

interface ChapterSyncTarget {
  subjectKey: 'ocm' | 'economics' | 'sp' | 'book-keeping';
  storageKey: string;
  load: () => Promise<readonly ChapterSeedMcqTest[]>;
}

const CHAPTER_SYNC_TARGETS: readonly ChapterSyncTarget[] = [
  {
    subjectKey: 'ocm',
    storageKey: 'fyjc_ocm_ch5_8_seeded_v1',
    load: async () => {
      const mod = await import('../constants/ocmChapterMcqTests');
      return mod.OCM_CHAPTER_MCQ_TESTS;
    },
  },
  {
    subjectKey: 'economics',
    storageKey: 'fyjc_eco_ch6_10_seeded_v1',
    load: async () => {
      const mod = await import('../constants/economicsChapterMcqTests');
      return mod.ECONOMICS_CHAPTER_MCQ_TESTS;
    },
  },
  {
    subjectKey: 'sp',
    storageKey: 'fyjc_sp_ch7_12_seeded_v1',
    load: async () => {
      const mod = await import('../constants/spChapterMcqTests');
      return mod.SP_CHAPTER_MCQ_TESTS;
    },
  },
  {
    subjectKey: 'book-keeping',
    storageKey: 'fyjc_bk_ch7_8_seeded_v1',
    load: async () => {
      const mod = await import('../constants/bkChapterMcqTests');
      return mod.BK_CHAPTER_MCQ_TESTS;
    },
  },
];

const chapterSyncInFlightBySubject = new Map<string, Promise<boolean>>();
const DELETED_SEED_TESTS_STORAGE_KEY = 'fyjc_deleted_seed_mcq_ids_v1';

function readDeletedSeedTestIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DELETED_SEED_TESTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))
      : new Set();
  } catch {
    return new Set();
  }
}

function recordDeletedSeedTestId(testGroupId: string): void {
  if (typeof window === 'undefined' || !testGroupId.trim()) return;
  try {
    const current = readDeletedSeedTestIds();
    current.add(testGroupId.trim());
    window.localStorage.setItem(
      DELETED_SEED_TESTS_STORAGE_KEY,
      JSON.stringify(Array.from(current))
    );
  } catch {
    // Ignore storage errors
  }
}

async function ensureSubjectChapterMcqTestsSynced(
  client: SupabaseClient,
  existingTests: McqTest[],
  target: ChapterSyncTarget
): Promise<boolean> {
  const inFlight = chapterSyncInFlightBySubject.get(target.subjectKey);
  if (inFlight) {
    return inFlight;
  }

  const syncPromise = (async () => {
    try {
      const seedTests = await target.load();
      const deletedSeedIds = readDeletedSeedTestIds();
      const existingIds = new Set(existingTests.map((t) => t.id.trim()));
      const existingTitles = new Set(
        existingTests
          .filter((t) => normalizeMcqSubjectKey(t.subjectId) === target.subjectKey)
          .map((t) => t.title.trim().toLowerCase())
      );

      const missingTests = seedTests.filter(
        (seed) =>
          !deletedSeedIds.has(seed.testGroupId) &&
          !existingIds.has(seed.testGroupId) &&
          !existingTitles.has(seed.testTitle.trim().toLowerCase())
      );

      if (missingTests.length === 0) {
        return false;
      }

      let insertedAny = false;

      // Save in reverse chapter order so created_at desc places chapters in ascending order naturally
      for (const seed of [...missingTests].reverse()) {
        const rpcQuestions = seed.questions.map((q, qIdx) => ({
          question: q.question,
          option_a: q.options[0],
          option_b: q.options[1],
          option_c: q.options[2],
          option_d: q.options[3],
          correct_answer: q.correctAnswer,
          difficulty: normalizeMcqDifficulty(q.difficulty, qIdx + 1),
          explanation: q.explanation,
        }));

        const rpcRes = await client.rpc('admin_save_mcq_test', {
          p_test_group_id: seed.testGroupId,
          p_subject_id: seed.subjectId,
          p_test_title: seed.testTitle,
          p_time_limit_minutes: seed.timeLimitMinutes,
          p_is_active: true,
          p_questions: rpcQuestions,
        });

        if (!rpcRes.error) {
          insertedAny = true;
          continue;
        }

        if (
          isMissingRpcOrTableError(
            rpcRes.error.message,
            (rpcRes.error as { code?: string }).code
          )
        ) {
          const fullRows = seed.questions.map((q) => ({
            subject_id: seed.subjectId,
            test_group_id: seed.testGroupId,
            test_title: seed.testTitle,
            time_limit_minutes: seed.timeLimitMinutes,
            is_active: true,
            question: q.question,
            option_a: q.options[0],
            option_b: q.options[1],
            option_c: q.options[2],
            option_d: q.options[3],
            correct_answer: q.correctAnswer,
            explanation: q.explanation,
          }));

          const qTableRows = seed.questions.map((q, qIdx) => ({
            test_group_id: seed.testGroupId,
            subject_id: seed.subjectId,
            test_title: seed.testTitle,
            time_limit_minutes: seed.timeLimitMinutes,
            is_active: true,
            question_order: qIdx + 1,
            question_text: q.question,
            option_a: q.options[0],
            option_b: q.options[1],
            option_c: q.options[2],
            option_d: q.options[3],
            correct_answer: q.correctAnswer,
            explanation: q.explanation,
          }));

          const qInsRes = await client.from('mcq_questions').insert(qTableRows);
          if (!qInsRes.error) {
            insertedAny = true;
          }

          const insRes = await client.from('mcq_tests').insert(fullRows);
          if (!insRes.error) {
            insertedAny = true;
            continue;
          }
          if (
            isMissingTableOrColumnError(
              insRes.error.message,
              (insRes.error as { code?: string }).code
            )
          ) {
            const coreRows = fullRows.map(
              ({ is_active: _omitActive, explanation: _omitExpl, ...rest }) => rest
            );
            const coreRes = await client.from('mcq_tests').insert(coreRows);
            if (!coreRes.error) {
              insertedAny = true;
              continue;
            }
          }
        }
      }

      if (insertedAny) {
        notifyMcqTestsChange();
      }
      return insertedAny;
    } catch {
      return false;
    } finally {
      chapterSyncInFlightBySubject.delete(target.subjectKey);
    }
  })();

  chapterSyncInFlightBySubject.set(target.subjectKey, syncPromise);
  return syncPromise;
}

async function syncMissingChapterTestsIfAdmin(
  client: SupabaseClient,
  normalizedSubject: string,
  existingTests: McqTest[]
): Promise<boolean> {
  const targets = CHAPTER_SYNC_TARGETS.filter(
    (target) => !normalizedSubject || target.subjectKey === normalizedSubject
  );
  if (targets.length === 0) return false;
  let insertedAny = false;
  for (const target of targets) {
    const synced = await ensureSubjectChapterMcqTestsSynced(
      client,
      existingTests,
      target
    );
    if (synced) insertedAny = true;
  }
  return insertedAny;
}

let backgroundAdminMcqSyncPromise: Promise<void> | null = null;
export function syncAllChapterMcqTestsForAdmin(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (backgroundAdminMcqSyncPromise) return backgroundAdminMcqSyncPromise;
  backgroundAdminMcqSyncPromise = fetchMcqTests('', { isAdmin: true })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      backgroundAdminMcqSyncPromise = null;
    });
  return backgroundAdminMcqSyncPromise;
}

export async function fetchMcqTests(
  subjectId: string,
  clientOrOptions?:
    | SupabaseClient
    | null
    | { clientOverride?: SupabaseClient | null; isAdmin?: boolean }
): Promise<{ ok: boolean; tests: McqTest[]; error?: string }> {
  const isOptionsObj =
    clientOrOptions &&
    typeof clientOrOptions === 'object' &&
    ('isAdmin' in clientOrOptions || 'clientOverride' in clientOrOptions);

  const client = isOptionsObj
    ? clientOrOptions.clientOverride !== undefined
      ? clientOrOptions.clientOverride
      : supabase
    : clientOrOptions !== undefined
    ? (clientOrOptions as SupabaseClient | null)
    : supabase;

  const isAdmin = isOptionsObj ? Boolean(clientOrOptions.isAdmin) : false;

  if (!client) {
    return { ok: true, tests: [] };
  }

  const { data: sessionData, error: sessionErr } = await client.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, tests: [] };
  }

  const normalizedSubject = subjectId
    ? normalizeMcqSubjectKey(subjectId) || subjectId
    : '';

  if (isAdmin) {
    const adminRpc = await client.rpc('get_admin_mcq_tests', {
      p_subject_id: normalizedSubject || null,
    });
    if (!adminRpc.error) {
      const rows = (Array.isArray(adminRpc.data) ? adminRpc.data : []) as Record<string, unknown>[];
      const grouped = groupMcqRows(rows, normalizedSubject);
      const synced = await syncMissingChapterTestsIfAdmin(
        client,
        normalizedSubject,
        grouped
      );
      if (synced) {
        const refreshedRpc = await client.rpc('get_admin_mcq_tests', {
          p_subject_id: normalizedSubject || null,
        });
        if (!refreshedRpc.error) {
          const refreshedRows = (
            Array.isArray(refreshedRpc.data) ? refreshedRpc.data : []
          ) as Record<string, unknown>[];
          return { ok: true, tests: groupMcqRows(refreshedRows, normalizedSubject) };
        }
      }
      return { ok: true, tests: grouped };
    }
    if (!isMissingRpcOrTableError(adminRpc.error.message, (adminRpc.error as { code?: string }).code)) {
      if (import.meta.env.DEV) {
        console.warn('[McqTests] Admin RPC fallback:', adminRpc.error.message);
      }
    }
  }

  const { data, error } = await client.rpc('get_student_mcq_tests', {
    p_subject_id: normalizedSubject || null,
  });

  if (error) {
    if (isMissingRpcOrTableError(error.message, (error as { code?: string }).code)) {
      const selectCols = isAdmin
        ? 'id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, created_at'
        : 'id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, created_at';

      const direct = await client
        .from('mcq_tests')
        .select(selectCols)
        .order('created_at', { ascending: false });

      if (direct.error) {
        if (import.meta.env.DEV) {
          console.warn('[McqTests] Direct fallback failed:', direct.error.message);
        }
        return { ok: true, tests: [] };
      }
      const directRows = (Array.isArray(direct.data) ? direct.data : []) as unknown as Record<string, unknown>[];
      const filteredActive = isAdmin
        ? directRows
        : directRows.filter((r) => r.is_active !== false);
      const grouped = groupMcqRows(filteredActive, normalizedSubject);
      if (isAdmin) {
        const synced = await syncMissingChapterTestsIfAdmin(
          client,
          normalizedSubject,
          grouped
        );
        if (synced) {
          const refreshedDirect = await client
            .from('mcq_tests')
            .select(selectCols)
            .order('created_at', { ascending: false });
          if (!refreshedDirect.error) {
            const refreshedRows = (
              Array.isArray(refreshedDirect.data) ? refreshedDirect.data : []
            ) as unknown as Record<string, unknown>[];
            return { ok: true, tests: groupMcqRows(refreshedRows, normalizedSubject) };
          }
        }
      }
      return { ok: true, tests: grouped };
    }
    return {
      ok: false,
      tests: [],
      error: sanitizeErrorMessage(error.message, 'Unable to load MCQ tests.'),
    };
  }

  const rawRows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return { ok: true, tests: groupMcqRows(rawRows, normalizedSubject) };
}

export async function fetchAllMcqTests(options?: {
  isAdmin?: boolean;
  clientOverride?: SupabaseClient | null;
}): Promise<{ ok: boolean; tests: McqTest[]; error?: string }> {
  return fetchMcqTests('', options);
}

export async function submitMcqTest(
  params: {
    subjectId: string;
    test: McqTest;
    selectedAnswers: Record<string, number>;
    timeTakenSeconds?: number;
  },
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; result?: McqSubmissionResult; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: false, error: 'Unable to connect right now. Please refresh and try again.' };
  }

  const sanitizedAnswers: Record<string, number> = {};
  for (const q of params.test.questions) {
    const val = params.selectedAnswers[q.id];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3) {
      sanitizedAnswers[q.id] = val;
    }
  }

  const attemptedCount = Object.keys(sanitizedAnswers).length;
  const timeTakenSeconds = Math.max(0, Math.round(params.timeTakenSeconds ?? 0));

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const questionIds = params.test.questions
    .map((q) => q.id)
    .filter((id) => uuidRegex.test(id));

  let { data, error } = await client.rpc('submit_mcq_test', {
    p_subject_id: params.subjectId,
    p_test_id: params.test.id,
    p_answers: sanitizedAnswers,
    p_question_ids: questionIds.length > 0 ? questionIds : null,
    p_time_taken_seconds: timeTakenSeconds,
  });

  // Backward-compatible 4-arg fallback if Phase 8 SQL isn't applied yet
  if (
    error &&
    isMissingRpcOrTableError(error.message, (error as { code?: string }).code)
  ) {
    const legacyCall = await client.rpc('submit_mcq_test', {
      p_subject_id: params.subjectId,
      p_test_id: params.test.id,
      p_answers: sanitizedAnswers,
      p_question_ids: questionIds.length > 0 ? questionIds : null,
    });
    data = legacyCall.data;
    error = legacyCall.error;
  }

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to submit test right now. Please try again.'),
    };
  }

  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Invalid grading response received.' };
  }

  const payload = data as Record<string, unknown>;
  const rawResults =
    payload.question_results && typeof payload.question_results === 'object'
      ? (payload.question_results as Record<string, unknown>)
      : {};

  const questionResults: Record<string, McqQuestionSubmissionResult> = {};
  for (const [qId, item] of Object.entries(rawResults)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawCorrectIdx = Number(rec.correct_index);
    const correctIndex: 0 | 1 | 2 | 3 =
      rawCorrectIdx === 1 || rawCorrectIdx === 2 || rawCorrectIdx === 3
        ? rawCorrectIdx
        : 0;
    const rawChosen = rec.chosen_index;
    const chosenIndex =
      typeof rawChosen === 'number' && Number.isInteger(rawChosen)
        ? rawChosen
        : null;
    const serverExplanation =
      typeof rec.explanation === 'string' && rec.explanation.trim()
        ? rec.explanation.trim()
        : undefined;
    const localIdx = params.test.questions.findIndex((q) => q.id === qId);
    const localQ = localIdx >= 0 ? params.test.questions[localIdx] : undefined;
    const difficulty = normalizeMcqDifficulty(
      rec.difficulty || localQ?.difficulty,
      localIdx >= 0 ? localIdx + 1 : undefined
    );
    questionResults[qId] = {
      chosenIndex,
      correctIndex,
      isCorrect: rec.is_correct === true,
      difficulty,
      explanation: serverExplanation || localQ?.explanation,
    };
  }

  const total =
    typeof payload.total === 'number' && Number.isFinite(payload.total)
      ? payload.total
      : params.test.questions.length;
  const attempted =
    typeof payload.attempted === 'number' && Number.isFinite(payload.attempted)
      ? payload.attempted
      : attemptedCount;
  const correct =
    typeof payload.correct === 'number' && Number.isFinite(payload.correct)
      ? payload.correct
      : 0;
  const wrong =
    typeof payload.wrong === 'number' && Number.isFinite(payload.wrong)
      ? payload.wrong
      : Math.max(0, attempted - correct);
  const percent =
    typeof payload.percent === 'number' && Number.isFinite(payload.percent)
      ? payload.percent
      : total > 0
      ? Math.round((correct / total) * 100)
      : 0;
  const passed =
    typeof payload.passed === 'boolean' ? payload.passed : percent >= 40;
  const finalTimeTaken =
    typeof payload.time_taken_seconds === 'number' &&
    Number.isFinite(payload.time_taken_seconds)
      ? payload.time_taken_seconds
      : timeTakenSeconds;

  const difficultyBreakdown = computeMcqDifficultyBreakdown(
    params.test.questions,
    questionResults,
    payload.difficulty_breakdown
  );

  notifyMcqTestsChange();

  return {
    ok: true,
    result: {
      correct,
      wrong,
      attempted,
      total,
      percent,
      passed,
      timeTakenSeconds: finalTimeTaken,
      attemptedAt:
        typeof payload.attempted_at === 'string' ? payload.attempted_at : undefined,
      duplicateSuppressed: payload.duplicate_suppressed === true,
      alreadyAttempted:
        payload.already_attempted === true || payload.duplicate_suppressed === true,
      difficultyBreakdown,
      questionResults,
    },
  };
}

export async function createMcqTest(params: {
  subjectId: string;
  title: string;
  timeLimitMinutes: number;
  questions: McqQuestion[];
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Database connection is not ready.' };
  }

  const groupId = `test-${Date.now()}`;
  const cleanTitle = params.title.trim();
  const cleanLimit = Math.max(1, Math.round(params.timeLimitMinutes));
  const normSubject = normalizeMcqSubjectKey(params.subjectId) || params.subjectId;
  const letters = ['A', 'B', 'C', 'D'] as const;

  const rpcQuestions = params.questions.map((q, qIdx) => ({
    question: q.question.trim(),
    option_a: q.options[0].trim(),
    option_b: q.options[1].trim(),
    option_c: q.options[2].trim(),
    option_d: q.options[3].trim(),
    correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
    difficulty: normalizeMcqDifficulty(q.difficulty, qIdx + 1),
    explanation: (q.explanation || '').trim(),
  }));

  const rpcRes = await supabase.rpc('admin_save_mcq_test', {
    p_test_group_id: groupId,
    p_subject_id: normSubject,
    p_test_title: cleanTitle,
    p_time_limit_minutes: cleanLimit,
    p_is_active: true,
    p_questions: rpcQuestions,
  });

  if (!rpcRes.error) {
    notifyMcqTestsChange();
    return { ok: true };
  }

  if (!isMissingRpcOrTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    return { ok: false, error: sanitizeErrorMessage(rpcRes.error.message, 'Unable to save MCQ test.') };
  }

  // Fallback for pre-Phase-8 databases
  const fullRows = params.questions.map((q) => ({
    subject_id: normSubject,
    test_group_id: groupId,
    test_title: cleanTitle,
    time_limit_minutes: cleanLimit,
    is_active: true,
    question: q.question.trim(),
    option_a: q.options[0].trim(),
    option_b: q.options[1].trim(),
    option_c: q.options[2].trim(),
    option_d: q.options[3].trim(),
    correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
  }));

  const { error } = await supabase.from('mcq_tests').insert(fullRows);

  if (error) {
    if (isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      const coreRows = fullRows.map(({ is_active: _omit, ...rest }) => rest);
      const { error: fallbackError } = await supabase
        .from('mcq_tests')
        .insert(coreRows);

      if (fallbackError) {
        return { ok: false, error: sanitizeErrorMessage(fallbackError.message, 'Unable to save MCQ test.') };
      }

      notifyMcqTestsChange();
      return { ok: true };
    }

    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save MCQ test.') };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

export async function updateMcqTest(params: {
  existingTest: McqTest;
  subjectId: string;
  title: string;
  timeLimitMinutes: number;
  questions: McqQuestion[];
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Database connection is not ready.' };
  }

  const cleanTitle = params.title.trim();
  const cleanLimit = Math.max(1, Math.round(params.timeLimitMinutes));
  const normSubject = normalizeMcqSubjectKey(params.subjectId) || params.subjectId;
  const letters = ['A', 'B', 'C', 'D'] as const;
  const groupId = params.existingTest.id.startsWith('batch-')
    ? `test-${Date.now()}`
    : params.existingTest.id;

  const rpcQuestions = params.questions.map((q, qIdx) => ({
    question: q.question.trim(),
    option_a: q.options[0].trim(),
    option_b: q.options[1].trim(),
    option_c: q.options[2].trim(),
    option_d: q.options[3].trim(),
    correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
    difficulty: normalizeMcqDifficulty(q.difficulty, qIdx + 1),
    explanation: (q.explanation || '').trim(),
  }));

  const rpcRes = await supabase.rpc('admin_save_mcq_test', {
    p_test_group_id: groupId,
    p_subject_id: normSubject,
    p_test_title: cleanTitle,
    p_time_limit_minutes: cleanLimit,
    p_is_active: params.existingTest.isActive,
    p_questions: rpcQuestions,
  });

  if (!rpcRes.error) {
    notifyMcqTestsChange();
    return { ok: true };
  }

  if (!isMissingRpcOrTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    return { ok: false, error: sanitizeErrorMessage(rpcRes.error.message, 'Unable to update MCQ test.') };
  }

  // Fallback for pre-Phase-8 databases
  const oldIds = params.existingTest.questions.map((q) => q.id).filter(Boolean);
  if (oldIds.length > 0) {
    const { error: delErr } = await supabase
      .from('mcq_tests')
      .delete()
      .in('id', oldIds);
    if (delErr) {
      return { ok: false, error: sanitizeErrorMessage(delErr.message, 'Unable to update MCQ test.') };
    }
  }

  const newRows = params.questions.map((q) => ({
    subject_id: normSubject,
    test_group_id: groupId,
    test_title: cleanTitle,
    time_limit_minutes: cleanLimit,
    is_active: params.existingTest.isActive,
    question: q.question.trim(),
    option_a: q.options[0].trim(),
    option_b: q.options[1].trim(),
    option_c: q.options[2].trim(),
    option_d: q.options[3].trim(),
    correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
  }));

  const { error } = await supabase.from('mcq_tests').insert(newRows);
  if (error) {
    if (isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      const fallbackRows = newRows.map(({ is_active: _omit, ...rest }) => rest);
      const { error: fbErr } = await supabase.from('mcq_tests').insert(fallbackRows);
      if (fbErr) return { ok: false, error: sanitizeErrorMessage(fbErr.message, 'Unable to update MCQ test.') };
      notifyMcqTestsChange();
      return { ok: true };
    }
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update MCQ test.') };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

export async function toggleMcqTestActive(
  test: McqTest,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Database connection is not ready.' };
  }
  const ids = test.questions.map((q) => q.id).filter(Boolean);
  if (ids.length === 0) return { ok: true };

  // Sync mcq_questions if present
  const qRes = await supabase
    .from('mcq_questions')
    .update({ is_active: nextActive })
    .in('id', ids);

  const { error } = await supabase
    .from('mcq_tests')
    .update({ is_active: nextActive, is_published: nextActive })
    .in('id', ids);

  if (error && qRes.error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update test status.') };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

export async function deleteMcqTest(
  test: McqTest
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Database connection is not ready.' };
  }

  const ids = test.questions.map((q) => q.id).filter(Boolean);

  const rpcRes = await supabase.rpc('admin_delete_mcq_test', {
    p_test_group_id: test.id,
    p_question_ids: ids.length > 0 ? ids : null,
  });

  if (!rpcRes.error) {
    recordDeletedSeedTestId(test.id);
    notifyMcqTestsChange();
    return { ok: true };
  }

  if (!isMissingRpcOrTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)) {
    return { ok: false, error: sanitizeErrorMessage(rpcRes.error.message, 'Unable to delete MCQ test.') };
  }

  if (ids.length === 0) {
    return { ok: true };
  }

  const { error } = await supabase.from('mcq_tests').delete().in('id', ids);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete MCQ test.') };
  }

  recordDeletedSeedTestId(test.id);
  notifyMcqTestsChange();
  return { ok: true };
}

export function subscribeMcqTests(onUpdate: () => void): () => void {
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
    .channel(`mcq-tests-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mcq_tests' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mcq_questions' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mcq_results' },
      trigger
    )
    .subscribe();

  window.addEventListener(MCQ_EVENT, trigger);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(MCQ_EVENT, trigger);
    void client.removeChannel(channel);
  };
}

function normalizeQuestionResultsMap(
  raw: unknown
): Record<string, McqQuestionSubmissionResult> {
  const out: Record<string, McqQuestionSubmissionResult> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [qId, item] of Object.entries(raw as Record<string, unknown>)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawCorrectIdx = Number(rec.correct_index);
    const correctIndex: 0 | 1 | 2 | 3 =
      rawCorrectIdx === 1 || rawCorrectIdx === 2 || rawCorrectIdx === 3
        ? rawCorrectIdx
        : 0;
    const rawChosen = rec.chosen_index;
    const chosenIndex =
      typeof rawChosen === 'number' && Number.isInteger(rawChosen)
        ? rawChosen
        : null;
    out[qId] = {
      chosenIndex,
      correctIndex,
      isCorrect: rec.is_correct === true,
      difficulty:
        typeof rec.difficulty === 'string'
          ? normalizeMcqDifficulty(rec.difficulty)
          : undefined,
      explanation:
        typeof rec.explanation === 'string' && rec.explanation.trim()
          ? rec.explanation.trim()
          : undefined,
    };
  }
  return out;
}

export async function fetchStudentMcqAttempts(
  subjectId?: string,
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; attempts: McqAttemptRecord[]; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: true, attempts: [] };
  }

  const { data: sessionData, error: sessionErr } = await client.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, attempts: [] };
  }

  const { data, error } = await client.rpc('get_student_mcq_attempts', {
    p_subject_id: subjectId ? subjectId.trim() : null,
  });

  if (error) {
    if (isMissingRpcOrTableError(error.message, (error as { code?: string }).code)) {
      return { ok: true, attempts: [] };
    }
    return { ok: false, attempts: [], error: error.message };
  }

  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  const attempts: McqAttemptRecord[] = rows.map((row) => ({
    id: String(row.id ?? ''),
    studentId: String(row.student_id ?? ''),
    studentName:
      typeof row.student_name === 'string' && row.student_name.trim()
        ? row.student_name.trim()
        : 'Student',
    studentEmail:
      typeof row.student_email === 'string' ? row.student_email.trim() : '',
    subjectId: typeof row.subject_id === 'string' ? row.subject_id.trim() : '',
    testKey: typeof row.test_key === 'string' ? row.test_key.trim() : '',
    testTitle:
      typeof row.test_title === 'string' && row.test_title.trim()
        ? row.test_title.trim()
        : 'Online MCQ Test',
    marksObtained: Number(row.marks_obtained ?? 0),
    totalMarks: Math.max(1, Number(row.total_marks ?? 1)),
    percent: Math.max(0, Math.min(100, Number(row.percent ?? 0))),
    questionResults: normalizeQuestionResultsMap(row.question_results),
    submittedAt:
      typeof row.submitted_at === 'string'
        ? row.submitted_at
        : new Date().toISOString(),
  }));

  return { ok: true, attempts };
}

export async function fetchAllMcqResults(
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; results: McqResultRecord[]; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: true, results: [] };
  }

  const rpcRes = await client.rpc('get_admin_mcq_results');
  if (!rpcRes.error) {
    const rows = (Array.isArray(rpcRes.data) ? rpcRes.data : []) as Record<string, unknown>[];
    const results: McqResultRecord[] = rows.map((row) => {
      const totalQ = Math.max(1, Number(row.total_questions ?? 1));
      const correctCount = Math.max(0, Number(row.correct_count ?? 0));
      const attemptedCount = Math.max(0, Number(row.attempted_count ?? 0));
      const wrongCount = Math.max(0, Number(row.wrong_count ?? 0));
      const scorePercent = Math.max(0, Math.min(100, Number(row.score_percent ?? 0)));
      return {
        id: String(row.id ?? ''),
        studentId: String(row.student_id ?? ''),
        studentName:
          typeof row.student_name === 'string' && row.student_name.trim()
            ? row.student_name.trim()
            : 'Student',
        studentEmail:
          typeof row.student_email === 'string' ? row.student_email.trim() : '',
        division:
          typeof row.division === 'string' && row.division.trim()
            ? row.division.trim()
            : '-',
        rollNo:
          typeof row.roll_no === 'string' && row.roll_no.trim()
            ? row.roll_no.trim()
            : '-',
        subjectId: typeof row.subject_id === 'string' ? row.subject_id.trim() : '',
        testKey: typeof row.test_key === 'string' ? row.test_key.trim() : '',
        testTitle:
          typeof row.test_title === 'string' && row.test_title.trim()
            ? row.test_title.trim()
            : 'Online MCQ Test',
        totalQuestions: totalQ,
        attemptedCount,
        correctCount,
        wrongCount,
        scorePercent,
        passed: row.passed === true || scorePercent >= 40,
        timeTakenSeconds: Math.max(0, Number(row.time_taken_seconds ?? 0)),
        submittedAt:
          typeof row.submitted_at === 'string'
            ? row.submitted_at
            : new Date().toISOString(),
      };
    });

    if (results.length > 0) {
      return { ok: true, results };
    }
  }

  // Fallback to legacy mcq_test_attempts if mcq_results RPC is empty or not migrated yet
  const attemptsRes = await fetchStudentMcqAttempts(undefined, client);
  if (!attemptsRes.ok) {
    return { ok: false, results: [], error: attemptsRes.error };
  }

  const mapped: McqResultRecord[] = attemptsRes.attempts.map((a) => ({
    id: a.id,
    studentId: a.studentId,
    studentName: a.studentName,
    studentEmail: a.studentEmail,
    division: '-',
    rollNo: '-',
    subjectId: a.subjectId,
    testKey: a.testKey,
    testTitle: a.testTitle,
    totalQuestions: a.totalMarks,
    attemptedCount: a.totalMarks,
    correctCount: a.marksObtained,
    wrongCount: Math.max(0, a.totalMarks - a.marksObtained),
    scorePercent: a.percent,
    passed: a.percent >= 40,
    timeTakenSeconds: 0,
    submittedAt: a.submittedAt,
  }));

  return { ok: true, results: mapped };
}

export async function fetchMyMcqAttempts(
  clientOverride?: SupabaseClient | null
): Promise<{
  ok: boolean;
  attemptsByTestKey: Record<string, StudentMcqLockRecord>;
  error?: string;
}> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: true, attemptsByTestKey: {} };
  }

  const { data: sessionData, error: sessionErr } = await client.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return { ok: true, attemptsByTestKey: {} };
  }

  const out: Record<string, StudentMcqLockRecord> = {};
  const mapRowToLock = (row: Record<string, unknown>): StudentMcqLockRecord => {
    const totalQuestions = Math.max(1, Number(row.total_questions ?? row.total_marks ?? 1));
    const correctCount = Math.max(0, Number(row.correct_count ?? row.marks_obtained ?? 0));
    const attemptedCount = Math.max(0, Number(row.attempted_count ?? totalQuestions));
    const wrongCount = Math.max(
      0,
      Number(row.wrong_count ?? Math.max(0, attemptedCount - correctCount))
    );
    const scorePercent = Math.max(
      0,
      Math.min(100, Number(row.score_percent ?? row.percent ?? 0))
    );
    return {
      testKey: typeof row.test_key === 'string' ? row.test_key.trim() : '',
      subjectId: typeof row.subject_id === 'string' ? row.subject_id.trim() : '',
      testTitle:
        typeof row.test_title === 'string' && row.test_title.trim()
          ? row.test_title.trim()
          : 'Online MCQ Test',
      totalQuestions,
      attemptedCount,
      correctCount,
      wrongCount,
      scorePercent,
      passed: row.passed === true || scorePercent >= 40,
      timeTakenSeconds: Math.max(0, Number(row.time_taken_seconds ?? 0)),
      difficultyBreakdown: row.difficulty_breakdown
        ? parseDifficultyBreakdown(row.difficulty_breakdown)
        : undefined,
      questionResults: normalizeQuestionResultsMap(row.question_results),
      attempted: row.attempted !== false,
      attemptedAt:
        typeof row.attempted_at === 'string'
          ? row.attempted_at
          : typeof row.submitted_at === 'string'
          ? row.submitted_at
          : new Date().toISOString(),
    };
  };

  const rpcRes = await client.rpc('get_my_mcq_attempts');
  if (!rpcRes.error) {
    const rows = (Array.isArray(rpcRes.data) ? rpcRes.data : []) as Record<string, unknown>[];
    for (const row of rows) {
      const rec = mapRowToLock(row);
      if (rec.testKey) out[rec.testKey] = rec;
    }
    return { ok: true, attemptsByTestKey: out };
  }

  // Fallback for pre-Phase-9 DB: read mcq_results directly (RLS scopes to auth.uid())
  const { data: userData } = await client.auth.getUser();
  const uid = userData?.user?.id;
  if (uid) {
    const directRes = await client
      .from('mcq_results')
      .select(
        'test_key, subject_id, test_title, total_questions, attempted_count, correct_count, wrong_count, score_percent, passed, time_taken_seconds, question_results, submitted_at'
      )
      .eq('student_id', uid);

    if (!directRes.error && Array.isArray(directRes.data)) {
      for (const row of directRes.data as unknown as Record<string, unknown>[]) {
        const rec = mapRowToLock(row);
        if (rec.testKey && !out[rec.testKey]) {
          out[rec.testKey] = rec;
        }
      }
    }
  }

  // Also check legacy mcq_test_attempts via get_student_mcq_attempts
  const legacyRes = await fetchStudentMcqAttempts(undefined, client);
  if (legacyRes.ok) {
    for (const a of legacyRes.attempts) {
      if (uid && a.studentId && a.studentId !== uid) continue;
      if (!a.testKey || out[a.testKey]) continue;
      out[a.testKey] = {
        testKey: a.testKey,
        subjectId: a.subjectId,
        testTitle: a.testTitle,
        totalQuestions: a.totalMarks,
        attemptedCount: a.totalMarks,
        correctCount: a.marksObtained,
        wrongCount: Math.max(0, a.totalMarks - a.marksObtained),
        scorePercent: a.percent,
        passed: a.percent >= 40,
        timeTakenSeconds: 0,
        questionResults: a.questionResults,
        attempted: true,
        attemptedAt: a.submittedAt,
      };
    }
  }

  return { ok: true, attemptsByTestKey: out };
}

export async function checkStudentMcqAttempt(
  testId: string,
  _subjectId?: string,
  clientOverride?: SupabaseClient | null
): Promise<{
  ok: boolean;
  attempted: boolean;
  record?: StudentMcqLockRecord;
  error?: string;
}> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  const cleanTestId = testId.trim();
  if (!client || !cleanTestId) {
    return { ok: false, attempted: false, error: 'Unable to verify test status right now.' };
  }

  const rpcRes = await client.rpc('check_student_mcq_attempt', {
    p_test_id: cleanTestId,
  });

  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const payload = rpcRes.data as Record<string, unknown>;
    if (payload.attempted !== true) {
      return { ok: true, attempted: false };
    }
    const totalQuestions = Math.max(1, Number(payload.total ?? 1));
    const correctCount = Math.max(0, Number(payload.correct ?? 0));
    const attemptedCount = Math.max(0, Number(payload.attempted_count ?? totalQuestions));
    const wrongCount = Math.max(
      0,
      Number(payload.wrong ?? Math.max(0, attemptedCount - correctCount))
    );
    const scorePercent = Math.max(0, Math.min(100, Number(payload.percent ?? 0)));
    return {
      ok: true,
      attempted: true,
      record: {
        testKey: cleanTestId,
        subjectId: typeof payload.subject_id === 'string' ? payload.subject_id : '',
        testTitle:
          typeof payload.test_title === 'string' && payload.test_title.trim()
            ? payload.test_title.trim()
            : 'Online MCQ Test',
        totalQuestions,
        attemptedCount,
        correctCount,
        wrongCount,
        scorePercent,
        passed: payload.passed === true || scorePercent >= 40,
        timeTakenSeconds: Math.max(0, Number(payload.time_taken_seconds ?? 0)),
        difficultyBreakdown: payload.difficulty_breakdown
          ? parseDifficultyBreakdown(payload.difficulty_breakdown)
          : undefined,
        questionResults: normalizeQuestionResultsMap(payload.question_results),
        attempted: true,
        attemptedAt:
          typeof payload.attempted_at === 'string'
            ? payload.attempted_at
            : new Date().toISOString(),
      },
    };
  }

  if (
    rpcRes.error &&
    !isMissingRpcOrTableError(rpcRes.error.message, (rpcRes.error as { code?: string }).code)
  ) {
    return {
      ok: false,
      attempted: false,
      error: sanitizeErrorMessage(rpcRes.error.message, 'Unable to verify test status right now.'),
    };
  }

  // Fallback for pre-Phase-9 DB
  const allMine = await fetchMyMcqAttempts(client);
  if (!allMine.ok) {
    return { ok: false, attempted: false, error: allMine.error };
  }
  const existing = allMine.attemptsByTestKey[cleanTestId];
  return {
    ok: true,
    attempted: Boolean(existing),
    record: existing,
  };
}

export async function resetStudentMcqAttempt(
  studentId: string,
  subjectId: string,
  testKey: string,
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: false, error: 'Database connection is not ready.' };
  }

  const { error } = await client.rpc('reset_mcq_test_attempt', {
    p_student_id: studentId,
    p_subject_id: subjectId,
    p_test_key: testKey,
  });

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to reset MCQ attempt right now.'),
    };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

const MCQ_PROGRESS_STORAGE_PREFIX = 'fyjc_mcq_progress_v1';

function buildMcqProgressStorageKey(studentScope: string, testId: string): string {
  return `${MCQ_PROGRESS_STORAGE_PREFIX}::${studentScope || 'anon'}::${testId.trim()}`;
}

export function readLocalMcqProgress(
  studentScope: string,
  testId: string
): McqSavedProgress | null {
  if (typeof window === 'undefined' || !testId.trim()) return null;
  try {
    const raw = window.localStorage.getItem(
      buildMcqProgressStorageKey(studentScope, testId)
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawAnswers =
      parsed.answers && typeof parsed.answers === 'object'
        ? (parsed.answers as Record<string, unknown>)
        : {};
    const answers: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawAnswers)) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3) {
        answers[k] = v;
      }
    }
    return {
      answers,
      currentQuestionIndex: Math.max(0, Number(parsed.currentQuestionIndex ?? 0) || 0),
      remainingSeconds: Math.max(0, Number(parsed.remainingSeconds ?? 0) || 0),
      savedAt:
        typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeLocalMcqProgress(
  studentScope: string,
  testId: string,
  progress: McqSavedProgress
): void {
  if (typeof window === 'undefined' || !testId.trim()) return;
  try {
    window.localStorage.setItem(
      buildMcqProgressStorageKey(studentScope, testId),
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalMcqProgress(studentScope: string, testId: string): void {
  if (typeof window === 'undefined' || !testId.trim()) return;
  try {
    window.localStorage.removeItem(buildMcqProgressStorageKey(studentScope, testId));
  } catch {
    // Ignore storage errors
  }
}

export async function saveMcqProgress(params: {
  studentScope?: string;
  subjectId: string;
  testId: string;
  answers: Record<string, number>;
  currentQuestionIndex: number;
  remainingSeconds: number;
}): Promise<void> {
  const cleanTestId = params.testId.trim();
  if (!cleanTestId) return;

  const progressPayload: McqSavedProgress = {
    answers: params.answers,
    currentQuestionIndex: Math.max(0, Math.round(params.currentQuestionIndex)),
    remainingSeconds: Math.max(0, Math.round(params.remainingSeconds)),
    savedAt: new Date().toISOString(),
  };

  writeLocalMcqProgress(params.studentScope || 'student', cleanTestId, progressPayload);

  if (!supabase) return;
  try {
    await supabase.rpc('save_mcq_progress', {
      p_subject_id: params.subjectId,
      p_test_id: cleanTestId,
      p_answers: params.answers,
      p_current_question_index: progressPayload.currentQuestionIndex,
      p_remaining_seconds: progressPayload.remainingSeconds,
    });
  } catch {
    // Graceful fallback to localStorage if Phase 28 RPC isn't migrated yet
  }
}

export async function fetchMcqProgress(
  testId: string,
  studentScope = 'student'
): Promise<McqSavedProgress | null> {
  const cleanTestId = testId.trim();
  if (!cleanTestId) return null;

  const localCopy = readLocalMcqProgress(studentScope, cleanTestId);

  if (!supabase) return localCopy;

  try {
    const rpcRes = await supabase.rpc('get_mcq_progress', {
      p_test_id: cleanTestId,
    });
    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const rec = rpcRes.data as Record<string, unknown>;
      if (rec.found === true) {
        const rawAnswers =
          rec.answers && typeof rec.answers === 'object'
            ? (rec.answers as Record<string, unknown>)
            : {};
        const answers: Record<string, number> = {};
        for (const [k, v] of Object.entries(rawAnswers)) {
          if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3) {
            answers[k] = v;
          }
        }
        const remoteProgress: McqSavedProgress = {
          answers,
          currentQuestionIndex: Math.max(
            0,
            Number(rec.current_question_index ?? 0) || 0
          ),
          remainingSeconds: Math.max(0, Number(rec.remaining_seconds ?? 0) || 0),
          savedAt:
            typeof rec.updated_at === 'string'
              ? rec.updated_at
              : new Date().toISOString(),
        };
        if (localCopy) {
          const localTime = Date.parse(localCopy.savedAt) || 0;
          const remoteTime = Date.parse(remoteProgress.savedAt) || 0;
          return localTime > remoteTime ? localCopy : remoteProgress;
        }
        return remoteProgress;
      }
    }
  } catch {
    // Fallback to localStorage copy
  }

  return localCopy;
}

export async function clearMcqProgress(
  testId: string,
  studentScope = 'student'
): Promise<void> {
  const cleanTestId = testId.trim();
  if (!cleanTestId) return;

  clearLocalMcqProgress(studentScope, cleanTestId);

  if (!supabase) return;
  try {
    await supabase.rpc('clear_mcq_progress', {
      p_test_id: cleanTestId,
    });
  } catch {
    // Graceful fallback if Phase 28 RPC isn't migrated yet
  }
}

// ============================================================================
// EDITABLE START-TEST POPUP INSTRUCTIONS (mcq_test_instructions)
// ============================================================================
export type McqInstructionRowType = 'title' | 'intro' | 'summary' | 'point';

export interface McqTestInstructionItem {
  id: string;
  rowType: McqInstructionRowType;
  instructionText: string;
  order: number;
  isActive: boolean;
}

export interface McqTestInstructionsConfig {
  titleTemplate: string;
  introTemplate: string;
  summaryTemplate: string;
  points: McqTestInstructionItem[];
  updatedAt?: string;
}

const MCQ_INSTRUCTIONS_LOCAL_KEY = 'fyjc_mcq_test_instructions_v1';
const MCQ_INSTRUCTIONS_EVENT = 'fyjc-mcq-instructions-changed';
const MCQ_INSTRUCTIONS_CHANNEL = 'fyjc_mcq_instructions_updates';
const MCQ_INSTRUCTIONS_DB_SENTINEL = '__mcq_test_instructions_config__';

export const DEFAULT_MCQ_TEST_INSTRUCTIONS: McqTestInstructionsConfig = {
  titleTemplate: 'Dear [Student Name],',
  introTemplate: 'You are about to start the test for [Chapter].',
  summaryTemplate:
    'This test contains [Questions] Questions. You will be given [Minutes] Minutes to complete it. This test is of [Marks] Marks.',
  points: [
    {
      id: 'default-pt-1',
      rowType: 'point',
      instructionText: 'This test can be attempted ONLY ONCE. One Attempt Only.',
      order: 1,
      isActive: true,
    },
    {
      id: 'default-pt-2',
      rowType: 'point',
      instructionText: 'Complete this test in ONE GO.',
      order: 2,
      isActive: true,
    },
    {
      id: 'default-pt-3',
      rowType: 'point',
      instructionText: 'You must complete all questions before submitting. No Exit once test begins.',
      order: 3,
      isActive: true,
    },
    {
      id: 'default-pt-4',
      rowType: 'point',
      instructionText: 'You can skip a question. Skipped questions will be shown as Unattempted.',
      order: 4,
      isActive: true,
    },
  ],
};

function normalizeMcqInstructionsConfig(raw: unknown): McqTestInstructionsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_MCQ_TEST_INSTRUCTIONS,
      points: DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p })),
    };
  }

  const obj = raw as Record<string, unknown>;
  const titleTemplate =
    typeof obj.titleTemplate === 'string'
      ? obj.titleTemplate.trim()
      : DEFAULT_MCQ_TEST_INSTRUCTIONS.titleTemplate;
  const introTemplate =
    typeof obj.introTemplate === 'string'
      ? obj.introTemplate.trim()
      : DEFAULT_MCQ_TEST_INSTRUCTIONS.introTemplate;
  const summaryTemplate =
    typeof obj.summaryTemplate === 'string'
      ? obj.summaryTemplate.trim()
      : DEFAULT_MCQ_TEST_INSTRUCTIONS.summaryTemplate;

  const rawPoints = Array.isArray(obj.points) ? obj.points : [];
  const points: McqTestInstructionItem[] = [];
  rawPoints.forEach((p, idx) => {
    if (!p || typeof p !== 'object') return;
    const rec = p as Record<string, unknown>;
    const text =
      typeof rec.instructionText === 'string'
        ? rec.instructionText.trim()
        : typeof rec.instruction_text === 'string'
        ? rec.instruction_text.trim()
        : '';
    if (!text) return;
    points.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim()
          : `inst-${idx + 1}`,
      rowType: 'point',
      instructionText: text,
      order:
        typeof rec.order === 'number' && Number.isFinite(rec.order)
          ? rec.order
          : idx + 1,
      isActive: rec.isActive === false || rec.is_active === false ? false : true,
    });
  });

  points.sort((a, b) => a.order - b.order);

  return {
    titleTemplate,
    introTemplate,
    summaryTemplate,
    points,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
}

function rowsToMcqInstructionsConfig(
  rows: Record<string, unknown>[]
): McqTestInstructionsConfig {
  let titleTemplate = '';
  let introTemplate = '';
  let summaryTemplate = '';
  let latestUpdatedMs = 0;
  let latestUpdatedIso: string | undefined;
  const points: McqTestInstructionItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (typeof r.updated_at === 'string' && r.updated_at.trim()) {
      const ms = Date.parse(r.updated_at);
      if (Number.isFinite(ms) && ms > latestUpdatedMs) {
        latestUpdatedMs = ms;
        latestUpdatedIso = r.updated_at;
      }
    }
    const rowText =
      typeof r.instruction_text === 'string' ? r.instruction_text.trim() : '';
    const orderNum =
      typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : i + 1;
    const isActive = r.is_active === false ? false : true;
    const rawType = typeof r.row_type === 'string' ? r.row_type.trim().toLowerCase() : '';
    const inferredType: McqInstructionRowType =
      rawType === 'title' || rawType === 'intro' || rawType === 'summary' || rawType === 'point'
        ? (rawType as McqInstructionRowType)
        : orderNum === -3
        ? 'title'
        : orderNum === -2
        ? 'intro'
        : orderNum === -1
        ? 'summary'
        : 'point';

    if (inferredType === 'title') {
      titleTemplate = isActive ? rowText : '';
    } else if (inferredType === 'intro') {
      introTemplate = isActive ? rowText : '';
    } else if (inferredType === 'summary') {
      summaryTemplate = isActive ? rowText : '';
    } else if (isActive && rowText) {
      points.push({
        id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `inst-${i + 1}`,
        rowType: 'point',
        instructionText: rowText,
        order: orderNum > 0 ? orderNum : points.length + 1,
        isActive,
      });
    }
  }

  points.sort((a, b) => a.order - b.order);

  return {
    titleTemplate,
    introTemplate,
    summaryTemplate,
    points,
    ...(latestUpdatedIso ? { updatedAt: latestUpdatedIso } : {}),
  };
}

export function readLocalMcqTestInstructions(): McqTestInstructionsConfig {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_MCQ_TEST_INSTRUCTIONS,
      points: DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p })),
    };
  }
  try {
    const raw = window.localStorage.getItem(MCQ_INSTRUCTIONS_LOCAL_KEY);
    if (!raw) {
      return {
        ...DEFAULT_MCQ_TEST_INSTRUCTIONS,
        points: DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p })),
      };
    }
    return normalizeMcqInstructionsConfig(JSON.parse(raw));
  } catch {
    return {
      ...DEFAULT_MCQ_TEST_INSTRUCTIONS,
      points: DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p })),
    };
  }
}

function writeLocalMcqTestInstructions(config: McqTestInstructionsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MCQ_INSTRUCTIONS_LOCAL_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastMcqInstructionsChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MCQ_INSTRUCTIONS_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(MCQ_INSTRUCTIONS_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export async function fetchMcqTestInstructions(): Promise<{
  ok: boolean;
  config: McqTestInstructionsConfig;
  source?: 'table' | 'fallback';
}> {
  const localCfg = readLocalMcqTestInstructions();
  if (!supabase) {
    return { ok: true, config: localCfg, source: 'fallback' };
  }

  const client = supabase;

  const fetchFromPrimaryTable = async (): Promise<McqTestInstructionsConfig | null> => {
    try {
      const rpcRes = await client.rpc('get_mcq_test_instructions');
      if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
        return rowsToMcqInstructionsConfig(rpcRes.data as Record<string, unknown>[]);
      }

      const directRes = await client
        .from('mcq_test_instructions')
        .select('id, row_type, instruction_text, "order", is_active, updated_at')
        .order('order', { ascending: true });

      if (!directRes.error && Array.isArray(directRes.data) && directRes.data.length > 0) {
        return rowsToMcqInstructionsConfig(
          directRes.data as unknown as Record<string, unknown>[]
        );
      }
    } catch {
      // Ignore primary table read failure and use sentinel check below
    }
    return null;
  };

  const fetchFromExamPortionsSentinel = async (): Promise<McqTestInstructionsConfig | null> => {
    try {
      const { data: rows, error } = await client
        .from('exam_portions')
        .select('instructions, updated_at')
        .eq('subject_id', MCQ_INSTRUCTIONS_DB_SENTINEL)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (!error && Array.isArray(rows) && rows.length > 0) {
        const rawJson =
          typeof rows[0]?.instructions === 'string' ? rows[0].instructions.trim() : '';
        if (rawJson) {
          const parsed = normalizeMcqInstructionsConfig(JSON.parse(rawJson));
          const rowUpdatedAt =
            typeof rows[0]?.updated_at === 'string' ? rows[0].updated_at : undefined;
          const cfgTs = parseTimestampMs(parsed.updatedAt);
          const rowTs = parseTimestampMs(rowUpdatedAt);
          if (rowUpdatedAt && rowTs > cfgTs) {
            parsed.updatedAt = rowUpdatedAt;
          }
          return parsed;
        }
      }
    } catch {
      // Ignore sentinel read failure
    }
    return null;
  };

  const [primaryRes, sentinelRes] = await Promise.allSettled([
    fetchFromPrimaryTable(),
    fetchFromExamPortionsSentinel(),
  ]);

  const primaryCfg = primaryRes.status === 'fulfilled' ? primaryRes.value : null;
  const sentinelCfg = sentinelRes.status === 'fulfilled' ? sentinelRes.value : null;

  if (primaryCfg && sentinelCfg) {
    const primaryTs = parseTimestampMs(primaryCfg.updatedAt);
    const sentinelTs = parseTimestampMs(sentinelCfg.updatedAt);
    const winner = sentinelTs > primaryTs ? sentinelCfg : primaryCfg;
    writeLocalMcqTestInstructions(winner);
    return {
      ok: true,
      config: winner,
      source: sentinelTs > primaryTs ? 'fallback' : 'table',
    };
  }

  if (primaryCfg) {
    writeLocalMcqTestInstructions(primaryCfg);
    return { ok: true, config: primaryCfg, source: 'table' };
  }

  if (sentinelCfg) {
    writeLocalMcqTestInstructions(sentinelCfg);
    return { ok: true, config: sentinelCfg, source: 'fallback' };
  }

  return { ok: true, config: localCfg, source: 'fallback' };
}

export async function saveMcqTestInstructions(
  nextConfig: McqTestInstructionsConfig
): Promise<{
  ok: boolean;
  config: McqTestInstructionsConfig;
  error?: string;
}> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeMcqInstructionsConfig({
    ...nextConfig,
    points: nextConfig.points.map((p, idx) => ({
      ...p,
      order: idx + 1,
      isActive: true,
    })),
    updatedAt: nowIso,
  });

  writeLocalMcqTestInstructions(normalized);

  if (!supabase) {
    broadcastMcqInstructionsChange();
    return { ok: true, config: normalized };
  }

  const rpcRows = [
    {
      row_type: 'title',
      instruction_text: normalized.titleTemplate,
      order: -3,
      is_active: true,
    },
    {
      row_type: 'intro',
      instruction_text: normalized.introTemplate,
      order: -2,
      is_active: true,
    },
    {
      row_type: 'summary',
      instruction_text: normalized.summaryTemplate,
      order: -1,
      is_active: true,
    },
    ...normalized.points.map((p, idx) => ({
      row_type: 'point',
      instruction_text: p.instructionText,
      order: idx + 1,
      is_active: p.isActive,
    })),
  ];

  let savedToPrimary = false;
  let savedToSentinel = false;
  let lastErrorMsg: string | undefined;

  const rpcRes = await supabase.rpc('admin_save_mcq_test_instructions', {
    p_rows: rpcRows,
  });
  if (!rpcRes.error) {
    savedToPrimary = true;
  } else {
    lastErrorMsg = rpcRes.error.message;
    // Always attempt direct table replace fallback if RPC fails for any reason
    try {
      const delRes = await supabase
        .from('mcq_test_instructions')
        .delete()
        .neq('instruction_text', '__never__');
      if (!delRes.error) {
        const insRes = await supabase
          .from('mcq_test_instructions')
          .insert(rpcRows.map((r) => ({ ...r, updated_at: nowIso })));
        if (!insRes.error) {
          savedToPrimary = true;
        } else {
          lastErrorMsg = insRes.error.message;
        }
      } else {
        lastErrorMsg = delRes.error.message;
      }
    } catch {
      // Ignore direct write exception and proceed to sentinel write below
    }
  }

  // Always keep exam_portions sentinel synced with latest saved config & updatedAt
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (uid) {
      const { data: existingRows } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', MCQ_INSTRUCTIONS_DB_SENTINEL)
        .order('updated_at', { ascending: false });

      const payloadJson = JSON.stringify(normalized);
      const existingId =
        Array.isArray(existingRows) && existingRows[0]?.id
          ? String(existingRows[0].id)
          : null;

      if (existingId) {
        const { error: upErr } = await supabase
          .from('exam_portions')
          .update({ instructions: payloadJson, updated_at: nowIso })
          .eq('id', existingId);
        if (!upErr) savedToSentinel = true;
        else if (!savedToPrimary) lastErrorMsg = upErr.message;
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: MCQ_INSTRUCTIONS_DB_SENTINEL,
            title: 'Online MCQ Test Instructions',
            instructions: payloadJson,
            created_by: uid,
          },
        ]);
        if (!insErr) savedToSentinel = true;
        else if (!savedToPrimary) lastErrorMsg = insErr.message;
      }
    }
  } catch {
    // Ignore sentinel exception if primary succeeded
  }

  if (!savedToPrimary && !savedToSentinel) {
    return {
      ok: false,
      config: normalized,
      error: sanitizeErrorMessage(lastErrorMsg, 'Unable to save instructions.'),
    };
  }

  broadcastMcqInstructionsChange();
  return { ok: true, config: normalized };
}

export function subscribeMcqTestInstructions(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let active = true;
  let debounceTimer: number | null = null;

  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (active) onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === MCQ_INSTRUCTIONS_LOCAL_KEY) trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(MCQ_INSTRUCTIONS_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    rtChannel = supabase
      .channel(`mcq-instructions-live-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mcq_test_instructions' },
        trigger
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${MCQ_INSTRUCTIONS_DB_SENTINEL}`,
        },
        trigger
      )
      .subscribe();
  }

  window.addEventListener(MCQ_INSTRUCTIONS_EVENT, trigger);
  window.addEventListener('storage', handleStorage);

  return () => {
    active = false;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(MCQ_INSTRUCTIONS_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    }
    if (rtChannel && supabase) {
      void supabase.removeChannel(rtChannel);
    }
  };
}

export function interpolateMcqInstructionText(
  template: string,
  vars: {
    studentName: string;
    chapterTitle: string;
    questionsCount: number;
    minutesCount: number;
    marksCount: number;
  }
): string {
  return (template || '')
    .replace(/\[Student Name\]/gi, vars.studentName)
    .replace(/\[Chapter\]/gi, vars.chapterTitle)
    .replace(/\[Questions\]/gi, String(vars.questionsCount))
    .replace(/\[Minutes\]/gi, String(vars.minutesCount))
    .replace(/\[Marks\]/gi, String(vars.marksCount));
}

