import { type SubjectItem } from '../constants/studyData';
import { getSavedSession, supabase } from './supabase';
import {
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
  source: 'storage_paper' | 'exam_portion' | 'google_classroom' | 'custom_tab';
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

export async function scanAllSubjectOldPdfs(subjects: SubjectItem[]): Promise<{
  ok: boolean;
  entries: OldPdfEntry[];
  error?: string;
}> {
  const guard = await ensureAdminSession();
  if (!guard.ok) {
    return { ok: false, entries: [], error: guard.error };
  }
  if (!supabase) {
    return { ok: false, entries: [], error: 'Supabase is not configured.' };
  }

  const resolvedBucketRes = await resolveStorageBucket();
  const defaultBucket = resolvedBucketRes.bucket || 'fyfc-files';

  const subjectMap = new Map<string, string>();
  for (const subj of subjects) {
    subjectMap.set(subj.id, subj.name);
  }

  const deduped = new Map<string, OldPdfEntry>();
  const addEntry = (entry: OldPdfEntry) => {
    const key = `${entry.bucket}::${entry.filePath}`;
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, entry);
      return;
    }
    // Prefer entry that already carries a known size or richer dbRowId
    if (existing.sizeBytes === null && entry.sizeBytes !== null) {
      existing.sizeBytes = entry.sizeBytes;
    }
    if (!existing.dbRowId && entry.dbRowId) {
      existing.dbRowId = entry.dbRowId;
      existing.source = entry.source;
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
          source: 'storage_paper',
        });
      }
    })
  );

  // 2. exam_portions table rows (Exam Portion, Internal Eval, Appreciation, PYQ Sub-Tabs, GC fallback)
  try {
    const { data: epRows } = await supabase
      .from('exam_portions')
      .select('id, subject_id, title, instructions, file_path, file_name')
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
          source: 'exam_portion',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. google_classroom_items (Notes PDFs)
  try {
    const { data: gcRows } = await supabase
      .from('google_classroom_items')
      .select('id, subject_id, item_type, title, file_path, file_name, storage_bucket, file_size')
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
          source: 'google_classroom',
          dbRowId: typeof row.id === 'string' ? row.id : undefined,
        });
      }
    }
  } catch {
    // Table might not exist yet in some setups; handled by exam_portions sentinel fallback above
  }

  // 4. Custom Subject Tabs PDFs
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
        source: 'custom_tab',
        dbRowId: pdf.id,
      });
    }
  } catch {
    // Non-fatal
  }

  // 5. Batch-resolve any missing file sizes via storage.list(folder) metadata (no full PDF downloads)
  const entries = Array.from(deduped.values());
  const folderBucketsToList = new Map<string, { bucket: string; folder: string }>();
  for (const entry of entries) {
    if (entry.sizeBytes !== null) continue;
    const { folder } = parseFolderAndName(entry.filePath);
    const key = `${entry.bucket}::${folder}`;
    if (!folderBucketsToList.has(key)) {
      folderBucketsToList.set(key, { bucket: entry.bucket, folder });
    }
  }

  const sizeLookup = new Map<string, number>();
  const folderTasks = Array.from(folderBucketsToList.values());
  await Promise.all(
    folderTasks.map(async ({ bucket, folder }) => {
      try {
        const { data: objs } = await supabase!.storage.from(bucket).list(folder, {
          limit: 500,
        });
        if (!Array.isArray(objs)) return;
        for (const obj of objs) {
          if (!obj?.name) continue;
          const metaObj =
            obj.metadata && typeof obj.metadata === 'object'
              ? (obj.metadata as Record<string, unknown>)
              : null;
          const sz = metaObj && typeof metaObj.size === 'number' ? metaObj.size : null;
          if (sz !== null && sz >= 0) {
            const fullPath = folder ? `${folder}/${obj.name}` : obj.name;
            sizeLookup.set(`${bucket}::${fullPath}`, sz);
          }
        }
      } catch {
        // Non-fatal
      }
    })
  );

  for (const entry of entries) {
    if (entry.sizeBytes === null) {
      const found = sizeLookup.get(`${entry.bucket}::${entry.filePath}`);
      if (typeof found === 'number') {
        entry.sizeBytes = found;
      }
    }
  }

  // Sort largest files first (unknown sizes at bottom) so Admin immediately spots heavy PDFs
  entries.sort((a, b) => {
    const sa = a.sizeBytes ?? -1;
    const sb = b.sizeBytes ?? -1;
    if (sb !== sa) return sb - sa;
    return a.title.localeCompare(b.title);
  });

  return { ok: true, entries };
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
    // Original PDF remains completely untouched in Storage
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
    // Already maximally optimized -> keep exact original file in Storage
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

  // 4. Clear cached view URL so next view loads the freshly compressed PDF
  clearCachedPdfUrl(entry.filePath);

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
