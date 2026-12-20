import { getSavedSession, supabase } from './supabase';
import { isCurrentSessionAdmin, isCurrentSessionBlockedStudent } from './blockedStudents';
import { sanitizeErrorMessage } from './errorUtils';
import { getHubFileViewUrl, downloadHubFile } from './hubContent';
import { cachedFetch, invalidateCache } from './queryCache';
import {
  deleteSubjectPaper,
  fetchSubjectPapers,
  resolveStorageBucket,
  stripPdfExtension,
  updateSubjectPaper,
  type SubjectPaper,
} from './subjectResources';
import { sanitizePdfViewUrl, validatePdfFile } from './pdfUtils';
import { compressPdfSmart, type PdfCompressionResult } from './pdfCompressor';

import { sanitizeExternalUrl } from './urlUtils';

export interface PyqSubTabDef {
  id: string;
  label: string;
  isBuiltIn?: boolean;
  is_visible?: boolean;
}

export interface PyqSubTabItem {
  id: string;
  subjectId: string;
  subTabId: string;
  title: string;
  year: string;
  noteHtml: string;
  linkUrl?: string;
  filePath: string;
  fileName: string;
  storageBucket: string;
  isPublished: boolean;
  isLegacy?: boolean;
  legacyPaper?: SubjectPaper;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_PYQ_SUB_TABS: PyqSubTabDef[] = [
  {
    id: 'kj_somaiya',
    label: 'Paper Set 1',
    isBuiltIn: true,
    is_visible: true,
  },
  {
    id: 'other_colleges',
    label: 'Paper Set 2',
    isBuiltIn: true,
    is_visible: true,
  },
];

const LOCAL_PYQ_TABS_KEY = 'fyjc_pyq_sub_tabs_v1';
const LOCAL_PYQ_ITEMS_KEY = 'fyjc_pyq_sub_items_v1';
const LOCAL_LEGACY_PUBLISH_KEY = 'fyjc_pyq_legacy_publish_v1';
const PYQ_EVENT = 'fyjc-pyq-subtabs-changed';
const PYQ_CHANNEL = 'fyjc_pyq_subtabs_updates';
const PYQ_TABS_SENTINEL_PREFIX = '__pyq_tabs__';
const PYQ_ITEM_SENTINEL_PREFIX = '__pyq_item__';
const PYQ_LEGACY_STATE_PREFIX = '__pyq_legacy_state__';

const memoryPyqTabsCache = new Map<string, PyqSubTabDef[]>();
const memoryPyqItemsCache = new Map<string, PyqSubTabItem[]>();

export function clearStalePyqTabsCache(): void {
  memoryPyqTabsCache.clear();
  memoryPyqItemsCache.clear();
  invalidateCache('pyq_tabs::');
  invalidateCache('pyq_items::');
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_PYQ_TABS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getInstantPyqSubTabs(subjectId: string): PyqSubTabDef[] | null {
  const mem = memoryPyqTabsCache.get(subjectId);
  if (mem) return mem;
  const local = readLocalTabsMap()[subjectId];
  if (local) {
    const normalized = normalizePyqTabs(local);
    memoryPyqTabsCache.set(subjectId, normalized);
    return normalized;
  }
  return null;
}

export function getInstantPyqSubTabItems(
  subjectId: string,
  isAdmin: boolean
): PyqSubTabItem[] | null {
  const mem = memoryPyqItemsCache.get(subjectId);
  if (mem) return isAdmin ? mem : mem.filter((item) => item.isPublished);
  const local = readLocalItemsMap()[subjectId];
  if (local) {
    memoryPyqItemsCache.set(subjectId, local);
    return isAdmin ? local : local.filter((item) => item.isPublished);
  }
  return null;
}

const localPyqBlobs = new Map<string, Blob>();

export function createPyqSubTabId(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 6);
  return `pyqtab_${slug || 'tab'}_${Date.now().toString(36)}_${rand}`;
}

export function formatPyqDisplayTitle(item: {
  title: string;
  year?: string;
  fileName?: string;
}): string {
  const cleanTitle = stripPdfExtension(item.title || '').trim();
  const cleanYear = (item.year || '').trim();
  if (cleanTitle && cleanYear) {
    return `${cleanTitle} (${cleanYear})`;
  }
  if (cleanTitle) return cleanTitle;
  if (cleanYear) return cleanYear;
  const fromFile = stripPdfExtension(item.fileName || '').trim();
  return fromFile || 'Question Paper';
}

function broadcastPyqChange(subjectId: string): void {
  invalidateCache(`pyq_tabs::${subjectId}`);
  invalidateCache(`pyq_items::${subjectId}`);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PYQ_EVENT, { detail: { subjectId } }));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(PYQ_CHANNEL);
      ch.postMessage({ subjectId, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function subscribePyqSubTabs(
  subjectId: string,
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: number | null = null;
  const trigger = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onUpdate();
    }, 150);
  };

  const handleEvent = (e: Event) => {
    const ce = e as CustomEvent<{ subjectId?: string }>;
    if (!ce.detail?.subjectId || ce.detail.subjectId === subjectId) trigger();
  };

  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === LOCAL_PYQ_TABS_KEY ||
      e.key === LOCAL_PYQ_ITEMS_KEY ||
      e.key === LOCAL_LEGACY_PUBLISH_KEY
    ) {
      trigger();
    }
  };

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(PYQ_CHANNEL);
      ch.onmessage = (ev) => {
        const d = ev.data as { subjectId?: string } | null;
        if (!d?.subjectId || d.subjectId === subjectId) trigger();
      };
    } catch {
      ch = null;
    }
  }

  let active = true;
  let rt: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    void ensureAuthenticatedSupabaseSession().then((authed) => {
      if (!active || !authed || !supabase) return;
      rt = supabase
        .channel(`pyq-subtabs-rt-${subjectId}-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'exam_portions' },
          trigger
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'subject_sub_tabs' },
          trigger
        )
        .subscribe();
    });
  }

  window.addEventListener(PYQ_EVENT, handleEvent as EventListener);
  window.addEventListener('storage', handleStorage);

  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(PYQ_EVENT, handleEvent as EventListener);
    window.removeEventListener('storage', handleStorage);
    if (ch) {
      try {
        ch.close();
      } catch {
        // Ignore
      }
    }
    if (rt && supabase) {
      void supabase.removeChannel(rt);
    }
  };
}

function readLocalTabsMap(): Record<string, PyqSubTabDef[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PYQ_TABS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, PyqSubTabDef[]>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalTabs(subjectId: string, tabs: PyqSubTabDef[]): void {
  memoryPyqTabsCache.set(subjectId, tabs);
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalTabsMap();
    map[subjectId] = tabs;
    window.localStorage.setItem(LOCAL_PYQ_TABS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function readLocalItemsMap(): Record<string, PyqSubTabItem[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PYQ_ITEMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, PyqSubTabItem[]>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalItems(subjectId: string, items: PyqSubTabItem[]): void {
  memoryPyqItemsCache.set(subjectId, items);
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalItemsMap();
    map[subjectId] = items;
    window.localStorage.setItem(LOCAL_PYQ_ITEMS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function readLocalLegacyStateMap(): Record<string, Record<string, boolean>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_LEGACY_PUBLISH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, Record<string, boolean>>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalLegacyState(subjectId: string, mapForSubj: Record<string, boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readLocalLegacyStateMap();
    all[subjectId] = mapForSubj;
    window.localStorage.setItem(LOCAL_LEGACY_PUBLISH_KEY, JSON.stringify(all));
  } catch {
    // Ignore
  }
}

function normalizePyqTabs(raw: unknown): PyqSubTabDef[] {
  if (!Array.isArray(raw)) return DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }));
  const seen = new Set<string>();
  const out: PyqSubTabDef[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as {
      id?: unknown;
      label?: unknown;
      isBuiltIn?: unknown;
      is_visible?: unknown;
    };
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label,
      isBuiltIn: Boolean(rec.isBuiltIn),
      is_visible: rec.is_visible !== false,
    });
  }
  return out.length > 0 ? out : DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }));
}

async function ensureAuthenticatedSupabaseSession(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data?.session?.user && data?.session?.access_token) {
      const expiresAtMs = data.session.expires_at ? data.session.expires_at * 1000 : 0;
      if (!expiresAtMs || expiresAtMs - Date.now() > 30_000) {
        return true;
      }
    }
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    return (
      !refreshErr &&
      Boolean(refreshed?.session?.user && refreshed?.session?.access_token)
    );
  } catch {
    return false;
  }
}

export async function fetchPyqSubTabs(subjectId: string): Promise<PyqSubTabDef[]> {
  if (!supabase) {
    const local = readLocalTabsMap()[subjectId];
    return local ? normalizePyqTabs(local) : DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }));
  }

  const defaults = DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }));
  if (!(await ensureAuthenticatedSupabaseSession())) {
    return defaults;
  }

  try {
    const { data, error } = await supabase
      .from('exam_portions')
      .select('instructions, updated_at')
      .eq('subject_id', `${PYQ_TABS_SENTINEL_PREFIX}${subjectId}`)
      .order('updated_at', { ascending: false })
      .limit(1);

    const latest = Array.isArray(data) ? data[0] : null;
    if (!error && latest && typeof latest.instructions === 'string') {
      const parsed = JSON.parse(latest.instructions) as { tabs?: unknown };
      const normalized = normalizePyqTabs(parsed?.tabs);
      writeLocalTabs(subjectId, normalized);
      return normalized;
    }
  } catch {
    // Return defaults when DB has no custom rows yet
  }
  return defaults;
}

export async function savePyqSubTabs(
  subjectId: string,
  tabs: PyqSubTabDef[]
): Promise<{ ok: boolean; tabs: PyqSubTabDef[]; error?: string }> {
  const normalized = normalizePyqTabs(tabs);
  const seenLabels = new Set<string>();
  for (const t of normalized) {
    const clean = t.label.trim().replace(/\s+/g, ' ');
    if (!clean) {
      return { ok: false, tabs: normalized, error: 'Tab name cannot be empty.' };
    }
    const lower = clean.toLowerCase();
    if (seenLabels.has(lower)) {
      return {
        ok: false,
        tabs: normalized,
        error: `Duplicate tab name "${clean}" is not allowed.`,
      };
    }
    seenLabels.add(lower);
    t.label = clean;
  }

  if (!supabase) {
    writeLocalTabs(subjectId, normalized);
    broadcastPyqChange(subjectId);
    return { ok: true, tabs: normalized };
  }
  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      tabs: normalized,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  try {
    const { data: authData } = await supabase.auth.getUser();
    const sentinelKey = `${PYQ_TABS_SENTINEL_PREFIX}${subjectId}`;
    const payload = JSON.stringify({ tabs: normalized });

    const { data: existingRows, error: selectError } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', sentinelKey)
      .order('updated_at', { ascending: false });

    if (selectError) {
      return {
        ok: false,
        tabs: normalized,
        error: sanitizeErrorMessage(selectError.message, 'Unable to save question paper tabs.'),
      };
    }

    const rows = Array.isArray(existingRows) ? existingRows : [];
    const primaryId = rows[0]?.id as string | undefined;

    if (primaryId) {
      const { error } = await supabase
        .from('exam_portions')
        .update({ instructions: payload, updated_at: new Date().toISOString() })
        .eq('id', primaryId);
      if (error) {
        return {
          ok: false,
          tabs: normalized,
          error: sanitizeErrorMessage(error.message, 'Unable to save question paper tabs.'),
        };
      }
      if (rows.length > 1) {
        const duplicateIds = rows
          .slice(1)
          .map((r) => String(r.id || ''))
          .filter(Boolean);
        if (duplicateIds.length > 0) {
          await supabase.from('exam_portions').delete().in('id', duplicateIds);
        }
      }
    } else {
      const { error } = await supabase.from('exam_portions').insert([
        {
          subject_id: sentinelKey,
          title: 'PYQ Sub-Tabs',
          instructions: payload,
          created_by: authData?.user?.id || null,
        },
      ]);
      if (error) {
        return {
          ok: false,
          tabs: normalized,
          error: sanitizeErrorMessage(error.message, 'Unable to save question paper tabs.'),
        };
      }
    }

    // Mirror sub-tab rows & is_visible to public.subject_sub_tabs when migration 031 is active
    try {
      const nowIso = new Date().toISOString();
      const rowsToUpsert = normalized.map((t, idx) => ({
        subject_id: subjectId,
        parent_tab_id: 'pyq',
        sub_tab_id: t.id,
        label: t.label,
        is_built_in: Boolean(t.isBuiltIn),
        sort_order: idx,
        is_visible: t.is_visible !== false,
        updated_by: authData?.user?.id || null,
        updated_at: nowIso,
      }));
      const { error: sstErr } = await supabase
        .from('subject_sub_tabs')
        .upsert(rowsToUpsert, { onConflict: 'subject_id,parent_tab_id,sub_tab_id' });
      if (!sstErr) {
        const keepIds = new Set(normalized.map((t) => t.id));
        const { data: existingSst } = await supabase
          .from('subject_sub_tabs')
          .select('id, sub_tab_id')
          .eq('subject_id', subjectId)
          .eq('parent_tab_id', 'pyq');
        if (Array.isArray(existingSst)) {
          const deleteIds = existingSst
            .filter((r) => !keepIds.has(String(r.sub_tab_id || '')))
            .map((r) => String(r.id || ''))
            .filter(Boolean);
          if (deleteIds.length > 0) {
            await supabase.from('subject_sub_tabs').delete().in('id', deleteIds);
          }
        }
      }
    } catch {
      // Graceful fallback before migration 031 runs
    }

    writeLocalTabs(subjectId, normalized);
    broadcastPyqChange(subjectId);
    return { ok: true, tabs: normalized };
  } catch (err) {
    return {
      ok: false,
      tabs: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save question paper tabs.'
      ),
    };
  }
}

async function fetchLegacyPublishMap(subjectId: string): Promise<Record<string, boolean>> {
  const local = readLocalLegacyStateMap()[subjectId] || {};
  if (!supabase || !(await ensureAuthenticatedSupabaseSession())) return local;

  try {
    const { data, error } = await supabase
      .from('exam_portions')
      .select('instructions, updated_at')
      .eq('subject_id', `${PYQ_LEGACY_STATE_PREFIX}${subjectId}`)
      .order('updated_at', { ascending: false })
      .limit(1);

    const latest = Array.isArray(data) ? data[0] : null;
    if (!error && latest && typeof latest.instructions === 'string') {
      const parsed = JSON.parse(latest.instructions) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const clean: Record<string, boolean> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'boolean') clean[k] = v;
        }
        writeLocalLegacyState(subjectId, clean);
        return clean;
      }
    }
  } catch {
    // Fallback to local
  }
  return local;
}

async function saveLegacyPublishEntry(
  subjectId: string,
  legacyId: string,
  isPublished: boolean
): Promise<{ ok: boolean; error?: string }> {
  const current = await fetchLegacyPublishMap(subjectId);
  const nextMap = { ...current, [legacyId]: isPublished };

  if (!supabase) {
    writeLocalLegacyState(subjectId, nextMap);
    broadcastPyqChange(subjectId);
    return { ok: true };
  }

  try {
    const { data: authData } = await supabase.auth.getUser();
    const sentinelKey = `${PYQ_LEGACY_STATE_PREFIX}${subjectId}`;
    const payload = JSON.stringify(nextMap);
    const { data: existingRows, error: selectError } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', sentinelKey)
      .order('updated_at', { ascending: false });

    if (selectError) {
      return {
        ok: false,
        error: sanitizeErrorMessage(selectError.message, 'Unable to update publish toggle.'),
      };
    }

    const rows = Array.isArray(existingRows) ? existingRows : [];
    const primaryId = rows[0]?.id as string | undefined;

    if (primaryId) {
      const { error } = await supabase
        .from('exam_portions')
        .update({ instructions: payload, updated_at: new Date().toISOString() })
        .eq('id', primaryId);
      if (error) {
        return {
          ok: false,
          error: sanitizeErrorMessage(error.message, 'Unable to update publish toggle.'),
        };
      }
      if (rows.length > 1) {
        const duplicateIds = rows
          .slice(1)
          .map((r) => String(r.id || ''))
          .filter(Boolean);
        if (duplicateIds.length > 0) {
          await supabase.from('exam_portions').delete().in('id', duplicateIds);
        }
      }
    } else {
      const { error } = await supabase.from('exam_portions').insert([
        {
          subject_id: sentinelKey,
          title: 'Legacy PYQ Publish State',
          instructions: payload,
          created_by: authData?.user?.id || null,
        },
      ]);
      if (error) {
        return {
          ok: false,
          error: sanitizeErrorMessage(error.message, 'Unable to update publish toggle.'),
        };
      }
    }
    writeLocalLegacyState(subjectId, nextMap);
    broadcastPyqChange(subjectId);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to update publish toggle.'
      ),
    };
  }
}

export async function fetchPyqSubTabItems(
  subjectId: string,
  isAdmin: boolean
): Promise<{ ok: boolean; items: PyqSubTabItem[]; error?: string }> {
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, items: [], error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const filterVisible = (list: PyqSubTabItem[]) =>
    isAdmin ? list : list.filter((item) => item.isPublished);

  if (!supabase || !(await ensureAuthenticatedSupabaseSession())) {
    const local = readLocalItemsMap()[subjectId] ?? [];
    return { ok: true, items: filterVisible(local) };
  }

  try {
    const prefix = `${PYQ_ITEM_SENTINEL_PREFIX}${subjectId}__`;
    const [dbRes, legacyRes, legacyState] = await Promise.all([
      supabase
        .from('exam_portions')
        .select('*')
        .like('subject_id', `${prefix}%`)
        .order('created_at', { ascending: false }),
      fetchSubjectPapers(subjectId, 'pyq'),
      fetchLegacyPublishMap(subjectId),
    ]);

    const items: PyqSubTabItem[] = [];

    if (!dbRes.error && Array.isArray(dbRes.data)) {
      for (const row of dbRes.data as Array<Record<string, unknown>>) {
        const rawSubj = String(row.subject_id || '');
        const subTabId = rawSubj.startsWith(prefix)
          ? rawSubj.slice(prefix.length)
          : 'kj_somaiya';

        let year = '';
        let noteHtml = '';
        let linkUrl = '';
        let isPublished = true;
        let storageBucket = 'fyfc-files';
        let parsedTitle: string | undefined;

        const rawInstr = typeof row.instructions === 'string' ? row.instructions.trim() : '';
        if (rawInstr) {
          try {
            const parsed = JSON.parse(rawInstr) as {
              year?: unknown;
              noteHtml?: unknown;
              linkUrl?: unknown;
              isPublished?: unknown;
              storageBucket?: unknown;
              title?: unknown;
            };
            year = typeof parsed.year === 'string' ? parsed.year : '';
            noteHtml = typeof parsed.noteHtml === 'string' ? parsed.noteHtml : '';
            linkUrl = typeof parsed.linkUrl === 'string' ? sanitizeExternalUrl(parsed.linkUrl) : '';
            isPublished =
              typeof parsed.isPublished === 'boolean' ? parsed.isPublished : true;
            storageBucket =
              typeof parsed.storageBucket === 'string' && parsed.storageBucket
                ? parsed.storageBucket
                : 'fyfc-files';
            if (typeof parsed.title === 'string') parsedTitle = parsed.title;
          } catch {
            noteHtml = rawInstr;
          }
        }

        items.push({
          id: String(row.id || ''),
          subjectId,
          subTabId: subTabId || 'kj_somaiya',
          title: parsedTitle !== undefined ? parsedTitle : String(row.title || ''),
          year,
          noteHtml,
          ...(linkUrl ? { linkUrl } : {}),
          filePath: typeof row.file_path === 'string' ? row.file_path : '',
          fileName: typeof row.file_name === 'string' ? row.file_name : '',
          storageBucket,
          isPublished,
          createdAt: String(row.created_at || new Date().toISOString()),
          updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
        });
      }
    }

    // Include any pre-existing legacy PYQ PDFs under first sub-tab
    if (legacyRes.ok && legacyRes.papers.length > 0) {
      const existingPaths = new Set(items.map((it) => it.filePath).filter(Boolean));
      for (const paper of legacyRes.papers) {
        if (existingPaths.has(paper.path)) continue;
        const pubState =
          typeof legacyState[paper.id] === 'boolean' ? legacyState[paper.id] : true;
        items.push({
          id: `legacy::${paper.id}`,
          subjectId,
          subTabId: 'kj_somaiya',
          title: paper.title,
          year: paper.year || '',
          noteHtml: '',
          filePath: paper.path,
          fileName: paper.fileName,
          storageBucket: paper.bucket,
          isPublished: pubState,
          isLegacy: true,
          legacyPaper: paper,
          createdAt: paper.createdAt || new Date(0).toISOString(),
          updatedAt: paper.createdAt || new Date(0).toISOString(),
        });
      }
    }

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    writeLocalItems(subjectId, items);
    return { ok: true, items: filterVisible(items) };
  } catch (err) {
    const local = readLocalItemsMap()[subjectId] ?? [];
    return {
      ok: false,
      items: filterVisible(local),
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to load question papers.'
      ),
    };
  }
}

function sanitizeFileName(name: string, allowAllFormats = false): string {
  const fallback = allowAllFormats ? 'uploaded_file' : 'question_paper.pdf';
  const base = (name || fallback)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const clean = base || fallback;
  if (allowAllFormats) return clean;
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
}

function isPdfCandidateFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    (file.name || '').toLowerCase().endsWith('.pdf')
  );
}

export async function savePyqSubTabItem(params: {
  subjectId: string;
  subTabId: string;
  year: string;
  title: string;
  noteHtml: string;
  linkUrl?: string;
  files: File[];
  isPublished: boolean;
}): Promise<{
  ok: boolean;
  count: number;
  error?: string;
  compressionResults?: PdfCompressionResult[];
}> {
  const cleanYear = (params.year || '').trim();
  const cleanTitle = stripPdfExtension((params.title || '').trim());
  const cleanNote = (params.noteHtml || '').trim();
  const cleanLink = sanitizeExternalUrl(params.linkUrl);
  const files = Array.isArray(params.files) ? params.files : [];

  const allowAllFormats = params.subjectId.toLowerCase() === 'physical-education';
  // Validate any selected files (all formats allowed for Physical Education), never block 0 files
  for (const f of files) {
    if (!allowAllFormats || isPdfCandidateFile(f)) {
      const v = await validatePdfFile(f);
      if (!v.valid) {
        return { ok: false, count: 0, error: v.error || 'Please select a valid PDF file.' };
      }
    } else if (f.size <= 0) {
      return { ok: false, count: 0, error: 'Selected file is empty or corrupted.' };
    }
  }

  // No PDF selected -> save single entry cleanly even if only 1 (or 0) field was filled
  if (files.length === 0) {
    const displayFallback = cleanTitle || cleanYear || 'Question Paper';

    if (!supabase) {
      const item: PyqSubTabItem = {
        id: `local-pyq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        subjectId: params.subjectId,
        subTabId: params.subTabId,
        title: cleanTitle,
        year: cleanYear,
        noteHtml: cleanNote,
        ...(cleanLink ? { linkUrl: cleanLink } : {}),
        filePath: '',
        fileName: '',
        storageBucket: 'local',
        isPublished: params.isPublished,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const existing = readLocalItemsMap()[params.subjectId] ?? [];
      writeLocalItems(params.subjectId, [item, ...existing]);
      broadcastPyqChange(params.subjectId);
      return { ok: true, count: 1 };
    }

    if (!(await ensureAuthenticatedSupabaseSession())) {
      return {
        ok: false,
        count: 0,
        error: 'Your session has expired. Please log out and sign in again.',
      };
    }

    const { data: authData } = await supabase.auth.getUser();
    const payload = JSON.stringify({
      year: cleanYear,
      title: cleanTitle,
      noteHtml: cleanNote,
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
      isPublished: params.isPublished,
      storageBucket: 'fyfc-files',
    });

    const { error } = await supabase.from('exam_portions').insert([
      {
        subject_id: `${PYQ_ITEM_SENTINEL_PREFIX}${params.subjectId}__${params.subTabId}`,
        title: displayFallback,
        instructions: payload,
        file_path: null,
        file_name: null,
        created_by: authData?.user?.id || null,
      },
    ]);
    if (error) {
      return {
        ok: false,
        count: 0,
        error: sanitizeErrorMessage(error.message, 'Unable to save question paper.'),
      };
    }

    broadcastPyqChange(params.subjectId);
    return { ok: true, count: 1 };
  }

  // 1 or more PDFs selected
  let savedCount = 0;
  const compressionResults: PdfCompressionResult[] = [];
  for (let i = 0; i < files.length; i++) {
    const rawFile = files[i];
    const isPdf = isPdfCandidateFile(rawFile);
    let file = rawFile;
    if (isPdf) {
      const compression = await compressPdfSmart(rawFile, rawFile.name);
      compressionResults.push(compression);
      if (compression.ok) file = compression.file;
    }

    const perFileTitle =
      cleanTitle && files.length > 1
        ? `${cleanTitle} (${i + 1})`
        : cleanTitle || stripPdfExtension(rawFile.name);

    if (!supabase) {
      const id = `local-pyq-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const fakePath = `local/pyq/${id}.pdf`;
      localPyqBlobs.set(fakePath, file);
      const item: PyqSubTabItem = {
        id,
        subjectId: params.subjectId,
        subTabId: params.subTabId,
        title: perFileTitle,
        year: cleanYear,
        noteHtml: cleanNote,
        ...(cleanLink ? { linkUrl: cleanLink } : {}),
        filePath: fakePath,
        fileName: rawFile.name,
        storageBucket: 'local',
        isPublished: params.isPublished,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const existing = readLocalItemsMap()[params.subjectId] ?? [];
      writeLocalItems(params.subjectId, [item, ...existing]);
      savedCount += 1;
      continue;
    }

    if (!(await ensureAuthenticatedSupabaseSession())) {
      return {
        ok: false,
        count: savedCount,
        error: 'Your session has expired. Please log out and sign in again.',
      };
    }

    const resolved = await resolveStorageBucket();
    if (!resolved.bucket) {
      return {
        ok: false,
        count: savedCount,
        error: resolved.error || 'File storage is currently unavailable.',
      };
    }

    const safeName = sanitizeFileName(rawFile.name, allowAllFormats);
    const storagePath = `${params.subjectId}/pyq_${params.subTabId}/${Date.now()}_${i}_${safeName}`;
    const contentType = isPdf
      ? 'application/pdf'
      : rawFile.type || 'application/octet-stream';

    const { error: upErr } = await supabase.storage
      .from(resolved.bucket)
      .upload(storagePath, file, {
        contentType,
        upsert: false,
      });

    if (upErr) {
      return {
        ok: false,
        count: savedCount,
        error: sanitizeErrorMessage(upErr.message, 'Unable to upload PDF.'),
      };
    }

    const { data: authData } = await supabase.auth.getUser();
    const payload = JSON.stringify({
      year: cleanYear,
      title: perFileTitle,
      noteHtml: cleanNote,
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
      isPublished: params.isPublished,
      storageBucket: resolved.bucket,
    });

    const { error: dbErr } = await supabase.from('exam_portions').insert([
      {
        subject_id: `${PYQ_ITEM_SENTINEL_PREFIX}${params.subjectId}__${params.subTabId}`,
        title: perFileTitle || cleanYear || stripPdfExtension(rawFile.name) || 'Question Paper',
        instructions: payload,
        file_path: storagePath,
        file_name: rawFile.name || safeName,
        created_by: authData?.user?.id || null,
      },
    ]);

    if (dbErr) {
      return {
        ok: false,
        count: savedCount,
        error: sanitizeErrorMessage(dbErr.message, 'Unable to save PDF record.'),
      };
    }
    savedCount += 1;
  }

  broadcastPyqChange(params.subjectId);
  return { ok: true, count: savedCount, compressionResults };
}

export async function updatePyqSubTabItem(params: {
  item: PyqSubTabItem;
  year: string;
  title: string;
  noteHtml: string;
  linkUrl?: string;
  isPublished: boolean;
  replacementFile?: File | null;
}): Promise<{ ok: boolean; error?: string; compression?: PdfCompressionResult }> {
  const cleanYear = (params.year || '').trim();
  const cleanTitle = stripPdfExtension((params.title || '').trim());
  const cleanNote = (params.noteHtml || '').trim();
  const cleanLink =
    params.linkUrl !== undefined
      ? sanitizeExternalUrl(params.linkUrl)
      : sanitizeExternalUrl(params.item.linkUrl);

  if (params.item.isLegacy && params.item.legacyPaper) {
    const legacy = params.item.legacyPaper;
    const upd = await updateSubjectPaper(legacy, {
      title: cleanTitle || cleanYear || stripPdfExtension(legacy.title) || 'Question Paper',
      year: cleanYear || undefined,
      file: params.replacementFile,
    });
    if (!upd.ok) return upd;
    const pub = await saveLegacyPublishEntry(
      params.item.subjectId,
      legacy.id,
      params.isPublished
    );
    if (!pub.ok) return pub;
    broadcastPyqChange(params.item.subjectId);
    return { ok: true, compression: upd.compression };
  }

  let nextFilePath = params.item.filePath;
  let nextFileName = params.item.fileName;
  let nextBucket = params.item.storageBucket;
  let compression: PdfCompressionResult | undefined;

  if (params.replacementFile) {
    const allowAllFormats = params.item.subjectId.toLowerCase() === 'physical-education';
    const isPdf = isPdfCandidateFile(params.replacementFile);
    let compressedFile = params.replacementFile;
    if (!allowAllFormats || isPdf) {
      const v = await validatePdfFile(params.replacementFile);
      if (!v.valid) {
        return { ok: false, error: v.error || 'Please select a valid PDF file.' };
      }
      compression = await compressPdfSmart(params.replacementFile, params.replacementFile.name);
      compressedFile = compression.ok ? compression.file : params.replacementFile;
    } else if (params.replacementFile.size <= 0) {
      return { ok: false, error: 'Selected file is empty or corrupted.' };
    }

    if (!supabase) {
      const safeLocalName = sanitizeFileName(params.replacementFile.name, allowAllFormats);
      const fakePath = nextFilePath || `local/pyq/local_${Date.now()}_${safeLocalName}`;
      localPyqBlobs.set(fakePath, compressedFile);
      nextFilePath = fakePath;
      nextFileName = params.replacementFile.name;
    } else {
      if (!(await ensureAuthenticatedSupabaseSession())) {
        return { ok: false, error: 'Your session has expired. Please log out and sign in again.' };
      }
      const resolved = await resolveStorageBucket();
      if (!resolved.bucket) {
        return { ok: false, error: resolved.error || 'Storage unavailable.' };
      }
      const safeName = sanitizeFileName(params.replacementFile.name, allowAllFormats);
      const newPath = `${params.item.subjectId}/pyq_${params.item.subTabId}/${Date.now()}_${safeName}`;
      const contentType = isPdf
        ? 'application/pdf'
        : params.replacementFile.type || 'application/octet-stream';
      const { error: upErr } = await supabase.storage
        .from(resolved.bucket)
        .upload(newPath, compressedFile, {
          contentType,
          upsert: false,
        });
      if (upErr) {
        return {
          ok: false,
          error: sanitizeErrorMessage(upErr.message, 'Unable to replace file.'),
        };
      }
      if (params.item.filePath && params.item.storageBucket) {
        void supabase.storage
          .from(params.item.storageBucket)
          .remove([params.item.filePath]);
      }
      nextFilePath = newPath;
      nextFileName = params.replacementFile.name || safeName;
      nextBucket = resolved.bucket;
    }
  }

  if (!supabase) {
    const list = readLocalItemsMap()[params.item.subjectId] ?? [];
    writeLocalItems(
      params.item.subjectId,
      list.map((row) =>
        row.id === params.item.id
          ? {
              ...row,
              title: cleanTitle,
              year: cleanYear,
              noteHtml: cleanNote,
              linkUrl: cleanLink || undefined,
              filePath: nextFilePath,
              fileName: nextFileName,
              storageBucket: nextBucket,
              isPublished: params.isPublished,
              updatedAt: new Date().toISOString(),
            }
          : row
      )
    );
    broadcastPyqChange(params.item.subjectId);
    return { ok: true };
  }

  const payload = JSON.stringify({
    year: cleanYear,
    title: cleanTitle,
    noteHtml: cleanNote,
    ...(cleanLink ? { linkUrl: cleanLink } : {}),
    isPublished: params.isPublished,
    storageBucket: nextBucket,
  });

  const resolvedTitle =
    cleanTitle ||
    cleanYear ||
    (nextFileName ? stripPdfExtension(nextFileName) : '') ||
    'Question Paper';

  const { error } = await supabase
    .from('exam_portions')
    .update({
      title: resolvedTitle,
      instructions: payload,
      file_path: nextFilePath || null,
      file_name: nextFileName || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.item.id);

  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to update question paper.'),
    };
  }

  broadcastPyqChange(params.item.subjectId);
  return { ok: true, compression };
}

export async function togglePyqSubTabItemPublish(
  item: PyqSubTabItem,
  isPublished: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (item.isLegacy && item.legacyPaper) {
    return saveLegacyPublishEntry(item.subjectId, item.legacyPaper.id, isPublished);
  }
  return updatePyqSubTabItem({
    item,
    year: item.year,
    title: item.title,
    noteHtml: item.noteHtml,
    linkUrl: item.linkUrl,
    isPublished,
  });
}

export async function deletePyqSubTabItem(
  item: PyqSubTabItem
): Promise<{ ok: boolean; error?: string }> {
  if (item.isLegacy && item.legacyPaper) {
    const res = await deleteSubjectPaper(item.legacyPaper);
    if (res.ok) broadcastPyqChange(item.subjectId);
    return res;
  }

  if (!supabase) {
    if (item.filePath) localPyqBlobs.delete(item.filePath);
    const list = readLocalItemsMap()[item.subjectId] ?? [];
    writeLocalItems(
      item.subjectId,
      list.filter((row) => row.id !== item.id)
    );
    broadcastPyqChange(item.subjectId);
    return { ok: true };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return { ok: false, error: 'Your session has expired. Please log out and sign in again.' };
  }

  if (item.filePath && item.storageBucket) {
    await supabase.storage.from(item.storageBucket).remove([item.filePath]);
  }

  const { error } = await supabase.from('exam_portions').delete().eq('id', item.id);
  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, 'Unable to delete question paper.'),
    };
  }

  broadcastPyqChange(item.subjectId);
  return { ok: true };
}

export async function deletePyqSubTabItemsForTab(
  subjectId: string,
  subTabId: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanSubTabId = (subTabId || '').trim();
  if (!cleanSubTabId) return { ok: true };

  if (!supabase) {
    const existing = readLocalItemsMap()[subjectId] ?? [];
    for (const row of existing) {
      if (row.subTabId === cleanSubTabId && row.filePath) {
        localPyqBlobs.delete(row.filePath);
      }
    }
    writeLocalItems(
      subjectId,
      existing.filter((row) => row.subTabId !== cleanSubTabId)
    );
    broadcastPyqChange(subjectId);
    return { ok: true };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return { ok: false, error: 'Your session has expired. Please log out and sign in again.' };
  }

  const sentinelSubjectId = `${PYQ_ITEM_SENTINEL_PREFIX}${subjectId}__${cleanSubTabId}`;

  try {
    const { data: rows, error: fetchErr } = await supabase
      .from('exam_portions')
      .select('id, file_path, instructions')
      .eq('subject_id', sentinelSubjectId);

    if (fetchErr) {
      return {
        ok: false,
        error: sanitizeErrorMessage(fetchErr.message, 'Unable to load papers for deleted sub-tab.'),
      };
    }

    const list = Array.isArray(rows) ? rows : [];
    const bucketPaths = new Map<string, string[]>();

    for (const row of list) {
      const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
      if (!filePath) continue;
      let bucket = 'fyfc-files';
      if (typeof row.instructions === 'string' && row.instructions.trim()) {
        try {
          const parsed = JSON.parse(row.instructions) as { storageBucket?: unknown };
          if (typeof parsed.storageBucket === 'string' && parsed.storageBucket.trim()) {
            bucket = parsed.storageBucket.trim();
          }
        } catch {
          // Use default bucket
        }
      }
      const existingPaths = bucketPaths.get(bucket) || [];
      existingPaths.push(filePath);
      bucketPaths.set(bucket, existingPaths);
    }

    for (const [bucket, paths] of bucketPaths.entries()) {
      if (paths.length > 0) {
        await supabase.storage.from(bucket).remove(paths);
      }
    }

    if (list.length > 0) {
      const { error: delErr } = await supabase
        .from('exam_portions')
        .delete()
        .eq('subject_id', sentinelSubjectId);
      if (delErr) {
        return {
          ok: false,
          error: sanitizeErrorMessage(delErr.message, 'Unable to delete papers for sub-tab.'),
        };
      }
    }

    // Also remove any legacy papers mapped under Tab 1 if kj_somaiya is deleted
    if (cleanSubTabId === 'kj_somaiya') {
      const legacyRes = await fetchSubjectPapers(subjectId, 'pyq');
      if (legacyRes.ok && legacyRes.papers.length > 0) {
        for (const paper of legacyRes.papers) {
          await deleteSubjectPaper(paper);
        }
      }
    }

    const localList = readLocalItemsMap()[subjectId] ?? [];
    writeLocalItems(
      subjectId,
      localList.filter((row) => row.subTabId !== cleanSubTabId)
    );
    broadcastPyqChange(subjectId);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to delete papers for sub-tab.'
      ),
    };
  }
}

export async function getPyqItemViewUrl(
  item: PyqSubTabItem,
  options?: { bypassCache?: boolean; preferBlob?: boolean }
): Promise<{ url: string | null; isImage?: boolean; error?: string }> {
  if (!item.filePath) return { url: null };
  const localBlob = localPyqBlobs.get(item.filePath);
  if (localBlob) {
    return { url: URL.createObjectURL(localBlob) };
  }
  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }
  const res = await getHubFileViewUrl(item.filePath, item.storageBucket, options);
  return {
    url: sanitizePdfViewUrl(res.url),
    isImage: res.isImage,
    error: res.error,
  };
}

export async function downloadPyqItemPdf(
  item: PyqSubTabItem
): Promise<{ ok: boolean; error?: string }> {
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Downloading PDFs is disabled for students.' };
  }
  if (!item.filePath) {
    return { ok: false, error: 'No PDF attached to this entry.' };
  }
  const localBlob = localPyqBlobs.get(item.filePath);
  if (localBlob) {
    const obj = URL.createObjectURL(localBlob);
    const a = document.createElement('a');
    a.href = obj;
    a.download = item.fileName || 'question_paper.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(obj), 1500);
    return { ok: true };
  }
  return downloadHubFile(
    item.filePath,
    item.fileName || `${formatPyqDisplayTitle(item)}.pdf`,
    item.storageBucket
  );
}
