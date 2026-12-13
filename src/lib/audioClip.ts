import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { isCurrentSessionBlockedStudent } from './blockedStudents';
import { sanitizeErrorMessage } from './errorUtils';
import { invalidateCache } from './queryCache';

export type AudioClipSourceType = 'sample' | 'uploaded' | 'none';

export interface AudioClipConfig {
  sourceType: AudioClipSourceType;
  isVisible: boolean;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageBucket: string;
  storagePath: string;
  version: string;
  updatedAt: string;
}

const BLOCK_KEY = 'dashboard_audio_clip';
const EXAM_PORTION_SENTINEL_KEY = '__dashboard_audio_clip_config__';
const LOCAL_STORAGE_KEY = 'fyjc_dashboard_audio_clip_config_v1';
const LOCAL_EVENT = 'fyjc-dashboard-audio-clip-changed';
const BROADCAST_CHANNEL_NAME = 'fyjc_dashboard_audio_clip_updates';
const REALTIME_TOPIC = 'fyjc-dashboard-audio-clip-live';
const CONFIG_STORAGE_FOLDER = 'config';
const CONFIG_STORAGE_FILE = 'dashboard_audio_clip.json';
const CONFIG_STORAGE_PATH = `${CONFIG_STORAGE_FOLDER}/${CONFIG_STORAGE_FILE}`;

export const AUDIO_CLIP_PRIMARY_BUCKET = 'dashboard-audio';
const AUDIO_CLIP_CANDIDATE_BUCKETS = [
  'dashboard-audio',
  'fyfc-files',
  'papers',
  'google-classroom-videos',
];

export const MAX_AUDIO_CLIP_BYTES = 50 * 1024 * 1024; // 50 MB

export const SUPPORTED_AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.oga',
  '.aac',
  '.mp4',
] as const;

export const SUPPORTED_AUDIO_ACCEPT_ATTR =
  '.mp3,.wav,.m4a,.ogg,.oga,.aac,.mp4,audio/mpeg,audio/mp3,audio/wav,audio/wave,audio/x-wav,audio/mp4,audio/x-m4a,audio/m4a,audio/ogg,audio/aac,audio/x-aac,audio/aacp,application/ogg,video/mp4';

// In-memory stream cache (blob: URLs only — never exposes storage paths or direct URLs)
const audioBlobUrlCache = new Map<string, string>();
const inFlightAudioLoads = new Map<
  string,
  Promise<{ url: string | null; error?: string }>
>();
// Local preview fallback binary store when Supabase isn't configured in dev preview
const localUploadedBlobs = new Map<string, Blob>();
let cachedSampleDemoUrl: string | null = null;

export function getDefaultAudioClipConfig(): AudioClipConfig {
  return {
    sourceType: 'sample',
    isVisible: true,
    title: 'Sample Study Demo Audio',
    fileName: 'sample-demo-audio.wav',
    mimeType: 'audio/wav',
    fileSize: 0,
    storageBucket: '',
    storagePath: '',
    version: 'sample-v1',
    updatedAt: '',
  };
}

export function normalizeAudioClipConfig(raw: unknown): AudioClipConfig {
  if (!raw || typeof raw !== 'object') {
    return getDefaultAudioClipConfig();
  }

  const r = raw as Record<string, unknown>;
  const rawSource = typeof r.sourceType === 'string' ? r.sourceType.trim().toLowerCase() : '';
  const sourceType: AudioClipSourceType =
    rawSource === 'uploaded' || rawSource === 'none' || rawSource === 'sample'
      ? (rawSource as AudioClipSourceType)
      : 'sample';

  const storageBucket =
    typeof r.storageBucket === 'string' ? r.storageBucket.trim() : '';
  const storagePath =
    typeof r.storagePath === 'string' ? r.storagePath.trim() : '';

  // If marked uploaded without valid path, fall back safely to sample
  const effectiveSource: AudioClipSourceType =
    sourceType === 'uploaded' && !storagePath ? 'sample' : sourceType;

  return {
    sourceType: effectiveSource,
    isVisible:
      effectiveSource === 'none'
        ? false
        : typeof r.isVisible === 'boolean'
          ? r.isVisible
          : true,
    title:
      typeof r.title === 'string' && r.title.trim()
        ? r.title.trim()
        : effectiveSource === 'sample'
          ? 'Sample Study Demo Audio'
          : 'Dashboard Audio Clip',
    fileName:
      typeof r.fileName === 'string' && r.fileName.trim()
        ? r.fileName.trim()
        : effectiveSource === 'sample'
          ? 'sample-demo-audio.wav'
          : 'audio-clip',
    mimeType:
      typeof r.mimeType === 'string' && r.mimeType.trim()
        ? r.mimeType.trim()
        : effectiveSource === 'sample'
          ? 'audio/wav'
          : 'audio/mpeg',
    fileSize:
      typeof r.fileSize === 'number' && Number.isFinite(r.fileSize) && r.fileSize >= 0
        ? Math.round(r.fileSize)
        : 0,
    storageBucket: effectiveSource === 'uploaded' ? storageBucket : '',
    storagePath: effectiveSource === 'uploaded' ? storagePath : '',
    version:
      typeof r.version === 'string' && r.version.trim()
        ? r.version.trim()
        : effectiveSource === 'sample'
          ? 'sample-v1'
          : `audio-${Date.now().toString(36)}`,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
  };
}

export function isStudentAudioPlayable(config: AudioClipConfig): boolean {
  if (!config.isVisible) return false;
  if (config.sourceType === 'none') return false;
  if (config.sourceType === 'uploaded' && !config.storagePath) return false;
  return true;
}

export function validateAudioClipFile(file: File | null | undefined): {
  valid: boolean;
  mimeType: string;
  extension: string;
  formatLabel: string;
  error?: string;
} {
  if (!file) {
    return {
      valid: false,
      mimeType: '',
      extension: '',
      formatLabel: '',
      error: 'Please select an audio file to upload.',
    };
  }

  const lowerName = (file.name || '').toLowerCase().trim();
  const matchedExt =
    SUPPORTED_AUDIO_EXTENSIONS.find((ext) => lowerName.endsWith(ext)) || '';
  const rawType = (file.type || '').toLowerCase().trim();

  const allowedMimeSet = new Set([
    'audio/mpeg',
    'audio/mp3',
    'audio/x-mpeg',
    'audio/wav',
    'audio/wave',
    'audio/x-wav',
    'audio/vnd.wave',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/ogg',
    'audio/opus',
    'application/ogg',
    'audio/aac',
    'audio/x-aac',
    'audio/aacp',
    'audio/adts',
    'video/mp4',
  ]);

  const isAudioMime = rawType.startsWith('audio/') || allowedMimeSet.has(rawType);

  if (!matchedExt && !isAudioMime) {
    return {
      valid: false,
      mimeType: '',
      extension: '',
      formatLabel: '',
      error:
        'Unsupported file format. Please upload MP3, WAV, M4A, OGG, AAC, or MP4 Audio.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      mimeType: '',
      extension: matchedExt,
      formatLabel: '',
      error: 'Selected audio file is empty or corrupted.',
    };
  }

  if (file.size > MAX_AUDIO_CLIP_BYTES) {
    return {
      valid: false,
      mimeType: '',
      extension: matchedExt,
      formatLabel: '',
      error: 'Audio file exceeds the 50 MB maximum limit.',
    };
  }

  let normalizedMime = 'audio/mpeg';
  let formatLabel = 'MP3';

  if (matchedExt === '.wav' || rawType.includes('wav')) {
    normalizedMime = 'audio/wav';
    formatLabel = 'WAV';
  } else if (matchedExt === '.m4a' || rawType.includes('m4a')) {
    normalizedMime = 'audio/mp4';
    formatLabel = 'M4A';
  } else if (matchedExt === '.mp4' || rawType === 'video/mp4' || rawType === 'audio/mp4') {
    normalizedMime = 'audio/mp4';
    formatLabel = 'MP4 Audio';
  } else if (matchedExt === '.ogg' || matchedExt === '.oga' || rawType.includes('ogg')) {
    normalizedMime = 'audio/ogg';
    formatLabel = 'OGG';
  } else if (matchedExt === '.aac' || rawType.includes('aac')) {
    normalizedMime = 'audio/aac';
    formatLabel = 'AAC';
  } else if (matchedExt === '.mp3' || rawType.includes('mpeg') || rawType.includes('mp3')) {
    normalizedMime = 'audio/mpeg';
    formatLabel = 'MP3';
  } else if (rawType.startsWith('audio/')) {
    normalizedMime = rawType;
    formatLabel = rawType.replace('audio/', '').toUpperCase();
  }

  const ext =
    matchedExt ||
    (normalizedMime === 'audio/wav'
      ? '.wav'
      : normalizedMime === 'audio/mp4'
        ? '.m4a'
        : normalizedMime === 'audio/ogg'
          ? '.ogg'
          : normalizedMime === 'audio/aac'
            ? '.aac'
            : '.mp3');

  return {
    valid: true,
    mimeType: normalizedMime,
    extension: ext,
    formatLabel,
  };
}

export function formatAudioFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Built-in Demo';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Generates a warm, pleasant polyphonic chime demo melody as an in-memory PCM WAV Blob
 * so testing works instantaneously offline and online without external URLs.
 */
export function createSampleDemoAudioBlob(): Blob {
  const sampleRate = 22050;
  const durationSec = 7.2;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // Standard RIFF/WAVE header (PCM 16-bit mono)
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Uplifting gentle pentatonic study arpeggio (C4-E4-G4-B4-C5-G4-E4-D4-G4)
  const notes: Array<{ start: number; dur: number; freq: number }> = [
    { start: 0.0, dur: 1.2, freq: 261.63 },
    { start: 0.45, dur: 1.2, freq: 329.63 },
    { start: 0.9, dur: 1.3, freq: 392.0 },
    { start: 1.35, dur: 1.4, freq: 493.88 },
    { start: 1.85, dur: 1.6, freq: 523.25 },
    { start: 2.5, dur: 1.3, freq: 392.0 },
    { start: 3.1, dur: 1.4, freq: 329.63 },
    { start: 3.7, dur: 1.2, freq: 293.66 },
    { start: 4.25, dur: 1.4, freq: 392.0 },
    { start: 4.9, dur: 1.4, freq: 440.0 },
    { start: 5.5, dur: 1.6, freq: 523.25 },
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    for (const note of notes) {
      const dt = t - note.start;
      if (dt < 0 || dt > note.dur) continue;
      const attack = Math.min(1, dt / 0.035);
      const decay = Math.exp(-dt * 2.4);
      const env = attack * decay;
      sample +=
        env *
        (0.55 * Math.sin(2 * Math.PI * note.freq * dt) +
          0.22 * Math.sin(2 * Math.PI * note.freq * 2 * dt) +
          0.08 * Math.sin(2 * Math.PI * note.freq * 3 * dt));
    }

    // Subtle soft warm pad underneath
    const globalFadeIn = Math.min(1, t / 0.2);
    const globalFadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.45));
    sample +=
      0.08 *
      globalFadeIn *
      globalFadeOut *
      (Math.sin(2 * Math.PI * 130.81 * t) + 0.6 * Math.sin(2 * Math.PI * 196.0 * t));

    const clamped = Math.max(-0.92, Math.min(0.92, sample * 0.48 * globalFadeOut));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function getSampleDemoAudioUrl(): string {
  if (!cachedSampleDemoUrl && typeof URL !== 'undefined') {
    cachedSampleDemoUrl = URL.createObjectURL(createSampleDemoAudioBlob());
  }
  return cachedSampleDemoUrl || '';
}

export function revokeCachedAudioClipBlobUrls(keepVersion?: string): void {
  for (const [ver, url] of audioBlobUrlCache.entries()) {
    if (keepVersion && ver === keepVersion) continue;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke error
    }
    audioBlobUrlCache.delete(ver);
  }
}

export function readLocalAudioClipConfig(): AudioClipConfig {
  if (typeof window === 'undefined') return getDefaultAudioClipConfig();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return getDefaultAudioClipConfig();
    return normalizeAudioClipConfig(JSON.parse(raw));
  } catch {
    return getDefaultAudioClipConfig();
  }
}

function writeLocalAudioClipConfig(config: AudioClipConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalAudioClipChange(config: AudioClipConfig): void {
  invalidateCache('dashboard_audio_clip');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ config: AudioClipConfig }>(LOCAL_EVENT, {
      detail: { config },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      ch.postMessage({ type: 'dashboard-audio-clip-updated', config, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

function isNewerConfig(candidate: AudioClipConfig, current: AudioClipConfig): boolean {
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
      new Set(
        [
          AUDIO_CLIP_PRIMARY_BUCKET,
          resolved.bucket,
          'fyfc-files',
          'papers',
        ].filter(Boolean) as string[]
      )
    );
  } catch {
    return [AUDIO_CLIP_PRIMARY_BUCKET, 'fyfc-files', 'papers'];
  }
}

export async function fetchAudioClipConfig(): Promise<{
  ok: boolean;
  config: AudioClipConfig;
}> {
  const localCached = readLocalAudioClipConfig();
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
        const normalized = normalizeAudioClipConfig(blockRow.payload);
        if (!normalized.updatedAt && typeof blockRow.updated_at === 'string') {
          normalized.updatedAt = blockRow.updated_at;
        }
        writeLocalAudioClipConfig(normalized);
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
          const normalized = normalizeAudioClipConfig(parsed);
          writeLocalAudioClipConfig(normalized);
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
        .list(CONFIG_STORAGE_FOLDER, { limit: 30, search: CONFIG_STORAGE_FILE });

      if (listErr || !listed || !listed.some((obj) => obj.name === CONFIG_STORAGE_FILE)) {
        continue;
      }

      const { data: blob, error: dlErr } = await supabase.storage
        .from(bucket)
        .download(CONFIG_STORAGE_PATH);

      if (!dlErr && blob) {
        const normalized = normalizeAudioClipConfig(JSON.parse(await blob.text()));
        writeLocalAudioClipConfig(normalized);
        return { ok: true, config: normalized };
      }
    }
  } catch {
    // Graceful fallback
  }

  return { ok: true, config: localCached };
}

async function saveAudioClipConfigToBackend(nextConfig: AudioClipConfig): Promise<{
  ok: boolean;
  config: AudioClipConfig;
  error?: string;
}> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return {
      ok: false,
      config: readLocalAudioClipConfig(),
      error: 'Admin access required.',
    };
  }

  const nowIso = new Date().toISOString();
  const normalized = normalizeAudioClipConfig({
    ...nextConfig,
    updatedAt: nowIso,
  });

  if (!supabase) {
    writeLocalAudioClipConfig(normalized);
    dispatchLocalAudioClipChange(normalized);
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
        config: readLocalAudioClipConfig(),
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
          'Unable to save audio clip settings.'
        );
      }
    } catch {
      // Fallback to exam_portions sentinel + Storage
    }

    // 2. Backwards-compatible sentinel in exam_portions
    try {
      const { data: existing, error: selErr } = await supabase
        .from('exam_portions')
        .select('id')
        .eq('subject_id', EXAM_PORTION_SENTINEL_KEY)
        .limit(1);

      if (!selErr) {
        const summaryTitle = `audio_clip:${normalized.sourceType}:${normalized.isVisible ? 'visible' : 'hidden'}`;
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

    // 3. Mirror metadata JSON to Storage
    try {
      const mirrorBuckets = Array.from(
        new Set([normalized.storageBucket, AUDIO_CLIP_PRIMARY_BUCKET, 'fyfc-files'].filter(Boolean))
      );
      const blob = new Blob([serialized], { type: 'application/json' });
      for (const bucket of mirrorBuckets) {
        let { error: upErr } = await supabase.storage
          .from(bucket)
          .upload(CONFIG_STORAGE_PATH, blob, {
            contentType: 'application/json',
            upsert: true,
            cacheControl: '0',
          });
        if (upErr) {
          await supabase.storage.from(bucket).remove([CONFIG_STORAGE_PATH]);
          const retry = await supabase.storage
            .from(bucket)
            .upload(CONFIG_STORAGE_PATH, blob, {
              contentType: 'application/json',
              upsert: false,
              cacheControl: '0',
            });
          upErr = retry.error;
        }
        if (!upErr) {
          storageSaved = true;
          break;
        } else if (!dbSaved) {
          lastError = sanitizeErrorMessage(
            upErr.message,
            'Unable to save audio clip settings.'
          );
        }
      }
    } catch {
      // Best-effort storage mirror
    }

    if (!dbSaved && !storageSaved) {
      return {
        ok: false,
        config: readLocalAudioClipConfig(),
        error: lastError || 'Unable to save audio clip settings to server.',
      };
    }

    writeLocalAudioClipConfig(normalized);
    dispatchLocalAudioClipChange(normalized);

    // 4. Instant Realtime Broadcast to all connected Students & Admin tabs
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
                event: 'dashboard-audio-clip-updated',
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
      config: readLocalAudioClipConfig(),
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save audio clip settings.'
      ),
    };
  }
}

async function removeStorageAudioObject(bucket: string, objectPath: string): Promise<void> {
  if (!bucket || !objectPath) return;
  localUploadedBlobs.delete(objectPath);
  if (!supabase) return;
  try {
    await supabase.storage.from(bucket).remove([objectPath]);
  } catch {
    // Non-fatal cleanup
  }
}

export async function uploadAdminAudioClip(
  file: File,
  currentConfig: AudioClipConfig,
  customTitle?: string
): Promise<{
  ok: boolean;
  config: AudioClipConfig;
  error?: string;
}> {
  const savedSession = getSavedSession();
  if (!savedSession || savedSession.role !== 'admin') {
    return { ok: false, config: currentConfig, error: 'Admin access required.' };
  }

  const validation = validateAudioClipFile(file);
  if (!validation.valid) {
    return { ok: false, config: currentConfig, error: validation.error };
  }

  const cleanBaseName = (file.name || 'audio-clip')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'audio_clip';

  const objectPath = `audio-clip/${Date.now()}_${cleanBaseName}${validation.extension}`;
  const title =
    (customTitle || '').trim() ||
    (file.name || 'Audio Clip').replace(/\.[^.]+$/, '').trim() ||
    'Audio Clip';

  if (!supabase) {
    localUploadedBlobs.set(objectPath, file);
    const nextCfg = normalizeAudioClipConfig({
      sourceType: 'uploaded',
      isVisible: true,
      title,
      fileName: file.name,
      mimeType: validation.mimeType,
      fileSize: file.size,
      storageBucket: AUDIO_CLIP_PRIMARY_BUCKET,
      storagePath: objectPath,
      version: `local-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    });
    return saveAudioClipConfigToBackend(nextCfg);
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return {
        ok: false,
        config: currentConfig,
        error: 'Your Admin session expired. Please sign in again.',
      };
    }

    let resolvedDefaultBucket: string | null = null;
    try {
      const r = await resolveStorageBucket();
      resolvedDefaultBucket = r.bucket;
    } catch {
      resolvedDefaultBucket = null;
    }

    const candidateBuckets = Array.from(
      new Set(
        [
          AUDIO_CLIP_PRIMARY_BUCKET,
          resolvedDefaultBucket,
          ...AUDIO_CLIP_CANDIDATE_BUCKETS,
        ].filter(Boolean) as string[]
      )
    );

    let uploadedBucket = '';
    let lastUploadErr = 'Unable to upload audio file to secure storage.';

    for (const bucket of candidateBuckets) {
      // First attempt with exact audio MIME type, then fallback to application/octet-stream
      // in case a legacy bucket enforces restricted mime types (real MIME is stored in config).
      const contentTypesToTry = [validation.mimeType, 'application/octet-stream'];
      for (const ct of contentTypesToTry) {
        const { error: upErr } = await supabase.storage
          .from(bucket)
          .upload(objectPath, file, {
            contentType: ct,
            upsert: true,
            cacheControl: '3600',
          });
        if (!upErr) {
          uploadedBucket = bucket;
          break;
        }
        lastUploadErr = sanitizeErrorMessage(upErr.message, lastUploadErr);
        const lowerMsg = (upErr.message || '').toLowerCase();
        // If bucket doesn't exist at all, move directly to next candidate bucket
        if (lowerMsg.includes('not found') || lowerMsg.includes('bucket')) {
          break;
        }
      }
      if (uploadedBucket) break;
    }

    if (!uploadedBucket) {
      return { ok: false, config: currentConfig, error: lastUploadErr };
    }

    const nextCfg = normalizeAudioClipConfig({
      sourceType: 'uploaded',
      isVisible: true,
      title,
      fileName: file.name,
      mimeType: validation.mimeType,
      fileSize: file.size,
      storageBucket: uploadedBucket,
      storagePath: objectPath,
      version: `uploaded-${Date.now().toString(36)}`,
      updatedAt: new Date().toISOString(),
    });

    const saveRes = await saveAudioClipConfigToBackend(nextCfg);
    if (!saveRes.ok) {
      // Roll back uploaded orphaned file if DB save failed
      await removeStorageAudioObject(uploadedBucket, objectPath);
      return saveRes;
    }

    // Clean up old uploaded audio after new one is safely live
    if (
      currentConfig.sourceType === 'uploaded' &&
      currentConfig.storageBucket &&
      currentConfig.storagePath &&
      currentConfig.storagePath !== objectPath
    ) {
      await removeStorageAudioObject(currentConfig.storageBucket, currentConfig.storagePath);
    }

    revokeCachedAudioClipBlobUrls(saveRes.config.version);
    return saveRes;
  } catch (err) {
    return {
      ok: false,
      config: currentConfig,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to upload audio file right now.'
      ),
    };
  }
}

export async function toggleAdminAudioVisibility(
  currentConfig: AudioClipConfig,
  nextVisible: boolean
): Promise<{
  ok: boolean;
  config: AudioClipConfig;
  error?: string;
}> {
  if (currentConfig.sourceType === 'none') {
    return {
      ok: false,
      config: currentConfig,
      error: 'No audio is loaded. Upload an audio file or load Sample Demo Audio first.',
    };
  }

  return saveAudioClipConfigToBackend({
    ...currentConfig,
    isVisible: nextVisible,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteAdminAudioClip(
  currentConfig: AudioClipConfig
): Promise<{
  ok: boolean;
  config: AudioClipConfig;
  error?: string;
}> {
  const prevBucket = currentConfig.storageBucket;
  const prevPath = currentConfig.storagePath;

  const res = await saveAudioClipConfigToBackend({
    sourceType: 'none',
    isVisible: false,
    title: 'No Audio',
    fileName: '',
    mimeType: 'audio/mpeg',
    fileSize: 0,
    storageBucket: '',
    storagePath: '',
    version: `deleted-${Date.now().toString(36)}`,
    updatedAt: new Date().toISOString(),
  });

  if (res.ok) {
    if (prevBucket && prevPath) {
      await removeStorageAudioObject(prevBucket, prevPath);
    }
    revokeCachedAudioClipBlobUrls();
  }

  return res;
}

export async function restoreSampleDemoAudioClip(
  currentConfig: AudioClipConfig
): Promise<{
  ok: boolean;
  config: AudioClipConfig;
  error?: string;
}> {
  const prevBucket = currentConfig.storageBucket;
  const prevPath = currentConfig.storagePath;

  const res = await saveAudioClipConfigToBackend({
    ...getDefaultAudioClipConfig(),
    isVisible: true,
    version: `sample-${Date.now().toString(36)}`,
    updatedAt: new Date().toISOString(),
  });

  if (res.ok) {
    if (prevBucket && prevPath) {
      await removeStorageAudioObject(prevBucket, prevPath);
    }
    revokeCachedAudioClipBlobUrls(res.config.version);
  }

  return res;
}

export function peekCachedAudioClipBlobUrl(config: AudioClipConfig): string | null {
  if (config.sourceType === 'none') return null;
  if (config.sourceType === 'sample') {
    return getSampleDemoAudioUrl() || null;
  }
  if (!config.storagePath) return null;
  const cacheKey = `${config.version}:${config.storagePath}`;
  return audioBlobUrlCache.get(cacheKey) || null;
}

/**
 * Streams private Dashboard Audio securely into an in-memory `blob:` URL so
 * the direct Supabase Storage URL is NEVER exposed to students, Inspect Element,
 * browser extensions, or download managers.
 */
export async function resolveAudioClipStreamBlobUrl(
  config: AudioClipConfig
): Promise<{ url: string | null; error?: string }> {
  if (config.sourceType === 'none') {
    return { url: null, error: 'Audio is not available.' };
  }

  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  if (config.sourceType === 'sample') {
    const sampleUrl = getSampleDemoAudioUrl();
    return sampleUrl
      ? { url: sampleUrl }
      : { url: null, error: 'Unable to initialize demo audio.' };
  }

  if (!config.storagePath) {
    return { url: null, error: 'Audio file not found.' };
  }

  const cacheKey = `${config.version}:${config.storagePath}`;
  const cached = audioBlobUrlCache.get(cacheKey);
  if (cached) {
    return { url: cached };
  }

  const localBlob = localUploadedBlobs.get(config.storagePath);
  if (localBlob) {
    const url = URL.createObjectURL(
      new Blob([localBlob], { type: config.mimeType || 'audio/mpeg' })
    );
    audioBlobUrlCache.set(cacheKey, url);
    return { url };
  }

  const existingLoad = inFlightAudioLoads.get(cacheKey);
  if (existingLoad) return existingLoad;

  const work = (async (): Promise<{ url: string | null; error?: string }> => {
    try {
      if (!supabase) {
        return { url: null, error: 'Audio streaming service is unavailable.' };
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || '';
      if (!token) {
        return { url: null, error: 'Please sign in to play audio.' };
      }

      const buckets = Array.from(
        new Set(
          [config.storageBucket, ...AUDIO_CLIP_CANDIDATE_BUCKETS].filter(Boolean)
        )
      );
      const audioMime = config.mimeType || 'audio/mpeg';

      // 1. Primary secure proxy stream: POST /api/audio-clip/stream (application/octet-stream)
      for (const bucket of buckets) {
        try {
          const resp = await fetch('/api/audio-clip/stream', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              bucket,
              path: config.storagePath,
            }),
          });

          if (resp.status === 503 || resp.status === 429) {
            break;
          }
          if (!resp.ok || !resp.body) {
            continue;
          }

          const reader = resp.body.getReader();
          const chunks: Uint8Array[] = [];
          let total = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              chunks.push(value);
              total += value.byteLength;
            }
          }

          if (total > 0) {
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            const blobUrl = URL.createObjectURL(
              new Blob([merged.buffer], { type: audioMime })
            );
            audioBlobUrlCache.set(cacheKey, blobUrl);
            return { url: blobUrl };
          }
        } catch {
          // Fall through to authenticated storage stream fallback
        }
      }

      // 2. Fallback: Authenticated Supabase Storage download into memory Blob
      for (const bucket of buckets) {
        try {
          const { data: blob, error } = await supabase.storage
            .from(bucket)
            .download(config.storagePath);
          if (!error && blob && blob.size > 0) {
            const buf = await blob.arrayBuffer();
            const blobUrl = URL.createObjectURL(new Blob([buf], { type: audioMime }));
            audioBlobUrlCache.set(cacheKey, blobUrl);
            return { url: blobUrl };
          }
        } catch {
          // Try next bucket
        }
      }

      return { url: null, error: 'Unable to stream audio right now. Please try again.' };
    } finally {
      inFlightAudioLoads.delete(cacheKey);
    }
  })();

  inFlightAudioLoads.set(cacheKey, work);
  return work;
}

export function subscribeAudioClipConfig(
  onUpdate: (config: AudioClipConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const applyConfig = (raw: unknown) => {
    const normalized = normalizeAudioClipConfig(raw);
    const current = readLocalAudioClipConfig();
    if (!current.updatedAt || isNewerConfig(normalized, current)) {
      if (normalized.version !== current.version) {
        revokeCachedAudioClipBlobUrls(normalized.version);
      }
      writeLocalAudioClipConfig(normalized);
      onUpdate(normalized);
    }
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ config?: AudioClipConfig }>).detail;
    if (detail?.config) {
      const normalized = normalizeAudioClipConfig(detail.config);
      writeLocalAudioClipConfig(normalized);
      onUpdate(normalized);
    } else {
      onUpdate(readLocalAudioClipConfig());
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
      .channel(`audio-clip-blocks-${Math.random().toString(36).slice(2)}`)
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
      .channel(`audio-clip-db-${Math.random().toString(36).slice(2)}`)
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
      .on('broadcast', { event: 'dashboard-audio-clip-updated' }, (payload) => {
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
