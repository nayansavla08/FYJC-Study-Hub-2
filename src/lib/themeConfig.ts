import { supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export type GlobalThemeMode = 'dark' | 'light';

export const DEFAULT_GLOBAL_THEME: GlobalThemeMode = 'dark';

const LOCAL_THEME_KEY = 'fyjc_global_theme_mode_v1';
const THEME_EVENT = 'fyjc-global-theme-changed';
const THEME_BROADCAST_CHANNEL = 'fyjc_global_theme_updates';
const REALTIME_BROADCAST_TOPIC = 'fyjc-global-theme-live';
const EXAM_PORTION_THEME_KEY = '__global_theme_setting__';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'site_theme.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

export function normalizeGlobalThemeMode(value: unknown): GlobalThemeMode {
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    if (clean === 'light' || clean === 'day') return 'light';
    if (clean === 'dark' || clean === 'night') return 'dark';
  }
  return DEFAULT_GLOBAL_THEME;
}

export function readLocalGlobalThemeMode(): GlobalThemeMode {
  if (typeof window === 'undefined') return DEFAULT_GLOBAL_THEME;
  try {
    const raw = window.localStorage.getItem(LOCAL_THEME_KEY);
    if (!raw) return DEFAULT_GLOBAL_THEME;
    return normalizeGlobalThemeMode(raw);
  } catch {
    return DEFAULT_GLOBAL_THEME;
  }
}

function writeLocalGlobalThemeMode(mode: GlobalThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_THEME_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalThemeChange(mode: GlobalThemeMode): void {
  invalidateCache('global_theme');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ mode: GlobalThemeMode }>(THEME_EVENT, {
      detail: { mode },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(THEME_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'theme-updated', mode, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

async function resolveThemeStorageBuckets(): Promise<string[]> {
  try {
    const resolved = await resolveStorageBucket();
    return Array.from(
      new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
    );
  } catch {
    return ['fyfc-files', 'papers'];
  }
}

export async function fetchGlobalThemeMode(): Promise<GlobalThemeMode> {
  const localCached = readLocalGlobalThemeMode();

  if (!supabase) {
    return localCached;
  }

  return cachedFetch('global_theme', 60_000, async () => {
    if (!supabase) return localCached;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const { data: rows, error } = await supabase
          .from('exam_portions')
          .select('title, instructions, updated_at')
          .eq('subject_id', EXAM_PORTION_THEME_KEY)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (!error && Array.isArray(rows) && rows.length > 0) {
          const mode = normalizeGlobalThemeMode(rows[0].title || rows[0].instructions);
          writeLocalGlobalThemeMode(mode);
          return mode;
        }
      }
    } catch {
      // Fall through to storage fallback
    }

    try {
      const buckets = await resolveThemeStorageBuckets();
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
          const parsed = JSON.parse(await blob.text()) as { mode?: unknown };
          const mode = normalizeGlobalThemeMode(parsed?.mode);
          writeLocalGlobalThemeMode(mode);
          return mode;
        }

        const { data: pub } = supabase.storage.from(bucket).getPublicUrl(STORAGE_PATH);
        if (pub?.publicUrl) {
          const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, {
            cache: 'no-store',
          });
          if (resp.ok) {
            const parsed = (await resp.json()) as { mode?: unknown };
            const mode = normalizeGlobalThemeMode(parsed?.mode);
            writeLocalGlobalThemeMode(mode);
            return mode;
          }
        }
      }
    } catch {
      // Fallback cleanly to local cached / default dark
    }

    return localCached;
  });
}

export async function saveGlobalThemeMode(
  nextMode: GlobalThemeMode
): Promise<{ ok: boolean; mode: GlobalThemeMode; error?: string }> {
  const mode = normalizeGlobalThemeMode(nextMode);
  writeLocalGlobalThemeMode(mode);
  dispatchLocalThemeChange(mode);

  if (!supabase) {
    return { ok: true, mode };
  }

  let dbSaved = false;
  let storageSaved = false;
  let lastError: string | undefined;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return { ok: true, mode };
    }

    const nowIso = new Date().toISOString();
    const { data: existing, error: selErr } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', EXAM_PORTION_THEME_KEY)
      .limit(1);

    if (!selErr) {
      if (Array.isArray(existing) && existing.length > 0 && existing[0]?.id) {
        const { error: updErr } = await supabase
          .from('exam_portions')
          .update({
            title: mode,
            instructions: mode,
            updated_at: nowIso,
          })
          .eq('id', existing[0].id);
        if (!updErr) {
          dbSaved = true;
        } else {
          lastError = sanitizeErrorMessage(updErr.message, 'Unable to save theme setting.');
        }
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: EXAM_PORTION_THEME_KEY,
            title: mode,
            instructions: mode,
            file_path: null,
            file_name: null,
            created_by: sessionData.session.user.id,
          },
        ]);
        if (!insErr) {
          dbSaved = true;
        } else {
          lastError = sanitizeErrorMessage(insErr.message, 'Unable to save theme setting.');
        }
      }
    }

    // Also mirror to config/site_theme.json in Storage
    try {
      const resolved = await resolveStorageBucket();
      if (resolved.bucket) {
        const blob = new Blob(
          [JSON.stringify({ mode, updatedAt: nowIso })],
          { type: 'application/json' }
        );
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

    // Broadcast live to all connected students via Supabase Realtime
    try {
      const broadcastChan = supabase.channel(REALTIME_BROADCAST_TOPIC);
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const timer = window.setTimeout(finish, 800);
        broadcastChan.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            window.clearTimeout(timer);
            try {
              await broadcastChan.send({
                type: 'broadcast',
                event: 'theme-updated',
                payload: { mode, updatedAt: nowIso },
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
      // Ignore broadcast channel failures
    }

    if (dbSaved || storageSaved) {
      return { ok: true, mode };
    }
    return {
      ok: false,
      mode,
      error: lastError || 'Unable to save theme setting.',
    };
  } catch (err) {
    return {
      ok: false,
      mode,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save theme setting.'
      ),
    };
  }
}

export function subscribeGlobalThemeMode(
  onUpdate: (mode: GlobalThemeMode) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyMode = (raw: unknown) => {
    const mode = normalizeGlobalThemeMode(raw);
    writeLocalGlobalThemeMode(mode);
    onUpdate(mode);
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ mode?: GlobalThemeMode }>).detail;
    if (detail?.mode) {
      applyMode(detail.mode);
    } else {
      onUpdate(readLocalGlobalThemeMode());
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_THEME_KEY && e.newValue) {
      applyMode(e.newValue);
    }
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(THEME_BROADCAST_CHANNEL);
      bc.onmessage = (ev) => {
        const data = ev.data as { mode?: unknown } | null;
        if (data?.mode) applyMode(data.mode);
      };
    } catch {
      bc = null;
    }
  }

  window.addEventListener(THEME_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);

  let dbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let liveChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  if (supabase) {
    const client = supabase;
    dbChannel = client
      .channel(`global-theme-db-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${EXAM_PORTION_THEME_KEY}`,
        },
        (payload) => {
          const rec = (payload.new || {}) as { title?: unknown; instructions?: unknown };
          if (rec.title || rec.instructions) {
            applyMode(rec.title || rec.instructions);
          }
        }
      )
      .subscribe();

    liveChannel = client
      .channel(REALTIME_BROADCAST_TOPIC)
      .on('broadcast', { event: 'theme-updated' }, (payload) => {
        const modeVal = (payload?.payload as { mode?: unknown } | undefined)?.mode;
        if (modeVal) {
          applyMode(modeVal);
        }
      })
      .subscribe();
  }

  return () => {
    window.removeEventListener(THEME_EVENT, handleCustomEvent);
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
