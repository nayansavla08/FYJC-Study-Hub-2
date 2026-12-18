import { type SubjectItem } from '../constants/studyData';
import { getSavedSession, supabase } from './supabase';
import {
  CANDIDATE_BUCKETS,
  fetchSubjectPapers,
  notifySubjectPapersChange,
  resolveStorageBucket,
  stripPdfExtension,
} from './subjectResources';
import { fetchCustomTabStore } from './customTabContent';
import { fetchSubjectTabsConfigStore } from './subjectTabsConfig';
import { sanitizeErrorMessage } from './errorUtils';
import { clearCachedPdfUrl } from './pdfUtils';
import { compressPdfSmart } from './pdfCompressor';
import { invalidateCache } from './queryCache';

export interface OldPdfEntry {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  sectionLabel: string;
  bucket: string;
  filePath: string;
  fileName: string;
  sizeBytes: number | null;
  uploadDate: string | null;
  isCompressed: boolean;
  compressedAt: string | null;
  source:
    | 'storage_paper'
    | 'exam_portion'
    | 'evs_project'
    | 'exam_timetable'
    | 'announcement'
    | 'google_classroom'
    | 'custom_tab'
    | 'draft'
    | 'test_result'
    | 'storage_bucket';
  dbRowId?: string;
}

export interface SinglePdfCompressOutcome {
  entry: OldPdfEntry;
  ok: boolean;
  status: 'compressed' | 'already_optimized' | 'failed';
  beforeBytes: number;
  afterBytes: number;
  savedBytes: number;
  savedPercent: number;
  error?: string;
}

interface CompressionStatusRecord {
  storageKey: string;
  bucket: string;
  filePath: string;
  originalBytes: number | null;
  compressedBytes: number;
  compressedAt: string;
}

const LOCAL_COMPRESSION_STATUS_KEY = 'fyjc_admin_pdf_compression_status_v1';

export function formatPdfSizeInMb(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return 'Size N/A';
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 100) {
    return `${mb.toFixed(1)} MB`;
  }
  if (mb >= 0.01) {
    return `${mb.toFixed(2)} MB`;
  }
  return `${mb.toFixed(3)} MB`;
}

function isPdfPath(path: string | null | undefined, fileName?: string | null): boolean {
  const p = (path || '').trim().toLowerCase();
  const f = (fileName || '').trim().toLowerCase();
  return p.endsWith('.pdf') || (!p.includes('.') && f.endsWith('.pdf'));
}

function parseFolderAndName(filePath: string): { folder: string; name: string } {
  const clean = filePath.replace(/^\/+/, '');
  const idx = clean.lastIndexOf('/');
  if (idx === -1) {
    return { folder: '', name: clean };
  }
  return {
    folder: clean.slice(0, idx),
    name: clean.slice(idx + 1),
  };
}

function normalizeIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function readLocalCompressionStatusMap(): Record<string, CompressionStatusRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_COMPRESSION_STATUS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CompressionStatusRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCompressionStatus(record: CompressionStatusRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readLocalCompressionStatusMap();
    current[record.storageKey] = record;
    window.localStorage.setItem(LOCAL_COMPRESSION_STATUS_KEY, JSON.stringify(current));
  } catch {
    // Ignore quota failure
  }
}

async function fetchCompressionStatusMap(): Promise<Map<string, CompressionStatusRecord>> {
  const map = new Map<string, CompressionStatusRecord>();
  const local = readLocalCompressionStatusMap();
  for (const [k, v] of Object.entries(local)) {
    if (v && typeof v.compressedBytes === 'number') {
      map.set(k, v);
    }
  }

  if (!supabase) return map;
  try {
    const { data, error } = await supabase
      .from('pdf_compression_status')
      .select('storage_key, bucket, file_path, original_bytes, compressed_bytes, compressed_at');

    if (!error && Array.isArray(data)) {
      for (const row of data as Array<Record<string, unknown>>) {
        const storageKey = String(row.storage_key || '').trim();
        const compressedBytes = Number(row.compressed_bytes);
        if (!storageKey || !Number.isFinite(compressedBytes)) continue;
        const rec: CompressionStatusRecord = {
          storageKey,
          bucket: String(row.bucket || ''),
          filePath: String(row.file_path || ''),
          originalBytes:
            row.original_bytes !== null && Number.isFinite(Number(row.original_bytes))
              ? Number(row.original_bytes)
              : null,
          compressedBytes,
          compressedAt: normalizeIsoDate(row.compressed_at) || new Date().toISOString(),
        };
        map.set(storageKey, rec);
        writeLocalCompressionStatus(rec);
      }
    }
  } catch {
    // Table optional before migration 046; localStorage cache still works seamlessly
  }
  return map;
}

async function persistCompressionStatus(
  entry: OldPdfEntry,
  beforeBytes: number,
  afterBytes: number
): Promise<string> {
  const nowIso = new Date().toISOString();
  const storageKey = `${entry.bucket}::${entry.filePath}`;
  const rec: CompressionStatusRecord = {
    storageKey,
    bucket: entry.bucket,
    filePath: entry.filePath,
    originalBytes: beforeBytes,
    compressedBytes: afterBytes,
    compressedAt: nowIso,
  };
  writeLocalCompressionStatus(rec);

  if (supabase) {
    try {
      await supabase.from('pdf_compression_status').upsert(
        [
          {
            storage_key: storageKey,
            bucket: entry.bucket,
            file_path: entry.filePath,
            original_bytes: beforeBytes,
            compressed_bytes: afterBytes,
            compressed_at: nowIso,
            updated_at: nowIso,
          },
        ],
        { onConflict: 'storage_key' }
      );
    } catch {
      // Non-fatal if migration 046 hasn't been applied yet
    }
  }

  return nowIso;
}

async function ensureAdminSession(): Promise<{ ok: boolean; error?: string }> {
  const saved = getSavedSession();
  if (!saved || saved.role !== 'admin') {
    return { ok: false, error: 'Admin access required.' };
  }
  if (!supabase) {
    return { ok: false, error: 'Supabase connection is unavailable.' };
  }
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data?.session?.user && data?.session?.access_token) {
      const exp = data.session.expires_at ? data.session.expires_at * 1000 : 0;
      if (!exp || exp - Date.now() > 30_000) {
        return { ok: true };
      }
    }
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    if (!refreshErr && refreshed?.session?.user && refreshed?.session?.access_token) {
      return { ok: true };
    }
    return { ok: false, error: 'Your Admin session expired. Please sign in again.' };
  } catch {
    return { ok: false, error: 'Unable to verify Admin session.' };
  }
}

function inferExamPortionSection(
  rawSubjectId: string,
  subjectMap: Map<string, string>
): { subjectId: string; subjectName: string; sectionLabel: string } {
  if (rawSubjectId.startsWith('__pyq_item__')) {
    const rest = rawSubjectId.slice('__pyq_item__'.length);
    const sepIdx = rest.indexOf('__');
    const subjId = sepIdx >= 0 ? rest.slice(0, sepIdx) : rest;
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'PYQ Sub-Tab',
    };
  }

  if (rawSubjectId.startsWith('__gc_item__')) {
    const subjId = rawSubjectId.slice('__gc_item__'.length);
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'Classroom Notes',
    };
  }

  if (rawSubjectId.endsWith('__internal_eval')) {
    const subjId = rawSubjectId.slice(0, -'__internal_eval'.length);
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'Internal Evaluation',
    };
  }

  if (rawSubjectId.endsWith('__appreciation')) {
    const subjId = rawSubjectId.slice(0, -'__appreciation'.length);
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'Appreciation',
    };
  }

  if (rawSubjectId.endsWith('__pyq')) {
    const subjId = rawSubjectId.slice(0, -'__pyq'.length);
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'PYQ Note',
    };
  }

  if (rawSubjectId.endsWith('__sample')) {
    const subjId = rawSubjectId.slice(0, -'__sample'.length);
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'Sample Paper Note',
    };
  }

  return {
    subjectId: rawSubjectId,
    subjectName: subjectMap.get(rawSubjectId) || rawSubjectId || 'General',
    sectionLabel: 'Exam Portion',
  };
}

function inferStoragePathMetadata(
  filePath: string,
  subjectMap: Map<string, string>
): { subjectId: string; subjectName: string; sectionLabel: string } {
  const clean = filePath.replace(/^\/+/, '');
  const segments = clean.split('/').filter(Boolean);
  const first = (segments[0] || '').toLowerCase();
  const second = segments[1] || '';

  if (first === 'pyq' || first === 'pyqs') {
    const subjId = second || 'general';
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'PYQ',
    };
  }
  if (first === 'sample' || first === 'sample-papers' || first === 'sample_papers') {
    const subjId = second || 'general';
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || subjId || 'General',
      sectionLabel: 'Sample Paper',
    };
  }
  if (first === 'evs' || first === 'evs-project' || first === 'evs_project') {
    return {
      subjectId: 'evs',
      subjectName: 'EVS Project',
      sectionLabel: 'EVS',
    };
  }
  if (first === 'timetable' || first === 'timetables' || first === 'exam-timetables') {
    return {
      subjectId: 'timetable',
      subjectName: 'Exam Timetable',
      sectionLabel: 'Timetable',
    };
  }
  if (first === 'announcements') {
    return {
      subjectId: 'announcements',
      subjectName: 'Announcements',
      sectionLabel: 'Announcement PDF',
    };
  }
  if (first === 'classroom' || first === 'google-classroom' || first === 'gc') {
    const subjId = second && subjectMap.has(second) ? second : 'classroom';
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || 'Classroom Notes',
      sectionLabel: 'Classroom Notes',
    };
  }
  if (first === 'exam-portion' || first === 'exam-portions' || first === 'portions') {
    const subjId = second && subjectMap.has(second) ? second : 'exam-portion';
    return {
      subjectId: subjId,
      subjectName: subjectMap.get(subjId) || 'Exam Portion',
      sectionLabel: 'Exam Portion',
    };
  }
  if (first === 'doubts' || first === 'queries') {
    return {
      subjectId: 'doubts',
      subjectName: 'Student Doubts',
      sectionLabel: 'Doubt Attachment',
    };
  }
  if (first === 'results' || first === 'test-results') {
    return {
      subjectId: 'results',
      subjectName: 'Test Results',
      sectionLabel: 'Result PDF',
    };
  }
  for (const seg of segments) {
    if (subjectMap.has(seg)) {
      return {
        subjectId: seg,
        subjectName: subjectMap.get(seg) || seg,
        sectionLabel: 'Subject PDF',
      };
    }
  }
  return {
    subjectId: first || 'general',
    subjectName: first ? first.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Dashboard Storage',
    sectionLabel: 'Uploaded PDF',
  };
}

interface ScannedStorageObject {
  bucket: string;
  filePath: string;
  fileName: string;
  sizeBytes: number | null;
  createdAt: string | null;
}

async function scanAllBucketsRecursively(
  bucketsToScan: string[]
): Promise<{
  pdfObjects: ScannedStorageObject[];
  totalBucketStorageBytes: number;
}> {
  if (!supabase) return { pdfObjects: [], totalBucketStorageBytes: 0 };

  const pdfObjects: ScannedStorageObject[] = [];
  let totalBucketStorageBytes = 0;

  await Promise.all(
    bucketsToScan.map(async (bucket) => {
      const visitedFolders = new Set<string>();
      const queue: Array<{ folder: string; depth: number }> = [{ folder: '', depth: 0 }];

      while (queue.length > 0) {
        const current = queue.shift()!;
        if (visitedFolders.has(current.folder) || current.depth > 8) continue;
        visitedFolders.add(current.folder);

        let offset = 0;
        const limit = 1000;
        while (true) {
          try {
            const { data: objs, error } = await supabase!.storage
              .from(bucket)
              .list(current.folder, { limit, offset });

            if (error || !Array.isArray(objs) || objs.length === 0) {
              break;
            }

            for (const obj of objs) {
              const name = (obj?.name || '').trim();
              if (!name || name === '.emptyFolderPlaceholder') continue;

              const fullPath = current.folder ? `${current.folder}/${name}` : name;
              const metaObj =
                obj.metadata && typeof obj.metadata === 'object'
                  ? (obj.metadata as Record<string, unknown>)
                  : null;
              const hasSize =
                metaObj !== null &&
                typeof metaObj.size === 'number' &&
                Number.isFinite(metaObj.size);
              const isFolder = !obj.id && !hasSize && !name.includes('.');

              if (isFolder) {
                if (!visitedFolders.has(fullPath)) {
                  queue.push({ folder: fullPath, depth: current.depth + 1 });
                }
                continue;
              }

              const sizeBytes = hasSize ? Number(metaObj!.size) : null;
              if (sizeBytes !== null && sizeBytes >= 0) {
                totalBucketStorageBytes += sizeBytes;
              }

              const mime =
                metaObj && typeof metaObj.mimetype === 'string'
                  ? metaObj.mimetype.toLowerCase()
                  : '';
              if (isPdfPath(fullPath, name) || mime === 'application/pdf') {
                const rawDate =
                  (obj as { created_at?: unknown; updated_at?: unknown }).updated_at ||
                  (obj as { created_at?: unknown }).created_at;
                pdfObjects.push({
                  bucket,
                  filePath: fullPath,
                  fileName: name,
                  sizeBytes,
                  createdAt: normalizeIsoDate(rawDate),
                });
              }
            }

            if (objs.length < limit) break;
            offset += objs.length;
          } catch {
            break;
          }
        }
      }
    })
  );

  return { pdfObjects, totalBucketStorageBytes };
}

export async function scanAllSubjectOldPdfs(subjects: SubjectItem[]): Promise<{
  ok: boolean;
  entries: OldPdfEntry[];
  totalPdfBytes: number;
  totalStorageBytes: number;
  error?: string;
}> {
  const guard = await ensureAdminSession();
  if (!guard.ok) {
    return { ok: false, entries: [], totalPdfBytes: 0, totalStorageBytes: 0, error: guard.error };
  }
  if (!supabase) {
    return {
      ok: false,
      entries: [],
      totalPdfBytes: 0,
      totalStorageBytes: 0,
      error: 'Supabase is not configured.',
    };
  }

  const resolvedBucketRes = await resolveStorageBucket();
  const defaultBucket = resolvedBucketRes.bucket || 'fyfc-files';

  const subjectMap = new Map<string, string>();
  for (const subj of subjects) {
    subjectMap.set(subj.id, subj.name);
  }

  const compressionStatusPromise = fetchCompressionStatusMap();

  const deduped = new Map<string, OldPdfEntry>();
  const addEntry = (entry: OldPdfEntry) => {
    const cleanPath = entry.filePath.replace(/^\/+/, '');
    if (!cleanPath) return;
    const normalized: OldPdfEntry = { ...entry, filePath: cleanPath };
    const key = `${normalized.bucket}::${cleanPath}`;
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, normalized);
      return;
    }
    if (existing.sizeBytes === null && normalized.sizeBytes !== null) {
      existing.sizeBytes = normalized.sizeBytes;
    }
    if (!existing.uploadDate && normalized.uploadDate) {
      existing.uploadDate = normalized.uploadDate;
    }
    if (!existing.dbRowId && normalized.dbRowId) {
      existing.dbRowId = normalized.dbRowId;
      existing.source = normalized.source;
    }
    if (
      (existing.source === 'storage_bucket' || existing.title === 'Untitled PDF') &&
      normalized.source !== 'storage_bucket'
    ) {
      existing.title = normalized.title;
      existing.subjectId = normalized.subjectId;
      existing.subjectName = normalized.subjectName;
      existing.sectionLabel = normalized.sectionLabel;
      existing.source = normalized.source;
      existing.dbRowId = normalized.dbRowId || existing.dbRowId;
    }
  };

  // 1. Storage papers (PYQ & Sample Papers per Subject)
  await Promise.all(
    subjects.map(async (subj) => {
      const [pyqRes, sampleRes] = await Promise.all([
        fetchSubjectPapers(subj.id, 'pyq'),
        fetchSubjectPapers(subj.id, 'sample'),
      ]);

      for (const p of [...(pyqRes.papers || []), ...(sampleRes.papers || [])]) {
        if (!isPdfPath(p.path, p.fileName)) continue;
        addEntry({
          id: `paper::${p.bucket}::${p.path}`,
          title: p.year ? `${p.title} (${p.year})` : p.title,
          subjectId: subj.id,
          subjectName: subj.name,
          sectionLabel: p.category === 'pyq' ? 'PYQ' : 'Sample Paper',
          bucket: p.bucket || defaultBucket,
          filePath: p.path,
          fileName: p.fileName || parseFolderAndName(p.path).name,
          sizeBytes: typeof p.fileSize === 'number' && p.fileSize > 0 ? p.fileSize : null,
          uploadDate: normalizeIsoDate(p.createdAt),
          isCompressed: false,
          compressedAt: null,
          source: 'storage_paper',
        });
      }
    })
  );

  // 2. exam_portions (Exam Portion, Internal Eval, Appreciation, PYQ Sub-Tabs, GC fallback)
  try {
    const { data: epRows } = await supabase
      .from('exam_portions')
      .select('id, subject_id, title, instructions, file_path, file_name, created_at')
      .not('file_path', 'is', null)
      .order('created_at', { ascending: false });

    if (Array.isArray(epRows)) {
      for (const row of epRows as Array<Record<string, unknown>>) {
        const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
        const fileName =
          typeof row.file_name === 'string' && row.file_name.trim()
            ? row.file_name.trim()
            : parseFolderAndName(filePath).name;
        const rawSubjId = typeof row.subject_id === 'string' ? row.subject_id.trim() : '';

        if (!filePath || !isPdfPath(filePath, fileName)) continue;
        if (!rawSubjId || rawSubjId === '__subject_tabs_config__') continue;

        let bucket = defaultBucket;
        let parsedTitle = typeof row.title === 'string' ? row.title.trim() : '';
        let parsedYear = '';
        let isVideoGc = false;

        if (typeof row.instructions === 'string' && row.instructions.trim().startsWith('{')) {
          try {
            const meta = JSON.parse(row.instructions) as Record<string, unknown>;
            if (typeof meta.storageBucket === 'string' && meta.storageBucket.trim()) {
              bucket = meta.storageBucket.trim();
            }
            if (typeof meta.title === 'string' && meta.title.trim()) {
              parsedTitle = meta.title.trim();
            }
            if (typeof meta.year === 'string' && meta.year.trim()) {
              parsedYear = meta.year.trim();
            }
            if (meta.itemType === 'video') {
              isVideoGc = true;
            }
          } catch {
            // instructions is plain HTML/text
          }
        }

        if (isVideoGc) continue;

        const info = inferExamPortionSection(rawSubjId, subjectMap);
        const cleanTitle =
          stripPdfExtension(parsedTitle) || stripPdfExtension(fileName) || 'Untitled PDF';
        const displayTitle = parsedYear ? `${cleanTitle} (${parsedYear})` : cleanTitle;

        addEntry({
          id: `ep::${String(row.id || filePath)}`,
          title: displayTitle,
          subjectId: info.subjectId,
          subjectName: info.subjectName,
          sectionLabel: info.sectionLabel,
          bucket,
          filePath,
          fileName,
          sizeBytes: null,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'exam_portion',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. evs_project_items
  try {
    const { data: evsRows } = await supabase
      .from('evs_project_items')
      .select('id, item_type, title, file_path, file_name, storage_bucket, created_at')
      .not('file_path', 'is', null)
      .order('created_at', { ascending: false });

    if (Array.isArray(evsRows)) {
      for (const row of evsRows as Array<Record<string, unknown>>) {
        const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
        const fileName =
          typeof row.file_name === 'string' && row.file_name.trim()
            ? row.file_name.trim()
            : parseFolderAndName(filePath).name;
        if (!filePath || !isPdfPath(filePath, fileName)) continue;
        const bucket =
          typeof row.storage_bucket === 'string' && row.storage_bucket.trim()
            ? row.storage_bucket.trim()
            : defaultBucket;
        addEntry({
          id: `evs::${String(row.id || filePath)}`,
          title:
            stripPdfExtension(typeof row.title === 'string' ? row.title : '') ||
            stripPdfExtension(fileName) ||
            'EVS Document',
          subjectId: 'evs',
          subjectName: 'EVS',
          sectionLabel: 'EVS Project',
          bucket,
          filePath,
          fileName,
          sizeBytes: null,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'evs_project',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 4. examination_timetables
  try {
    const { data: ttRows } = await supabase
      .from('examination_timetables')
      .select('id, exam_type, title, file_path, file_name, storage_bucket, created_at')
      .not('file_path', 'is', null)
      .order('created_at', { ascending: false });

    if (Array.isArray(ttRows)) {
      for (const row of ttRows as Array<Record<string, unknown>>) {
        const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
        const fileName =
          typeof row.file_name === 'string' && row.file_name.trim()
            ? row.file_name.trim()
            : parseFolderAndName(filePath).name;
        if (!filePath || !isPdfPath(filePath, fileName)) continue;
        const bucket =
          typeof row.storage_bucket === 'string' && row.storage_bucket.trim()
            ? row.storage_bucket.trim()
            : defaultBucket;
        const examTypeLabel =
          row.exam_type === 'annual_exam' ? 'Annual Exam Timetable' : 'Unit Test II Timetable';
        addEntry({
          id: `tt::${String(row.id || filePath)}`,
          title:
            stripPdfExtension(typeof row.title === 'string' ? row.title : '') ||
            stripPdfExtension(fileName) ||
            examTypeLabel,
          subjectId: 'timetable',
          subjectName: 'Exam Timetable',
          sectionLabel: examTypeLabel,
          bucket,
          filePath,
          fileName,
          sizeBytes: null,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'exam_timetable',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 5. announcements attachments
  try {
    const { data: annRows } = await supabase
      .from('announcements')
      .select(
        'id, title, section_name, subject_name, target_subject_id, attachment_path, attachment_name, attachment_bucket, created_at'
      )
      .not('attachment_path', 'is', null)
      .order('created_at', { ascending: false });

    if (Array.isArray(annRows)) {
      for (const row of annRows as Array<Record<string, unknown>>) {
        const filePath = typeof row.attachment_path === 'string' ? row.attachment_path.trim() : '';
        const fileName =
          typeof row.attachment_name === 'string' && row.attachment_name.trim()
            ? row.attachment_name.trim()
            : parseFolderAndName(filePath).name;
        if (!filePath || !isPdfPath(filePath, fileName)) continue;
        const bucket =
          typeof row.attachment_bucket === 'string' && row.attachment_bucket.trim()
            ? row.attachment_bucket.trim()
            : defaultBucket;
        const targetSubjId =
          typeof row.target_subject_id === 'string' ? row.target_subject_id.trim() : '';
        const explicitSubjName =
          typeof row.subject_name === 'string' ? row.subject_name.trim() : '';
        addEntry({
          id: `ann::${String(row.id || filePath)}`,
          title:
            stripPdfExtension(typeof row.title === 'string' ? row.title : '') ||
            stripPdfExtension(fileName) ||
            'Announcement PDF',
          subjectId: targetSubjId || 'announcements',
          subjectName:
            explicitSubjName ||
            (targetSubjId ? subjectMap.get(targetSubjId) || targetSubjId : '') ||
            'Announcements',
          sectionLabel:
            typeof row.section_name === 'string' && row.section_name.trim()
              ? row.section_name.trim()
              : 'Announcement',
          bucket,
          filePath,
          fileName,
          sizeBytes: null,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'announcement',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 6. google_classroom_items (Notes PDFs)
  try {
    const { data: gcRows } = await supabase
      .from('google_classroom_items')
      .select('id, subject_id, item_type, title, file_path, file_name, storage_bucket, file_size, created_at')
      .eq('item_type', 'note')
      .order('created_at', { ascending: false });

    if (Array.isArray(gcRows)) {
      for (const row of gcRows as Array<Record<string, unknown>>) {
        const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
        const fileName =
          typeof row.file_name === 'string' && row.file_name.trim()
            ? row.file_name.trim()
            : parseFolderAndName(filePath).name;
        if (!filePath || !isPdfPath(filePath, fileName)) continue;

        const subjId = typeof row.subject_id === 'string' ? row.subject_id.trim() : '';
        const bucket =
          typeof row.storage_bucket === 'string' && row.storage_bucket.trim()
            ? row.storage_bucket.trim()
            : defaultBucket;
        const fileSize = typeof row.file_size === 'number' && row.file_size > 0 ? row.file_size : null;

        addEntry({
          id: `gc::${String(row.id || filePath)}`,
          title:
            stripPdfExtension(typeof row.title === 'string' ? row.title : '') ||
            stripPdfExtension(fileName) ||
            'Classroom Note',
          subjectId: subjId,
          subjectName: subjectMap.get(subjId) || subjId || 'General',
          sectionLabel: 'Classroom Notes',
          bucket,
          filePath,
          fileName,
          sizeBytes: fileSize,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'google_classroom',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 7. Custom Subject Tabs PDFs
  try {
    const [tabStoreRes, tabsCfgRes] = await Promise.all([
      fetchCustomTabStore(),
      fetchSubjectTabsConfigStore(),
    ]);

    const tabLookup = new Map<string, { subjectId: string; label: string }>();
    for (const [subjId, cfg] of Object.entries(tabsCfgRes.store.bySubject || {})) {
      for (const ct of cfg.customTabs || []) {
        tabLookup.set(ct.id, {
          subjectId: subjId,
          label: cfg.labelOverrides?.[ct.id] || ct.label || 'Custom Tab',
        });
      }
    }
    for (const adminMap of Object.values(tabsCfgRes.store.byAdminAndSubject || {})) {
      for (const [subjId, cfg] of Object.entries(adminMap || {})) {
        for (const ct of cfg.customTabs || []) {
          if (!tabLookup.has(ct.id)) {
            tabLookup.set(ct.id, {
              subjectId: subjId,
              label: cfg.labelOverrides?.[ct.id] || ct.label || 'Custom Tab',
            });
          }
        }
      }
    }

    for (const pdf of tabStoreRes.store.pdfItems || []) {
      if (!pdf.filePath || !isPdfPath(pdf.filePath, pdf.fileName)) continue;
      const mapped = tabLookup.get(pdf.tabId);
      const subjId = mapped?.subjectId || 'custom';
      const subjName = mapped?.subjectId
        ? subjectMap.get(mapped.subjectId) || mapped.subjectId
        : 'Subject Custom Tab';
      const sectionLabel = mapped?.label || 'Custom Tab';

      addEntry({
        id: `ctab::${pdf.id}`,
        title: stripPdfExtension(pdf.title) || stripPdfExtension(pdf.fileName) || 'Document',
        subjectId: subjId,
        subjectName: subjName,
        sectionLabel,
        bucket: pdf.storageBucket || defaultBucket,
        filePath: pdf.filePath,
        fileName: pdf.fileName || parseFolderAndName(pdf.filePath).name,
        sizeBytes: null,
        uploadDate: normalizeIsoDate((pdf as { createdAt?: unknown }).createdAt),
        isCompressed: false,
        compressedAt: null,
        source: 'custom_tab',
        dbRowId: pdf.id,
      });
    }
  } catch {
    // Non-fatal
  }

  // 8. content_drafts (any drafted PDFs saved in Storage)
  try {
    const { data: draftRows } = await supabase
      .from('content_drafts')
      .select('id, section_label, subject_id, subject_name, title, metadata, created_at')
      .order('created_at', { ascending: false });

    if (Array.isArray(draftRows)) {
      for (const row of draftRows as Array<Record<string, unknown>>) {
        const meta =
          row.metadata && typeof row.metadata === 'object'
            ? (row.metadata as Record<string, unknown>)
            : null;
        if (!meta) continue;
        const filePath =
          typeof meta.filePath === 'string'
            ? meta.filePath.trim()
            : typeof meta.file_path === 'string'
            ? meta.file_path.trim()
            : '';
        const fileName =
          typeof meta.fileName === 'string'
            ? meta.fileName.trim()
            : typeof meta.file_name === 'string'
            ? meta.file_name.trim()
            : parseFolderAndName(filePath).name;
        if (!filePath || !isPdfPath(filePath, fileName)) continue;
        const bucket =
          typeof meta.storageBucket === 'string' && meta.storageBucket.trim()
            ? meta.storageBucket.trim()
            : defaultBucket;
        const subjId = typeof row.subject_id === 'string' ? row.subject_id.trim() : 'drafts';
        const subjName =
          (typeof row.subject_name === 'string' && row.subject_name.trim()) ||
          subjectMap.get(subjId) ||
          'Drafts';
        addEntry({
          id: `draft::${String(row.id || filePath)}`,
          title:
            stripPdfExtension(typeof row.title === 'string' ? row.title : '') ||
            stripPdfExtension(fileName) ||
            'Draft PDF',
          subjectId: subjId,
          subjectName: subjName,
          sectionLabel:
            typeof row.section_label === 'string' && row.section_label.trim()
              ? `Draft (${row.section_label.trim()})`
              : 'Draft PDF',
          bucket,
          filePath,
          fileName,
          sizeBytes: null,
          uploadDate: normalizeIsoDate(row.created_at),
          isCompressed: false,
          compressedAt: null,
          source: 'draft',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 9. Dynamic full recursive scan of ALL Supabase Storage buckets
  const bucketSet = new Set<string>([defaultBucket, ...CANDIDATE_BUCKETS]);
  try {
    const { data: apiBuckets } = await supabase.storage.listBuckets();
    if (Array.isArray(apiBuckets)) {
      for (const b of apiBuckets) {
        if (b?.name) bucketSet.add(b.name);
        if (b?.id) bucketSet.add(b.id);
      }
    }
  } catch {
    // Non-fatal: listBuckets may be restricted without migration 046; CANDIDATE_BUCKETS still scanned
  }

  for (const existing of deduped.values()) {
    if (existing.bucket) bucketSet.add(existing.bucket);
  }

  const { pdfObjects, totalBucketStorageBytes } = await scanAllBucketsRecursively(
    Array.from(bucketSet)
  );

  for (const obj of pdfObjects) {
    const inferred = inferStoragePathMetadata(obj.filePath, subjectMap);
    addEntry({
      id: `storage::${obj.bucket}::${obj.filePath}`,
      title: stripPdfExtension(obj.fileName) || 'Untitled PDF',
      subjectId: inferred.subjectId,
      subjectName: inferred.subjectName,
      sectionLabel: inferred.sectionLabel,
      bucket: obj.bucket,
      filePath: obj.filePath,
      fileName: obj.fileName,
      sizeBytes: obj.sizeBytes,
      uploadDate: obj.createdAt,
      isCompressed: false,
      compressedAt: null,
      source: 'storage_bucket',
    });
  }

  // 10. Resolve Compression Status + compute total PDF bytes + sort Biggest MB on Top
  const statusMap = await compressionStatusPromise;
  const entries = Array.from(deduped.values());

  let totalPdfBytes = 0;
  for (const entry of entries) {
    if (typeof entry.sizeBytes === 'number' && entry.sizeBytes >= 0) {
      totalPdfBytes += entry.sizeBytes;
    }
    const key = `${entry.bucket}::${entry.filePath}`;
    const savedStatus = statusMap.get(key);
    if (savedStatus) {
      // Matches compressed size OR file did not grow after compression
      const matchesCompressedSize =
        entry.sizeBytes === null ||
        entry.sizeBytes <= savedStatus.compressedBytes + 512;
      if (matchesCompressedSize) {
        entry.isCompressed = true;
        entry.compressedAt = savedStatus.compressedAt;
      }
    }
  }

  const totalStorageBytes = Math.max(totalBucketStorageBytes, totalPdfBytes);

  // Sort strictly by File Size descending (Biggest MB on Top)
  entries.sort((a, b) => {
    const sa = a.sizeBytes ?? -1;
    const sb = b.sizeBytes ?? -1;
    if (sb !== sa) return sb - sa;
    const da = a.uploadDate ? new Date(a.uploadDate).getTime() : 0;
    const db = b.uploadDate ? new Date(b.uploadDate).getTime() : 0;
    if (db !== da) return db - da;
    return a.title.localeCompare(b.title);
  });

  return { ok: true, entries, totalPdfBytes, totalStorageBytes };
}

export async function compressSingleOldPdf(
  entry: OldPdfEntry
): Promise<SinglePdfCompressOutcome> {
  const guard = await ensureAdminSession();
  if (!guard.ok || !supabase) {
    return {
      entry,
      ok: false,
      status: 'failed',
      beforeBytes: entry.sizeBytes ?? 0,
      afterBytes: entry.sizeBytes ?? 0,
      savedBytes: 0,
      savedPercent: 0,
      error: guard.error || 'Admin access required.',
    };
  }

  // 1. Download original binary
  let downloadedBlob: Blob | null = null;
  try {
    const { data, error: dlErr } = await supabase.storage
      .from(entry.bucket)
      .download(entry.filePath);

    if (dlErr || !data || data.size <= 0) {
      return {
        entry,
        ok: false,
        status: 'failed',
        beforeBytes: entry.sizeBytes ?? 0,
        afterBytes: entry.sizeBytes ?? 0,
        savedBytes: 0,
        savedPercent: 0,
        error: sanitizeErrorMessage(
          dlErr?.message || 'Original PDF could not be downloaded from Storage.',
          'Original PDF could not be downloaded from Storage.'
        ),
      };
    }
    downloadedBlob = data;
  } catch (err) {
    return {
      entry,
      ok: false,
      status: 'failed',
      beforeBytes: entry.sizeBytes ?? 0,
      afterBytes: entry.sizeBytes ?? 0,
      savedBytes: 0,
      savedPercent: 0,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : 'Download failed.',
        'Download failed.'
      ),
    };
  }

  // 2. Smart compression (70% JPEG raster images, strip metadata, object streams, vector text untouched)
  const comp = await compressPdfSmart(downloadedBlob, entry.fileName, {
    imageQuality: 0.7,
    maxImageDimension: 1800,
    stripMetadata: true,
  });

  if (!comp.ok) {
    return {
      entry,
      ok: false,
      status: 'failed',
      beforeBytes: downloadedBlob.size,
      afterBytes: downloadedBlob.size,
      savedBytes: 0,
      savedPercent: 0,
      error: comp.error || 'Unable to compress PDF safely.',
    };
  }

  if (!comp.didShrink) {
    await persistCompressionStatus(entry, comp.originalBytes, comp.originalBytes);
    return {
      entry,
      ok: true,
      status: 'already_optimized',
      beforeBytes: comp.originalBytes,
      afterBytes: comp.originalBytes,
      savedBytes: 0,
      savedPercent: 0,
    };
  }

  // 3. Atomic overwrite at exact same bucket & filePath (upsert: true; NEVER delete first)
  try {
    const { error: uploadErr } = await supabase.storage
      .from(entry.bucket)
      .upload(entry.filePath, comp.file, {
        contentType: 'application/pdf',
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadErr) {
      return {
        entry,
        ok: false,
        status: 'failed',
        beforeBytes: comp.originalBytes,
        afterBytes: comp.originalBytes,
        savedBytes: 0,
        savedPercent: 0,
        error: sanitizeErrorMessage(
          uploadErr.message,
          'Compressed PDF upload failed; original file kept safely.'
        ),
      };
    }
  } catch (err) {
    return {
      entry,
      ok: false,
      status: 'failed',
      beforeBytes: comp.originalBytes,
      afterBytes: comp.originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : 'Upload failed.',
        'Compressed PDF upload failed; original file kept safely.'
      ),
    };
  }

  // 4. Clear cached view URL + persist Admin compression status
  clearCachedPdfUrl(entry.filePath);
  await persistCompressionStatus(entry, comp.originalBytes, comp.compressedBytes);

  // 5. Update DB metadata file_size for Classroom Notes (best-effort)
  if (entry.source === 'google_classroom' && entry.dbRowId) {
    try {
      await supabase
        .from('google_classroom_items')
        .update({ file_size: comp.compressedBytes })
        .eq('id', entry.dbRowId);
      invalidateCache('gc_');
    } catch {
      // Non-fatal
    }
  }

  return {
    entry,
    ok: true,
    status: 'compressed',
    beforeBytes: comp.originalBytes,
    afterBytes: comp.compressedBytes,
    savedBytes: comp.savedBytes,
    savedPercent: comp.savedPercent,
  };
}

export function broadcastOldPdfCompressionRefresh(): void {
  notifySubjectPapersChange();
}
