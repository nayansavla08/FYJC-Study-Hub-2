import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { invalidateCache } from './queryCache';
import { sanitizeRichTextHtml, stripRichText } from '../components/RichText';

export const DEFAULT_PROFILE_IMPORTANT_INSTRUCTION =
  'IMPORTANT INSTRUCTION: Please Fill All Details Carefully And Correctly. Check Your Name, Surname, Division, Roll Number, And Mobile Number Properly Before Saving. Once You Click Save, You Will NOT Be Able To Change It Again. This Data Will Be Used For Your Result, Attendance, And All Official Records.';

export interface ProfileInstructionConfig {
  text: string; // Rich HTML or plain text (sanitized)
  isPublished: boolean;
  isDeleted: boolean;
  updatedAt: string;
}

const BLOCK_KEY = 'profile_important_instruction';
const LOCAL_STORAGE_KEY = 'fyjc_profile_important_instruction_v1';
const LOCAL_EVENT = 'fyjc-profile-instruction-changed';
const BROADCAST_CHANNEL_NAME = 'fyjc_profile_instruction_updates';
const REALTIME_TOPIC = 'fyjc-profile-instruction-live';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'profile_important_instruction.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

export function getDefaultProfileInstructionConfig(): ProfileInstructionConfig {
  return {
    text: DEFAULT_PROFILE_IMPORTANT_INSTRUCTION,
    isPublished: true,
    isDeleted: false,
    updatedAt: '',
  };
}

export function normalizeProfileInstructionConfig(
  raw: unknown
): ProfileInstructionConfig {
  if (!raw || typeof raw !== 'object') {
    return getDefaultProfileInstructionConfig();
  }

  const record = raw as {
    text?: unknown;
    isPublished?: unknown;
    isDeleted?: unknown;
    updatedAt?: unknown;
  };

  const isDeleted = record.isDeleted === true;
  const rawText = typeof record.text === 'string' ? record.text.trim() : '';
  const safeText =
    rawText && typeof window !== 'undefined' ? sanitizeRichTextHtml(rawText) : rawText;

  if (isDeleted) {
    return {
      text: '',
      isPublished: false,
      isDeleted: true,
      updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
    };
  }

  const hasText = stripRichText(safeText).length > 0;
  return {
    text: hasText ? safeText : '',
    isPublished: hasText ? record.isPublished !== false : false,
    isDeleted: false,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
  };
}

export function readLocalProfileInstructionConfig(): ProfileInstructionConfig {
  if (typeof window === 'undefined') return getDefaultProfileInstructionConfig();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return getDefaultProfileInstructionConfig();
    return normalizeProfileInstructionConfig(JSON.parse(raw));
  } catch {
    return getDefaultProfileInstructionConfig();
  }
}

function writeLocalProfileInstructionConfig(config: ProfileInstructionConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalProfileInstructionChange(
  config: ProfileInstructionConfig
): void {
  invalidateCache('profile_important_instruction');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ config: ProfileInstructionConfig }>(LOCAL_EVENT, {
      detail: { config },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      ch.postMessage({ type: 'profile-instruction-updated', config, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

function isNewerConfig(
  candidate: ProfileInstructionConfig,
  current: ProfileInstructionConfig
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

export async function fetchProfileInstructionConfig(): Promise<{
  ok: boolean;
  config: ProfileInstructionConfig;
}> {
  const localCached = readLocalProfileInstructionConfig();
  if (!supabase) {
    return { ok: true, config: localCached };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) {
      // 1. Primary source: portal_content_blocks (readable by all logged-in students including unapproved)
      const { data: blockRow, error: blockErr } = await supabase
        .from('portal_content_blocks')
        .select('payload, updated_at')
        .eq('key', BLOCK_KEY)
        .maybeSingle();

      if (!blockErr && blockRow?.payload) {
        const normalized = normalizeProfileInstructionConfig(blockRow.payload);
        if (!normalized.updatedAt && typeof blockRow.updated_at === 'string') {
          normalized.updatedAt = blockRow.updated_at;
        }
        writeLocalProfileInstructionConfig(normalized);
        return { ok: true, config: normalized };
      }
    }
  } catch {
    // Fall through to storage mirror
  }

  // 2. Fallback Storage JSON mirror (readable by all authenticated students)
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
        const normalized = normalizeProfileInstructionConfig(
          JSON.parse(await blob.text())
        );
        writeLocalProfileInstructionConfig(normalized);
        return { ok: true, config: normalized };
      }
    }
  } catch {
    // Graceful fallback
  }

  return { ok: true, config: localCached };
}

export async function saveProfileInstructionConfig(
  nextConfig: ProfileInstructionConfig
): Promise<{
  ok: boolean;
  config: ProfileInstructionConfig;
  error?: string;
}> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return {
      ok: false,
      config: readLocalProfileInstructionConfig(),
      error: 'Admin access required.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = normalizeProfileInstructionConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  if (!supabase) {
    writeLocalProfileInstructionConfig(normalized);
    dispatchLocalProfileInstructionChange(normalized);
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
        config: readLocalProfileInstructionConfig(),
        error: 'Your Admin session expired. Please sign in again.',
      };
    }

    const serialized = JSON.stringify(normalized);

    // 1. Primary DB: portal_content_blocks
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
          'Unable to save profile instruction.'
        );
      }
    } catch {
      // Fallback to storage mirror
    }

    // 2. Mirror to Storage JSON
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
            'Unable to save profile instruction.'
          );
        }
      }
    } catch {
      // Best-effort storage mirror
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: readLocalProfileInstructionConfig(),
        error: lastError || 'Unable to save profile instruction to server.',
      };
    }

    writeLocalProfileInstructionConfig(normalized);
    dispatchLocalProfileInstructionChange(normalized);

    // 3. Instant Realtime Broadcast to all connected Students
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
                event: 'profile-instruction-updated',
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
      config: readLocalProfileInstructionConfig(),
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save profile instruction.'
      ),
    };
  }
}

export function subscribeProfileInstructionConfig(
  onUpdate: (config: ProfileInstructionConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyConfig = (raw: unknown) => {
    const normalized = normalizeProfileInstructionConfig(raw);
    const current = readLocalProfileInstructionConfig();
    if (!current.updatedAt || isNewerConfig(normalized, current)) {
      writeLocalProfileInstructionConfig(normalized);
      onUpdate(normalized);
    }
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ config?: ProfileInstructionConfig }>).detail;
    if (detail?.config) {
      const normalized = normalizeProfileInstructionConfig(detail.config);
      writeLocalProfileInstructionConfig(normalized);
      onUpdate(normalized);
    } else {
      onUpdate(readLocalProfileInstructionConfig());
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
  let liveChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  if (supabase) {
    const client = supabase;
    blocksChannel = client
      .channel(`profile-inst-blocks-${Math.random().toString(36).slice(2)}`)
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

    liveChannel = client
      .channel(REALTIME_TOPIC)
      .on('broadcast', { event: 'profile-instruction-updated' }, (payload) => {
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
      if (liveChannel) void supabase.removeChannel(liveChannel);
    }
  };
}
