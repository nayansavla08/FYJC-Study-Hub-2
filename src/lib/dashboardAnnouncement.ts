import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { invalidateCache } from './queryCache';
import { sanitizeRichTextHtml, stripRichText } from '../components/RichText';

export interface DashboardAnnouncementItem {
  id: string;
  content: string; // Rich HTML formatted content (sanitized)
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardAnnouncementConfig {
  items: DashboardAnnouncementItem[];
  updatedAt: string;
}

const BLOCK_KEY = 'dashboard_announcement';
const EXAM_PORTION_SENTINEL_KEY = '__dashboard_announcement_config__';
const LOCAL_STORAGE_KEY = 'fyjc_dashboard_announcement_config_v1';
const LOCAL_EVENT = 'fyjc-dashboard-announcement-changed';
const BROADCAST_CHANNEL_NAME = 'fyjc_dashboard_announcement_updates';
const REALTIME_TOPIC = 'fyjc-dashboard-announcement-live';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'dashboard_announcement.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

export function getDefaultDashboardAnnouncementConfig(): DashboardAnnouncementConfig {
  return {
    items: [],
    updatedAt: '',
  };
}

export function createDashboardAnnouncementId(): string {
  return `da_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeDashboardAnnouncementConfig(
  raw: unknown
): DashboardAnnouncementConfig {
  if (!raw || typeof raw !== 'object') {
    return getDefaultDashboardAnnouncementConfig();
  }

  const record = raw as {
    items?: unknown;
    updatedAt?: unknown;
  };

  const seenIds = new Set<string>();
  const items: DashboardAnnouncementItem[] = [];

  if (Array.isArray(record.items)) {
    for (const entry of record.items) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const rawContent = typeof obj.content === 'string' ? obj.content.trim() : '';
      const safeHtml =
        typeof window !== 'undefined' ? sanitizeRichTextHtml(rawContent) : rawContent;
      if (!stripRichText(safeHtml)) continue;

      const rawId =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : createDashboardAnnouncementId();
      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);

      const nowIso = new Date().toISOString();
      items.push({
        id: rawId,
        content: safeHtml,
        isPublished: obj.isPublished === true,
        createdAt:
          typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : nowIso,
        updatedAt:
          typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : nowIso,
      });
    }
  }

  return {
    items,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
  };
}

export function getPublishedDashboardAnnouncements(
  config: DashboardAnnouncementConfig
): DashboardAnnouncementItem[] {
  return config.items.filter(
    (item) => item.isPublished && stripRichText(item.content).length > 0
  );
}

export function readLocalDashboardAnnouncementConfig(): DashboardAnnouncementConfig {
  if (typeof window === 'undefined') return getDefaultDashboardAnnouncementConfig();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return getDefaultDashboardAnnouncementConfig();
    return normalizeDashboardAnnouncementConfig(JSON.parse(raw));
  } catch {
    return getDefaultDashboardAnnouncementConfig();
  }
}

function writeLocalDashboardAnnouncementConfig(
  config: DashboardAnnouncementConfig
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalDashboardAnnouncementChange(
  config: DashboardAnnouncementConfig
): void {
  invalidateCache('dashboard_announcement_config');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ config: DashboardAnnouncementConfig }>(LOCAL_EVENT, {
      detail: { config },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      ch.postMessage({ type: 'dashboard-announcement-updated', config, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

function isNewerConfig(
  candidate: DashboardAnnouncementConfig,
  current: DashboardAnnouncementConfig
): boolean {
  const ct = candidate.updatedAt ? Date.parse(candidate.updatedAt) : 0;
  const cur = current.updatedAt ? Date.parse(current.updatedAt) : 0;
  if (Number.isFinite(ct) && Number.isFinite(cur) && ct > 0 && cur > 0) {
    return ct >= cur;
  }
  return Boolean(candidate.updatedAt);
}

async function resolveConfigReadBuckets(): Promise<string[]> {
  try {
    const resolved = await resolveStorageBucket();
    return Array.from(
      new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
    );
  } catch {
    return ['fyfc-files', 'papers'];
  }
}

export async function fetchDashboardAnnouncementConfig(): Promise<{
  ok: boolean;
  config: DashboardAnnouncementConfig;
}> {
  const localCached = readLocalDashboardAnnouncementConfig();
  if (!supabase) {
    return { ok: true, config: localCached };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) {
      // 1. Primary source: portal_content_blocks
      const { data: blockRow, error: blockErr } = await supabase
        .from('portal_content_blocks')
        .select('payload, updated_at')
        .eq('key', BLOCK_KEY)
        .maybeSingle();

      if (!blockErr && blockRow?.payload) {
        const normalized = normalizeDashboardAnnouncementConfig(blockRow.payload);
        if (!normalized.updatedAt && typeof blockRow.updated_at === 'string') {
          normalized.updatedAt = blockRow.updated_at;
        }
        writeLocalDashboardAnnouncementConfig(normalized);
        return { ok: true, config: normalized };
      }

      // 2. Fallback DB source: exam_portions sentinel
      const { data: rows, error: sentinelErr } = await supabase
        .from('exam_portions')
        .select('instructions, updated_at')
        .eq('subject_id', EXAM_PORTION_SENTINEL_KEY)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (!sentinelErr && Array.isArray(rows) && rows.length > 0 && rows[0]?.instructions) {
        try {
          const parsed = JSON.parse(String(rows[0].instructions)) as unknown;
          const normalized = normalizeDashboardAnnouncementConfig(parsed);
          writeLocalDashboardAnnouncementConfig(normalized);
          return { ok: true, config: normalized };
        } catch {
          // Fall through to storage mirror
        }
      }
    }
  } catch {
    // Fall through to storage mirror
  }

  // 3. Fallback Storage JSON mirror
  try {
    const buckets = await resolveConfigReadBuckets();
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
        const normalized = normalizeDashboardAnnouncementConfig(
          JSON.parse(await blob.text())
        );
        writeLocalDashboardAnnouncementConfig(normalized);
        return { ok: true, config: normalized };
      }
    }
  } catch {
    // Graceful fallback
  }

  return { ok: true, config: localCached };
}

export async function saveDashboardAnnouncementConfig(
  nextConfig: DashboardAnnouncementConfig
): Promise<{
  ok: boolean;
  config: DashboardAnnouncementConfig;
  error?: string;
}> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return {
      ok: false,
      config: readLocalDashboardAnnouncementConfig(),
      error: 'Admin access required.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = normalizeDashboardAnnouncementConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  if (!supabase) {
    writeLocalDashboardAnnouncementConfig(normalized);
    dispatchLocalDashboardAnnouncementChange(normalized);
    return { ok: true, config: normalized };
  }

  let dbSaved = false;
  let storageSaved = false;
  let lastError: string | undefined;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) {
      return {
        ok: false,
        config: readLocalDashboardAnnouncementConfig(),
        error: 'Your Admin session expired. Please sign in again.',
      };
    }

    const serialized = JSON.stringify(normalized);

    // 1. Primary table: portal_content_blocks
    try {
      const { error: blockUpsertErr } = await supabase
        .from('portal_content_blocks')
        .upsert(
          [
            {
              key: BLOCK_KEY,
              payload: normalized,
              updated_by: uid,
              updated_at: nowIso,
            },
          ],
          { onConflict: 'key' }
        );
      if (!blockUpsertErr) {
        dbSaved = true;
      } else {
        lastError = sanitizeErrorMessage(
          blockUpsertErr.message,
          'Unable to save dashboard announcement.'
        );
      }
    } catch {
      // Fallback to exam_portions sentinel + Storage
    }

    // 2. Redundant sentinel in exam_portions for backwards compatibility
    try {
      const { data: existing, error: selErr } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', EXAM_PORTION_SENTINEL_KEY)
        .limit(1);

      if (!selErr) {
        const publishedCount = normalized.items.filter((i) => i.isPublished).length;
        const summaryTitle = `dashboard_announcement:${publishedCount}_published`;
        if (Array.isArray(existing) && existing.length > 0 && existing[0]?.id) {
          const { error: updErr } = await supabase
            .from('exam_portions')
            .update({
              title: summaryTitle,
              instructions: serialized,
              updated_at: nowIso,
            })
            .eq('id', existing[0].id);
          if (!updErr) dbSaved = true;
        } else {
          const { error: insErr } = await supabase.from('exam_portions').insert([
            {
              subject_id: EXAM_PORTION_SENTINEL_KEY,
              title: summaryTitle,
              instructions: serialized,
              file_path: null,
              file_name: null,
              created_by: uid,
            },
          ]);
          if (!insErr) dbSaved = true;
        }
      }
    } catch {
      // Best-effort sentinel
    }

    // 3. Mirror to Storage JSON
    try {
      const resolved = await resolveStorageBucket();
      if (resolved.bucket) {
        const blob = new Blob([serialized], { type: 'application/json' });
        let { error: upErr } = await supabase.storage
          .from(resolved.bucket)
          .upload(STORAGE_PATH, blob, {
            contentType: 'application/json',
            upsert: true,
            cacheControl: '0',
          });
        if (upErr) {
          await supabase.storage.from(resolved.bucket).remove([STORAGE_PATH]);
          const retry = await supabase.storage
            .from(resolved.bucket)
            .upload(STORAGE_PATH, blob, {
              contentType: 'application/json',
              upsert: false,
              cacheControl: '0',
            });
          upErr = retry.error;
        }
        if (!upErr) {
          storageSaved = true;
        } else if (!dbSaved) {
          lastError = sanitizeErrorMessage(
            upErr.message,
            'Unable to save dashboard announcement.'
          );
        }
      }
    } catch {
      // Best-effort storage mirror
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: readLocalDashboardAnnouncementConfig(),
        error: lastError || 'Unable to save dashboard announcement to server.',
      };
    }

    writeLocalDashboardAnnouncementConfig(normalized);
    dispatchLocalDashboardAnnouncementChange(normalized);

    // 4. Instant Realtime Broadcast to all connected Student Dashboards
    try {
      const broadcastChan = supabase.channel(REALTIME_TOPIC);
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const timer = window.setTimeout(finish, 750);
        broadcastChan.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            window.clearTimeout(timer);
            try {
              await broadcastChan.send({
                type: 'broadcast',
                event: 'dashboard-announcement-updated',
                payload: { config: normalized, updatedAt: nowIso },
              });
            } catch {
              // Ignore broadcast errors
            }
            finish();
          }
        });
      });
      void supabase.removeChannel(broadcastChan);
    } catch {
      // Ignore broadcast failures
    }

    return { ok: true, config: normalized };
  } catch (err) {
    return {
      ok: false,
      config: readLocalDashboardAnnouncementConfig(),
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save dashboard announcement.'
      ),
    };
  }
}

export function subscribeDashboardAnnouncementConfig(
  onUpdate: (config: DashboardAnnouncementConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyConfig = (raw: unknown) => {
    const normalized = normalizeDashboardAnnouncementConfig(raw);
    const current = readLocalDashboardAnnouncementConfig();
    if (!current.updatedAt || isNewerConfig(normalized, current)) {
      writeLocalDashboardAnnouncementConfig(normalized);
      onUpdate(normalized);
    }
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ config?: DashboardAnnouncementConfig }>).detail;
    if (detail?.config) {
      const normalized = normalizeDashboardAnnouncementConfig(detail.config);
      writeLocalDashboardAnnouncementConfig(normalized);
      onUpdate(normalized);
    } else {
      onUpdate(readLocalDashboardAnnouncementConfig());
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
      try {
        applyConfig(JSON.parse(e.newValue));
      } catch {
        // Ignore parse error
      }
    }
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        const data = ev.data as { config?: unknown } | null;
        if (data?.config) applyConfig(data.config);
      };
    } catch {
      bc = null;
    }
  }

  window.addEventListener(LOCAL_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);

  let blocksChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let dbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let liveChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  if (supabase) {
    const client = supabase;
    blocksChannel = client
      .channel(`dashboard-ann-blocks-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'portal_content_blocks',
          filter: `key=eq.${BLOCK_KEY}`,
        },
        (payload) => {
          const rec = (payload.new || {}) as { payload?: unknown };
          if (rec.payload) {
            applyConfig(rec.payload);
          }
        }
      )
      .subscribe();

    dbChannel = client
      .channel(`dashboard-ann-db-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${EXAM_PORTION_SENTINEL_KEY}`,
        },
        (payload) => {
          const rec = (payload.new || {}) as { instructions?: unknown };
          if (typeof rec.instructions === 'string' && rec.instructions.trim()) {
            try {
              applyConfig(JSON.parse(rec.instructions));
            } catch {
              // Ignore parse error
            }
          }
        }
      )
      .subscribe();

    liveChannel = client
      .channel(REALTIME_TOPIC)
      .on('broadcast', { event: 'dashboard-announcement-updated' }, (payload) => {
        const cfg = (payload?.payload as { config?: unknown } | undefined)?.config;
        if (cfg) {
          applyConfig(cfg);
        }
      })
      .subscribe();
  }

  return () => {
    window.removeEventListener(LOCAL_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore close errors
      }
    }
    if (supabase) {
      if (blocksChannel) void supabase.removeChannel(blocksChannel);
      if (dbChannel) void supabase.removeChannel(dbChannel);
      if (liveChannel) void supabase.removeChannel(liveChannel);
    }
  };
}
