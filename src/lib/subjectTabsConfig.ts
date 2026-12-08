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
  | 'appreciation';

export type CustomSubjectTabId = `subjtab_${string}`;
export type SubjectDetailTabId = BuiltInSubjectTabId | CustomSubjectTabId;

export interface CustomSubjectTabDef {
  id: CustomSubjectTabId;
  label: string;
  createdAt: string;
}

export interface SubjectTabsConfig {
  order: SubjectDetailTabId[];
  deletedBuiltInIds: BuiltInSubjectTabId[];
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
  appreciation: 'Appreciation',
};

export const GOOGLE_CLASSROOM_SUBJECT_IDS = new Set<string>([
  'book-keeping',
  'mathematics',
  'english',
  'it',
]);

const BUILT_IN_SUBJECT_TAB_IDS = new Set<BuiltInSubjectTabId>([
  'pyq',
  'sample',
  'mcq',
  'portion',
  'internal_eval',
  'google_classroom',
  'appreciation',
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
    ...(GOOGLE_CLASSROOM_SUBJECT_IDS.has(subjectId) ? (['google_classroom'] as const) : []),
    ...(subjectId === 'english' ? (['appreciation'] as const) : []),
  ];
  return {
    order,
    deletedBuiltInIds: [],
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
    labelOverrides?: unknown;
    customTabs?: unknown;
    updatedByAdmin?: unknown;
    updatedAt?: unknown;
  };

  const customTabs: CustomSubjectTabDef[] = [];
  const customIds = new Set<CustomSubjectTabId>();

  if (Array.isArray(rec.customTabs)) {
    for (const item of rec.customTabs) {
      if (!item || typeof item !== 'object') continue;
      const c = item as { id?: unknown; label?: unknown; createdAt?: unknown };
      if (!isCustomSubjectTabId(c.id) || customIds.has(c.id)) continue;
      const label =
        typeof c.label === 'string' && c.label.trim() ? c.label.trim() : 'Custom Tab';
      customIds.add(c.id);
      customTabs.push({
        id: c.id,
        label,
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
        seen.add(item);
        order.push(item);
      }
    }
  }

  for (const defId of fallback.order) {
    if (!seen.has(defId)) {
      seen.add(defId);
      order.push(defId);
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
  }

  return {
    order,
    deletedBuiltInIds: Array.from(deletedSet),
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
  config: SubjectTabsConfig
): Array<{ id: SubjectDetailTabId; label: string; isCustom: boolean }> {
  const deletedSet = new Set(config.deletedBuiltInIds);
  const result: Array<{ id: SubjectDetailTabId; label: string; isCustom: boolean }> = [];
  for (const id of config.order) {
    if (isBuiltInSubjectTabId(id)) {
      if (id === 'appreciation' && subjectId !== 'english') continue;
      if (id === 'google_classroom' && !GOOGLE_CLASSROOM_SUBJECT_IDS.has(subjectId)) continue;
      if (deletedSet.has(id)) continue;
      result.push({
        id,
        label: resolveSubjectTabLabel(config, id),
        isCustom: false,
      });
    } else if (isCustomSubjectTabId(id)) {
      const exists = config.customTabs.some((t) => t.id === id);
      if (!exists) continue;
      result.push({
        id,
        label: resolveSubjectTabLabel(config, id),
        isCustom: true,
      });
    }
  }
  return result;
}

export function validateSubjectTabsDraft(
  subjectId: string,
  config: SubjectTabsConfig
): string | null {
  const visible = getVisibleSubjectTabs(subjectId, config);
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

export function getSubjectTabsConfigForContext(
  store: SubjectTabsConfigStore,
  subjectId: string,
  adminIdentifier?: string
): SubjectTabsConfig {
  const cleanAdmin = (adminIdentifier || '').trim().toLowerCase();
  if (cleanAdmin && store.byAdminAndSubject?.[cleanAdmin]?.[subjectId]) {
    return normalizeSubjectTabsConfig(
      subjectId,
      store.byAdminAndSubject[cleanAdmin][subjectId]
    );
  }
  if (store.bySubject[subjectId]) {
    return normalizeSubjectTabsConfig(subjectId, store.bySubject[subjectId]);
  }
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

export function clearStaleSubjectTabsCache(): void {
  invalidateCache('subject_tabs_config');
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_SUBJECT_TABS_KEY);
  } catch {
    // Ignore storage errors
  }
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
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SUBJECT_TABS_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

function broadcastSubjectTabsChange(): void {
  invalidateCache('subject_tabs_config');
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

export async function fetchSubjectTabsConfigStore(): Promise<{
  ok: boolean;
  store: SubjectTabsConfigStore;
}> {
  if (!supabase) {
    return { ok: true, store: readLocalSubjectTabsStore() };
  }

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
        for (const row of dbRows as Array<Record<string, unknown>>) {
          const subjKey = typeof row.title === 'string' ? row.title.trim() : '';
          const rawJson = typeof row.instructions === 'string' ? row.instructions.trim() : '';
          if (!subjKey || !rawJson) continue;
          try {
            const parsed = JSON.parse(rawJson) as {
              subjectConfig?: unknown;
              adminKey?: unknown;
              byAdmin?: Record<string, unknown>;
            };
            if (subjKey === '__all_store__') {
              const allNormalized = normalizeStore(parsed);
              Object.assign(dbStore.bySubject, allNormalized.bySubject);
              dbStore.byAdminAndSubject = {
                ...dbStore.byAdminAndSubject,
                ...(allNormalized.byAdminAndSubject || {}),
              };
            } else if (parsed && typeof parsed === 'object') {
              if (parsed.subjectConfig) {
                dbStore.bySubject[subjKey] = normalizeSubjectTabsConfig(
                  subjKey,
                  parsed.subjectConfig
                );
              }
              if (parsed.byAdmin && typeof parsed.byAdmin === 'object') {
                for (const [ak, av] of Object.entries(parsed.byAdmin)) {
                  const cleanAdmin = ak.trim().toLowerCase();
                  if (!cleanAdmin) continue;
                  if (!dbStore.byAdminAndSubject) dbStore.byAdminAndSubject = {};
                  dbStore.byAdminAndSubject[cleanAdmin] = {
                    ...(dbStore.byAdminAndSubject[cleanAdmin] || {}),
                    [subjKey]: normalizeSubjectTabsConfig(subjKey, av),
                  };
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

  // 2. Storage JSON read (for any subject not yet saved in DB rows)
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

  if (hasDbRows || storageStore) {
    const mergedAdminMap: Record<string, Record<string, SubjectTabsConfig>> = {
      ...(storageStore?.byAdminAndSubject || {}),
    };
    for (const [ak, subjMap] of Object.entries(dbStore.byAdminAndSubject || {})) {
      mergedAdminMap[ak] = {
        ...(mergedAdminMap[ak] || {}),
        ...subjMap,
      };
    }

    const finalStore = normalizeStore({
      bySubject: {
        ...(storageStore?.bySubject || {}),
        ...dbStore.bySubject,
      },
      byAdminAndSubject: mergedAdminMap,
      updatedAt: dbStore.updatedAt || storageStore?.updatedAt,
    });
    writeLocalSubjectTabsStore(finalStore);
    return { ok: true, store: finalStore };
  }

  return { ok: true, store: { bySubject: {}, byAdminAndSubject: {} } };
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
        .limit(1);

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

      const existingId =
        Array.isArray(existingRows) && existingRows[0]?.id
          ? String(existingRows[0].id)
          : null;

      if (existingId) {
        const { error: upErr } = await supabase
          .from('exam_portions')
          .update({
            instructions: payloadJson,
            updated_at: nowIso,
          })
          .eq('id', existingId);
        if (!upErr) dbSaved = true;
        else dbErrorMsg = upErr.message;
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

    // 2. Also mirror to Storage JSON file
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

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_SUBJECT_TABS_KEY) trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SUBJECT_TABS_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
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
        trigger
      )
      .subscribe();
  }

  window.addEventListener(SUBJECT_TABS_EVENT, trigger);
  window.addEventListener('storage', handleStorage);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(SUBJECT_TABS_EVENT, trigger);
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
