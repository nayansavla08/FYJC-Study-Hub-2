import { type SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';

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
  createdAt?: string;
}

export interface McqQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  // Present only while admin creates a test; never returned to test-takers before submit
  correctIndex?: 0 | 1 | 2 | 3;
}

export interface McqTest {
  id: string;
  subjectId: string;
  title: string;
  timeLimitMinutes: number;
  questions: McqQuestion[];
  createdAt: string;
}

export interface McqQuestionSubmissionResult {
  chosenIndex: number | null;
  correctIndex: 0 | 1 | 2 | 3;
  isCorrect: boolean;
}

export interface McqSubmissionResult {
  correct: number;
  total: number;
  percent: number;
  duplicateSuppressed?: boolean;
  questionResults: Record<string, McqQuestionSubmissionResult>;
}

const DEFAULT_BUCKET = 'papers';
const CANDIDATE_BUCKETS = [
  'papers',
  'subject-pdfs',
  'study-materials',
  'pdfs',
  'fyjc-study-hub',
  'files',
  'public',
];

const MCQ_EVENT = 'fyjc-mcq-tests-changed';

function notifyMcqTestsChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MCQ_EVENT));
  }
}

let cachedBucket: string | null = null;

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
      error: 'Supabase is not configured.',
    };
  }

  if (cachedBucket) {
    return { bucket: cachedBucket };
  }

  // 1. Check listBuckets() if permitted (preferring 'papers')
  const { data: buckets } = await supabase.storage.listBuckets();
  if (buckets && buckets.length > 0) {
    for (const candidate of CANDIDATE_BUCKETS) {
      const found = buckets.find((b) => b.name === candidate || b.id === candidate);
      if (found) {
        cachedBucket = found.name;
        return { bucket: cachedBucket };
      }
    }
  }

  // 2. Probe candidate buckets directly (works even when listBuckets is restricted for anon)
  for (const candidate of CANDIDATE_BUCKETS) {
    const { error } = await supabase.storage.from(candidate).list('', { limit: 1 });
    if (!error) {
      cachedBucket = candidate;
      return { bucket: cachedBucket };
    }
  }

  // 3. Attempt to create the default public 'papers' bucket
  const { error: createError } = await supabase.storage.createBucket(DEFAULT_BUCKET, {
    public: true,
  });
  if (!createError) {
    cachedBucket = DEFAULT_BUCKET;
    return { bucket: cachedBucket };
  }

  return {
    bucket: null,
    error:
      "Supabase Storage bucket 'papers' not found. Please create a public bucket named 'papers' in Supabase Storage.",
  };
}

export async function fetchSubjectPapers(
  subjectId: string,
  category: PaperCategory
): Promise<{ ok: boolean; papers: SubjectPaper[]; error?: string }> {
  if (!supabase) {
    return { ok: false, papers: [], error: 'Supabase is not configured.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, papers: [], error: resolved.error };
  }

  const folder = `${subjectId}/${category}`;
  const { data, error } = await supabase.storage.from(resolved.bucket).list(folder, {
    limit: 200,
    sortBy: { column: 'created_at', order: 'desc' },
  });

  if (error) {
    return { ok: false, papers: [], error: error.message };
  }

  const papers: SubjectPaper[] = (data || [])
    .filter((item) => item.name.toLowerCase().endsWith('.pdf'))
    .map((item) => {
      const base = item.name.replace(/\.pdf$/i, '');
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

      return {
        id: `${folder}/${item.name}`,
        subjectId,
        category,
        title,
        year,
        fileName: `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`,
        path: `${folder}/${item.name}`,
        bucket: resolved.bucket!,
        createdAt: item.created_at ?? undefined,
      };
    });

  return { ok: true, papers };
}

export async function uploadSubjectPaper(params: {
  subjectId: string;
  category: PaperCategory;
  title: string;
  year?: string;
  file: File;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { file, subjectId, category, title, year } = params;
  if (
    file.type !== 'application/pdf' &&
    !file.name.toLowerCase().endsWith('.pdf')
  ) {
    return { ok: false, error: 'Please select a valid PDF file.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: resolved.error };
  }

  const encoded = encodeMeta({
    title: title.trim(),
    year: year?.trim() || undefined,
  });
  const path = `${subjectId}/${category}/${Date.now()}__${encoded}.pdf`;

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, file, {
    contentType: 'application/pdf',
    upsert: false,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function deleteSubjectPaper(
  paper: SubjectPaper
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { error } = await supabase.storage
    .from(paper.bucket)
    .remove([paper.path]);

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function getPaperViewUrl(
  paper: SubjectPaper
): Promise<{ url: string | null; error?: string }> {
  if (!supabase) {
    return { url: null, error: 'Supabase is not configured.' };
  }

  const { data: signedData } = await supabase.storage
    .from(paper.bucket)
    .createSignedUrl(paper.path, 3600);

  if (signedData?.signedUrl) {
    return { url: signedData.signedUrl };
  }

  const { data: publicData } = supabase.storage
    .from(paper.bucket)
    .getPublicUrl(paper.path);

  if (publicData?.publicUrl) {
    return { url: publicData.publicUrl };
  }

  return { url: null, error: 'Unable to open PDF.' };
}

export async function downloadSubjectPaper(
  paper: SubjectPaper
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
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

  // Fallback to signed/public URL download
  const viewRes = await getPaperViewUrl(paper);
  if (viewRes.url) {
    const link = document.createElement('a');
    link.href = viewRes.url;
    link.download = paper.fileName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true };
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

export async function fetchMcqTests(
  subjectId: string,
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; tests: McqTest[]; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: true, tests: [] };
  }

  const { data, error } = await client.rpc('get_student_mcq_tests', {
    p_subject_id: subjectId,
  });

  if (error) {
    if (isMissingRpcOrTableError(error.message, (error as { code?: string }).code)) {
      return {
        ok: false,
        tests: [],
        error: 'MCQ tests service is unavailable. Please contact an administrator.',
      };
    }
    return { ok: false, tests: [], error: error.message };
  }

  const rawRows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  const filteredRows = rawRows.filter((row) => {
    const rowSubject =
      typeof row.subject_id === 'string' ? row.subject_id.trim() : '';
    return !rowSubject || rowSubject === subjectId;
  });

  if (filteredRows.length === 0) {
    return { ok: true, tests: [] };
  }

  const groups = new Map<string, McqTest>();
  let fallbackBatchIndex = 0;
  let lastBatchTimeMs = 0;
  let lastBatchKey = '';

  for (let i = 0; i < filteredRows.length; i++) {
    const row = filteredRows[i];
    const rowId = String(row.id ?? `mcq-${i}`);
    const questionText =
      typeof row.question === 'string' ? row.question.trim() : '';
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

    const questionItem: McqQuestion = {
      id: rowId,
      question: questionText,
      options,
    };

    const existing = groups.get(groupKey);
    if (existing) {
      existing.questions.push(questionItem);
    } else {
      groups.set(groupKey, {
        id: groupKey,
        subjectId,
        title: explicitTitle || 'Online MCQ Test',
        timeLimitMinutes: explicitLimit,
        questions: [questionItem],
        createdAt,
      });
    }
  }

  return { ok: true, tests: Array.from(groups.values()) };
}

export async function submitMcqTest(
  params: {
    subjectId: string;
    test: McqTest;
    selectedAnswers: Record<string, number>;
  },
  clientOverride?: SupabaseClient | null
): Promise<{ ok: boolean; result?: McqSubmissionResult; error?: string }> {
  const client = clientOverride !== undefined ? clientOverride : supabase;
  if (!client) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const sanitizedAnswers: Record<string, number> = {};
  for (const q of params.test.questions) {
    const val = params.selectedAnswers[q.id];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3) {
      sanitizedAnswers[q.id] = val;
    }
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const questionIds = params.test.questions
    .map((q) => q.id)
    .filter((id) => uuidRegex.test(id));

  const { data, error } = await client.rpc('submit_mcq_test', {
    p_subject_id: params.subjectId,
    p_test_id: params.test.id,
    p_answers: sanitizedAnswers,
    p_question_ids: questionIds.length > 0 ? questionIds : null,
  });

  if (error) {
    return { ok: false, error: error.message };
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
    questionResults[qId] = {
      chosenIndex,
      correctIndex,
      isCorrect: rec.is_correct === true,
    };
  }

  const total =
    typeof payload.total === 'number' && Number.isFinite(payload.total)
      ? payload.total
      : params.test.questions.length;
  const correct =
    typeof payload.correct === 'number' && Number.isFinite(payload.correct)
      ? payload.correct
      : 0;
  const percent =
    typeof payload.percent === 'number' && Number.isFinite(payload.percent)
      ? payload.percent
      : total > 0
      ? Math.round((correct / total) * 100)
      : 0;

  return {
    ok: true,
    result: {
      correct,
      total,
      percent,
      duplicateSuppressed: payload.duplicate_suppressed === true,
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
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const groupId = `test-${Date.now()}`;
  const cleanTitle = params.title.trim();
  const cleanLimit = Math.max(1, Math.round(params.timeLimitMinutes));
  const letters = ['A', 'B', 'C', 'D'] as const;

  const fullRows = params.questions.map((q) => ({
    subject_id: params.subjectId,
    test_group_id: groupId,
    test_title: cleanTitle,
    time_limit_minutes: cleanLimit,
    question: q.question.trim(),
    option_a: q.options[0].trim(),
    option_b: q.options[1].trim(),
    option_c: q.options[2].trim(),
    option_d: q.options[3].trim(),
    correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
  }));

  const { error } = await supabase.from('mcq_tests').insert(fullRows);

  if (error) {
    // If table only has the 8 core columns (id, question, option_a..d, correct_answer, created_at), retry with core columns only
    if (isMissingTableOrColumnError(error.message, (error as { code?: string }).code)) {
      const coreRows = params.questions.map((q) => ({
        question: q.question.trim(),
        option_a: q.options[0].trim(),
        option_b: q.options[1].trim(),
        option_c: q.options[2].trim(),
        option_d: q.options[3].trim(),
        correct_answer: letters[q.correctIndex ?? 0] ?? 'A',
      }));

      const { error: fallbackError } = await supabase
        .from('mcq_tests')
        .insert(coreRows);

      if (fallbackError) {
        return { ok: false, error: fallbackError.message };
      }

      notifyMcqTestsChange();
      return { ok: true };
    }

    return { ok: false, error: error.message };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

export async function deleteMcqTest(
  test: McqTest
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const ids = test.questions.map((q) => q.id).filter(Boolean);
  if (ids.length === 0) {
    return { ok: true };
  }

  const { error } = await supabase.from('mcq_tests').delete().in('id', ids);

  if (error) {
    return { ok: false, error: error.message };
  }

  notifyMcqTestsChange();
  return { ok: true };
}

export function subscribeMcqTests(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  const channel = client
    .channel(`mcq-tests-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mcq_tests' },
      () => {
        onUpdate();
      }
    )
    .subscribe();

  const onLocalEvent = () => onUpdate();
  const onFocus = () => onUpdate();
  window.addEventListener(MCQ_EVENT, onLocalEvent);
  window.addEventListener('focus', onFocus);

  return () => {
    window.removeEventListener(MCQ_EVENT, onLocalEvent);
    window.removeEventListener('focus', onFocus);
    void client.removeChannel(channel);
  };
}
