import { supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export type BuiltInMenuTabId =
  | 'dashboard'
  | 'subjects'
  | 'meeting'
  | 'examination'
  | 'my_result'
  | 'holidays'
  | 'announcements'
  | 'svv'
  | 'queries'
  | 'license'
  | 'profile';

export type CustomMenuTabId = `custom_${string}`;
export type SidebarMenuTabId = BuiltInMenuTabId | CustomMenuTabId;

export interface CustomSidebarTab {
  id: CustomMenuTabId;
  label: string;
  createdAt: string;
}

export interface SidebarMenuConfig {
  order: SidebarMenuTabId[];
  hiddenIds: SidebarMenuTabId[];
  labelOverrides: Record<string, string>;
  customTabs: CustomSidebarTab[];
  updatedAt?: string;
}

export const DEFAULT_MENU_ORDER: BuiltInMenuTabId[] = [
  'dashboard',
  'subjects',
  'meeting',
  'examination',
  'my_result',
  'holidays',
  'announcements',
  'svv',
  'queries',
  'license',
  'profile',
];

export const DEFAULT_MENU_LABELS: Record<BuiltInMenuTabId, string> = {
  dashboard: 'Dashboard',
  subjects: 'My Subjects / Notes',
  meeting: 'Meeting',
  examination: 'Exam Schedule',
  my_result: 'My Result',
  holidays: 'Holiday List',
  announcements: 'Announcements',
  svv: 'Somaiya SVV Login',
  queries: 'Ask Nayan',
  license: 'License',
  profile: 'My Profile',
};

const BUILT_IN_MENU_IDS = new Set<BuiltInMenuTabId>(DEFAULT_MENU_ORDER);
const LOCAL_MENU_CONFIG_KEY = 'fyjc_sidebar_menu_config_v1';
const MENU_CONFIG_EVENT = 'fyjc-menu-config-changed';
const MENU_BROADCAST_CHANNEL = 'fyjc_menu_config_updates';
const STORAGE_CONFIG_FOLDER = 'config';
const STORAGE_CONFIG_FILE = 'sidebar_menu_config.json';
const STORAGE_CONFIG_PATH = `${STORAGE_CONFIG_FOLDER}/${STORAGE_CONFIG_FILE}`;
export const SIDEBAR_MENU_DB_SENTINEL = '__sidebar_menu_config__';

export function isBuiltInMenuId(value: unknown): value is BuiltInMenuTabId {
  return typeof value === 'string' && BUILT_IN_MENU_IDS.has(value as BuiltInMenuTabId);
}

export function isCustomMenuId(value: unknown): value is CustomMenuTabId {
  return (
    typeof value === 'string' &&
    value.startsWith('custom_') &&
    value.length > 'custom_'.length
  );
}

export function createCustomMenuTabId(label: string): CustomMenuTabId {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `custom_${slug || 'tab'}_${Date.now().toString(36)}_${rand}`;
}

export function getDefaultSidebarMenuConfig(): SidebarMenuConfig {
  return {
    order: [...DEFAULT_MENU_ORDER],
    hiddenIds: [],
    labelOverrides: {},
    customTabs: [],
  };
}

export function resolveSidebarTabLabel(
  config: SidebarMenuConfig,
  tabId: SidebarMenuTabId,
  fallback?: string
): string {
  const customOverride = config.labelOverrides?.[tabId];
  if (typeof customOverride === 'string' && customOverride.trim()) {
    return customOverride.trim();
  }
  if (isBuiltInMenuId(tabId)) {
    return DEFAULT_MENU_LABELS[tabId];
  }
  const customTab = config.customTabs?.find((t) => t.id === tabId);
  if (customTab?.label?.trim()) {
    return customTab.label.trim();
  }
  return fallback || 'Custom Tab';
}

export function normalizeSidebarMenuConfig(raw: unknown): SidebarMenuConfig {
  if (!raw || typeof raw !== 'object') {
    return getDefaultSidebarMenuConfig();
  }

  const record = raw as {
    order?: unknown;
    hiddenIds?: unknown;
    labelOverrides?: unknown;
    customTabs?: unknown;
    updatedAt?: unknown;
  };

  const customTabs: CustomSidebarTab[] = [];
  const customTabIds = new Set<CustomMenuTabId>();

  if (Array.isArray(record.customTabs)) {
    for (const item of record.customTabs) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as { id?: unknown; label?: unknown; createdAt?: unknown };
      if (!isCustomMenuId(candidate.id) || customTabIds.has(candidate.id)) continue;
      const cleanLabel =
        typeof candidate.label === 'string' && candidate.label.trim()
          ? candidate.label.trim()
          : 'Custom Tab';
      customTabIds.add(candidate.id);
      customTabs.push({
        id: candidate.id,
        label: cleanLabel,
        createdAt:
          typeof candidate.createdAt === 'string'
            ? candidate.createdAt
            : new Date().toISOString(),
      });
    }
  }

  const isValidTab = (id: unknown): id is SidebarMenuTabId =>
    isBuiltInMenuId(id) || (isCustomMenuId(id) && customTabIds.has(id));

  const seen = new Set<SidebarMenuTabId>();
  const order: SidebarMenuTabId[] = [];

  if (Array.isArray(record.order)) {
    for (const rawItem of record.order) {
      if (isValidTab(rawItem) && !seen.has(rawItem)) {
        seen.add(rawItem);
        order.push(rawItem);
      }
    }
  }

  for (const fallbackId of DEFAULT_MENU_ORDER) {
    if (!seen.has(fallbackId)) {
      seen.add(fallbackId);
      if (fallbackId === 'license') {
        const queriesIdx = order.indexOf('queries');
        if (queriesIdx >= 0) {
          order.splice(queriesIdx + 1, 0, fallbackId);
          continue;
        }
        const profileIdx = order.indexOf('profile');
        if (profileIdx >= 0) {
          order.splice(profileIdx, 0, fallbackId);
          continue;
        }
      }
      order.push(fallbackId);
    }
  }

  for (const cTab of customTabs) {
    if (!seen.has(cTab.id)) {
      seen.add(cTab.id);
      order.push(cTab.id);
    }
  }

  const hiddenSet = new Set<SidebarMenuTabId>();
  if (Array.isArray(record.hiddenIds)) {
    for (const item of record.hiddenIds) {
      if (item === 'mcq_tests') continue;
      if (isValidTab(item)) {
        hiddenSet.add(item);
      }
    }
  }

  const labelOverrides: Record<string, string> = {};
  if (record.labelOverrides && typeof record.labelOverrides === 'object') {
    for (const [key, val] of Object.entries(
      record.labelOverrides as Record<string, unknown>
    )) {
      if (!isValidTab(key) || typeof val !== 'string') continue;
      const trimmed = val.trim();
      if (!trimmed) continue;
      if (
        key === 'examination' &&
        (trimmed.toLowerCase() === 'papers / exam portion' ||
          trimmed.toLowerCase() === 'papers less exam portion')
      ) {
        continue;
      }
      if (isBuiltInMenuId(key) && trimmed === DEFAULT_MENU_LABELS[key]) {
        continue;
      }
      labelOverrides[key] = trimmed;
    }
  }

  // Keep custom tab labels synchronized with any override
  for (const cTab of customTabs) {
    if (labelOverrides[cTab.id]) {
      cTab.label = labelOverrides[cTab.id];
    }
  }

  return {
    order,
    hiddenIds: Array.from(hiddenSet),
    labelOverrides,
    customTabs,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
  };
}

export function readLocalSidebarMenuConfig(): SidebarMenuConfig {
  if (typeof window === 'undefined') {
    return getDefaultSidebarMenuConfig();
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_MENU_CONFIG_KEY);
    if (!raw) return getDefaultSidebarMenuConfig();
    return normalizeSidebarMenuConfig(JSON.parse(raw));
  } catch {
    return getDefaultSidebarMenuConfig();
  }
}

function writeLocalSidebarMenuConfig(config: SidebarMenuConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_MENU_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastMenuConfigChange(): void {
  invalidateCache('sidebar_menu_config');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MENU_CONFIG_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(MENU_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

async function resolveConfigReadBucket(): Promise<string[]> {
  const resolved = await resolveStorageBucket();
  return Array.from(
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
}

function parseMenuUpdatedAtMs(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

export async function fetchSidebarMenuConfig(): Promise<{
  ok: boolean;
  config: SidebarMenuConfig;
}> {
  const localCached = readLocalSidebarMenuConfig();

  if (!supabase) {
    return { ok: true, config: localCached };
  }

  return cachedFetch('sidebar_menu_config', 5_000, async () => {
    if (!supabase) {
      return { ok: true, config: localCached };
    }

    let dbConfig: SidebarMenuConfig | null = null;
    let storageConfig: SidebarMenuConfig | null = null;

    // 1. Primary source: Postgres `exam_portions` sentinel row
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const { data: dbRows, error: dbErr } = await supabase
          .from('exam_portions')
          .select('instructions, updated_at')
          .eq('subject_id', SIDEBAR_MENU_DB_SENTINEL)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (!dbErr && Array.isArray(dbRows) && dbRows.length > 0) {
          const row = dbRows[0] as { instructions?: unknown; updated_at?: unknown };
          if (typeof row.instructions === 'string' && row.instructions.trim()) {
            const parsed = JSON.parse(row.instructions) as Record<string, unknown>;
            const normalized = normalizeSidebarMenuConfig(parsed);
            if (!normalized.updatedAt && typeof row.updated_at === 'string') {
              normalized.updatedAt = row.updated_at;
            }
            dbConfig = normalized;
          }
        }
      }
    } catch {
      // Fallback to Storage check
    }

    // 2. Storage JSON read
    try {
      const buckets = await resolveConfigReadBucket();
      for (const bucket of buckets) {
        const { data: listed, error: listErr } = await supabase.storage
          .from(bucket)
          .list(STORAGE_CONFIG_FOLDER, {
            limit: 20,
            search: STORAGE_CONFIG_FILE,
          });

        if (listErr || !listed || !listed.some((obj) => obj.name === STORAGE_CONFIG_FILE)) {
          continue;
        }

        const { data: blob, error: dlErr } = await supabase.storage
          .from(bucket)
          .download(STORAGE_CONFIG_PATH);

        if (!dlErr && blob) {
          const text = await blob.text();
          storageConfig = normalizeSidebarMenuConfig(JSON.parse(text));
          break;
        }

        const { data: pub } = supabase.storage.from(bucket).getPublicUrl(STORAGE_CONFIG_PATH);
        if (pub?.publicUrl) {
          const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
          if (resp.ok) {
            const parsed = (await resp.json()) as unknown;
            storageConfig = normalizeSidebarMenuConfig(parsed);
            break;
          }
        }
      }
    } catch {
      // Fallback gracefully
    }

    if (dbConfig && storageConfig) {
      const winner =
        parseMenuUpdatedAtMs(dbConfig.updatedAt) >=
        parseMenuUpdatedAtMs(storageConfig.updatedAt)
          ? dbConfig
          : storageConfig;
      writeLocalSidebarMenuConfig(winner);
      return { ok: true, config: winner };
    }

    if (dbConfig) {
      writeLocalSidebarMenuConfig(dbConfig);
      return { ok: true, config: dbConfig };
    }

    if (storageConfig) {
      writeLocalSidebarMenuConfig(storageConfig);
      return { ok: true, config: storageConfig };
    }

    return { ok: true, config: localCached };
  });
}

export async function saveSidebarMenuConfig(
  nextConfig: SidebarMenuConfig
): Promise<{
  ok: boolean;
  config: SidebarMenuConfig;
  error?: string;
}> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeSidebarMenuConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  writeLocalSidebarMenuConfig(normalized);
  broadcastMenuConfigChange();

  if (!supabase) {
    return { ok: true, config: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) {
      return { ok: true, config: normalized };
    }

    let dbSaved = false;
    let dbErrorMsg: string | undefined;

    // 1. Persist in Postgres `exam_portions` table for real-time cross-device sync
    try {
      const { data: existingRows } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', SIDEBAR_MENU_DB_SENTINEL)
        .order('updated_at', { ascending: false });

      const payloadJson = JSON.stringify(normalized);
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
            subject_id: SIDEBAR_MENU_DB_SENTINEL,
            title: 'Sidebar Menu Config',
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

    // 2. Mirror to Storage JSON
    let storageSaved = false;
    let storageErrorMsg: string | undefined;
    const resolved = await resolveStorageBucket();
    if (resolved.bucket) {
      const blob = new Blob([JSON.stringify(normalized)], {
        type: 'application/json',
      });

      let { error } = await supabase.storage
        .from(resolved.bucket)
        .upload(STORAGE_CONFIG_PATH, blob, {
          contentType: 'application/json',
          upsert: true,
          cacheControl: '0',
        });

      if (error) {
        await supabase.storage.from(resolved.bucket).remove([STORAGE_CONFIG_PATH]);
        const retry = await supabase.storage
          .from(resolved.bucket)
          .upload(STORAGE_CONFIG_PATH, blob, {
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
    } else {
      storageErrorMsg = resolved.error || 'Menu settings storage is currently unavailable.';
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: normalized,
        error: sanitizeErrorMessage(
          dbErrorMsg || storageErrorMsg,
          'Unable to save menu order to server.'
        ),
      };
    }

    broadcastMenuConfigChange();
    return { ok: true, config: normalized };
  } catch (err) {
    return {
      ok: false,
      config: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save menu order.'
      ),
    };
  }
}

export function subscribeSidebarMenuConfig(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;
  let debounceTimer: number | null = null;
  let lastFocusSyncAt = 0;

  const trigger = () => {
    invalidateCache('sidebar_menu_config');
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (active) onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_MENU_CONFIG_KEY) {
      trigger();
    }
  };

  const handleVisibilityOrFocus = () => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastFocusSyncAt < 4000) return;
    lastFocusSyncAt = now;
    trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(MENU_BROADCAST_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let authSub: { unsubscribe: () => void } | null = null;

  const attachRealtime = () => {
    if (!supabase || !active || rtChannel) return;
    const client = supabase;
    rtChannel = client
      .channel(`sidebar-menu-live-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${SIDEBAR_MENU_DB_SENTINEL}`,
        },
        trigger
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

  window.addEventListener(MENU_CONFIG_EVENT, trigger);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);

  return () => {
    active = false;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(MENU_CONFIG_EVENT, trigger);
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
