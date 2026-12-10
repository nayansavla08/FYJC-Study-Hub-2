import { supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export type FounderFontStyle = 'display' | 'sans' | 'serif' | 'signature' | 'mono';
export type FounderFontSize = 'sm' | 'md' | 'lg';
export type FounderTextAlign = 'center' | 'left';
export type FounderBlockKind = 'heading' | 'paragraph' | 'closing';

export interface FounderBlockStyle {
  color: string;
  fontStyle: FounderFontStyle;
  fontSize: FounderFontSize;
  isBold: boolean;
  align: FounderTextAlign;
}

export interface FounderSignatureBlock extends FounderBlockStyle {
  id: string;
  kind: FounderBlockKind;
  text: string;
}

export interface FoundersSignatureConfig {
  blocks: FounderSignatureBlock[];
  founderSubtitle: string;
  subtitleStyle: FounderBlockStyle;
  signatureName: string;
  signatureStyle: FounderBlockStyle;
  showFingerprintIcon: boolean;
  updatedAt?: string;
}

export const FOUNDER_SIGNATURE_DEFAULT_HEADING = 'A MESSAGE TO EVERY DREAMER';
export const FOUNDER_SIGNATURE_DEFAULT_PARAGRAPH =
  'This journey started with one simple idea - to make learning easier for every student. No matter where you come from, what your background is, or how difficult things feel right now... Your dreams are valid. Your efforts matter. Your future is waiting for you.';
export const FOUNDER_SIGNATURE_DEFAULT_CLOSING =
  'YOU WERE BORN TO BECOME MORE\nTHAN WHAT THE WORLD EXPECTS OF YOU';
export const FOUNDER_SIGNATURE_DEFAULT_SUBTITLE =
  'A Message from the Founder of FYJC Study Hub';
export const FOUNDER_SIGNATURE_DEFAULT_NAME = 'Nayan Savla';

export const FOUNDER_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Dashboard Default', value: 'auto' },
  { label: 'Violet Accent', value: '#7C3AED' },
  { label: 'Royal Blue', value: '#2563EB' },
  { label: 'Golden Amber', value: '#D97706' },
  { label: 'Emerald', value: '#059669' },
];

export const FOUNDER_FONT_STYLE_OPTIONS: Array<{
  value: FounderFontStyle;
  label: string;
}> = [
  { value: 'display', label: 'Plus Jakarta Display' },
  { value: 'sans', label: 'DM Sans' },
  { value: 'serif', label: 'Classic Serif' },
  { value: 'signature', label: 'Signature Script' },
  { value: 'mono', label: 'Monospace' },
];

export const FOUNDER_FONT_SIZE_OPTIONS: Array<{
  value: FounderFontSize;
  label: string;
}> = [
  { value: 'sm', label: 'Small' },
  { value: 'md', label: 'Medium' },
  { value: 'lg', label: 'Large' },
];

const LOCAL_FOUNDERS_SIG_KEY = 'fyjc_founders_signature_config_v2';
const FOUNDERS_SIG_EVENT = 'fyjc-founders-signature-changed';
const FOUNDERS_SIG_BROADCAST_CHANNEL = 'fyjc_founders_signature_updates';
const REALTIME_BROADCAST_TOPIC = 'fyjc-founders-signature-live';
const EXAM_PORTION_SENTINEL = '__founders_signature__';
const STORAGE_CONFIG_FOLDER = 'config';
const STORAGE_CONFIG_FILE = 'founders_signature.json';
const STORAGE_CONFIG_PATH = `${STORAGE_CONFIG_FOLDER}/${STORAGE_CONFIG_FILE}`;
const CACHE_KEY = 'founders_signature_config';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeHexColor(value: unknown, fallback = 'auto'): string {
  if (value === 'auto') return 'auto';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === 'auto') return 'auto';
    if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  }
  return fallback;
}

export function createFounderBlockId(): string {
  return `fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getDefaultFoundersSignatureConfig(): FoundersSignatureConfig {
  return {
    blocks: [
      {
        id: 'fs_heading',
        kind: 'heading',
        text: FOUNDER_SIGNATURE_DEFAULT_HEADING,
        color: 'auto',
        fontStyle: 'display',
        fontSize: 'md',
        isBold: true,
        align: 'center',
      },
      {
        id: 'fs_body',
        kind: 'paragraph',
        text: FOUNDER_SIGNATURE_DEFAULT_PARAGRAPH,
        color: 'auto',
        fontStyle: 'sans',
        fontSize: 'md',
        isBold: false,
        align: 'center',
      },
      {
        id: 'fs_closing',
        kind: 'closing',
        text: FOUNDER_SIGNATURE_DEFAULT_CLOSING,
        color: 'auto',
        fontStyle: 'display',
        fontSize: 'md',
        isBold: true,
        align: 'center',
      },
    ],
    founderSubtitle: FOUNDER_SIGNATURE_DEFAULT_SUBTITLE,
    subtitleStyle: {
      color: 'auto',
      fontStyle: 'sans',
      fontSize: 'md',
      isBold: false,
      align: 'center',
    },
    signatureName: FOUNDER_SIGNATURE_DEFAULT_NAME,
    signatureStyle: {
      color: 'auto',
      fontStyle: 'signature',
      fontSize: 'md',
      isBold: false,
      align: 'center',
    },
    showFingerprintIcon: true,
  };
}

function normalizeStyle(
  raw: unknown,
  defaults: FounderBlockStyle
): FounderBlockStyle {
  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }
  const obj = raw as Record<string, unknown>;
  const fontStyle: FounderFontStyle =
    obj.fontStyle === 'display' ||
    obj.fontStyle === 'sans' ||
    obj.fontStyle === 'serif' ||
    obj.fontStyle === 'signature' ||
    obj.fontStyle === 'mono'
      ? obj.fontStyle
      : defaults.fontStyle;
  const fontSize: FounderFontSize =
    obj.fontSize === 'sm' || obj.fontSize === 'md' || obj.fontSize === 'lg'
      ? obj.fontSize
      : defaults.fontSize;
  const align: FounderTextAlign =
    obj.align === 'left' || obj.align === 'center' ? obj.align : defaults.align;
  const isBold =
    typeof obj.isBold === 'boolean' ? obj.isBold : defaults.isBold;

  return {
    color: sanitizeHexColor(obj.color, defaults.color),
    fontStyle,
    fontSize,
    isBold,
    align,
  };
}

export function normalizeFoundersSignatureConfig(
  raw: unknown
): FoundersSignatureConfig {
  const defaults = getDefaultFoundersSignatureConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const record = raw as Record<string, unknown>;

  let blocks: FounderSignatureBlock[] = [];
  if (Array.isArray(record.blocks)) {
    const seen = new Set<string>();
    for (const item of record.blocks) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawId =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : createFounderBlockId();
      if (seen.has(rawId)) continue;
      seen.add(rawId);

      const kind: FounderBlockKind =
        obj.kind === 'heading' ||
        obj.kind === 'closing' ||
        obj.kind === 'paragraph'
          ? obj.kind
          : 'paragraph';

      const defaultStyle: FounderBlockStyle =
        kind === 'heading' || kind === 'closing'
          ? {
              color: 'auto',
              fontStyle: 'display',
              fontSize: 'md',
              isBold: true,
              align: 'center',
            }
          : {
              color: 'auto',
              fontStyle: 'sans',
              fontSize: 'md',
              isBold: false,
              align: 'center',
            };

      const style = normalizeStyle(obj, defaultStyle);
      const text = typeof obj.text === 'string' ? obj.text : '';

      blocks.push({
        id: rawId,
        kind,
        text,
        ...style,
      });
    }
  } else {
    const hasLegacyFields =
      typeof record.messageHeading === 'string' ||
      typeof record.message === 'string' ||
      typeof record.messageClosing === 'string';

    if (hasLegacyFields) {
      if (typeof record.messageHeading === 'string' && record.messageHeading) {
        blocks.push({
          id: 'fs_heading',
          kind: 'heading',
          text: record.messageHeading,
          ...normalizeStyle(record.headingStyle, defaults.blocks[0]),
        });
      }
      if (typeof record.message === 'string' && record.message) {
        blocks.push({
          id: 'fs_body',
          kind: 'paragraph',
          text: record.message,
          ...normalizeStyle(record.bodyStyle, defaults.blocks[1]),
        });
      }
      if (typeof record.messageClosing === 'string' && record.messageClosing) {
        blocks.push({
          id: 'fs_closing',
          kind: 'closing',
          text: record.messageClosing,
          ...normalizeStyle(record.closingStyle, defaults.blocks[2]),
        });
      }
    } else {
      blocks = defaults.blocks.map((b) => ({ ...b }));
    }
  }

  const founderSubtitle =
    typeof record.founderSubtitle === 'string'
      ? record.founderSubtitle
      : defaults.founderSubtitle;
  const signatureName =
    typeof record.signatureName === 'string'
      ? record.signatureName
      : defaults.signatureName;

  const subtitleStyle = normalizeStyle(
    record.subtitleStyle,
    defaults.subtitleStyle
  );
  const signatureStyle = normalizeStyle(
    record.signatureStyle,
    defaults.signatureStyle
  );
  const showFingerprintIcon =
    typeof record.showFingerprintIcon === 'boolean'
      ? record.showFingerprintIcon
      : defaults.showFingerprintIcon;

  return {
    blocks,
    founderSubtitle,
    subtitleStyle,
    signatureName,
    signatureStyle,
    showFingerprintIcon,
    updatedAt:
      typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
  };
}

export function readLocalFoundersSignature(): FoundersSignatureConfig {
  if (typeof window === 'undefined') {
    return getDefaultFoundersSignatureConfig();
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_FOUNDERS_SIG_KEY);
    if (!raw) return getDefaultFoundersSignatureConfig();
    return normalizeFoundersSignatureConfig(JSON.parse(raw));
  } catch {
    return getDefaultFoundersSignatureConfig();
  }
}

function writeLocalFoundersSignature(config: FoundersSignatureConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_FOUNDERS_SIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastFoundersSignatureChange(
  config?: FoundersSignatureConfig
): void {
  invalidateCache(CACHE_KEY);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(FOUNDERS_SIG_EVENT, {
      detail: config ? { config } : undefined,
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(FOUNDERS_SIG_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

async function resolveConfigReadBucket(): Promise<string[]> {
  try {
    const resolved = await resolveStorageBucket();
    return Array.from(
      new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
    );
  } catch {
    return ['fyfc-files', 'papers'];
  }
}

function parseUpdatedAtMs(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function pickNewestConfig(
  candidates: Array<FoundersSignatureConfig | null>
): FoundersSignatureConfig | null {
  let winner: FoundersSignatureConfig | null = null;
  let winnerMs = -1;
  for (const c of candidates) {
    if (!c) continue;
    const ms = parseUpdatedAtMs(c.updatedAt);
    if (!winner || ms >= winnerMs) {
      winner = c;
      winnerMs = ms;
    }
  }
  return winner;
}

export async function fetchFoundersSignature(): Promise<{
  ok: boolean;
  config: FoundersSignatureConfig;
}> {
  const localCached = readLocalFoundersSignature();

  if (!supabase) {
    return { ok: true, config: localCached };
  }

  return cachedFetch(CACHE_KEY, 4_000, async () => {
    if (!supabase) {
      return { ok: true, config: localCached };
    }

    let rpcConfig: FoundersSignatureConfig | null = null;
    let portionConfig: FoundersSignatureConfig | null = null;
    let storageConfig: FoundersSignatureConfig | null = null;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc(
            'get_founders_signature'
          );
          if (
            !rpcErr &&
            rpcData &&
            typeof rpcData === 'object' &&
            Object.keys(rpcData as Record<string, unknown>).length > 0
          ) {
            rpcConfig = normalizeFoundersSignatureConfig(rpcData);
          }
        } catch {
          // Table may not exist yet before migration 030
        }

        try {
          const { data: dbRows, error: dbErr } = await supabase
            .from('exam_portions')
            .select('instructions, updated_at')
            .eq('subject_id', EXAM_PORTION_SENTINEL)
            .order('updated_at', { ascending: false })
            .limit(1);

          if (!dbErr && Array.isArray(dbRows) && dbRows.length > 0) {
            const row = dbRows[0] as {
              instructions?: unknown;
              updated_at?: unknown;
            };
            if (typeof row.instructions === 'string' && row.instructions.trim()) {
              const parsed = JSON.parse(row.instructions) as Record<
                string,
                unknown
              >;
              const normalized = normalizeFoundersSignatureConfig(parsed);
              if (!normalized.updatedAt && typeof row.updated_at === 'string') {
                normalized.updatedAt = row.updated_at;
              }
              portionConfig = normalized;
            }
          }
        } catch {
          // Fallback to Storage check
        }
      }
    } catch {
      // Fallback gracefully
    }

    try {
      const buckets = await resolveConfigReadBucket();
      for (const bucket of buckets) {
        const { data: listed, error: listErr } = await supabase.storage
          .from(bucket)
          .list(STORAGE_CONFIG_FOLDER, {
            limit: 20,
            search: STORAGE_CONFIG_FILE,
          });

        if (
          listErr ||
          !listed ||
          !listed.some((obj) => obj.name === STORAGE_CONFIG_FILE)
        ) {
          continue;
        }

        const { data: blob, error: dlErr } = await supabase.storage
          .from(bucket)
          .download(STORAGE_CONFIG_PATH);

        if (!dlErr && blob) {
          const text = await blob.text();
          storageConfig = normalizeFoundersSignatureConfig(JSON.parse(text));
          break;
        }

        const { data: pub } = supabase.storage
          .from(bucket)
          .getPublicUrl(STORAGE_CONFIG_PATH);
        if (pub?.publicUrl) {
          const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, {
            cache: 'no-store',
          });
          if (resp.ok) {
            const parsed = (await resp.json()) as unknown;
            storageConfig = normalizeFoundersSignatureConfig(parsed);
            break;
          }
        }
      }
    } catch {
      // Fallback gracefully
    }

    const winner = pickNewestConfig([
      rpcConfig,
      portionConfig,
      storageConfig,
      localCached.updatedAt ? localCached : null,
    ]);

    if (winner) {
      writeLocalFoundersSignature(winner);
      return { ok: true, config: winner };
    }

    return { ok: true, config: localCached };
  });
}

export async function saveFoundersSignature(
  nextConfig: FoundersSignatureConfig
): Promise<{
  ok: boolean;
  config: FoundersSignatureConfig;
  error?: string;
}> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeFoundersSignatureConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  writeLocalFoundersSignature(normalized);
  broadcastFoundersSignatureChange(normalized);

  if (!supabase) {
    return { ok: true, config: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) {
      return {
        ok: false,
        config: normalized,
        error: 'Please sign in as Admin to save changes.',
      };
    }

    let dbSaved = false;
    let dbErrorMsg: string | undefined;

    try {
      const { error: rpcErr } = await supabase.rpc(
        'admin_save_founders_signature',
        {
          p_config: normalized,
        }
      );
      if (!rpcErr) {
        dbSaved = true;
      }
    } catch {
      // Dedicated table optional before SQL migration
    }

    try {
      const { data: existingRows } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', EXAM_PORTION_SENTINEL)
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
            await supabase
              .from('exam_portions')
              .delete()
              .in('id', existingIds.slice(1));
          }
        } else {
          dbErrorMsg = upErr.message;
        }
      } else {
        const { error: insErr } = await supabase.from('exam_portions').insert([
          {
            subject_id: EXAM_PORTION_SENTINEL,
            title: 'Founders Signature',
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
        await supabase.storage
          .from(resolved.bucket)
          .remove([STORAGE_CONFIG_PATH]);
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
      storageErrorMsg = resolved.error || 'Storage is currently unavailable.';
    }

    try {
      const bc = supabase.channel(REALTIME_BROADCAST_TOPIC);
      await bc.send({
        type: 'broadcast',
        event: 'founders-signature-updated',
        payload: { config: normalized },
      });
      void supabase.removeChannel(bc);
    } catch {
      // Realtime broadcast best-effort
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: normalized,
        error: sanitizeErrorMessage(
          dbErrorMsg || storageErrorMsg,
          'Unable to save Founders Signature to server.'
        ),
      };
    }

    broadcastFoundersSignatureChange(normalized);
    return { ok: true, config: normalized };
  } catch (err) {
    return {
      ok: false,
      config: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save Founders Signature.'
      ),
    };
  }
}

export function subscribeFoundersSignature(
  onUpdate: (config?: FoundersSignatureConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;
  let debounceTimer: number | null = null;
  let lastFocusSyncAt = 0;

  const trigger = (incomingConfig?: FoundersSignatureConfig) => {
    invalidateCache(CACHE_KEY);
    if (incomingConfig) {
      writeLocalFoundersSignature(incomingConfig);
    }
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (active) onUpdate(incomingConfig);
    }, 100);
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ config?: FoundersSignatureConfig }>)
      .detail;
    trigger(detail?.config);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_FOUNDERS_SIG_KEY) {
      trigger();
    }
  };

  const handleVisibilityOrFocus = () => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastFocusSyncAt < 3500) return;
    lastFocusSyncAt = now;
    trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(FOUNDERS_SIG_BROADCAST_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null =
    null;
  let broadcastRtChannel: ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null = null;
  let authSub: { unsubscribe: () => void } | null = null;

  const attachRealtime = () => {
    if (!supabase || !active) return;
    const client = supabase;
    if (!rtChannel) {
      rtChannel = client
        .channel(`founders-sig-db-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'exam_portions',
            filter: `subject_id=eq.${EXAM_PORTION_SENTINEL}`,
          },
          () => trigger()
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'founders_signature',
          },
          () => trigger()
        )
        .subscribe();
    }
    if (!broadcastRtChannel) {
      broadcastRtChannel = client
        .channel(REALTIME_BROADCAST_TOPIC)
        .on('broadcast', { event: 'founders-signature-updated' }, (msg) => {
          const raw = (msg.payload as { config?: unknown })?.config;
          if (raw) {
            trigger(normalizeFoundersSignatureConfig(raw));
          } else {
            trigger();
          }
        })
        .subscribe();
    }
  };

  if (supabase) {
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data?.session?.user) {
        attachRealtime();
      }
    });
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_evt, session) => {
        if (!active) return;
        if (session?.user) {
          attachRealtime();
          trigger();
        }
      }
    );
    authSub = authListener.subscription;
  }

  window.addEventListener(FOUNDERS_SIG_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);

  return () => {
    active = false;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(FOUNDERS_SIG_EVENT, handleCustomEvent);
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
    if (broadcastRtChannel && supabase) {
      void supabase.removeChannel(broadcastRtChannel);
    }
  };
}
