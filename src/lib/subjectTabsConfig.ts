import { supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export type BuiltInSubjectTabId =
  | 'pyq'
  | 'sample'
  | 'mcq'
  | 'portion'
  | 'internal_eval'
  | 'google_classroom'
  | 'youtube_channel'
  | 'appreciation'
  | 'audio_message';

export type CustomSubjectTabId = `subjtab_${string}`;
export type SubjectDetailTabId = BuiltInSubjectTabId | CustomSubjectTabId;

export interface CustomSubjectTabDef {
  id: CustomSubjectTabId;
  label: string;
  createdAt: string;
  is_visible?: boolean;
}

export interface SubjectTabsConfig {
  order: SubjectDetailTabId[];
  deletedBuiltInIds: BuiltInSubjectTabId[];
  hiddenTabIds?: SubjectDetailTabId[];
  labelOverrides: Record<string, string>;
  customTabs: CustomSubjectTabDef[];
  updatedByAdmin?: string;
  updatedAt?: string;
}

export interface SubjectTabsConfigStore {
  bySubject: Record<string, SubjectTabsConfig>;
  byAdminAndSubject?: Record<string, Record<string, SubjectTabsConfig>>;
  updatedAt?: string;
}

export const DEFAULT_SUBJECT_TAB_LABELS: Record<BuiltInSubjectTabId, string> = {
  pyq: 'Previous Year Question Paper',
  sample: 'Sample Practice Paper',
  mcq: 'Online MCQ Test',
  portion: 'Exam Portion',
  internal_eval: 'Internal Evaluation',
  google_classroom: 'Google Classroom',
  youtube_channel: 'YouTube Channel',
  appreciation: 'Appreciation',
  audio_message: 'Audio Message',
};

export const GOOGLE_CLASSROOM_SUBJECT_IDS = new Set<string>([
  'book-keeping',
  'mathematics',
  'english',
  'it',
]);

export const YOUTUBE_CHANNEL_SUBJECT_IDS = new Set<string>([
  'mathematics',
]);

const BUILT_IN_SUBJECT_TAB_IDS = new Set<BuiltInSubjectTabId>([
  'pyq',
  'sample',
  'mcq',
  'portion',
  'internal_eval',
  'google_classroom',
  'youtube_channel',
  'appreciation',
  'audio_message',
]);

const LOCAL_SUBJECT_TABS_KEY = 'fyjc_subject_tabs_config_v1';
const SUBJECT_TABS_EVENT = 'fyjc-subject-tabs-config-changed';
const SUBJECT_TABS_CHANNEL = 'fyjc_subject_tabs_config_updates';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'subject_tabs_config.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;
export const SUBJECT_TABS_DB_SENTINEL = '__subject_tabs_config__';

export function isBuiltInSubjectTabId(val: unknown): val is BuiltInSubjectTabId {
  return (
    typeof val === 'string' &&
    BUILT_IN_SUBJECT_TAB_IDS.has(val as BuiltInSubjectTabId)
  );
}

export function isCustomSubjectTabId(val: unknown): val is CustomSubjectTabId {
  return (
    typeof val === 'string' &&
    val.startsWith('subjtab_') &&
    val.length > 'subjtab_'.length
  );
}

export function createCustomSubjectTabId(label: string): CustomSubjectTabId {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `subjtab_${slug || 'tab'}_${Date.now().toString(36)}_${rand}`;
}

export function getDefaultSubjectTabsConfig(subjectId: string): SubjectTabsConfig {
  const order: BuiltInSubjectTabId[] = [
    'pyq',
    'sample',
    'mcq',
    'portion',
    'internal_eval',
    ...(YOUTUBE_CHANNEL_SUBJECT_IDS.has(subjectId) ? (['youtube_channel'] as const) : []),
    ...(GOOGLE_CLASSROOM_SUBJECT_IDS.has(subjectId) ? (['google_classroom'] as const) : []),
    ...(subjectId === 'english' ? (['appreciation'] as const) : []),
    'audio_message',
  ];
  return {
    order,
    deletedBuiltInIds: [],
    hiddenTabIds: [
      'audio_message',
      ...(YOUTUBE_CHANNEL_SUBJECT_IDS.has(subjectId) ? (['youtube_channel'] as const) : []),
    ],
    labelOverrides: {},
    customTabs: [],
  };
}

export function normalizeSubjectTabsConfig(
  subjectId: string,
  raw: unknown
): SubjectTabsConfig {
  const fallback = getDefaultSubjectTabsConfig(subjectId);
  if (!raw || typeof raw !== 'object') return fallback;

  const rec = raw as {
    order?: unknown;
    deletedBuiltInIds?: unknown;
    hiddenTabIds?: unknown;
    labelOverrides?: unknown;
    customTabs?: unknown;
    updatedByAdmin?: unknown;
    updatedAt?: unknown;
  };

  const customTabs: CustomSubjectTabDef[] = [];
  const customIds = new Set<CustomSubjectTabId>();
  const hiddenSet = new Set<SubjectDetailTabId>();

  if (Array.isArray(rec.customTabs)) {
    for (const item of rec.customTabs) {
      if (!item || typeof item !== 'object') continue;
      const c = item as {
        id?: unknown;
        label?: unknown;
        createdAt?: unknown;
        is_visible?: unknown;
      };
      if (!isCustomSubjectTabId(c.id) || customIds.has(c.id)) continue;
      const label =
        typeof c.label === 'string' && c.label.trim() ? c.label.trim() : 'Custom Tab';
      const isVisible = c.is_visible !== false;
      customIds.add(c.id);
      if (!isVisible) {
        hiddenSet.add(c.id);
      }
      customTabs.push({
        id: c.id,
        label,
        is_visible: isVisible,
        createdAt:
          typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
      });
    }
  }

  const deletedSet = new Set<BuiltInSubjectTabId>();
  if (Array.isArray(rec.deletedBuiltInIds)) {
    for (const item of rec.deletedBuiltInIds) {
      if (isBuiltInSubjectTabId(item)) {
        deletedSet.add(item);
      }
    }
  }

  const isValidTab = (id: unknown): id is SubjectDetailTabId =>
    isBuiltInSubjectTabId(id) || (isCustomSubjectTabId(id) && customIds.has(id));

  if (Array.isArray(rec.hiddenTabIds)) {
    for (const item of rec.hiddenTabIds) {
      if (isValidTab(item)) {
        hiddenSet.add(item);
      }
    }
  }

  const seen = new Set<SubjectDetailTabId>();
  const order: SubjectDetailTabId[] = [];

  if (Array.isArray(rec.order)) {
    for (const item of rec.order) {
      if (isValidTab(item) && !seen.has(item)) {
        if (isBuiltInSubjectTabId(item) && item === 'appreciation' && subjectId !== 'english') {
          continue;
        }
        if (
          isBuiltInSubjectTabId(item) &&
          item === 'google_classroom' &&
          !GOOGLE_CLASSROOM_SUBJECT_IDS.has(subjectId)
        ) {
          continue;
        }
        if (
          isBuiltInSubjectTabId(item) &&
          item === 'youtube_channel' &&
          !YOUTUBE_CHANNEL_SUBJECT_IDS.has(subjectId)
        ) {
          continue;
        }
        seen.add(item);
        order.push(item);
      }
    }
  }

  const rawHadAudioMessage =
    Array.isArray(rec.order) && rec.order.includes('audio_message');
  const rawHadYoutubeChannel =
    Array.isArray(rec.order) && rec.order.includes('youtube_channel');

  for (const defId of fallback.order) {
    if (!seen.has(defId)) {
      seen.add(defId);
      if (defId === 'youtube_channel') {
        const afterEvalIdx = order.indexOf('internal_eval');
        const afterPortionIdx = order.indexOf('portion');
        const afterSampleIdx = order.indexOf('sample');
        const afterPyqIdx = order.indexOf('pyq');
        const anchorIdx =
          afterEvalIdx >= 0
            ? afterEvalIdx
            : afterPortionIdx >= 0
            ? afterPortionIdx
            : afterSampleIdx >= 0
            ? afterSampleIdx
            : afterPyqIdx;
        if (anchorIdx >= 0) {
          order.splice(anchorIdx + 1, 0, defId);
        } else {
          order.push(defId);
        }
        // Keep newly introduced "YouTube Channel" tab HIDDEN from students by default
        // until Admin explicitly unhides it.
        if (!rawHadYoutubeChannel && !deletedSet.has('youtube_channel')) {
          hiddenSet.add('youtube_channel');
        }
        continue;
      }
      order.push(defId);
      // Keep newly introduced "Audio Message" tab HIDDEN from students by default
      // on existing saved subject configurations until Admin explicitly unhides it.
      if (defId === 'audio_message' && !rawHadAudioMessage && !deletedSet.has('audio_message')) {
        hiddenSet.add('audio_message');
      }
    }
  }

  for (const cTab of customTabs) {
    if (!seen.has(cTab.id)) {
      seen.add(cTab.id);
      order.push(cTab.id);
    }
  }

  const labelOverrides: Record<string, string> = {};
  if (rec.labelOverrides && typeof rec.labelOverrides === 'object') {
    for (const [k, v] of Object.entries(rec.labelOverrides as Record<string, unknown>)) {
      if (!isValidTab(k) || typeof v !== 'string') continue;
      const trimmed = v.trim();
      if (!trimmed) continue;
      if (isBuiltInSubjectTabId(k) && trimmed === DEFAULT_SUBJECT_TAB_LABELS[k]) {
        continue;
      }
      labelOverrides[k] = trimmed;
    }
  }

  for (const cTab of customTabs) {
    if (labelOverrides[cTab.id]) {
      cTab.label = labelOverrides[cTab.id];
    }
    cTab.is_visible = !hiddenSet.has(cTab.id);
  }

  return {
    order,
    deletedBuiltInIds: Array.from(deletedSet),
    hiddenTabIds: Array.from(hiddenSet).filter((id) => !deletedSet.has(id as BuiltInSubjectTabId)),
    labelOverrides,
    customTabs,
    ...(typeof rec.updatedByAdmin === 'string' && rec.updatedByAdmin.trim()
      ? { updatedByAdmin: rec.updatedByAdmin.trim() }
      : {}),
    ...(typeof rec.updatedAt === 'string' && rec.updatedAt.trim()
      ? { updatedAt: rec.updatedAt.trim() }
      : {}),
  };
}

export function isSubjectTabVisible(
  config: SubjectTabsConfig,
  tabId: SubjectDetailTabId
): boolean {
  if (Array.isArray(config.hiddenTabIds) && config.hiddenTabIds.includes(tabId)) {
    return false;
  }
  if (isCustomSubjectTabId(tabId)) {
    const custom = config.customTabs.find((t) => t.id === tabId);
    if (custom && custom.is_visible === false) return false;
  }
  return true;
}

export function resolveSubjectTabLabel(
  config: SubjectTabsConfig,
  tabId: SubjectDetailTabId
): string {
  const override = config.labelOverrides[tabId];
  if (override && override.trim()) return override.trim();
  if (isBuiltInSubjectTabId(tabId)) return DEFAULT_SUBJECT_TAB_LABELS[tabId];
  const custom = config.customTabs.find((t) => t.id === tabId);
  return custom?.label || 'Custom Tab';
}

export function getVisibleSubjectTabs(
  subjectId: string,
  config: SubjectTabsConfig,
  options?: { includeHidden?: boolean }
): Array<{
  id: SubjectDetailTabId;
  label: string;
  isCustom: boolean;
  isVisible: boolean;
}> {
  const includeHidden = Boolean(options?.includeHidden);
  const deletedSet = new Set(config.deletedBuiltInIds);
  const result: Array<{
    id: SubjectDetailTabId;
    label: string;
    isCustom: boolean;
    isVisible: boolean;
  }> = [];
  for (const id of config.order) {
    if (isBuiltInSubjectTabId(id)) {
      if (id === 'appreciation' && subjectId !== 'english') continue;
      if (id === 'google_classroom' && !GOOGLE_CLASSROOM_SUBJECT_IDS.has(subjectId)) continue;
      if (id === 'youtube_channel' && !YOUTUBE_CHANNEL_SUBJECT_IDS.has(subjectId)) continue;
      if (deletedSet.has(id)) continue;
      const visible = isSubjectTabVisible(config, id);
      if (!includeHidden && !visible) continue;
      result.push({
        id,
        label: resolveSubjectTabLabel(config, id),
        isCustom: false,
        isVisible: visible,
      });
    } else if (isCustomSubjectTabId(id)) {
      const exists = config.customTabs.some((t) => t.id === id);
      if (!exists) continue;
      const visible = isSubjectTabVisible(config, id);
      if (!includeHidden && !visible) continue;
      result.push({
        id,
        label: resolveSubjectTabLabel(config, id),
        isCustom: true,
        isVisible: visible,
      });
    }
  }
  return result;
}

export function normalizeSubjectTabLabelForMatch(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMcqSubjectTabLabel(label: string): boolean {
  const norm = normalizeSubjectTabLabelForMatch(label);
  if (!norm) return false;
  if (
    norm === 'mcq' ||
    norm === 'mcqs' ||
    norm === 'mcq test' ||
    norm === 'mcq tests' ||
    norm === 'online mcq' ||
    norm === 'online mcqs' ||
    norm === 'online mcq test' ||
    norm === 'online mcq tests' ||
    norm === 'chapter mcq' ||
    norm === 'chapter mcqs' ||
    norm === 'chapter wise mcq' ||
    norm === 'chapterwise mcq' ||
    norm === 'mcq practice' ||
    norm === 'mcq quiz'
  ) {
    return true;
  }
  const collapsed = norm.replace(/\s+/g, '');
  if (collapsed.includes('mcq')) return true;
  return /\bmcqs?\b/.test(norm);
}

export function isMcqSubjectTab(
  config: SubjectTabsConfig,
  tabId: SubjectDetailTabId
): boolean {
  if (tabId === 'mcq') return true;
  if (!isCustomSubjectTabId(tabId)) return false;
  return isMcqSubjectTabLabel(resolveSubjectTabLabel(config, tabId));
}

export function findMcqTabIdForSubject(
  subjectId: string,
  config: SubjectTabsConfig,
  options?: { includeHidden?: boolean }
): SubjectDetailTabId | null {
  const visible = getVisibleSubjectTabs(subjectId, config, options);
  const exact = visible.find((t) => isMcqSubjectTab(config, t.id));
  return exact ? exact.id : null;
}

export function validateSubjectTabsDraft(
  subjectId: string,
  config: SubjectTabsConfig
): string | null {
  const visible = getVisibleSubjectTabs(subjectId, config, { includeHidden: true });
  if (visible.length === 0) {
    return 'At least one tab must remain in a subject.';
  }
  const seenLabels = new Set<string>();
  for (const tab of visible) {
    const clean = tab.label.trim().replace(/\s+/g, ' ');
    if (!clean) {
      return 'Tab Name cannot be empty.';
    }
    const lower = clean.toLowerCase();
    if (seenLabels.has(lower)) {
      return `Duplicate Tab Name "${clean}" is not allowed.`;
    }
    seenLabels.add(lower);
  }
  return null;
}

function parseUpdatedAtMs(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

export function getSubjectTabsConfigForContext(
  store: SubjectTabsConfigStore,
  subjectId: string,
  adminIdentifier?: string
): SubjectTabsConfig {
  const sharedRaw = store.bySubject[subjectId];
  const sharedCfg = sharedRaw
    ? normalizeSubjectTabsConfig(subjectId, sharedRaw)
    : null;
  const cleanAdmin = (adminIdentifier || '').trim().toLowerCase();
  const adminRaw = cleanAdmin
    ? store.byAdminAndSubject?.[cleanAdmin]?.[subjectId]
    : undefined;
  const adminCfg = adminRaw
    ? normalizeSubjectTabsConfig(subjectId, adminRaw)
    : null;

  if (adminCfg && sharedCfg) {
    return parseUpdatedAtMs(sharedCfg.updatedAt) >= parseUpdatedAtMs(adminCfg.updatedAt)
      ? sharedCfg
      : adminCfg;
  }
  if (adminCfg) return adminCfg;
  if (sharedCfg) return sharedCfg;
  return getDefaultSubjectTabsConfig(subjectId);
}

function normalizeStore(raw: unknown): SubjectTabsConfigStore {
  if (!raw || typeof raw !== 'object') return { bySubject: {}, byAdminAndSubject: {} };
  const rec = raw as {
    bySubject?: unknown;
    byAdminAndSubject?: unknown;
    updatedAt?: unknown;
  };
  const bySubject: Record<string, SubjectTabsConfig> = {};
  if (rec.bySubject && typeof rec.bySubject === 'object') {
    for (const [subjectId, cfg] of Object.entries(
      rec.bySubject as Record<string, unknown>
    )) {
      if (!subjectId.trim()) continue;
      bySubject[subjectId] = normalizeSubjectTabsConfig(subjectId, cfg);
    }
  }

  const byAdminAndSubject: Record<string, Record<string, SubjectTabsConfig>> = {};
  if (rec.byAdminAndSubject && typeof rec.byAdminAndSubject === 'object') {
    for (const [adminKey, subjMap] of Object.entries(
      rec.byAdminAndSubject as Record<string, unknown>
    )) {
      const cleanAdmin = adminKey.trim().toLowerCase();
      if (!cleanAdmin || !subjMap || typeof subjMap !== 'object') continue;
      const normalizedMap: Record<string, SubjectTabsConfig> = {};
      for (const [subjectId, cfg] of Object.entries(subjMap as Record<string, unknown>)) {
        if (!subjectId.trim()) continue;
        normalizedMap[subjectId] = normalizeSubjectTabsConfig(subjectId, cfg);
      }
      if (Object.keys(normalizedMap).length > 0) {
        byAdminAndSubject[cleanAdmin] = normalizedMap;
      }
    }
  }

  return {
    bySubject,
    byAdminAndSubject,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : undefined,
  };
}

let memorySubjectTabsStore: SubjectTabsConfigStore | null = null;
let memorySubjectTabsFetchedAt = 0;
let inFlightTabsStoreFetch: Promise<{ ok: boolean; store: SubjectTabsConfigStore }> | null = null;

export function clearStaleSubjectTabsCache(): void {
  memorySubjectTabsStore = null;
  memorySubjectTabsFetchedAt = 0;
  invalidateCache('subject_tabs_config');
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_SUBJECT_TABS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getInstantSubjectTabsStore(): SubjectTabsConfigStore {
  if (memorySubjectTabsStore) return memorySubjectTabsStore;
  const local = readLocalSubjectTabsStore();
  if (
    Object.keys(local.bySubject).length > 0 ||
    Object.keys(local.byAdminAndSubject || {}).length > 0
  ) {
    memorySubjectTabsStore = local;
  }
  return local;
}

export function readLocalSubjectTabsStore(): SubjectTabsConfigStore {
  if (typeof window === 'undefined') return { bySubject: {}, byAdminAndSubject: {} };
  try {
    const raw = window.localStorage.getItem(LOCAL_SUBJECT_TABS_KEY);
    if (!raw) return { bySubject: {}, byAdminAndSubject: {} };
    return normalizeStore(JSON.parse(raw));
  } catch {
    return { bySubject: {}, byAdminAndSubject: {} };
  }
}

function writeLocalSubjectTabsStore(store: SubjectTabsConfigStore): void {
  memorySubjectTabsStore = store;
  memorySubjectTabsFetchedAt = Date.now();
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SUBJECT_TABS_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

function broadcastSubjectTabsChange(): void {
  invalidateCache('subject_tabs_config');
  inFlightTabsStoreFetch = null;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SUBJECT_TABS_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(SUBJECT_TABS_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

async function resolveReadBuckets(): Promise<string[]> {
  const resolved = await resolveStorageBucket();
  return Array.from(
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
}

export function prefetchSubjectTabsConfigStore(maxAgeMs = 15_000): void {
  if (!supabase) return;
  if (memorySubjectTabsStore && Date.now() - memorySubjectTabsFetchedAt < maxAgeMs) {
    return;
  }
  void fetchSubjectTabsConfigStore();
}

export async function fetchSubjectTabsConfigStore(options?: {
  force?: boolean;
}): Promise<{
  ok: boolean;
  store: SubjectTabsConfigStore;
}> {
  if (!supabase) {
    const local = getInstantSubjectTabsStore();
    return { ok: true, store: local };
  }

  if (
    !options?.force &&
    memorySubjectTabsStore &&
    Date.now() - memorySubjectTabsFetchedAt < 60_000
  ) {
    return { ok: true, store: memorySubjectTabsStore };
  }

  if (inFlightTabsStoreFetch) {
    return inFlightTabsStoreFetch;
  }

  inFlightTabsStoreFetch = (async () => {
    let storageStore: SubjectTabsConfigStore | null = null;
    const dbStore: SubjectTabsConfigStore = { bySubject: {}, byAdminAndSubject: {} };
    let hasDbRows = false;

    // 1. Primary Single Source of Truth: Postgres `exam_portions` sentinel rows
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const { data: dbRows, error: dbErr } = await supabase
          .from('exam_portions')
          .select('id, title, instructions, updated_at')
          .eq('subject_id', SUBJECT_TABS_DB_SENTINEL)
          .order('updated_at', { ascending: false });

        if (!dbErr && Array.isArray(dbRows) && dbRows.length > 0) {
          hasDbRows = true;
          const dbSubjectTs = new Map<string, number>();
          for (const row of dbRows as Array<Record<string, unknown>>) {
            const subjKey = typeof row.title === 'string' ? row.title.trim() : '';
            const rawJson = typeof row.instructions === 'string' ? row.instructions.trim() : '';
            const rowUpdatedAt =
              typeof row.updated_at === 'string' ? row.updated_at.trim() : undefined;
            if (!subjKey || !rawJson) continue;
            try {
              const parsed = JSON.parse(rawJson) as {
                subjectConfig?: unknown;
                adminKey?: unknown;
                byAdmin?: Record<string, unknown>;
                updatedAt?: string;
              };
              const effectiveUpdatedAt =
                (typeof parsed?.updatedAt === 'string' && parsed.updatedAt.trim()) ||
                rowUpdatedAt;
              const effectiveMs = parseUpdatedAtMs(effectiveUpdatedAt);

              if (subjKey === '__all_store__') {
                const allNormalized = normalizeStore(parsed);
                for (const [k, v] of Object.entries(allNormalized.bySubject)) {
                  const candidateMs = parseUpdatedAtMs(v.updatedAt || effectiveUpdatedAt);
                  if (!dbStore.bySubject[k] || candidateMs > (dbSubjectTs.get(k) ?? -1)) {
                    dbStore.bySubject[k] = v;
                    dbSubjectTs.set(k, candidateMs);
                  }
                }
                dbStore.byAdminAndSubject = {
                  ...(allNormalized.byAdminAndSubject || {}),
                  ...dbStore.byAdminAndSubject,
                };
              } else if (parsed && typeof parsed === 'object') {
                if (parsed.subjectConfig) {
                  const normalizedSubj = normalizeSubjectTabsConfig(
                    subjKey,
                    parsed.subjectConfig
                  );
                  const candidateMs = Math.max(
                    effectiveMs,
                    parseUpdatedAtMs(normalizedSubj.updatedAt)
                  );
                  if (!normalizedSubj.updatedAt && effectiveUpdatedAt) {
                    normalizedSubj.updatedAt = effectiveUpdatedAt;
                  }
                  if (
                    !dbStore.bySubject[subjKey] ||
                    candidateMs > (dbSubjectTs.get(subjKey) ?? -1)
                  ) {
                    dbStore.bySubject[subjKey] = normalizedSubj;
                    dbSubjectTs.set(subjKey, candidateMs);
                  }
                }
                if (parsed.byAdmin && typeof parsed.byAdmin === 'object') {
                  for (const [ak, av] of Object.entries(parsed.byAdmin)) {
                    const cleanAdmin = ak.trim().toLowerCase();
                    if (!cleanAdmin) continue;
                    if (!dbStore.byAdminAndSubject) dbStore.byAdminAndSubject = {};
                    const candidateAdminCfg = normalizeSubjectTabsConfig(subjKey, av);
                    const existingAdminCfg = dbStore.byAdminAndSubject[cleanAdmin]?.[subjKey];
                    if (
                      !existingAdminCfg ||
                      parseUpdatedAtMs(candidateAdminCfg.updatedAt) >
                        parseUpdatedAtMs(existingAdminCfg.updatedAt)
                    ) {
                      dbStore.byAdminAndSubject[cleanAdmin] = {
                        ...(dbStore.byAdminAndSubject[cleanAdmin] || {}),
                        [subjKey]: candidateAdminCfg,
                      };
                    }
                  }
                }
              }
            } catch {
              // Skip malformed row
            }
          }
        }
      }
    } catch {
      // Continue to Storage fallback check
    }

    // 2. Storage JSON fallback ONLY when Postgres has zero sentinel rows (avoids slow multi-bucket roundtrips)
    if (!hasDbRows) {
      try {
        const buckets = await resolveReadBuckets();
        for (const bucket of buckets) {
          const { data: listed, error: listErr } = await supabase.storage
            .from(bucket)
            .list(STORAGE_FOLDER, { limit: 30, search: STORAGE_FILE });

          if (listErr || !listed || !listed.some((obj) => obj.name === STORAGE_FILE)) {
            continue;
          }

          const { data: blob, error: dlErr } = await supabase.storage
            .from(bucket)
            .download(STORAGE_PATH);

          if (!dlErr && blob) {
            const text = await blob.text();
            storageStore = normalizeStore(JSON.parse(text));
            break;
          }

          const { data: pub } = supabase.storage.from(bucket).getPublicUrl(STORAGE_PATH);
          if (pub?.publicUrl) {
            const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
            if (resp.ok) {
              const parsed = (await resp.json()) as unknown;
              storageStore = normalizeStore(parsed);
              break;
            }
          }
        }
      } catch {
        // Continue with DB store
      }
    }

    if (hasDbRows || storageStore) {
      const mergedAdminMap: Record<string, Record<string, SubjectTabsConfig>> = {
        ...(storageStore?.byAdminAndSubject || {}),
      };
      for (const [ak, subjMap] of Object.entries(dbStore.byAdminAndSubject || {})) {
        const mergedForAdmin: Record<string, SubjectTabsConfig> = {
          ...(mergedAdminMap[ak] || {}),
        };
        for (const [subjId, cfg] of Object.entries(subjMap)) {
          const prev = mergedForAdmin[subjId];
          if (!prev || parseUpdatedAtMs(cfg.updatedAt) >= parseUpdatedAtMs(prev.updatedAt)) {
            mergedForAdmin[subjId] = cfg;
          }
        }
        mergedAdminMap[ak] = mergedForAdmin;
      }

      const mergedBySubject: Record<string, SubjectTabsConfig> = {
        ...(storageStore?.bySubject || {}),
      };
      for (const [subjId, cfg] of Object.entries(dbStore.bySubject)) {
        const prev = mergedBySubject[subjId];
        if (!prev || parseUpdatedAtMs(cfg.updatedAt) >= parseUpdatedAtMs(prev.updatedAt)) {
          mergedBySubject[subjId] = cfg;
        }
      }

      const finalStore = normalizeStore({
        bySubject: mergedBySubject,
        byAdminAndSubject: mergedAdminMap,
        updatedAt:
          parseUpdatedAtMs(dbStore.updatedAt) >= parseUpdatedAtMs(storageStore?.updatedAt)
            ? dbStore.updatedAt || storageStore?.updatedAt
            : storageStore?.updatedAt || dbStore.updatedAt,
      });
      writeLocalSubjectTabsStore(finalStore);
      return { ok: true, store: finalStore };
    }

    const empty: SubjectTabsConfigStore = { bySubject: {}, byAdminAndSubject: {} };
    writeLocalSubjectTabsStore(empty);
    return { ok: true, store: empty };
  })();

  try {
    return await inFlightTabsStoreFetch;
  } finally {
    inFlightTabsStoreFetch = null;
  }
}

export async function saveSubjectTabsForSubject(
  subjectId: string,
  nextSubjectConfig: SubjectTabsConfig,
  adminIdentifier?: string
): Promise<{ ok: boolean; store: SubjectTabsConfigStore; error?: string }> {
  const validationError = validateSubjectTabsDraft(subjectId, nextSubjectConfig);
  if (validationError) {
    return {
      ok: false,
      store: readLocalSubjectTabsStore(),
      error: validationError,
    };
  }

  const latestFetch = await fetchSubjectTabsConfigStore().catch(() => ({
    ok: true,
    store: readLocalSubjectTabsStore(),
  }));
  const current = latestFetch.store;
  const cleanAdmin = (adminIdentifier || '').trim().toLowerCase();
  const nowIso = new Date().toISOString();

  const normalizedSubjectCfg = normalizeSubjectTabsConfig(subjectId, {
    ...nextSubjectConfig,
    ...(cleanAdmin ? { updatedByAdmin: cleanAdmin } : {}),
    updatedAt: nowIso,
  });

  const nextByAdminAndSubject: Record<string, Record<string, SubjectTabsConfig>> = {
    ...(current.byAdminAndSubject || {}),
  };
  if (cleanAdmin) {
    nextByAdminAndSubject[cleanAdmin] = {
      ...(nextByAdminAndSubject[cleanAdmin] || {}),
      [subjectId]: normalizedSubjectCfg,
    };
  }

  const normalized = normalizeStore({
    bySubject: {
      ...current.bySubject,
      [subjectId]: normalizedSubjectCfg,
    },
    byAdminAndSubject: nextByAdminAndSubject,
    updatedAt: nowIso,
  });

  writeLocalSubjectTabsStore(normalized);

  if (!supabase) {
    broadcastSubjectTabsChange();
    return { ok: true, store: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) {
      broadcastSubjectTabsChange();
      return { ok: true, store: normalized };
    }

    let dbSaved = false;
    let dbErrorMsg: string | undefined;

    // 1. Persist per-subject tab config row in Postgres `exam_portions` table for real-time sync
    try {
      const { data: existingRows } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', SUBJECT_TABS_DB_SENTINEL)
        .eq('title', subjectId)
        .order('updated_at', { ascending: false });

      const perAdminForSubject: Record<string, SubjectTabsConfig> = {};
      for (const [ak, subjMap] of Object.entries(normalized.byAdminAndSubject || {})) {
        if (subjMap[subjectId]) {
          perAdminForSubject[ak] = subjMap[subjectId];
        }
      }

      const payloadJson = JSON.stringify({
        subjectConfig: normalizedSubjectCfg,
        byAdmin: perAdminForSubject,
        updatedAt: nowIso,
      });

      const existingIds = Array.isArray(existingRows)
        ? existingRows.map((r) => String(r.id)).filter(Boolean)
        : [];
      const existingId = existingIds[0] ?? null;

      if (existingId) {
        const { error: upErr } = await supabase
          .from('exam_portions')
          .update({
            instructions: payloadJson,
            updated_at: nowIso,
          })
          .eq('id', existingId);
        if (!upErr) {
          dbSaved = true;
          if (existingIds.length > 1) {
            await supabase.from('exam_portions').delete().in('id', existingIds.slice(1));
          }
        } else {
          dbErrorMsg = upErr.message;
        }
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: SUBJECT_TABS_DB_SENTINEL,
            title: subjectId,
            instructions: payloadJson,
            created_by: user.id,
          },
        ]);
        if (!insErr) dbSaved = true;
        else dbErrorMsg = insErr.message;
      }
    } catch (err) {
      dbErrorMsg = err instanceof Error ? err.message : undefined;
    }

    // 2. Also sync per-tab rows (including is_visible) to public.subject_tabs when available
    try {
      const allManagedTabs = getVisibleSubjectTabs(subjectId, normalizedSubjectCfg, {
        includeHidden: true,
      });
      const rowsToUpsert = allManagedTabs.map((t, idx) => ({
        subject_id: subjectId,
        tab_id: t.id,
        label: t.label,
        is_custom: t.isCustom,
        sort_order: idx,
        is_visible: t.isVisible,
        is_deleted: false,
        updated_by: user.id,
        updated_at: nowIso,
      }));
      for (const delId of normalizedSubjectCfg.deletedBuiltInIds) {
        rowsToUpsert.push({
          subject_id: subjectId,
          tab_id: delId,
          label: resolveSubjectTabLabel(normalizedSubjectCfg, delId),
          is_custom: false,
          sort_order: 999,
          is_visible: false,
          is_deleted: true,
          updated_by: user.id,
          updated_at: nowIso,
        });
      }
      if (rowsToUpsert.length > 0) {
        const { error: stErr } = await supabase
          .from('subject_tabs')
          .upsert(rowsToUpsert, { onConflict: 'subject_id,tab_id' });
        if (!stErr) {
          const activeTabIds = new Set<string>(rowsToUpsert.map((r) => r.tab_id));
          const { data: existingSubjTabs } = await supabase
            .from('subject_tabs')
            .select('id, tab_id')
            .eq('subject_id', subjectId);
          if (Array.isArray(existingSubjTabs)) {
            const staleIds = existingSubjTabs
              .filter((r) => !activeTabIds.has(String(r.tab_id || '')))
              .map((r) => String(r.id || ''))
              .filter(Boolean);
            if (staleIds.length > 0) {
              await supabase.from('subject_tabs').delete().in('id', staleIds);
            }
          }
        }
      }
    } catch {
      // Graceful fallback before migration 031 is applied
    }

    // 3. Also mirror to Storage JSON file
    let storageSaved = false;
    let storageErrorMsg: string | undefined;
    const resolved = await resolveStorageBucket();
    if (resolved.bucket) {
      const blob = new Blob([JSON.stringify(normalized)], {
        type: 'application/json',
      });

      let { error } = await supabase.storage
        .from(resolved.bucket)
        .upload(STORAGE_PATH, blob, {
          contentType: 'application/json',
          upsert: true,
          cacheControl: '0',
        });

      if (error) {
        await supabase.storage.from(resolved.bucket).remove([STORAGE_PATH]);
        const retry = await supabase.storage
          .from(resolved.bucket)
          .upload(STORAGE_PATH, blob, {
            contentType: 'application/json',
            upsert: false,
            cacheControl: '0',
          });
        error = retry.error;
      }

      if (!error) {
        storageSaved = true;
      } else {
        storageErrorMsg = error.message;
      }
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        store: normalized,
        error: sanitizeErrorMessage(
          dbErrorMsg || storageErrorMsg,
          'Unable to save subject tabs.'
        ),
      };
    }

    broadcastSubjectTabsChange();
    return { ok: true, store: normalized };
  } catch (err) {
    return {
      ok: false,
      store: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save subject tabs.'
      ),
    };
  }
}

export function subscribeSubjectTabsConfig(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;
  let debounceTimer: number | null = null;
  let lastFocusSyncAt = 0;

  const trigger = () => {
    invalidateCache('subject_tabs_config');
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (active) onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_SUBJECT_TABS_KEY) trigger();
  };

  const handleVisibilityOrFocus = () => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastFocusSyncAt < 60_000) return;
    lastFocusSyncAt = now;
    trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SUBJECT_TABS_CHANNEL);
      channel.onmessage = () => {
        memorySubjectTabsFetchedAt = 0;
        trigger();
      };
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let authSub: { unsubscribe: () => void } | null = null;

  const onRealtimeChange = () => {
    memorySubjectTabsFetchedAt = 0;
    trigger();
  };

  const attachRealtime = () => {
    if (!supabase || !active || rtChannel) return;
    const client = supabase;
    rtChannel = client
      .channel(`subject-tabs-live-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${SUBJECT_TABS_DB_SENTINEL}`,
        },
        onRealtimeChange
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subject_tabs',
        },
        onRealtimeChange
      )
      .subscribe();
  };

  if (supabase) {
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data?.session?.user) {
        attachRealtime();
      }
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_evt, session) => {
      if (!active) return;
      if (session?.user) {
        attachRealtime();
        trigger();
      }
    });
    authSub = authListener.subscription;
  }

  window.addEventListener(SUBJECT_TABS_EVENT, trigger);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);

  return () => {
    active = false;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(SUBJECT_TABS_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleVisibilityOrFocus);
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    }
    if (authSub) {
      authSub.unsubscribe();
    }
    if (rtChannel && supabase) {
      void supabase.removeChannel(rtChannel);
    }
  };
}
