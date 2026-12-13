import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { isCurrentSessionBlockedStudent } from './blockedStudents';
import { sanitizeErrorMessage } from './errorUtils';
import { invalidateCache } from './queryCache';
import { validateAudioClipFile, formatAudioFileSize } from './audioClip';

export interface SubjectAudioMessageItem {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  isSampleTrial: boolean;
  isPublished: boolean;
  isHidden: boolean;
  fileName: string;
  mimeType: string;
  fileSize: number;
  durationSeconds: number;
  storageBucket: string;
  storagePath: string;
  createdAt: string;
  updatedAt: string;
}

interface SubjectAudioStorePayload {
  seeded: boolean;
  items: SubjectAudioMessageItem[];
  updatedAt: string;
}

const SUBJECT_AUDIO_PRIMARY_BUCKET = 'subject-audio';
const SUBJECT_AUDIO_CANDIDATE_BUCKETS = [
  'subject-audio',
  'dashboard-audio',
  'fyfc-files',
  'papers',
  'google-classroom-videos',
];

const BLOCK_KEY_PREFIX = 'subject_audio_messages__';
const LOCAL_KEY_PREFIX = 'fyjc_subject_audio_messages_v1_';
const LOCAL_EVENT = 'fyjc-subject-audio-messages-changed';
const BROADCAST_CHANNEL_NAME = 'fyjc_subject_audio_messages_updates';
const REALTIME_TOPIC_PREFIX = 'fyjc-subject-audio-live-';

// In-memory stream cache (blob: URLs only; raw storage URLs are never exposed)
const subjectAudioBlobCache = new Map<string, string>();
const inFlightSubjectAudioLoads = new Map<
  string,
  Promise<{ url: string | null; error?: string }>
>();
const localPreviewSubjectBlobs = new Map<string, Blob>();
const sampleTrialBlobUrls = new Map<string, string>();

export function buildDefaultSampleTrialAudioItem(
  subjectId: string,
  subjectName: string
): SubjectAudioMessageItem {
  const nowIso = new Date().toISOString();
  return {
    id: `sample_trial_${subjectId}`,
    subjectId,
    title: `${subjectName} - Sample Trial Audio`,
    description:
      'Built-in crystal-clear sample audio for testing playback, seek bar, volume control, and cross-device quality on mobile and laptop.',
    isSampleTrial: true,
    isPublished: true,
    isHidden: false,
    fileName: `${subjectId}-sample-trial.wav`,
    mimeType: 'audio/wav',
    fileSize: 0,
    durationSeconds: 7.2,
    storageBucket: '',
    storagePath: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Generates a studio-clean 44.1kHz 16-bit PCM WAV sample audio with warm harmonics
 * and smooth envelopes (zero clicks, zero background hiss) so clarity, duration,
 * seek bar, and volume can be tested cleanly on mobile, laptop, and PC.
 */
export function createClearSampleTrialAudioBlob(subjectId: string): Blob {
  const sampleRate = 44100;
  const durationSec = 7.2;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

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

  // Subtle pitch offset by subjectId so each subject feels distinct yet harmonious
  const pitchShift =
    subjectId === 'economics'
      ? 1.06
      : subjectId === 'ocm'
        ? 1.12
        : subjectId === 'sp'
          ? 0.94
          : subjectId === 'english'
            ? 1.0
            : subjectId === 'it'
              ? 1.18
              : subjectId === 'mathematics'
                ? 0.89
                : subjectId === 'physical-education'
                  ? 1.15
                  : subjectId === 'evs-project'
                    ? 0.97
                    : 1.0;

  const notes: Array<{ start: number; dur: number; freq: number }> = [
    { start: 0.05, dur: 1.25, freq: 293.66 * pitchShift },
    { start: 0.55, dur: 1.25, freq: 369.99 * pitchShift },
    { start: 1.05, dur: 1.35, freq: 440.0 * pitchShift },
    { start: 1.55, dur: 1.4, freq: 554.37 * pitchShift },
    { start: 2.1, dur: 1.65, freq: 587.33 * pitchShift },
    { start: 2.8, dur: 1.35, freq: 440.0 * pitchShift },
    { start: 3.4, dur: 1.4, freq: 369.99 * pitchShift },
    { start: 4.0, dur: 1.35, freq: 329.63 * pitchShift },
    { start: 4.6, dur: 1.45, freq: 440.0 * pitchShift },
    { start: 5.2, dur: 1.45, freq: 493.88 * pitchShift },
    { start: 5.8, dur: 1.35, freq: 587.33 * pitchShift },
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    for (const n of notes) {
      const dt = t - n.start;
      if (dt < 0 || dt > n.dur) continue;
      const attack = Math.min(1, dt / 0.04);
      const release = Math.exp(-dt * 2.5);
      const env = attack * release;
      sample +=
        env *
        (0.58 * Math.sin(2 * Math.PI * n.freq * dt) +
          0.2 * Math.sin(2 * Math.PI * n.freq * 2 * dt) +
          0.07 * Math.sin(2 * Math.PI * n.freq * 3 * dt));
    }

    const fadeIn = Math.min(1, t / 0.15);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.45));
    sample +=
      0.07 *
      fadeIn *
      fadeOut *
      (Math.sin(2 * Math.PI * 146.83 * pitchShift * t) +
        0.55 * Math.sin(2 * Math.PI * 220.0 * pitchShift * t));

    const clamped = Math.max(-0.92, Math.min(0.92, sample * 0.5 * fadeOut));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function getSampleTrialBlobUrl(subjectId: string): string {
  const cached = sampleTrialBlobUrls.get(subjectId);
  if (cached) return cached;
  if (typeof URL === 'undefined') return '';
  const url = URL.createObjectURL(createClearSampleTrialAudioBlob(subjectId));
  sampleTrialBlobUrls.set(subjectId, url);
  return url;
}

export function revokeSubjectAudioBlobUrls(keepCacheKey?: string): void {
  for (const [k, url] of subjectAudioBlobCache.entries()) {
    if (keepCacheKey && k === keepCacheKey) continue;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke failure
    }
    subjectAudioBlobCache.delete(k);
  }
}

export async function probeAudioDurationSeconds(file: File): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return 0;
  const objUrl = URL.createObjectURL(file);
  try {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = objUrl;
    const dur = await new Promise<number>((resolve) => {
      const timer = window.setTimeout(() => resolve(0), 5000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        resolve(0);
      };
    });
    return dur > 0 ? Math.round(dur * 10) / 10 : 0;
  } catch {
    return 0;
  } finally {
    try {
      URL.revokeObjectURL(objUrl);
    } catch {
      // Ignore revoke error
    }
  }
}

function normalizeAudioItem(
  raw: unknown,
  fallbackSubjectId: string
): SubjectAudioMessageItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const subjectId =
    typeof r.subjectId === 'string' && r.subjectId.trim()
      ? r.subjectId.trim()
      : typeof r.subject_id === 'string' && r.subject_id.trim()
        ? r.subject_id.trim()
        : fallbackSubjectId;

  const title =
    typeof r.title === 'string' && r.title.trim() ? r.title.trim() : 'Audio Message';
  const description = typeof r.description === 'string' ? r.description.trim() : '';
  const isSampleTrial =
    typeof r.isSampleTrial === 'boolean'
      ? r.isSampleTrial
      : typeof r.is_sample_trial === 'boolean'
        ? r.is_sample_trial
        : false;
  const isPublished =
    typeof r.isPublished === 'boolean'
      ? r.isPublished
      : typeof r.is_published === 'boolean'
        ? r.is_published
        : true;
  const isHidden =
    typeof r.isHidden === 'boolean'
      ? r.isHidden
      : typeof r.is_hidden === 'boolean'
        ? r.is_hidden
        : false;
  const fileName =
    typeof r.fileName === 'string'
      ? r.fileName.trim()
      : typeof r.file_name === 'string'
        ? r.file_name.trim()
        : '';
  const mimeType =
    typeof r.mimeType === 'string' && r.mimeType.trim()
      ? r.mimeType.trim()
      : typeof r.mime_type === 'string' && r.mime_type.trim()
        ? r.mime_type.trim()
        : 'audio/mpeg';
  const rawSize = r.fileSize ?? r.file_size;
  const fileSize =
    typeof rawSize === 'number' && Number.isFinite(rawSize) && rawSize >= 0
      ? Math.round(rawSize)
      : Number(rawSize) || 0;
  const rawDur = r.durationSeconds ?? r.duration_seconds;
  const durationSeconds =
    typeof rawDur === 'number' && Number.isFinite(rawDur) && rawDur >= 0
      ? rawDur
      : Number(rawDur) || 0;
  const storageBucket =
    typeof r.storageBucket === 'string'
      ? r.storageBucket.trim()
      : typeof r.storage_bucket === 'string'
        ? r.storage_bucket.trim()
        : '';
  const storagePath =
    typeof r.storagePath === 'string'
      ? r.storagePath.trim()
      : typeof r.storage_path === 'string'
        ? r.storage_path.trim()
        : '';
  const createdAt =
    typeof r.createdAt === 'string' && r.createdAt
      ? r.createdAt
      : typeof r.created_at === 'string' && r.created_at
        ? r.created_at
        : new Date().toISOString();
  const updatedAt =
    typeof r.updatedAt === 'string' && r.updatedAt
      ? r.updatedAt
      : typeof r.updated_at === 'string' && r.updated_at
        ? r.updated_at
        : createdAt;

  return {
    id,
    subjectId,
    title,
    description,
    isSampleTrial,
    isPublished,
    isHidden,
    fileName,
    mimeType,
    fileSize,
    durationSeconds,
    storageBucket,
    storagePath,
    createdAt,
    updatedAt,
  };
}

function getLocalStorageKey(subjectId: string): string {
  return `${LOCAL_KEY_PREFIX}${subjectId}`;
}

export function readLocalSubjectAudioStore(
  subjectId: string,
  subjectName: string
): SubjectAudioStorePayload {
  if (typeof window === 'undefined') {
    return {
      seeded: true,
      items: [buildDefaultSampleTrialAudioItem(subjectId, subjectName)],
      updatedAt: '',
    };
  }
  try {
    const raw = window.localStorage.getItem(getLocalStorageKey(subjectId));
    if (!raw) {
      return {
        seeded: true,
        items: [buildDefaultSampleTrialAudioItem(subjectId, subjectName)],
        updatedAt: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<SubjectAudioStorePayload>;
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map((it) => normalizeAudioItem(it, subjectId))
          .filter((x): x is SubjectAudioMessageItem => Boolean(x))
      : [];
    const seeded = parsed.seeded === true;
    if (!seeded && items.length === 0) {
      return {
        seeded: true,
        items: [buildDefaultSampleTrialAudioItem(subjectId, subjectName)],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return {
      seeded: true,
      items,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return {
      seeded: true,
      items: [buildDefaultSampleTrialAudioItem(subjectId, subjectName)],
      updatedAt: '',
    };
  }
}

function writeLocalSubjectAudioStore(
  subjectId: string,
  payload: SubjectAudioStorePayload
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getLocalStorageKey(subjectId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchLocalSubjectAudioChange(
  subjectId: string,
  payload?: SubjectAudioStorePayload
): void {
  invalidateCache(`subject_audio_${subjectId}`);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ subjectId: string; payload?: SubjectAudioStorePayload }>(LOCAL_EVENT, {
      detail: { subjectId, payload },
    })
  );
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      ch.postMessage({ subjectId, payload, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

function isSubjectAudioTableMissingError(errMsg?: string): boolean {
  const lower = (errMsg || '').toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  );
}

async function persistFallbackBlockStore(
  subjectId: string,
  payload: SubjectAudioStorePayload
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    writeLocalSubjectAudioStore(subjectId, payload);
    dispatchLocalSubjectAudioChange(subjectId, payload);
    return { ok: true };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) {
      return { ok: false, error: 'Your Admin session expired. Please sign in again.' };
    }

    const { error } = await supabase.from('portal_content_blocks').upsert(
      [
        {
          key: `${BLOCK_KEY_PREFIX}${subjectId}`,
          payload,
          updated_by: uid,
          updated_at: payload.updatedAt || new Date().toISOString(),
        },
      ],
      { onConflict: 'key' }
    );

    if (error) {
      return {
        ok: false,
        error: sanitizeErrorMessage(error.message, 'Unable to save subject audio list.'),
      };
    }

    writeLocalSubjectAudioStore(subjectId, payload);
    dispatchLocalSubjectAudioChange(subjectId, payload);
    void broadcastSubjectAudioLive(subjectId, payload);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save subject audio list.'
      ),
    };
  }
}

async function broadcastSubjectAudioLive(
  subjectId: string,
  payload?: SubjectAudioStorePayload
): Promise<void> {
  if (!supabase) return;
  try {
    const topic = `${REALTIME_TOPIC_PREFIX}${subjectId}`;
    const ch = supabase.channel(topic);
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = window.setTimeout(finish, 600);
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          window.clearTimeout(timer);
          try {
            await ch.send({
              type: 'broadcast',
              event: 'subject-audio-updated',
              payload: { subjectId, payload, updatedAt: new Date().toISOString() },
            });
          } catch {
            // Ignore broadcast failures
          }
          finish();
        }
      });
    });
    void supabase.removeChannel(ch);
  } catch {
    // Ignore broadcast failures
  }
}

export async function fetchSubjectAudioMessages(
  subjectId: string,
  subjectName: string
): Promise<{
  ok: boolean;
  items: SubjectAudioMessageItem[];
  error?: string;
}> {
  const localStore = readLocalSubjectAudioStore(subjectId, subjectName);
  if (!supabase) {
    return { ok: true, items: localStore.items };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return { ok: true, items: [] };
    }

    // 1. Primary table: public.subject_audio_messages
    const { data: rows, error: tableErr } = await supabase
      .from('subject_audio_messages')
      .select('*')
      .eq('subject_id', subjectId)
      .order('created_at', { ascending: false });

    if (!tableErr && Array.isArray(rows)) {
      const normalized = rows
        .map((r) => normalizeAudioItem(r, subjectId))
        .filter((x): x is SubjectAudioMessageItem => Boolean(x));

      if (normalized.length > 0) {
        const payload: SubjectAudioStorePayload = {
          seeded: true,
          items: normalized,
          updatedAt: new Date().toISOString(),
        };
        writeLocalSubjectAudioStore(subjectId, payload);
        return { ok: true, items: normalized };
      }

      // Check portal_content_blocks sentinel to know if Admin deleted all audios intentionally
      const { data: markerRow } = await supabase
        .from('portal_content_blocks')
        .select('payload')
        .eq('key', `${BLOCK_KEY_PREFIX}${subjectId}`)
        .maybeSingle();

      const markerPayload = markerRow?.payload as { seeded?: unknown } | undefined;
      if (markerPayload?.seeded === true) {
        const emptyPayload: SubjectAudioStorePayload = {
          seeded: true,
          items: [],
          updatedAt: new Date().toISOString(),
        };
        writeLocalSubjectAudioStore(subjectId, emptyPayload);
        return { ok: true, items: [] };
      }

      // Otherwise provide the built-in Sample Trial Audio so every subject always starts with 1 trial audio
      const sampleItem = buildDefaultSampleTrialAudioItem(subjectId, subjectName);
      return { ok: true, items: [sampleItem] };
    }

    // 2. Fallback table before migration 039: public.portal_content_blocks
    if (tableErr && isSubjectAudioTableMissingError(tableErr.message)) {
      const { data: blockRow, error: blockErr } = await supabase
        .from('portal_content_blocks')
        .select('payload, updated_at')
        .eq('key', `${BLOCK_KEY_PREFIX}${subjectId}`)
        .maybeSingle();

      if (!blockErr && blockRow?.payload && typeof blockRow.payload === 'object') {
        const p = blockRow.payload as Partial<SubjectAudioStorePayload>;
        const items = Array.isArray(p.items)
          ? p.items
              .map((it) => normalizeAudioItem(it, subjectId))
              .filter((x): x is SubjectAudioMessageItem => Boolean(x))
          : [];
        const seeded = p.seeded === true;
        if (!seeded && items.length === 0) {
          const defItems = [buildDefaultSampleTrialAudioItem(subjectId, subjectName)];
          return { ok: true, items: defItems };
        }
        const outPayload: SubjectAudioStorePayload = {
          seeded: true,
          items,
          updatedAt:
            typeof p.updatedAt === 'string' && p.updatedAt
              ? p.updatedAt
              : typeof blockRow.updated_at === 'string'
                ? blockRow.updated_at
                : new Date().toISOString(),
        };
        writeLocalSubjectAudioStore(subjectId, outPayload);
        return { ok: true, items };
      }

      return { ok: true, items: [buildDefaultSampleTrialAudioItem(subjectId, subjectName)] };
    }
  } catch {
    // Graceful fallback
  }

  return { ok: true, items: localStore.items };
}

async function uploadSubjectAudioBinary(
  subjectId: string,
  file: File,
  mimeType: string,
  extension: string
): Promise<{ ok: boolean; bucket?: string; path?: string; error?: string }> {
  const safeBase =
    (file.name || 'audio-message')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 56) || 'audio_message';

  const objectPath = `subject-audio/${subjectId}/${Date.now()}_${safeBase}${extension}`;

  if (!supabase) {
    localPreviewSubjectBlobs.set(objectPath, file);
    return { ok: true, bucket: SUBJECT_AUDIO_PRIMARY_BUCKET, path: objectPath };
  }

  let defaultBucket: string | null = null;
  try {
    const resolved = await resolveStorageBucket();
    defaultBucket = resolved.bucket;
  } catch {
    defaultBucket = null;
  }

  const candidateBuckets = Array.from(
    new Set(
      [
        SUBJECT_AUDIO_PRIMARY_BUCKET,
        'dashboard-audio',
        defaultBucket,
        ...SUBJECT_AUDIO_CANDIDATE_BUCKETS,
      ].filter(Boolean) as string[]
    )
  );

  let lastErr = 'Unable to upload audio file to secure storage.';
  for (const bucket of candidateBuckets) {
    const contentTypes = [mimeType, 'application/octet-stream'];
    for (const ct of contentTypes) {
      const { error } = await supabase.storage.from(bucket).upload(objectPath, file, {
        contentType: ct,
        upsert: true,
        cacheControl: '3600',
      });
      if (!error) {
        return { ok: true, bucket, path: objectPath };
      }
      lastErr = sanitizeErrorMessage(error.message, lastErr);
      const lower = (error.message || '').toLowerCase();
      if (lower.includes('not found') || lower.includes('bucket')) {
        break;
      }
    }
  }

  return { ok: false, error: lastErr };
}

async function removeSubjectAudioBinary(bucket: string, objectPath: string): Promise<void> {
  if (!objectPath) return;
  localPreviewSubjectBlobs.delete(objectPath);
  if (!supabase || !bucket) return;
  try {
    await supabase.storage.from(bucket).remove([objectPath]);
  } catch {
    // Non-fatal cleanup
  }
}

export async function uploadSubjectAudioMessage(params: {
  subjectId: string;
  subjectName: string;
  file: File;
  title: string;
  description?: string;
  isPublished?: boolean;
  isHidden?: boolean;
}): Promise<{ ok: boolean; items: SubjectAudioMessageItem[]; error?: string }> {
  const saved = getSavedSession();
  if (!saved || saved.role !== 'admin') {
    return { ok: false, items: [], error: 'Admin access required.' };
  }

  const validation = validateAudioClipFile(params.file);
  if (!validation.valid) {
    return { ok: false, items: [], error: validation.error };
  }

  const cleanTitle =
    params.title.trim() ||
    params.file.name.replace(/\.[^.]+$/, '').trim() ||
    `${params.subjectName} Audio Message`;
  const cleanDescription = (params.description || '').trim();
  const isPublished = params.isPublished !== false;
  const isHidden = params.isHidden === true;

  const durationSeconds = await probeAudioDurationSeconds(params.file);
  const uploadRes = await uploadSubjectAudioBinary(
    params.subjectId,
    params.file,
    validation.mimeType,
    validation.extension
  );
  if (!uploadRes.ok || !uploadRes.path || !uploadRes.bucket) {
    return {
      ok: false,
      items: [],
      error: uploadRes.error || 'Unable to upload audio file.',
    };
  }

  const nowIso = new Date().toISOString();

  if (!supabase) {
    const current = await fetchSubjectAudioMessages(params.subjectId, params.subjectName);
    const newItem: SubjectAudioMessageItem = {
      id: `sa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      subjectId: params.subjectId,
      title: cleanTitle,
      description: cleanDescription,
      isSampleTrial: false,
      isPublished,
      isHidden,
      fileName: params.file.name,
      mimeType: validation.mimeType,
      fileSize: params.file.size,
      durationSeconds,
      storageBucket: uploadRes.bucket,
      storagePath: uploadRes.path,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextItems = [newItem, ...current.items];
    await persistFallbackBlockStore(params.subjectId, {
      seeded: true,
      items: nextItems,
      updatedAt: nowIso,
    });
    return { ok: true, items: nextItems };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) {
      await removeSubjectAudioBinary(uploadRes.bucket, uploadRes.path);
      return {
        ok: false,
        items: [],
        error: 'Your Admin session expired. Please sign in again.',
      };
    }

    const { error: insErr } = await supabase.from('subject_audio_messages').insert([
      {
        subject_id: params.subjectId,
        title: cleanTitle,
        description: cleanDescription,
        is_sample_trial: false,
        is_published: isPublished,
        is_hidden: isHidden,
        file_name: params.file.name,
        mime_type: validation.mimeType,
        file_size: params.file.size,
        duration_seconds: durationSeconds,
        storage_bucket: uploadRes.bucket,
        storage_path: uploadRes.path,
        created_by: uid,
      },
    ]);

    if (!insErr) {
      const refreshed = await fetchSubjectAudioMessages(params.subjectId, params.subjectName);
      dispatchLocalSubjectAudioChange(params.subjectId, {
        seeded: true,
        items: refreshed.items,
        updatedAt: nowIso,
      });
      void broadcastSubjectAudioLive(params.subjectId);
      return { ok: true, items: refreshed.items };
    }

    if (isSubjectAudioTableMissingError(insErr.message)) {
      const current = await fetchSubjectAudioMessages(params.subjectId, params.subjectName);
      const newItem: SubjectAudioMessageItem = {
        id: `sa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        subjectId: params.subjectId,
        title: cleanTitle,
        description: cleanDescription,
        isSampleTrial: false,
        isPublished,
        isHidden,
        fileName: params.file.name,
        mimeType: validation.mimeType,
        fileSize: params.file.size,
        durationSeconds,
        storageBucket: uploadRes.bucket,
        storagePath: uploadRes.path,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextItems = [newItem, ...current.items];
      const saveRes = await persistFallbackBlockStore(params.subjectId, {
        seeded: true,
        items: nextItems,
        updatedAt: nowIso,
      });
      if (!saveRes.ok) {
        await removeSubjectAudioBinary(uploadRes.bucket, uploadRes.path);
        return { ok: false, items: current.items, error: saveRes.error };
      }
      return { ok: true, items: nextItems };
    }

    await removeSubjectAudioBinary(uploadRes.bucket, uploadRes.path);
    return {
      ok: false,
      items: [],
      error: sanitizeErrorMessage(insErr.message, 'Unable to save audio message.'),
    };
  } catch (err) {
    await removeSubjectAudioBinary(uploadRes.bucket, uploadRes.path);
    return {
      ok: false,
      items: [],
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to upload audio message.'
      ),
    };
  }
}

export async function updateSubjectAudioMessage(params: {
  item: SubjectAudioMessageItem;
  subjectName: string;
  title?: string;
  description?: string;
  isPublished?: boolean;
  isHidden?: boolean;
  replacementFile?: File | null;
}): Promise<{ ok: boolean; items: SubjectAudioMessageItem[]; error?: string }> {
  const saved = getSavedSession();
  if (!saved || saved.role !== 'admin') {
    return { ok: false, items: [], error: 'Admin access required.' };
  }

  const nextTitle =
    typeof params.title === 'string' && params.title.trim()
      ? params.title.trim()
      : params.item.title;
  const nextDescription =
    typeof params.description === 'string'
      ? params.description.trim()
      : params.item.description;
  const nextPublished =
    typeof params.isPublished === 'boolean' ? params.isPublished : params.item.isPublished;
  const nextHidden =
    typeof params.isHidden === 'boolean' ? params.isHidden : params.item.isHidden;

  let nextIsSample = params.item.isSampleTrial;
  let nextFileName = params.item.fileName;
  let nextMimeType = params.item.mimeType;
  let nextFileSize = params.item.fileSize;
  let nextDuration = params.item.durationSeconds;
  let nextBucket = params.item.storageBucket;
  let nextPath = params.item.storagePath;
  let uploadedNew = false;

  if (params.replacementFile) {
    const validation = validateAudioClipFile(params.replacementFile);
    if (!validation.valid) {
      return { ok: false, items: [], error: validation.error };
    }
    const dur = await probeAudioDurationSeconds(params.replacementFile);
    const up = await uploadSubjectAudioBinary(
      params.item.subjectId,
      params.replacementFile,
      validation.mimeType,
      validation.extension
    );
    if (!up.ok || !up.bucket || !up.path) {
      return { ok: false, items: [], error: up.error || 'Unable to replace audio file.' };
    }
    nextIsSample = false;
    nextFileName = params.replacementFile.name;
    nextMimeType = validation.mimeType;
    nextFileSize = params.replacementFile.size;
    nextDuration = dur;
    nextBucket = up.bucket;
    nextPath = up.path;
    uploadedNew = true;
  }

  const nowIso = new Date().toISOString();
  const updatedItem: SubjectAudioMessageItem = {
    ...params.item,
    title: nextTitle,
    description: nextDescription,
    isSampleTrial: nextIsSample,
    isPublished: nextPublished,
    isHidden: nextHidden,
    fileName: nextFileName,
    mimeType: nextMimeType,
    fileSize: nextFileSize,
    durationSeconds: nextDuration,
    storageBucket: nextBucket,
    storagePath: nextPath,
    updatedAt: nowIso,
  };

  if (!supabase) {
    const current = await fetchSubjectAudioMessages(params.item.subjectId, params.subjectName);
    const nextItems = current.items.map((entry) =>
      entry.id === params.item.id ? updatedItem : entry
    );
    await persistFallbackBlockStore(params.item.subjectId, {
      seeded: true,
      items: nextItems,
      updatedAt: nowIso,
    });
    return { ok: true, items: nextItems };
  }

  try {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        params.item.id
      );

    if (isUuid) {
      const { error: updErr } = await supabase
        .from('subject_audio_messages')
        .update({
          title: nextTitle,
          description: nextDescription,
          is_sample_trial: nextIsSample,
          is_published: nextPublished,
          is_hidden: nextHidden,
          file_name: nextFileName,
          mime_type: nextMimeType,
          file_size: nextFileSize,
          duration_seconds: nextDuration,
          storage_bucket: nextBucket,
          storage_path: nextPath,
          updated_at: nowIso,
        })
        .eq('id', params.item.id);

      if (!updErr) {
        if (
          uploadedNew &&
          params.item.storageBucket &&
          params.item.storagePath &&
          params.item.storagePath !== nextPath
        ) {
          await removeSubjectAudioBinary(
            params.item.storageBucket,
            params.item.storagePath
          );
        }
        const refreshed = await fetchSubjectAudioMessages(
          params.item.subjectId,
          params.subjectName
        );
        dispatchLocalSubjectAudioChange(params.item.subjectId, {
          seeded: true,
          items: refreshed.items,
          updatedAt: nowIso,
        });
        void broadcastSubjectAudioLive(params.item.subjectId);
        return { ok: true, items: refreshed.items };
      }

      if (!isSubjectAudioTableMissingError(updErr.message)) {
        if (uploadedNew) await removeSubjectAudioBinary(nextBucket, nextPath);
        return {
          ok: false,
          items: [],
          error: sanitizeErrorMessage(updErr.message, 'Unable to update audio message.'),
        };
      }
    }

    // Fallback or synthetic default trial item before DB row exists
    const current = await fetchSubjectAudioMessages(params.item.subjectId, params.subjectName);
    const existsInCurrent = current.items.some((e) => e.id === params.item.id);
    const nextItems = existsInCurrent
      ? current.items.map((e) => (e.id === params.item.id ? updatedItem : e))
      : [updatedItem, ...current.items];

    // If table exists (non-UUID synthetic trial audio edited by Admin), insert into subject_audio_messages too
    if (!isUuid) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData?.session?.user?.id;
      if (uid) {
        const { error: insErr } = await supabase.from('subject_audio_messages').insert([
          {
            subject_id: params.item.subjectId,
            title: nextTitle,
            description: nextDescription,
            is_sample_trial: nextIsSample,
            is_published: nextPublished,
            is_hidden: nextHidden,
            file_name: nextFileName,
            mime_type: nextMimeType,
            file_size: nextFileSize,
            duration_seconds: nextDuration,
            storage_bucket: nextBucket,
            storage_path: nextPath,
            created_by: uid,
          },
        ]);
        if (!insErr) {
          const refreshed = await fetchSubjectAudioMessages(
            params.item.subjectId,
            params.subjectName
          );
          dispatchLocalSubjectAudioChange(params.item.subjectId, {
            seeded: true,
            items: refreshed.items,
            updatedAt: nowIso,
          });
          void broadcastSubjectAudioLive(params.item.subjectId);
          return { ok: true, items: refreshed.items };
        }
      }
    }

    const saveRes = await persistFallbackBlockStore(params.item.subjectId, {
      seeded: true,
      items: nextItems,
      updatedAt: nowIso,
    });
    if (!saveRes.ok) {
      if (uploadedNew) await removeSubjectAudioBinary(nextBucket, nextPath);
      return { ok: false, items: current.items, error: saveRes.error };
    }
    if (
      uploadedNew &&
      params.item.storageBucket &&
      params.item.storagePath &&
      params.item.storagePath !== nextPath
    ) {
      await removeSubjectAudioBinary(params.item.storageBucket, params.item.storagePath);
    }
    return { ok: true, items: nextItems };
  } catch (err) {
    if (uploadedNew) await removeSubjectAudioBinary(nextBucket, nextPath);
    return {
      ok: false,
      items: [],
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to update audio message.'
      ),
    };
  }
}

export async function deleteSubjectAudioMessage(params: {
  item: SubjectAudioMessageItem;
  subjectName: string;
}): Promise<{ ok: boolean; items: SubjectAudioMessageItem[]; error?: string }> {
  const saved = getSavedSession();
  if (!saved || saved.role !== 'admin') {
    return { ok: false, items: [], error: 'Admin access required.' };
  }

  const nowIso = new Date().toISOString();
  const { item, subjectName } = params;

  if (!supabase) {
    const current = await fetchSubjectAudioMessages(item.subjectId, subjectName);
    const nextItems = current.items.filter((e) => e.id !== item.id);
    if (item.storageBucket && item.storagePath) {
      await removeSubjectAudioBinary(item.storageBucket, item.storagePath);
    }
    await persistFallbackBlockStore(item.subjectId, {
      seeded: true,
      items: nextItems,
      updatedAt: nowIso,
    });
    return { ok: true, items: nextItems };
  }

  try {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id);

    if (isUuid) {
      const { error: delErr } = await supabase
        .from('subject_audio_messages')
        .delete()
        .eq('id', item.id);

      if (!delErr) {
        if (item.storageBucket && item.storagePath) {
          await removeSubjectAudioBinary(item.storageBucket, item.storagePath);
        }
        // Mark seeded in portal_content_blocks so deleting the last row stays empty cleanly
        await persistFallbackBlockStore(item.subjectId, {
          seeded: true,
          items: [],
          updatedAt: nowIso,
        });
        const refreshed = await fetchSubjectAudioMessages(item.subjectId, subjectName);
        dispatchLocalSubjectAudioChange(item.subjectId, {
          seeded: true,
          items: refreshed.items,
          updatedAt: nowIso,
        });
        void broadcastSubjectAudioLive(item.subjectId);
        return { ok: true, items: refreshed.items };
      }

      if (!isSubjectAudioTableMissingError(delErr.message)) {
        return {
          ok: false,
          items: [],
          error: sanitizeErrorMessage(delErr.message, 'Unable to delete audio message.'),
        };
      }
    }

    const current = await fetchSubjectAudioMessages(item.subjectId, subjectName);
    const nextItems = current.items.filter((e) => e.id !== item.id);
    if (item.storageBucket && item.storagePath) {
      await removeSubjectAudioBinary(item.storageBucket, item.storagePath);
    }
    const saveRes = await persistFallbackBlockStore(item.subjectId, {
      seeded: true,
      items: nextItems,
      updatedAt: nowIso,
    });
    if (!saveRes.ok) {
      return { ok: false, items: current.items, error: saveRes.error };
    }
    return { ok: true, items: nextItems };
  } catch (err) {
    return {
      ok: false,
      items: [],
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to delete audio message.'
      ),
    };
  }
}

export async function restoreSampleSubjectAudioMessage(params: {
  subjectId: string;
  subjectName: string;
}): Promise<{ ok: boolean; items: SubjectAudioMessageItem[]; error?: string }> {
  const saved = getSavedSession();
  if (!saved || saved.role !== 'admin') {
    return { ok: false, items: [], error: 'Admin access required.' };
  }

  const nowIso = new Date().toISOString();
  const sample = buildDefaultSampleTrialAudioItem(params.subjectId, params.subjectName);

  if (supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData?.session?.user?.id;
      if (uid) {
        const { error: insErr } = await supabase.from('subject_audio_messages').insert([
          {
            subject_id: params.subjectId,
            title: sample.title,
            description: sample.description,
            is_sample_trial: true,
            is_published: true,
            is_hidden: false,
            file_name: sample.fileName,
            mime_type: sample.mimeType,
            file_size: 0,
            duration_seconds: sample.durationSeconds,
            storage_bucket: '',
            storage_path: '',
            created_by: uid,
          },
        ]);
        if (!insErr) {
          const refreshed = await fetchSubjectAudioMessages(
            params.subjectId,
            params.subjectName
          );
          dispatchLocalSubjectAudioChange(params.subjectId, {
            seeded: true,
            items: refreshed.items,
            updatedAt: nowIso,
          });
          void broadcastSubjectAudioLive(params.subjectId);
          return { ok: true, items: refreshed.items };
        }
      }
    } catch {
      // Fallback below
    }
  }

  const current = await fetchSubjectAudioMessages(params.subjectId, params.subjectName);
  const nextItems = [sample, ...current.items.filter((i) => i.id !== sample.id)];
  const saveRes = await persistFallbackBlockStore(params.subjectId, {
    seeded: true,
    items: nextItems,
    updatedAt: nowIso,
  });
  if (!saveRes.ok) {
    return { ok: false, items: current.items, error: saveRes.error };
  }
  return { ok: true, items: nextItems };
}

export function peekCachedSubjectAudioBlobUrl(item: SubjectAudioMessageItem): string | null {
  if (item.isSampleTrial && !item.storagePath) {
    return getSampleTrialBlobUrl(item.subjectId) || null;
  }
  if (!item.storagePath) return null;
  const cacheKey = `${item.id}:${item.updatedAt}:${item.storagePath}`;
  return subjectAudioBlobCache.get(cacheKey) || null;
}

/**
 * Resolves a private in-memory `blob:` URL for streaming playback so direct Storage
 * URLs or MP3 links are NEVER visible or downloadable.
 */
export async function resolveSubjectAudioStreamBlobUrl(
  item: SubjectAudioMessageItem
): Promise<{ url: string | null; error?: string }> {
  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  if (item.isSampleTrial && !item.storagePath) {
    const sampleUrl = getSampleTrialBlobUrl(item.subjectId);
    return sampleUrl
      ? { url: sampleUrl }
      : { url: null, error: 'Unable to initialize trial audio.' };
  }

  if (!item.storagePath) {
    return { url: null, error: 'Audio source unavailable.' };
  }

  const cacheKey = `${item.id}:${item.updatedAt}:${item.storagePath}`;
  const cached = subjectAudioBlobCache.get(cacheKey);
  if (cached) {
    return { url: cached };
  }

  const localBlob = localPreviewSubjectBlobs.get(item.storagePath);
  if (localBlob) {
    const url = URL.createObjectURL(
      new Blob([localBlob], { type: item.mimeType || 'audio/mpeg' })
    );
    subjectAudioBlobCache.set(cacheKey, url);
    return { url };
  }

  const inFlight = inFlightSubjectAudioLoads.get(cacheKey);
  if (inFlight) return inFlight;

  const work = (async (): Promise<{ url: string | null; error?: string }> => {
    try {
      if (!supabase) {
        return { url: null, error: 'Audio streaming service is unavailable.' };
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || '';
      if (!token) {
        return { url: null, error: 'Please sign in to listen to audio messages.' };
      }

      const buckets = Array.from(
        new Set(
          [item.storageBucket, ...SUBJECT_AUDIO_CANDIDATE_BUCKETS].filter(Boolean)
        )
      );
      const mimeType = item.mimeType || 'audio/mpeg';

      // 1. Primary secure streaming proxy: POST /api/subject-audio/stream (application/octet-stream)
      for (const bucket of buckets) {
        try {
          const resp = await fetch('/api/subject-audio/stream', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              bucket,
              path: item.storagePath,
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
              new Blob([merged.buffer], { type: mimeType })
            );
            subjectAudioBlobCache.set(cacheKey, blobUrl);
            return { url: blobUrl };
          }
        } catch {
          // Fall through to authenticated Storage download fallback
        }
      }

      // 2. Fallback authenticated storage download directly into memory Blob
      for (const bucket of buckets) {
        try {
          const { data: blob, error } = await supabase.storage
            .from(bucket)
            .download(item.storagePath);
          if (!error && blob && blob.size > 0) {
            const buf = await blob.arrayBuffer();
            const blobUrl = URL.createObjectURL(new Blob([buf], { type: mimeType }));
            subjectAudioBlobCache.set(cacheKey, blobUrl);
            return { url: blobUrl };
          }
        } catch {
          // Try next bucket
        }
      }

      return { url: null, error: 'Unable to load audio stream right now. Please try again.' };
    } finally {
      inFlightSubjectAudioLoads.delete(cacheKey);
    }
  })();

  inFlightSubjectAudioLoads.set(cacheKey, work);
  return work;
}

export function subscribeSubjectAudioMessages(
  subjectId: string,
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;
  let timer: number | null = null;
  const trigger = () => {
    invalidateCache(`subject_audio_${subjectId}`);
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      if (active) onUpdate();
    }, 100);
  };

  const handleCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ subjectId?: string }>).detail;
    if (!detail?.subjectId || detail.subjectId === subjectId) {
      trigger();
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === getLocalStorageKey(subjectId)) trigger();
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        const d = ev.data as { subjectId?: string } | null;
        if (!d?.subjectId || d.subjectId === subjectId) trigger();
      };
    } catch {
      bc = null;
    }
  }

  window.addEventListener(LOCAL_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);

  let dbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let blocksChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let liveChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

  if (supabase) {
    const client = supabase;
    dbChannel = client
      .channel(`subject-audio-db-${subjectId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subject_audio_messages',
          filter: `subject_id=eq.${subjectId}`,
        },
        trigger
      )
      .subscribe();

    blocksChannel = client
      .channel(`subject-audio-blk-${subjectId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'portal_content_blocks',
          filter: `key=eq.${BLOCK_KEY_PREFIX}${subjectId}`,
        },
        trigger
      )
      .subscribe();

    liveChannel = client
      .channel(`${REALTIME_TOPIC_PREFIX}${subjectId}`)
      .on('broadcast', { event: 'subject-audio-updated' }, trigger)
      .subscribe();
  }

  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(LOCAL_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore close error
      }
    }
    if (supabase) {
      if (dbChannel) void supabase.removeChannel(dbChannel);
      if (blocksChannel) void supabase.removeChannel(blocksChannel);
      if (liveChannel) void supabase.removeChannel(liveChannel);
    }
  };
}

export function formatSubjectAudioSize(bytes: number): string {
  return formatAudioFileSize(bytes);
}
