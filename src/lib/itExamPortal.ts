import { supabase } from './supabase';
import type { ExamAttemptResult, ExamPaper, ExamSection } from '../types/exam';

export type ItExamVisibilityStatus = 'published' | 'draft' | 'hidden';

export function normalizeExamVisibility(paper: ExamPaper): ExamPaper {
  const isPublished =
    typeof paper.isPublished === 'boolean'
      ? paper.isPublished
      : paper.status === 'published';
  const isActive = paper.isActive !== false;
  const board = (paper.board || 'HSC').trim().toUpperCase() || 'HSC';
  const className = (paper.className || 'FYJC').trim().toUpperCase() || 'FYJC';
  const subject = (paper.subject || 'IT').trim() || 'IT';
  return {
    ...paper,
    board,
    className,
    subject,
    status: isPublished ? 'published' : 'draft',
    isPublished,
    isActive,
    visibleToStudents: isPublished && isActive,
  };
}

export function getItExamVisibilityStatus(paper: ExamPaper): ItExamVisibilityStatus {
  const norm = normalizeExamVisibility(paper);
  if (!norm.isPublished) return 'draft';
  if (!norm.isActive) return 'hidden';
  return 'published';
}

export function isItExamVisibleToStudents(paper: ExamPaper): boolean {
  return getItExamVisibilityStatus(paper) === 'published';
}

export function matchesItSubjectFilter(paper: ExamPaper): boolean {
  const subj = (paper.subject || 'IT').trim().toLowerCase();
  const compactSubj = subj.replace(/[^a-z0-9]/g, '');
  const board = (paper.board || 'HSC').trim().toLowerCase();
  const cls = (paper.className || 'FYJC').trim().toLowerCase();

  const subjectOk =
    !subj ||
    subj === 'it' ||
    subj === '99' ||
    compactSubj === 'it' ||
    compactSubj === 'it99' ||
    compactSubj === 'fyjcit' ||
    compactSubj === 'hscit' ||
    subj.includes('information tech') ||
    subj.includes('info tech') ||
    /\bit\b/.test(subj) ||
    (paper.subjectCode || '').trim() === '99';

  const boardOk =
    !board ||
    board === 'hsc' ||
    board === 'maharashtra' ||
    board.includes('hsc') ||
    board.includes('maharashtra') ||
    board.includes('msbshse');

  const classOk =
    !cls ||
    cls === 'fyjc' ||
    cls === 'xi' ||
    cls === '11' ||
    cls.includes('fyjc') ||
    cls.includes('11') ||
    cls.includes('std-xi');

  return subjectOk && boardOk && classOk;
}

function mapDbRowToExamPaper(row: Record<string, unknown>): ExamPaper {
  const isPublished =
    typeof row.is_published === 'boolean'
      ? row.is_published
      : row.status === 'published';
  const isActive = row.is_active !== false;
  return normalizeExamVisibility({
    paperId: String(row.paper_id || ''),
    title: String(row.title || 'FYJC PRACTICE PAPER'),
    subtitle: String(row.subtitle || 'Online Examination Paper'),
    boardTitle: String(
      row.board_title ||
        'Maharashtra State Board of Secondary & Higher Secondary Education'
    ),
    examHeading: String(row.exam_heading || 'Online Examination Std-XI (FYJC)'),
    board: String(row.board || 'HSC'),
    className: String(row.class_name || 'FYJC'),
    subject: String(row.subject || 'IT'),
    subjectCode: String(row.subject_code || '99'),
    collegeIndexNo: String(row.college_index_no || '3304004'),
    batch: String(row.batch || 'B1'),
    batchPrefix: String(row.batch_prefix || row.batch || 'B1'),
    placementSection: String(row.placement_section || 'Unit Tests'),
    durationMinutes: Number(row.duration_minutes) || 120,
    totalMarks: Number(row.total_marks) || 0,
    passPercentage: Number(row.pass_percentage) || 35,
    invigilatorCode:
      typeof row.invigilator_code === 'string' ? row.invigilator_code : undefined,
    invigilatorPassword:
      typeof row.invigilator_password === 'string' ? row.invigilator_password : '',
    status: isPublished ? 'published' : 'draft',
    isPublished,
    isActive,
    visibleToStudents: isPublished && isActive,
    createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
    sections: Array.isArray(row.sections) ? (row.sections as ExamSection[]) : [],
  });
}

function mapExamPaperToDbRow(paper: ExamPaper): Record<string, unknown> {
  const norm = normalizeExamVisibility(paper);
  return {
    paper_id: norm.paperId,
    title: norm.title,
    subtitle: norm.subtitle,
    board_title: norm.boardTitle,
    exam_heading: norm.examHeading,
    board: norm.board || 'HSC',
    class_name: norm.className || 'FYJC',
    subject: norm.subject || 'IT',
    subject_code: norm.subjectCode || '99',
    college_index_no: norm.collegeIndexNo || '3304004',
    batch: norm.batch || norm.batchPrefix || 'B1',
    batch_prefix: norm.batchPrefix || norm.batch || 'B1',
    placement_section: norm.placementSection || 'Unit Tests',
    duration_minutes: Math.max(5, Number(norm.durationMinutes) || 120),
    total_marks: Number(norm.totalMarks) || 0,
    pass_percentage: Math.min(100, Math.max(1, Number(norm.passPercentage) || 35)),
    invigilator_code: (norm.invigilatorCode || 'INV2026').trim(),
    invigilator_password: (norm.invigilatorPassword || '1234').trim(),
    status: norm.isPublished ? 'published' : 'draft',
    is_published: Boolean(norm.isPublished),
    is_active: norm.isActive !== false,
    sections: norm.sections,
  };
}

function isMissingRelationOrRpcError(msg: string, code?: string): boolean {
  const lower = (msg || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42P01' ||
    code === '42883' ||
    lower.includes('does not exist') ||
    lower.includes('could not find the function') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  );
}

function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json') || ct.includes('+json');
}

async function getSupabaseSessionWithRetry() {
  if (!supabase) return null;
  try {
    const first = await supabase.auth.getSession();
    if (first.data?.session) return first.data.session;
    await new Promise((resolve) => setTimeout(resolve, 250));
    const second = await supabase.auth.getSession();
    return second.data?.session || null;
  } catch {
    return null;
  }
}

/**
 * Fetches student-visible (Published + Active) IT Exam Papers.
 * Tries Supabase RPC first (persistent across Vercel), falling back cleanly to /api/student/exams.
 */
export async function fetchStudentItExamPapers(): Promise<ExamPaper[]> {
  const merged = new Map<string, ExamPaper>();

  if (supabase) {
    try {
      const session = await getSupabaseSessionWithRetry();
      if (session) {
        const rpcRes = await supabase.rpc('get_student_it_exam_papers');
        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          for (const raw of rpcRes.data as Record<string, unknown>[]) {
            const p = mapDbRowToExamPaper(raw);
            if (isItExamVisibleToStudents(p)) {
              merged.set(p.paperId, p);
            }
          }
        }
      }
    } catch {
      // ignore and fall back to Express API
    }
  }

  try {
    const res = await fetch('/api/student/exams', { cache: 'no-store' });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { exams?: ExamPaper[] };
      if (Array.isArray(data.exams)) {
        for (const raw of data.exams) {
          const p = normalizeExamVisibility(raw);
          if (isItExamVisibleToStudents(p) && !merged.has(p.paperId)) {
            merged.set(p.paperId, p);
          }
        }
      }
    }
  } catch {
    // ignore network failure gracefully
  }

  return Array.from(merged.values());
}

/**
 * Fetches ALL IT Exam Papers for Admin (Active + Inactive + Draft) so Admin can
 * permanently see and toggle Active / Deactivate on every IT online test.
 */
export async function fetchAdminItExamPapers(): Promise<ExamPaper[]> {
  const merged = new Map<string, ExamPaper>();

  if (supabase) {
    try {
      const session = await getSupabaseSessionWithRetry();
      if (session) {
        const { data, error } = await supabase
          .from('it_exam_papers')
          .select('*')
          .order('updated_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          for (const raw of data as Record<string, unknown>[]) {
            const p = mapDbRowToExamPaper(raw);
            merged.set(p.paperId, p);
          }
        }
      }
    } catch {
      // ignore and continue to fallbacks
    }
  }

  try {
    const res = await fetch('/api/admin/exams', { cache: 'no-store' });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { exams?: ExamPaper[] };
      if (Array.isArray(data.exams)) {
        for (const raw of data.exams) {
          const p = normalizeExamVisibility(raw);
          if (!merged.has(p.paperId)) {
            merged.set(p.paperId, p);
          }
        }
      }
    }
  } catch {
    // ignore Express API unavailability on Vercel
  }

  // Always include published papers reachable via student API/RPC as a final merge fallback
  if (merged.size === 0) {
    const fallbackStudent = await fetchStudentItExamPapers();
    for (const p of fallbackStudent) {
      merged.set(p.paperId, p);
    }
  }

  return Array.from(merged.values());
}

/**
 * Permanently toggles an IT Exam Paper between Active (visible to students immediately)
 * and Inactive (hidden from students immediately). Syncs Supabase + Express API.
 */
export async function toggleItExamPaperActive(
  paper: ExamPaper,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  let supaSynced = false;
  let supaError: string | undefined;

  if (supabase) {
    const flagsRes = await syncAdminExamFlagsToSupabase(paper.paperId, {
      isPublished: nextActive,
      isActive: nextActive,
    });
    if (flagsRes.synced) {
      supaSynced = true;
    } else {
      // If the paper lived only in Express portal-db.json and wasn't saved to Supabase yet,
      // upsert it now with the desired active/published flags so Vercel students receive it immediately.
      const upsertRes = await syncAdminExamSaveToSupabase({
        ...paper,
        status: nextActive ? 'published' : 'draft',
        isPublished: nextActive,
        isActive: nextActive,
        visibleToStudents: nextActive,
      });
      if (upsertRes.synced) {
        supaSynced = true;
      } else {
        supaError = flagsRes.error || upsertRes.error;
      }
    }
  }

  let apiOk = false;
  try {
    const apiRes = await fetch(
      `/api/admin/exams/${encodeURIComponent(paper.paperId)}/publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publish: nextActive,
          isPublished: nextActive,
          isActive: nextActive,
        }),
      }
    );
    apiOk = apiRes.ok && isJsonResponse(apiRes);
  } catch {
    // Express API may not exist on Vercel
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
  }

  if (!supaSynced && !apiOk) {
    return {
      ok: false,
      error: supaError || 'Unable to update test status. Please try again.',
    };
  }

  return { ok: true };
}

/**
 * Subscribes to live Supabase changes on public.it_exam_papers so Student Dashboards
 * immediately reflect Admin Activate / Deactivate toggles without a manual refresh.
 */
export function subscribeItExamPapers(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let channel: ReturnType<typeof client.channel> | null = null;
  try {
    channel = client
      .channel(`it-exam-papers-live-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'it_exam_papers' },
        () => {
          onChange();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'it_exam_submissions' },
        () => {
          onChange();
        }
      )
      .subscribe();
  } catch {
    return () => {};
  }

  return () => {
    if (channel) {
      void client.removeChannel(channel);
    }
  };
}

export function hasPaperAnswerKeys(paper: ExamPaper): boolean {
  for (const sec of paper.sections || []) {
    if (
      sec.type === 'short-answer' ||
      sec.type === 'long-answer' ||
      sec.type === 'program'
    ) {
      continue;
    }
    for (const q of sec.questions || []) {
      if (sec.type === 'fill-blank' && Array.isArray(q.correctText) && q.correctText.length > 0) {
        return true;
      }
      if (sec.type === 'true-false' && typeof q.correctBoolean === 'string' && q.correctBoolean.length > 0) {
        return true;
      }
      if (sec.type === 'mcq-single' && typeof q.correctOptionIndex === 'number') {
        return true;
      }
      if (
        (sec.type === 'mcq-two' || sec.type === 'mcq-three') &&
        Array.isArray(q.correctOptionIndices) &&
        q.correctOptionIndices.length > 0
      ) {
        return true;
      }
      if (sec.type === 'match' && q.correctMatches && Object.keys(q.correctMatches).length > 0) {
        return true;
      }
    }
  }
  return false;
}

export async function fetchMyItExamSubmissions(
  seatNo?: string
): Promise<Record<string, ExamAttemptResult>> {
  const byPaperId: Record<string, ExamAttemptResult> = {};

  if (supabase) {
    try {
      const session = await getSupabaseSessionWithRetry();
      if (session) {
        const rpcRes = await supabase.rpc('get_my_it_exam_submissions');
        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          for (const raw of rpcRes.data as ExamAttemptResult[]) {
            if (raw && raw.paperId && !byPaperId[raw.paperId]) {
              byPaperId[raw.paperId] = raw;
            }
          }
        } else {
          // Fallback direct read scoped to auth.uid() via RLS
          const { data } = await supabase
            .from('it_exam_submissions')
            .select('*')
            .eq('student_id', session.user.id)
            .order('submitted_at', { ascending: false });
          if (Array.isArray(data)) {
            for (const row of data as Record<string, unknown>[]) {
              const paperId = String(row.paper_id || '');
              if (!paperId || byPaperId[paperId]) continue;
              byPaperId[paperId] = {
                attemptId: String(row.attempt_id || ''),
                paperId,
                paperTitle: String(row.paper_title || paperId),
                subject: String(row.subject || 'IT'),
                subjectCode: String(row.subject_code || '99'),
                collegeIndexNo: String(row.college_index_no || '3304004'),
                batch: String(row.batch || 'B1'),
                studentId: row.student_id ? String(row.student_id) : undefined,
                studentName: String(row.student_name || 'Student'),
                division: String(row.division || '-'),
                rollNumber: String(row.roll_no || '-'),
                seatNo: String(row.seat_no || '-'),
                stream:
                  row.stream === 'Science' || row.stream === 'Arts'
                    ? row.stream
                    : 'Commerce',
                completedAt: String(row.submitted_at || new Date().toISOString()),
                timeTakenSeconds: Number(row.time_taken_seconds) || 0,
                autoGradedScore: Number(row.auto_graded_score) || 0,
                autoGradedMax: Number(row.auto_graded_max) || 0,
                subjectiveMax: Number(row.subjective_max) || 0,
                totalPaperMarks: Number(row.total_paper_marks) || 0,
                percentage: Math.round(Number(row.percentage) || 0),
                passed: Boolean(row.passed),
                passPercentage: Number(row.pass_percentage) || 35,
                answers: (row.answers as ExamAttemptResult['answers']) || {},
                sectionBreakdown:
                  (row.section_breakdown as ExamAttemptResult['sectionBreakdown']) ||
                  [],
                questionEvaluations:
                  (row.question_evaluations as ExamAttemptResult['questionEvaluations']) ||
                  [],
              };
            }
          }
        }
      }
    } catch {
      // continue to API fallback
    }
  }

  try {
    const cleanSeat = (seatNo || '').trim().toUpperCase();
    const session = await getSupabaseSessionWithRetry();
    const headers: Record<string, string> = {};
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    const query = cleanSeat ? `?seatNo=${encodeURIComponent(cleanSeat)}` : '';
    const res = await fetch(`/api/student/submissions${query}`, {
      headers,
      cache: 'no-store',
    });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { submissions?: ExamAttemptResult[] };
      if (Array.isArray(data.submissions)) {
        for (const sub of data.submissions) {
          if (sub && sub.paperId && !byPaperId[sub.paperId]) {
            byPaperId[sub.paperId] = sub;
          }
        }
      }
    }
  } catch {
    // Express API may not exist on Vercel
  }

  return byPaperId;
}

/**
 * Grades an IT Exam submission strictly on Supabase server side (so Vercel students
 * get exact marks, correct answer keys, and Result PDF even without Express server.ts).
 */
export async function submitItExamViaSupabaseRpc(params: {
  paperId: string;
  seatNo: string;
  studentName: string;
  division: string;
  rollNumber: string;
  stream: string;
  answers: Record<string, unknown>;
  timeTakenSeconds: number;
}): Promise<
  | { ok: true; result: ExamAttemptResult }
  | { ok: false; alreadyAttempted: boolean; error: string }
> {
  if (!supabase) {
    return {
      ok: false,
      alreadyAttempted: false,
      error: 'Database connection is not ready.',
    };
  }
  try {
    const rpcRes = await supabase.rpc('submit_student_it_exam', {
      p_paper_id: params.paperId,
      p_seat_no: params.seatNo,
      p_student_name: params.studentName,
      p_division: params.division,
      p_roll_number: params.rollNumber,
      p_stream: params.stream,
      p_answers: params.answers,
      p_time_taken_seconds: params.timeTakenSeconds,
    });
    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      return { ok: true, result: rpcRes.data as ExamAttemptResult };
    }
    const msg = rpcRes.error?.message || 'Unable to submit exam right now.';
    const alreadyAttempted = /already attempted/i.test(msg);
    return {
      ok: false,
      alreadyAttempted,
      error: alreadyAttempted ? 'You have already attempted this test.' : msg,
    };
  } catch (err) {
    return {
      ok: false,
      alreadyAttempted: false,
      error:
        err instanceof Error ? err.message : 'Unable to submit exam right now.',
    };
  }
}

/**
 * Syncs an exam paper save to Supabase if table exists (non-blocking if not migrated yet).
 */
export async function syncAdminExamSaveToSupabase(
  paper: ExamPaper
): Promise<{ synced: boolean; error?: string }> {
  if (!supabase) return { synced: false };
  try {
    const { data: sesData } = await supabase.auth.getSession();
    if (!sesData?.session) return { synced: false };
    const row = mapExamPaperToDbRow(paper);
    const { error } = await supabase
      .from('it_exam_papers')
      .upsert(row, { onConflict: 'paper_id' });
    if (error) {
      if (isMissingRelationOrRpcError(error.message, (error as { code?: string }).code)) {
        return { synced: false };
      }
      return { synced: false, error: error.message };
    }
    return { synced: true };
  } catch (err) {
    return { synced: false, error: err instanceof Error ? err.message : undefined };
  }
}

export async function syncAdminExamFlagsToSupabase(
  paperId: string,
  flags: { isPublished?: boolean; isActive?: boolean }
): Promise<{ synced: boolean; error?: string }> {
  if (!supabase) return { synced: false };
  try {
    const { data: sesData } = await supabase.auth.getSession();
    if (!sesData?.session) return { synced: false };
    const rpcRes = await supabase.rpc('set_it_exam_paper_flags', {
      p_paper_id: paperId,
      p_is_published: typeof flags.isPublished === 'boolean' ? flags.isPublished : null,
      p_is_active: typeof flags.isActive === 'boolean' ? flags.isActive : null,
    });
    if (rpcRes.error) {
      if (
        isMissingRelationOrRpcError(
          rpcRes.error.message,
          (rpcRes.error as { code?: string }).code
        )
      ) {
        return { synced: false };
      }
      return { synced: false, error: rpcRes.error.message };
    }
    return { synced: true };
  } catch (err) {
    return { synced: false, error: err instanceof Error ? err.message : undefined };
  }
}

export async function syncAdminExamDeleteToSupabase(
  paperId: string
): Promise<{ synced: boolean }> {
  if (!supabase) return { synced: false };
  try {
    const { data: sesData } = await supabase.auth.getSession();
    if (!sesData?.session) return { synced: false };
    const { error } = await supabase
      .from('it_exam_papers')
      .delete()
      .eq('paper_id', paperId);
    return { synced: !error };
  } catch {
    return { synced: false };
  }
}

export async function fetchAdminSupabaseExamPapers(): Promise<ExamPaper[]> {
  if (!supabase) return [];
  try {
    const { data: sesData } = await supabase.auth.getSession();
    if (!sesData?.session) return [];
    const { data, error } = await supabase
      .from('it_exam_papers')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[]).map(mapDbRowToExamPaper);
  } catch {
    return [];
  }
}

export async function fetchAdminSupabaseExamSubmissions(
  paperId?: string
): Promise<ExamAttemptResult[]> {
  if (!supabase) return [];
  try {
    const { data: sesData } = await supabase.auth.getSession();
    if (!sesData?.session) return [];
    const rpcRes = await supabase.rpc('get_admin_it_exam_results', {
      p_paper_id: paperId?.trim() || null,
    });
    if (rpcRes.error || !Array.isArray(rpcRes.data)) return [];
    return (rpcRes.data as Record<string, unknown>[]).map((row) => ({
      attemptId: String(row.attempt_id || ''),
      paperId: String(row.paper_id || ''),
      paperTitle: String(row.paper_title || row.paper_id || 'IT Online Test'),
      studentId: row.student_id ? String(row.student_id) : undefined,
      studentName: String(row.student_name || 'Student'),
      division: String(row.division || '-'),
      rollNumber: String(row.roll_no || '-'),
      seatNo: String(row.seat_no || '-'),
      stream:
        row.stream === 'Science' || row.stream === 'Arts' ? row.stream : 'Commerce',
      completedAt: String(row.submitted_at || new Date().toISOString()),
      timeTakenSeconds: Number(row.time_taken_seconds) || 0,
      autoGradedScore: Number(row.marks_obtained) || 0,
      autoGradedMax: Number(row.total_marks) || 0,
      subjectiveMax: 0,
      totalPaperMarks: Number(row.total_marks) || 0,
      percentage: Math.round(Number(row.percentage) || 0),
      passed: Boolean(row.passed),
      passPercentage: 35,
      answers: {},
      sectionBreakdown: [],
      questionEvaluations: [],
    }));
  } catch {
    return [];
  }
}

export async function fetchAdminAllItExamSubmissions(
  adminToken?: string
): Promise<ExamAttemptResult[]> {
  const merged = new Map<string, ExamAttemptResult>();
  const sbSubs = await fetchAdminSupabaseExamSubmissions();
  for (const s of sbSubs) {
    if (s.attemptId) merged.set(s.attemptId, s);
  }
  try {
    const headers: Record<string, string> = {};
    if (adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    } else if (supabase) {
      const session = await getSupabaseSessionWithRetry();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
    }
    const res = await fetch('/api/admin/submissions', {
      headers,
      cache: 'no-store',
    });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { submissions?: ExamAttemptResult[] };
      if (Array.isArray(data.submissions)) {
        for (const s of data.submissions) {
          if (s.attemptId && !merged.has(s.attemptId)) {
            merged.set(s.attemptId, s);
          }
        }
      }
    }
  } catch {
    // Express API may not exist on Vercel
  }
  return Array.from(merged.values()).sort(
    (a, b) =>
      (new Date(b.completedAt).getTime() || 0) -
      (new Date(a.completedAt).getTime() || 0)
  );
}

export async function resetSingleItExamSubmission(
  attemptId: string,
  adminToken?: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanId = attemptId.trim();
  if (!cleanId) return { ok: false, error: 'Attempt ID is required.' };

  let sbDeleted = false;
  let sbError: string | undefined;
  if (supabase) {
    try {
      const session = await getSupabaseSessionWithRetry();
      if (session) {
        const rpcRes = await supabase.rpc('admin_reset_student_it_exam', {
          p_attempt_id: cleanId,
        });
        if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
          const d = rpcRes.data as { ok?: boolean; error?: string };
          if (d.ok) {
            sbDeleted = true;
          } else {
            sbError = d.error;
          }
        } else if (rpcRes.error) {
          if (
            isMissingRelationOrRpcError(
              rpcRes.error.message,
              (rpcRes.error as { code?: string }).code
            )
          ) {
            const delRes = await supabase
              .from('it_exam_submissions')
              .delete()
              .eq('attempt_id', cleanId);
            if (!delRes.error) {
              sbDeleted = true;
            } else {
              sbError = delRes.error.message;
            }
          } else {
            sbError = rpcRes.error.message;
          }
        }
      }
    } catch (err) {
      sbError = err instanceof Error ? err.message : undefined;
    }
  }

  let apiDeleted = false;
  let apiError: string | undefined;
  try {
    const headers: Record<string, string> = {};
    if (adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    } else if (supabase) {
      const session = await getSupabaseSessionWithRetry();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
    }
    const res = await fetch(
      `/api/admin/submissions/${encodeURIComponent(cleanId)}`,
      {
        method: 'DELETE',
        headers,
      }
    );
    if (res.ok && isJsonResponse(res)) {
      const d = (await res.json()) as { ok?: boolean };
      if (d.ok) apiDeleted = true;
    } else if (res.status !== 404 && isJsonResponse(res)) {
      const d = (await res.json()) as { error?: string };
      apiError = d.error;
    }
  } catch {
    // Express API may not exist on Vercel
  }

  if (sbDeleted || apiDeleted) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
    }
    return { ok: true };
  }
  return {
    ok: false,
    error: sbError || apiError || 'Unable to reset this student test right now.',
  };
}

export async function resetAllItExamSubmissions(
  paperId?: string,
  adminToken?: string
): Promise<{ ok: boolean; deletedCount?: number; error?: string }> {
  let sbDone = false;
  let sbCount = 0;
  let sbError: string | undefined;
  if (supabase) {
    try {
      const session = await getSupabaseSessionWithRetry();
      if (session) {
        const rpcRes = await supabase.rpc('admin_reset_all_it_exams', {
          p_paper_id: paperId?.trim() || null,
        });
        if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
          const d = rpcRes.data as { ok?: boolean; deletedCount?: number };
          if (d.ok) {
            sbDone = true;
            sbCount = Number(d.deletedCount) || 0;
          }
        } else if (rpcRes.error) {
          sbError = rpcRes.error.message;
        }
      }
    } catch (err) {
      sbError = err instanceof Error ? err.message : undefined;
    }
  }

  let apiDone = false;
  let apiCount = 0;
  let apiError: string | undefined;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    } else if (supabase) {
      const session = await getSupabaseSessionWithRetry();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
    }
    const res = await fetch('/api/admin/submissions/reset-all', {
      method: 'POST',
      headers,
      body: JSON.stringify({ paperId: paperId?.trim() || '' }),
    });
    if (res.ok && isJsonResponse(res)) {
      const d = (await res.json()) as { ok?: boolean; deletedCount?: number };
      if (d.ok) {
        apiDone = true;
        apiCount = Number(d.deletedCount) || 0;
      }
    } else if (isJsonResponse(res)) {
      const d = (await res.json()) as { error?: string };
      apiError = d.error;
    }
  } catch {
    // Express API may not exist on Vercel
  }

  if (sbDone || apiDone) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
    }
    return { ok: true, deletedCount: Math.max(sbCount, apiCount) };
  }
  return {
    ok: false,
    error: sbError || apiError || 'Unable to reset tests right now.',
  };
}

export async function syncSubmissionToSupabase(
  result: ExamAttemptResult,
  studentId?: string,
  division?: string
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sesData } = await supabase.auth.getSession();
    const uid = studentId || sesData?.session?.user?.id;
    if (!uid) return false;
    const { error } = await supabase.from('it_exam_submissions').upsert(
      {
        attempt_id: result.attemptId,
        paper_id: result.paperId,
        paper_title: result.paperTitle || result.paperId,
        subject: result.subject || 'IT',
        subject_code: result.subjectCode || '99',
        college_index_no: result.collegeIndexNo || '3304004',
        batch: result.batch || 'B1',
        student_id: uid,
        student_name: result.studentName || 'Student',
        division: division || result.division || '-',
        roll_no: result.rollNumber || result.seatNo.replace(/^FYJC_/i, '') || '-',
        seat_no: result.seatNo,
        stream: result.stream || 'Commerce',
        time_taken_seconds: result.timeTakenSeconds || 0,
        auto_graded_score: result.autoGradedScore || 0,
        auto_graded_max: result.autoGradedMax || result.totalPaperMarks || 0,
        subjective_max: result.subjectiveMax || 0,
        total_paper_marks: result.totalPaperMarks || 0,
        percentage: result.percentage || 0,
        passed: Boolean(result.passed),
        pass_percentage: result.passPercentage || 35,
        answers: result.answers || {},
        section_breakdown: result.sectionBreakdown || [],
        question_evaluations: result.questionEvaluations || [],
        submitted_at: result.completedAt || new Date().toISOString(),
      },
      { onConflict: 'attempt_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function verifyItExamInvigilatorRemote(
  paperId: string,
  invigilatorCode: string
): Promise<boolean> {
  if (supabase) {
    try {
      const rpcRes = await supabase.rpc('verify_it_exam_invigilator', {
        p_paper_id: paperId,
        p_code: invigilatorCode,
      });
      if (!rpcRes.error && typeof rpcRes.data === 'boolean') {
        if (rpcRes.data) return true;
      }
    } catch {
      // fall through to API check
    }
  }
  try {
    const res = await fetch('/api/student/verify-invigilator', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paperId, invigilatorCode }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function verifyItExamFinishRemote(
  paperId: string,
  finishPassword: string
): Promise<boolean> {
  if (supabase) {
    try {
      const rpcRes = await supabase.rpc('verify_it_exam_finish', {
        p_paper_id: paperId,
        p_password: finishPassword,
      });
      if (!rpcRes.error && typeof rpcRes.data === 'boolean') {
        if (rpcRes.data) return true;
      }
    } catch {
      // fall through to API check
    }
  }
  try {
    const res = await fetch('/api/student/verify-finish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paperId, finishPassword }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
