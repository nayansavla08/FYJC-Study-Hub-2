import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { invalidateCache } from './queryCache';

export type LiveTickerDisplayMode = 'single' | 'multiple';

export interface LiveTickerLine {
  id: string;
  text: string;
  isBold: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LiveTickerConfig {
  lines: LiveTickerLine[];
  displayMode: LiveTickerDisplayMode;
  activeSingleLineId: string | null;
  updatedAt: string;
}

const LOCAL_TICKER_KEY = 'fyjc_live_ticker_config_v1';
const TICKER_EVENT = 'fyjc-live-ticker-changed';
const TICKER_BROADCAST_CHANNEL = 'fyjc_live_ticker_updates';
const REALTIME_BROADCAST_TOPIC = 'fyjc-live-ticker-live';
const EXAM_PORTION_TICKER_KEY = '__live_announcement_ticker__';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'live_ticker.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

export function getDefaultLiveTickerConfig(): LiveTickerConfig {
  return {
    lines: [],
    displayMode: 'single',
    activeSingleLineId: null,
    updatedAt: '',
  };
}

export function createLiveTickerLineId(): string {
  return `lt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeLiveTickerConfig(raw: unknown): LiveTickerConfig {
  if (!raw || typeof raw !== 'object') {
    return getDefaultLiveTickerConfig();
  }

  const record = raw as {
    lines?: unknown;
    displayMode?: unknown;
    activeSingleLineId?: unknown;
    updatedAt?: unknown;
  };

  const seenIds = new Set<string>();
  const lines: LiveTickerLine[] = [];

  if (Array.isArray(record.lines)) {
    for (const item of record.lines) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawText = typeof obj.text === 'string' ? obj.text.replace(/\s+/g, ' ').trim() : '';
      if (!rawText) continue;

      const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createLiveTickerLineId();
      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);

      const nowIso = new Date().toISOString();
      lines.push({
        id: rawId,
        text: rawText,
        isBold: obj.isBold === false ? false : true,
        isPublished: obj.isPublished === true,
        createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : nowIso,
        updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : nowIso,
      });
    }
  }

  const displayMode: LiveTickerDisplayMode =
    record.displayMode === 'multiple' ? 'multiple' : 'single';

  const rawActiveId =
    typeof record.activeSingleLineId === 'string' && record.activeSingleLineId.trim()
      ? record.activeSingleLineId.trim()
      : null;

  const publishedLines = lines.filter((l) => l.isPublished);
  const activeSingleLineId =
    rawActiveId && publishedLines.some((l) => l.id === rawActiveId)
      ? rawActiveId
      : publishedLines[0]?.id ?? null;

  return {
    lines,
    displayMode,
    activeSingleLineId,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
  };
}

export function getPublishedTickerLinesForDisplay(config: LiveTickerConfig): LiveTickerLine[] {
  const published = config.lines.filter((line) => line.isPublished && line.text.trim().length > 0);
  if (published.length === 0) return [];

  if (config.displayMode === 'multiple') {
    return published;
  }

  const preferred = config.activeSingleLineId
    ? published.find((line) => line.id === config.activeSingleLineId)
    : undefined;
  return [preferred || published[0]];
}

export function readLocalLiveTickerConfig(): LiveTickerConfig {
  if (typeof window === 'undefined') return getDefaultLiveTickerConfig();
  try {
    const raw = window.localStorage.getItem(LOCAL_TICKER_KEY);
    if (!raw) return getDefaultLiveTickerConfig();
    return normalizeLiveTickerConfig(JSON.parse(raw));
  } catch {
    return getDefaultLiveTickerConfig();
  }
}

function writeLocalLiveTickerConfig(config: LiveTickerConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_TICKER_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalLiveTickerChange(config: LiveTickerConfig): void {
  invalidateCache('live_ticker_config');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ config: LiveTickerConfig }>(TICKER_EVENT, {
      detail: { config },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(TICKER_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'ticker-updated', config, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

async function resolveTickerStorageBuckets(): Promise<string[]> {
  try {
    const resolved = await resolveStorageBucket();
    return Array.from(
      new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
    );
  } catch {
    return ['fyfc-files', 'papers'];
  }
}

function isNewerConfig(candidate: LiveTickerConfig, current: LiveTickerConfig): boolean {
  const ct = candidate.updatedAt ? Date.parse(candidate.updatedAt) : 0;
  const cur = current.updatedAt ? Date.parse(current.updatedAt) : 0;
  if (Number.isFinite(ct) && Number.isFinite(cur) && ct > 0 && cur > 0) {
    return ct >= cur;
  }
  return Boolean(candidate.updatedAt);
}

export async function fetchLiveTickerConfig(): Promise<{
  ok: boolean;
  config: LiveTickerConfig;
}> {
  const localCached = readLocalLiveTickerConfig();
  if (!supabase) {
    return { ok: true, config: localCached };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) {
      const { data: rows, error } = await supabase
        .from('exam_portions')
        .select('instructions, updated_at')
        .eq('subject_id', EXAM_PORTION_TICKER_KEY)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (!error && Array.isArray(rows) && rows.length > 0 && rows[0]?.instructions) {
        try {
          const parsed = JSON.parse(String(rows[0].instructions)) as unknown;
          const normalized = normalizeLiveTickerConfig(parsed);
          writeLocalLiveTickerConfig(normalized);
          return { ok: true, config: normalized };
        } catch {
          // Fallback to storage mirror
        }
      }
    }
  } catch {
    // Fallback to storage mirror
  }

  try {
    const buckets = await resolveTickerStorageBuckets();
    for (const bucket of buckets) {
      const { data: listed, error: listErr } = await supabase.storage
        .from(bucket)
        .list(STORAGE_FOLDER, { limit: 20, search: STORAGE_FILE });

      if (listErr || !listed || !listed.some((obj) => obj.name === STORAGE_FILE)) {
        continue;
      }

      const { data: blob, error: dlErr } = await supabase.storage
        .from(bucket)
        .download(STORAGE_PATH);

      if (!dlErr && blob) {
        const normalized = normalizeLiveTickerConfig(JSON.parse(await blob.text()));
        writeLocalLiveTickerConfig(normalized);
        return { ok: true, config: normalized };
      }
    }
  } catch {
    // Fallback gracefully
  }

  return { ok: true, config: localCached };
}

export async function saveLiveTickerConfig(
  nextConfig: LiveTickerConfig
): Promise<{ ok: boolean; config: LiveTickerConfig; error?: string }> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return {
      ok: false,
      config: readLocalLiveTickerConfig(),
      error: 'Admin access required.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = normalizeLiveTickerConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  if (!supabase) {
    writeLocalLiveTickerConfig(normalized);
    dispatchLocalLiveTickerChange(normalized);
    return { ok: true, config: normalized };
  }

  let dbSaved = false;
  let storageSaved = false;
  let lastError: string | undefined;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return {
        ok: false,
        config: readLocalLiveTickerConfig(),
        error: 'Your Admin session expired. Please sign in again.',
      };
    }

    const serialized = JSON.stringify(normalized);
    const publishedCount = normalized.lines.filter((l) => l.isPublished).length;
    const summaryTitle = `live_ticker:${publishedCount}_published`;

    const { data: existing, error: selErr } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', EXAM_PORTION_TICKER_KEY)
      .limit(1);

    if (!selErr) {
      if (Array.isArray(existing) && existing.length > 0 && existing[0]?.id) {
        const { error: updErr } = await supabase
          .from('exam_portions')
          .update({
            title: summaryTitle,
            instructions: serialized,
            updated_at: nowIso,
          })
          .eq('id', existing[0].id);
        if (!updErr) {
          dbSaved = true;
        } else {
          lastError = sanitizeErrorMessage(updErr.message, 'Unable to save live announcement.');
        }
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: EXAM_PORTION_TICKER_KEY,
            title: summaryTitle,
            instructions: serialized,
            file_path: null,
            file_name: null,
            created_by: sessionData.session.user.id,
          },
        ]);
        if (!insErr) {
          dbSaved = true;
        } else {
          lastError = sanitizeErrorMessage(insErr.message, 'Unable to save live announcement.');
        }
      }
    }

    // Mirror to Storage config/live_ticker.json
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
        }
      }
    } catch {
      // Storage mirror is best-effort
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: readLocalLiveTickerConfig(),
        error: lastError || 'Unable to save live announcement to server.',
      };
    }

    writeLocalLiveTickerConfig(normalized);
    dispatchLocalLiveTickerChange(normalized);

    // Instant Realtime Broadcast to all connected student dashboards
    try {
      const broadcastChan = supabase.channel(REALTIME_BROADCAST_TOPIC);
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
                event: 'ticker-updated',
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
      config: readLocalLiveTickerConfig(),
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save live announcement.'
      ),
    };
  }
}

export function subscribeLiveTickerConfig(
  onUpdate: (config: LiveTickerConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyConfig = (raw: unknown) => {
    const normalized = normalizeLiveTickerConfig(raw);
    const current = readLocalLiveTickerConfig();
    if (!current.updatedAt || isNewerConfig(normalized, current)) {
      writeLocalLiveTickerConfig(normalized);
      onUpdate(normalized);
    }
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ config?: LiveTickerConfig }>).detail;
    if (detail?.config) {
      const normalized = normalizeLiveTickerConfig(detail.config);
      writeLocalLiveTickerConfig(normalized);
      onUpdate(normalized);
    } else {
      onUpdate(readLocalLiveTickerConfig());
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_TICKER_KEY && e.newValue) {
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
      bc = new BroadcastChannel(TICKER_BROADCAST_CHANNEL);
      bc.onmessage = (ev) => {
        const data = ev.data as { config?: unknown } | null;
        if (data?.config) applyConfig(data.config);
      };
    } catch {
      bc = null;
    }
  }

  window.addEventListener(TICKER_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);

  let dbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let liveChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  if (supabase) {
    const client = supabase;
    dbChannel = client
      .channel(`live-ticker-db-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${EXAM_PORTION_TICKER_KEY}`,
        },
        (payload) => {
          const rec = (payload.new || {}) as { instructions?: unknown };
          if (typeof rec.instructions === 'string' && rec.instructions.trim()) {
            try {
              applyConfig(JSON.parse(rec.instructions));
            } catch {
              // Ignore parse error
            }
          } else if (payload.eventType === 'DELETE') {
            const emptyCfg = getDefaultLiveTickerConfig();
            writeLocalLiveTickerConfig(emptyCfg);
            onUpdate(emptyCfg);
          }
        }
      )
      .subscribe();

    liveChannel = client
      .channel(REALTIME_BROADCAST_TOPIC)
      .on('broadcast', { event: 'ticker-updated' }, (payload) => {
        const cfg = (payload?.payload as { config?: unknown } | undefined)?.config;
        if (cfg) {
          applyConfig(cfg);
        }
      })
      .subscribe();
  }

  return () => {
    window.removeEventListener(TICKER_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore close errors
      }
    }
    if (supabase) {
      if (dbChannel) void supabase.removeChannel(dbChannel);
      if (liveChannel) void supabase.removeChannel(liveChannel);
    }
  };
}
