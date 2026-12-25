import { getSavedSession, supabase } from './supabase';
import { resolveStorageBucket } from './subjectResources';
import { isCurrentSessionBlockedStudent } from './blockedStudents';
import { sanitizeErrorMessage } from './errorUtils';
import { validatePdfFile, resolveReliableStorageViewUrl } from './pdfUtils';
import { cachedFetch, invalidateCache } from './queryCache';
import { compressPdfSmart, type PdfCompressionResult } from './pdfCompressor';
import { sanitizeExternalUrl } from './urlUtils';

export type GoogleClassroomItemType = 'note' | 'video';

export interface GoogleClassroomTabLabels {
  subjectId: string;
  notesTabLabel: string;
  videosTabLabel: string;
  notesTabVisible?: boolean;
  videosTabVisible?: boolean;
  updatedAt?: string;
}

export interface GoogleClassroomItem {
  id: string;
  subjectId: string;
  itemType: GoogleClassroomItemType;
  title: string;
  relatedTopic: string;
  noteHtml?: string;
  linkUrl?: string;
  filePath: string;
  fileName: string;
  storageBucket: string;
  thumbnailPath: string | null;
  mimeType: string;
  fileSize: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export const GOOGLE_CLASSROOM_SUBJECTS = new Set<string>([
  'book-keeping',
  'mathematics',
  'english',
  'it',
]);

export function isGoogleClassroomSubject(subjectId: string): boolean {
  return GOOGLE_CLASSROOM_SUBJECTS.has(subjectId);
}

const DEFAULT_NOTES_TAB_LABEL = 'Google Classroom Notes';
const DEFAULT_VIDEOS_TAB_LABEL = 'Google Classroom Videos';

const VIDEO_BUCKET = 'google-classroom-videos';
const CANDIDATE_MEDIA_BUCKETS = [
  'google-classroom-videos',
  'fyfc-files',
  'papers',
  'subject-pdfs',
  'study-materials',
];

const LOCAL_TAB_LABELS_KEY = 'fyjc_google_classroom_tab_labels_v1';
const LOCAL_ITEMS_KEY = 'fyjc_google_classroom_items_v1';
const GC_EVENT = 'fyjc-google-classroom-changed';
const GC_CHANNEL = 'fyjc_google_classroom_updates';
const GC_TAB_SENTINEL_PREFIX = '__gc_tabs__';
const GC_ITEM_SENTINEL_PREFIX = '__gc_item__';
const GC_META_RE = /\s*<!--FYJC_GC_META:([^>]*)-->\s*/;

export function clearStaleGcTabsCache(): void {
  invalidateCache('gc_');
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_TAB_LABELS_KEY);
  } catch {
    // Ignore storage errors
  }
}

function parseClassroomMeta(rawRelatedTopic: string): {
  relatedTopic: string;
  noteHtml: string;
  linkUrl: string;
} {
  const text = typeof rawRelatedTopic === 'string' ? rawRelatedTopic : '';
  const match = text.match(GC_META_RE);
  if (!match) {
    return { relatedTopic: text.trim(), noteHtml: '', linkUrl: '' };
  }
  const cleanTopic = text.replace(GC_META_RE, ' ').trim();
  let noteHtml = '';
  let linkUrl = '';
  try {
    const parsed = JSON.parse(decodeURIComponent(match[1].trim())) as {
      noteHtml?: unknown;
      linkUrl?: unknown;
    };
    if (typeof parsed.noteHtml === 'string') noteHtml = parsed.noteHtml.trim();
    if (typeof parsed.linkUrl === 'string') linkUrl = sanitizeExternalUrl(parsed.linkUrl);
  } catch {
    // Ignore malformed metadata marker
  }
  return { relatedTopic: cleanTopic, noteHtml, linkUrl };
}

function encodeClassroomMeta(
  relatedTopic?: string,
  noteHtml?: string,
  linkUrl?: string
): string {
  const cleanTopic = (relatedTopic || '').replace(GC_META_RE, ' ').trim();
  const cleanNote = (noteHtml || '').trim();
  const cleanLink = sanitizeExternalUrl(linkUrl);
  if (!cleanNote && !cleanLink) return cleanTopic;
  const marker = `<!--FYJC_GC_META:${encodeURIComponent(
    JSON.stringify({
      ...(cleanNote ? { noteHtml: cleanNote } : {}),
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
    })
  )}-->`;
  return cleanTopic ? `${cleanTopic} ${marker}` : marker;
}

// In-memory stream blob cache (revoked & cleared on logout / item delete)
const videoBlobUrlCache = new Map<string, string>();
const inFlightVideoLoads = new Map<string, Promise<{ url: string | null; error?: string }>>();
const thumbnailUrlCache = new Map<string, string>();
// Local fallback binary store when Supabase is unconfigured in local preview
const localPreviewBlobs = new Map<string, Blob>();

const MAX_VIDEO_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB (auto-optimized to 720p HD or chunked)
const SUPABASE_DIRECT_UPLOAD_SAFE_BYTES = 45 * 1024 * 1024; // 45 MB (Supabase Free Plan object cap is 50 MB)
const DIRECT_CHUNK_PART_BYTES = 38 * 1024 * 1024;
const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v'];

export interface VideoUploadProgress {
  stage: 'preparing' | 'uploading' | 'optimizing' | 'saving';
  percent: number;
  label: string;
}

export interface VideoValidationResult {
  valid: boolean;
  mimeType: string;
  error?: string;
}

export function validateVideoFile(
  file: File | null | undefined
): VideoValidationResult {
  if (!file) {
    return { valid: false, mimeType: '', error: 'Please select a video file.' };
  }

  const lowerName = (file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const isVideoMime = (file.type || '').toLowerCase().startsWith('video/');

  if (!hasValidExt && !isVideoMime) {
    return {
      valid: false,
      mimeType: '',
      error: 'Please upload a valid video file (MP4, WebM, MOV, or M4V).',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      mimeType: '',
      error: 'Selected video file is empty or corrupted.',
    };
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    return {
      valid: false,
      mimeType: '',
      error: 'Video file is too large (maximum 500 MB).',
    };
  }

  let mimeType = (file.type || '').trim().toLowerCase();
  if (!mimeType || !mimeType.startsWith('video/')) {
    if (lowerName.endsWith('.webm')) mimeType = 'video/webm';
    else if (lowerName.endsWith('.mov')) mimeType = 'video/quicktime';
    else mimeType = 'video/mp4';
  }

  return { valid: true, mimeType };
}

/**
 * Extracts a crisp frame from the uploaded video without compressing the video itself.
 * Used purely for card preview thumbnails so cards render instantaneously.
 */
export async function captureVideoThumbnail(file: File): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return null;
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = tempUrl;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('timeout')), 6000);
      video.onloadeddata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('video-error'));
      };
    });

    const targetTime =
      Number.isFinite(video.duration) && video.duration > 2
        ? Math.min(2, video.duration * 0.15)
        : 0.2;

    if (targetTime > 0) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 1800);
        video.onseeked = () => {
          window.clearTimeout(timer);
          resolve();
        };
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(timer);
          resolve();
        }
      });
    }

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const maxW = 640;
    const scale = vw > maxW ? maxW / vw : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        'image/webp',
        0.86
      );
    });
    if (blob && blob.size > 0) return blob;

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        'image/jpeg',
        0.86
      );
    });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

function broadcastGoogleClassroomChange(subjectId?: string): void {
  invalidateCache('gc_');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(GC_EVENT, { detail: { subjectId } }));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(GC_CHANNEL);
      ch.postMessage({ subjectId, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function subscribeGoogleClassroom(
  subjectId: string,
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: number | null = null;
  const trigger = () => {
    invalidateCache('gc_');
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onUpdate();
    }, 150);
  };

  const onWindowEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{ subjectId?: string }>).detail;
    if (!detail?.subjectId || detail.subjectId === subjectId) {
      trigger();
    }
  };
  window.addEventListener(GC_EVENT, onWindowEvent);

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(GC_CHANNEL);
      bc.onmessage = (msg: MessageEvent<{ subjectId?: string }>) => {
        if (!msg.data?.subjectId || msg.data.subjectId === subjectId) {
          trigger();
        }
      };
    } catch {
      bc = null;
    }
  }

  let active = true;
  let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    void ensureAuthenticatedSupabaseSession().then((authed) => {
      if (!active || !authed || !supabase) return;
      channel = supabase
        .channel(`gc-live-${subjectId}-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'google_classroom_items' },
          () => trigger()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'google_classroom_tab_settings' },
          () => trigger()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'exam_portions' },
          () => trigger()
        )
        .subscribe();
    });
  }

  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(GC_EVENT, onWindowEvent);
    if (bc) bc.close();
    if (supabase && channel) {
      void supabase.removeChannel(channel);
    }
  };
}

export function clearAllClassroomMediaCaches(): void {
  for (const url of videoBlobUrlCache.values()) {
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
  }
  videoBlobUrlCache.clear();
  inFlightVideoLoads.clear();
  for (const url of thumbnailUrlCache.values()) {
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
  }
  thumbnailUrlCache.clear();
  localPreviewBlobs.clear();
  invalidateCache('gc_');
}

if (typeof window !== 'undefined') {
  window.addEventListener('fyjc-logout-cleanup', () => {
    clearAllClassroomMediaCaches();
  });
}

function sanitizeStorageFileName(name: string, fallbackExt: string): string {
  const cleaned = (name || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+/, '');
  return cleaned || `file_${Date.now()}${fallbackExt}`;
}

function isMissingRelationOrColumn(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    code === '42883' ||
    code === '42703' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

function isPermissionDeniedError(
  err: { message?: string; code?: string } | null | undefined
): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return code === '42501' || msg.includes('permission denied');
}

async function ensureAuthenticatedSupabaseSession(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data?.session?.user && data?.session?.access_token) {
      const expiresAtMs = data.session.expires_at ? data.session.expires_at * 1000 : 0;
      if (!expiresAtMs || expiresAtMs - Date.now() > 30_000) {
        return true;
      }
    }
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    return (
      !refreshErr &&
      Boolean(refreshed?.session?.user && refreshed?.session?.access_token)
    );
  } catch {
    return false;
  }
}

function readLocalTabLabelsMap(): Record<string, GoogleClassroomTabLabels> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_TAB_LABELS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, GoogleClassroomTabLabels>;
  } catch {
    return {};
  }
}

function writeLocalTabLabels(labels: GoogleClassroomTabLabels): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalTabLabelsMap();
    map[labels.subjectId] = labels;
    window.localStorage.setItem(LOCAL_TAB_LABELS_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function readLocalItemsMap(): Record<string, GoogleClassroomItem[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_ITEMS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, GoogleClassroomItem[]>;
  } catch {
    return {};
  }
}

function writeLocalSubjectItems(subjectId: string, items: GoogleClassroomItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalItemsMap();
    map[subjectId] = items;
    window.localStorage.setItem(LOCAL_ITEMS_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function normalizeDbItem(raw: Record<string, unknown>): GoogleClassroomItem {
  const meta = parseClassroomMeta(String(raw.related_topic || ''));
  return {
    id: String(raw.id || ''),
    subjectId: String(raw.subject_id || ''),
    itemType: raw.item_type === 'video' ? 'video' : 'note',
    title: String(raw.title || 'Untitled'),
    relatedTopic: meta.relatedTopic,
    ...(meta.noteHtml ? { noteHtml: meta.noteHtml } : {}),
    ...(meta.linkUrl ? { linkUrl: meta.linkUrl } : {}),
    filePath: String(raw.file_path || ''),
    fileName: String(raw.file_name || ''),
    storageBucket: String(raw.storage_bucket || 'fyfc-files'),
    thumbnailPath:
      typeof raw.thumbnail_path === 'string' && raw.thumbnail_path.trim()
        ? raw.thumbnail_path
        : null,
    mimeType: String(raw.mime_type || ''),
    fileSize: Number(raw.file_size || 0),
    isPublished: Boolean(raw.is_published),
    createdAt: String(raw.created_at || new Date().toISOString()),
    updatedAt: String(raw.updated_at || raw.created_at || new Date().toISOString()),
  };
}

export async function fetchGoogleClassroomTabLabels(
  subjectId: string
): Promise<GoogleClassroomTabLabels> {
  const defaults: GoogleClassroomTabLabels = {
    subjectId,
    notesTabLabel: DEFAULT_NOTES_TAB_LABEL,
    videosTabLabel: DEFAULT_VIDEOS_TAB_LABEL,
    notesTabVisible: true,
    videosTabVisible: true,
  };

  if (!supabase) {
    const localMap = readLocalTabLabelsMap();
    const local = localMap[subjectId];
    return local
      ? {
          ...defaults,
          ...local,
          notesTabVisible: local.notesTabVisible !== false,
          videosTabVisible: local.videosTabVisible !== false,
        }
      : defaults;
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return defaults;
  }

  // Also check sentinel JSON for visibility flags when migration 031 columns aren't added yet
  let sentinelNotesVisible: boolean | undefined;
  let sentinelVideosVisible: boolean | undefined;
  let sentinelNotesLabel: string | undefined;
  let sentinelVideosLabel: string | undefined;
  let sentinelUpdatedAt: string | undefined;
  try {
    const { data: sentinelMeta } = await supabase
      .from('exam_portions')
      .select('instructions, updated_at')
      .eq('subject_id', `${GC_TAB_SENTINEL_PREFIX}${subjectId}`)
      .maybeSingle();
    if (sentinelMeta && typeof sentinelMeta.instructions === 'string') {
      const parsed = JSON.parse(sentinelMeta.instructions) as {
        notesTabLabel?: string;
        videosTabLabel?: string;
        notesTabVisible?: unknown;
        videosTabVisible?: unknown;
      };
      if (typeof parsed.notesTabLabel === 'string' && parsed.notesTabLabel.trim()) {
        sentinelNotesLabel = parsed.notesTabLabel.trim();
      }
      if (typeof parsed.videosTabLabel === 'string' && parsed.videosTabLabel.trim()) {
        sentinelVideosLabel = parsed.videosTabLabel.trim();
      }
      if (typeof parsed.notesTabVisible === 'boolean') {
        sentinelNotesVisible = parsed.notesTabVisible;
      }
      if (typeof parsed.videosTabVisible === 'boolean') {
        sentinelVideosVisible = parsed.videosTabVisible;
      }
      sentinelUpdatedAt =
        typeof sentinelMeta.updated_at === 'string' ? sentinelMeta.updated_at : undefined;
    }
  } catch {
    // Ignore sentinel read error
  }

  // 1. Dedicated google_classroom_tab_settings table (with optional visibility columns)
  let rowData: Record<string, unknown> | null = null;
  let error: { message: string; code?: string } | null = null;

  const fullAttempt = await supabase
    .from('google_classroom_tab_settings')
    .select(
      'subject_id, notes_tab_label, videos_tab_label, notes_tab_visible, videos_tab_visible, updated_at'
    )
    .eq('subject_id', subjectId)
    .maybeSingle();

  if (
    fullAttempt.error &&
    isMissingRelationOrColumn(fullAttempt.error.message, fullAttempt.error.code)
  ) {
    const legacyAttempt = await supabase
      .from('google_classroom_tab_settings')
      .select('subject_id, notes_tab_label, videos_tab_label, updated_at')
      .eq('subject_id', subjectId)
      .maybeSingle();
    rowData = (legacyAttempt.data as Record<string, unknown> | null) ?? null;
    error = legacyAttempt.error;
  } else {
    rowData = (fullAttempt.data as Record<string, unknown> | null) ?? null;
    error = fullAttempt.error;
  }

  if (error && isPermissionDeniedError(error)) {
    const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed?.session?.access_token) {
      const retry = await supabase
        .from('google_classroom_tab_settings')
        .select('subject_id, notes_tab_label, videos_tab_label, updated_at')
        .eq('subject_id', subjectId)
        .maybeSingle();
      rowData = (retry.data as Record<string, unknown> | null) ?? null;
      error = retry.error;
    }
  }

  if (!error && rowData) {
    const normalized: GoogleClassroomTabLabels = {
      subjectId,
      notesTabLabel:
        typeof rowData.notes_tab_label === 'string' && rowData.notes_tab_label.trim()
          ? rowData.notes_tab_label.trim()
          : sentinelNotesLabel || DEFAULT_NOTES_TAB_LABEL,
      videosTabLabel:
        typeof rowData.videos_tab_label === 'string' && rowData.videos_tab_label.trim()
          ? rowData.videos_tab_label.trim()
          : sentinelVideosLabel || DEFAULT_VIDEOS_TAB_LABEL,
      notesTabVisible:
        typeof rowData.notes_tab_visible === 'boolean'
          ? rowData.notes_tab_visible
          : sentinelNotesVisible !== undefined
          ? sentinelNotesVisible
          : true,
      videosTabVisible:
        typeof rowData.videos_tab_visible === 'boolean'
          ? rowData.videos_tab_visible
          : sentinelVideosVisible !== undefined
          ? sentinelVideosVisible
          : true,
      updatedAt: typeof rowData.updated_at === 'string' ? rowData.updated_at : sentinelUpdatedAt,
    };
    writeLocalTabLabels(normalized);
    return normalized;
  }

  if (sentinelNotesLabel || sentinelVideosLabel || sentinelNotesVisible !== undefined || sentinelVideosVisible !== undefined) {
    const normalized: GoogleClassroomTabLabels = {
      subjectId,
      notesTabLabel: sentinelNotesLabel || DEFAULT_NOTES_TAB_LABEL,
      videosTabLabel: sentinelVideosLabel || DEFAULT_VIDEOS_TAB_LABEL,
      notesTabVisible: sentinelNotesVisible !== false,
      videosTabVisible: sentinelVideosVisible !== false,
      updatedAt: sentinelUpdatedAt,
    };
    writeLocalTabLabels(normalized);
    return normalized;
  }

  return defaults;
}

export async function saveGoogleClassroomTabLabels(
  subjectId: string,
  notesTabLabel: string,
  videosTabLabel: string,
  visibility?: {
    notesTabVisible?: boolean;
    videosTabVisible?: boolean;
  }
): Promise<{ ok: boolean; labels: GoogleClassroomTabLabels; error?: string }> {
  const cleanNotes = notesTabLabel.trim().replace(/\s+/g, ' ');
  const cleanVideos = videosTabLabel.trim().replace(/\s+/g, ' ');
  const current = await fetchGoogleClassroomTabLabels(subjectId).catch(() => null);
  const nextNotesVisible =
    visibility?.notesTabVisible !== undefined
      ? visibility.notesTabVisible
      : current?.notesTabVisible !== false;
  const nextVideosVisible =
    visibility?.videosTabVisible !== undefined
      ? visibility.videosTabVisible
      : current?.videosTabVisible !== false;

  if (!cleanNotes || !cleanVideos) {
    return {
      ok: false,
      labels: current || {
        subjectId,
        notesTabLabel: DEFAULT_NOTES_TAB_LABEL,
        videosTabLabel: DEFAULT_VIDEOS_TAB_LABEL,
        notesTabVisible: nextNotesVisible,
        videosTabVisible: nextVideosVisible,
      },
      error: 'Both tab names cannot be empty.',
    };
  }
  if (cleanNotes.toLowerCase() === cleanVideos.toLowerCase()) {
    return {
      ok: false,
      labels: current || {
        subjectId,
        notesTabLabel: DEFAULT_NOTES_TAB_LABEL,
        videosTabLabel: DEFAULT_VIDEOS_TAB_LABEL,
        notesTabVisible: nextNotesVisible,
        videosTabVisible: nextVideosVisible,
      },
      error: 'Notes and Videos sub-tabs cannot have identical names.',
    };
  }

  const nextLabels: GoogleClassroomTabLabels = {
    subjectId,
    notesTabLabel: cleanNotes,
    videosTabLabel: cleanVideos,
    notesTabVisible: nextNotesVisible,
    videosTabVisible: nextVideosVisible,
    updatedAt: new Date().toISOString(),
  };

  writeLocalTabLabels(nextLabels);

  if (!supabase) {
    broadcastGoogleClassroomChange(subjectId);
    return { ok: true, labels: nextLabels };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      labels: nextLabels,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  const { data: authData } = await supabase.auth.getUser();

  // Always update sentinel JSON so visibility flags persist reliably even before migration 031
  const sentinelKey = `${GC_TAB_SENTINEL_PREFIX}${subjectId}`;
  const sentinelPayload = JSON.stringify({
    notesTabLabel: cleanNotes,
    videosTabLabel: cleanVideos,
    notesTabVisible: nextNotesVisible,
    videosTabVisible: nextVideosVisible,
  });
  try {
    const { data: existing } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', sentinelKey)
      .maybeSingle();

    if (existing?.id) {
      await supabase
        .from('exam_portions')
        .update({ instructions: sentinelPayload, updated_at: nextLabels.updatedAt })
        .eq('id', existing.id);
    } else {
      await supabase.from('exam_portions').insert([
        {
          subject_id: sentinelKey,
          title: 'Google Classroom Sub-Tabs',
          instructions: sentinelPayload,
          created_by: authData?.user?.id || null,
        },
      ]);
    }
  } catch {
    // Continue to table upsert
  }

  // Also sync normalized rows into public.subject_sub_tabs when migration 031 is applied
  try {
    await supabase.from('subject_sub_tabs').upsert(
      [
        {
          subject_id: subjectId,
          parent_tab_id: 'google_classroom',
          sub_tab_id: 'notes',
          label: cleanNotes,
          is_built_in: true,
          sort_order: 0,
          is_visible: nextNotesVisible,
          updated_by: authData?.user?.id || null,
          updated_at: nextLabels.updatedAt,
        },
        {
          subject_id: subjectId,
          parent_tab_id: 'google_classroom',
          sub_tab_id: 'videos',
          label: cleanVideos,
          is_built_in: true,
          sort_order: 1,
          is_visible: nextVideosVisible,
          updated_by: authData?.user?.id || null,
          updated_at: nextLabels.updatedAt,
        },
      ],
      { onConflict: 'subject_id,parent_tab_id,sub_tab_id' }
    );
  } catch {
    // Ignore before migration 031
  }

  let { error } = await supabase.from('google_classroom_tab_settings').upsert(
    {
      subject_id: subjectId,
      notes_tab_label: cleanNotes,
      videos_tab_label: cleanVideos,
      notes_tab_visible: nextNotesVisible,
      videos_tab_visible: nextVideosVisible,
      updated_by: authData?.user?.id || null,
      updated_at: nextLabels.updatedAt,
    },
    { onConflict: 'subject_id' }
  );

  if (error && isMissingRelationOrColumn(error.message, error.code)) {
    const legacy = await supabase.from('google_classroom_tab_settings').upsert(
      {
        subject_id: subjectId,
        notes_tab_label: cleanNotes,
        videos_tab_label: cleanVideos,
        updated_by: authData?.user?.id || null,
        updated_at: nextLabels.updatedAt,
      },
      { onConflict: 'subject_id' }
    );
    error = legacy.error;
  }

  if (error && isMissingRelationOrColumn(error.message, error.code)) {
    broadcastGoogleClassroomChange(subjectId);
    return { ok: true, labels: nextLabels };
  }

  if (error) {
    return {
      ok: false,
      labels: nextLabels,
      error: sanitizeErrorMessage(error.message, 'Unable to update sub-tab settings.'),
    };
  }

  broadcastGoogleClassroomChange(subjectId);
  return { ok: true, labels: nextLabels };
}

export async function fetchGoogleClassroomItems(
  subjectId: string,
  isAdmin: boolean
): Promise<{ ok: boolean; items: GoogleClassroomItem[]; error?: string }> {
  const localAll = readLocalItemsMap()[subjectId] ?? [];
  const filterForRole = (list: GoogleClassroomItem[]) =>
    isAdmin ? list : list.filter((item) => item.isPublished);

  if (!supabase) {
    return { ok: true, items: filterForRole(localAll) };
  }

  if (!isAdmin && (await isCurrentSessionBlockedStudent())) {
    return {
      ok: false,
      items: [],
      error: 'Your Account is Blocked. Please contact Admin.',
    };
  }

  return cachedFetch(`gc_items::${subjectId}::${isAdmin ? 'adm' : 'stu'}`, 25_000, async () => {
    if (!supabase) return { ok: true, items: filterForRole(localAll) };
    if (!(await ensureAuthenticatedSupabaseSession())) {
      return { ok: true, items: filterForRole(localAll) };
    }

    const runItemsQuery = async () => {
      if (!supabase) return { data: null, error: null };
      let query = supabase
        .from('google_classroom_items')
        .select('*')
        .eq('subject_id', subjectId)
        .order('created_at', { ascending: false });

      if (!isAdmin) {
        query = query.eq('is_published', true);
      }

      return query;
    };

    let { data, error } = await runItemsQuery();

    if (error && isPermissionDeniedError(error)) {
      const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: null }));
      if (refreshed?.session?.access_token) {
        const retry = await runItemsQuery();
        data = retry.data;
        error = retry.error;
      }
    }

    if (!error && Array.isArray(data)) {
      const normalized = data.map((row) =>
        normalizeDbItem(row as Record<string, unknown>)
      );
      if (isAdmin) {
        writeLocalSubjectItems(subjectId, normalized);
      }
      return { ok: true, items: filterForRole(normalized) };
    }

    // Fallback to exam_portions sentinel items if migration 019 hasn't been executed yet
    if (error && isMissingRelationOrColumn(error.message, error.code)) {
      const { data: sentinelRows, error: sErr } = await supabase
        .from('exam_portions')
        .select('*')
        .eq('subject_id', `${GC_ITEM_SENTINEL_PREFIX}${subjectId}`)
        .order('created_at', { ascending: false });

      if (!sErr && Array.isArray(sentinelRows)) {
        const parsed: GoogleClassroomItem[] = [];
        for (const row of sentinelRows as Array<Record<string, unknown>>) {
          try {
            const meta = JSON.parse(String(row.instructions || '{}')) as {
              itemType?: GoogleClassroomItemType;
              relatedTopic?: string;
              noteHtml?: string;
              linkUrl?: string;
              storageBucket?: string;
              thumbnailPath?: string | null;
              mimeType?: string;
              fileSize?: number;
              isPublished?: boolean;
            };
            const parsedTopic = parseClassroomMeta(meta.relatedTopic || '');
            const cleanNote = (typeof meta.noteHtml === 'string' ? meta.noteHtml.trim() : '') || parsedTopic.noteHtml;
            const cleanLink = sanitizeExternalUrl(meta.linkUrl) || parsedTopic.linkUrl;
            parsed.push({
              id: String(row.id || ''),
              subjectId,
              itemType: meta.itemType === 'video' ? 'video' : 'note',
              title: String(row.title || 'Untitled'),
              relatedTopic: parsedTopic.relatedTopic,
              ...(cleanNote ? { noteHtml: cleanNote } : {}),
              ...(cleanLink ? { linkUrl: cleanLink } : {}),
              filePath: String(row.file_path || ''),
              fileName: String(row.file_name || ''),
              storageBucket: meta.storageBucket || 'fyfc-files',
              thumbnailPath: meta.thumbnailPath || null,
              mimeType: meta.mimeType || '',
              fileSize: Number(meta.fileSize || 0),
              isPublished: Boolean(meta.isPublished),
              createdAt: String(row.created_at || new Date().toISOString()),
              updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
            });
          } catch {
            // Skip malformed row
          }
        }
        return { ok: true, items: filterForRole(parsed) };
      }
    }

    if (error) {
      if (isPermissionDeniedError(error)) {
        return {
          ok: true,
          items: filterForRole(localAll),
        };
      }
      return {
        ok: false,
        items: filterForRole(localAll),
        error: sanitizeErrorMessage(error.message, 'Unable to load Google Classroom items.'),
      };
    }

    return { ok: true, items: [] };
  });
}

async function resolveUploadBucketForMedia(preferVideoBucket: boolean): Promise<string | null> {
  if (!supabase) return null;
  if (preferVideoBucket) {
    // Check if dedicated private video bucket exists and is writable/listable
    const { error } = await supabase.storage
      .from(VIDEO_BUCKET)
      .list('', { limit: 1 });
    if (!error) {
      return VIDEO_BUCKET;
    }
  }
  const resolved = await resolveStorageBucket();
  return resolved.bucket || 'fyfc-files';
}

export async function uploadGoogleClassroomNotePdf(params: {
  subjectId: string;
  title: string;
  noteHtml?: string;
  linkUrl?: string;
  file?: File | null;
  isPublished: boolean;
}): Promise<{
  ok: boolean;
  item?: GoogleClassroomItem;
  compression?: PdfCompressionResult;
  error?: string;
}> {
  const cleanNote = (params.noteHtml || '').trim();
  const cleanLink = sanitizeExternalUrl(params.linkUrl);
  const encodedTopic = encodeClassroomMeta('', cleanNote, cleanLink);
  const cleanTitle =
    params.title.trim() ||
    (params.file ? params.file.name.replace(/\.pdf$/i, '').trim() : '') ||
    'Class Notes';

  if (!params.file) {
    if (!supabase) {
      const id = `local-gc-note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: GoogleClassroomItem = {
        id,
        subjectId: params.subjectId,
        itemType: 'note',
        title: cleanTitle,
        relatedTopic: '',
        ...(cleanNote ? { noteHtml: cleanNote } : {}),
        ...(cleanLink ? { linkUrl: cleanLink } : {}),
        filePath: '',
        fileName: '',
        storageBucket: 'local',
        thumbnailPath: null,
        mimeType: 'text/plain',
        fileSize: 0,
        isPublished: params.isPublished,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const existing = readLocalItemsMap()[params.subjectId] ?? [];
      writeLocalSubjectItems(params.subjectId, [item, ...existing]);
      broadcastGoogleClassroomChange(params.subjectId);
      return { ok: true, item };
    }

    return insertClassroomRecord({
      subjectId: params.subjectId,
      itemType: 'note',
      title: cleanTitle,
      relatedTopic: encodedTopic,
      filePath: '',
      fileName: '',
      storageBucket: 'fyfc-files',
      thumbnailPath: null,
      mimeType: 'text/plain',
      fileSize: 0,
      isPublished: params.isPublished,
    });
  }

  const pdfCheck = await validatePdfFile(params.file);
  if (!pdfCheck.valid) {
    return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
  }

  const compression = await compressPdfSmart(params.file, params.file.name);
  const uploadFile = compression.ok ? compression.file : params.file;

  if (!supabase) {
    const id = `local-gc-note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const fakePath = `local/gc_notes/${id}.pdf`;
    localPreviewBlobs.set(fakePath, uploadFile);
    const item: GoogleClassroomItem = {
      id,
      subjectId: params.subjectId,
      itemType: 'note',
      title: cleanTitle,
      relatedTopic: '',
      ...(cleanNote ? { noteHtml: cleanNote } : {}),
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
      filePath: fakePath,
      fileName: params.file.name,
      storageBucket: 'local',
      thumbnailPath: null,
      mimeType: 'application/pdf',
      fileSize: uploadFile.size,
      isPublished: params.isPublished,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const existing = readLocalItemsMap()[params.subjectId] ?? [];
    writeLocalSubjectItems(params.subjectId, [item, ...existing]);
    broadcastGoogleClassroomChange(params.subjectId);
    return { ok: true, item, compression };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  const bucket = await resolveUploadBucketForMedia(false);
  if (!bucket) {
    return { ok: false, error: 'File storage is currently unavailable.' };
  }

  const safeName = sanitizeStorageFileName(params.file.name, '.pdf');
  const filePath = `google-classroom/${params.subjectId}/notes/${Date.now()}_${safeName}`;

  const { error: upErr } = await supabase.storage
    .from(bucket)
    .upload(filePath, uploadFile, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (upErr) {
    return {
      ok: false,
      error: sanitizeErrorMessage(upErr.message, 'Unable to upload PDF note.'),
    };
  }

  const inserted = await insertClassroomRecord({
    subjectId: params.subjectId,
    itemType: 'note',
    title: cleanTitle,
    relatedTopic: encodedTopic,
    filePath,
    fileName: params.file.name || safeName,
    storageBucket: bucket,
    thumbnailPath: null,
    mimeType: 'application/pdf',
    fileSize: uploadFile.size,
    isPublished: params.isPublished,
  });
  return { ...inserted, compression };
}

async function uploadVideoSmart(params: {
  subjectId: string;
  file: File;
  mimeType: string;
  ts: number;
  safeName: string;
  onProgress?: (progress: VideoUploadProgress) => void;
}): Promise<{
  ok: boolean;
  filePath?: string;
  bucket?: string;
  mimeType?: string;
  fileSize?: number;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Storage is currently unavailable.' };
  }

  const bucket = await resolveUploadBucketForMedia(true);
  if (!bucket) {
    return { ok: false, error: 'Video storage is currently unavailable.' };
  }

  const normalizedMp4Name = params.safeName.replace(/\.[^.]+$/, '') + '.mp4';
  const basePath = `google-classroom/${params.subjectId}/videos/${params.ts}_${params.safeName}`;
  const optimizedTargetPath = `google-classroom/${params.subjectId}/videos/${params.ts}_${normalizedMp4Name}`;

  // Fast direct path only for already-compact standard MP4s (<= 10 MB)
  const isCompactStandardMp4 =
    params.file.size <= 10 * 1024 * 1024 &&
    params.safeName.toLowerCase().endsWith('.mp4') &&
    (!params.mimeType || params.mimeType.toLowerCase() === 'video/mp4');
  if (isCompactStandardMp4) {
    params.onProgress?.({
      stage: 'uploading',
      percent: 35,
      label: 'Uploading HD video...',
    });

    const { error: upErr } = await supabase.storage
      .from(bucket)
      .upload(basePath, params.file, {
        contentType: params.mimeType,
        cacheControl: '3600',
        upsert: false,
      });

    if (upErr) {
      return {
        ok: false,
        error: sanitizeErrorMessage(upErr.message, 'Unable to upload video file.'),
      };
    }

    params.onProgress?.({
      stage: 'saving',
      percent: 92,
      label: 'Saving video details...',
    });

    return {
      ok: true,
      filePath: basePath,
      bucket,
      mimeType: params.mimeType,
      fileSize: params.file.size,
    };
  }

  // Videos > 45 MB (e.g. 150+ MB): try server-side 720p HD optimizer first,
  // with full retry tolerance and automatic fallback to Direct Chunked HD Upload.
  const { data: sessionData } = await supabase.auth.getSession();
  const initialToken = sessionData?.session?.access_token || '';

  const getFreshToken = async (): Promise<string> => {
    if (!supabase) return initialToken;
    try {
      const { data: sess } = await supabase.auth.getSession();
      if (sess?.session?.access_token) return sess.session.access_token;
      const { data: refreshed } = await supabase.auth.refreshSession();
      return refreshed?.session?.access_token || initialToken;
    } catch {
      return initialToken;
    }
  };

  if (initialToken) {
    try {
      params.onProgress?.({
        stage: 'preparing',
        percent: 4,
        label: 'Preparing 720p HD optimization...',
      });

      const initRes = await fetch('/api/classroom/optimize-init', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${initialToken}`,
        },
        body: JSON.stringify({
          fileName: params.file.name,
          fileSize: params.file.size,
        }),
      });

      if (initRes.ok) {
        const initData = (await initRes.json()) as {
          ok?: boolean;
          jobId?: string;
          chunkSize?: number;
        };

        if (initData.ok && initData.jobId) {
          const jobId = initData.jobId;
          const chunkSize = initData.chunkSize || 16 * 1024 * 1024;
          const totalChunks = Math.ceil(params.file.size / chunkSize);
          let optimizerAbortedToFallback = false;

          for (let i = 0; i < totalChunks; i++) {
            const start = i * chunkSize;
            const end = Math.min(params.file.size, start + chunkSize);
            const slice = params.file.slice(start, end);

            let chunkUploaded = false;
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const currentToken = await getFreshToken();
                const chunkRes = await fetch(
                  `/api/classroom/optimize-chunk?jobId=${encodeURIComponent(jobId)}&index=${i}`,
                  {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/octet-stream',
                      Authorization: `Bearer ${currentToken}`,
                    },
                    body: slice,
                  }
                );

                if (chunkRes.ok) {
                  chunkUploaded = true;
                  break;
                }

                // Rate-limited, server restarted, or job lost -> switch cleanly to direct Supabase upload
                if (chunkRes.status === 404 || chunkRes.status === 429) {
                  optimizerAbortedToFallback = true;
                  break;
                }
                if (chunkRes.status === 401 && attempt < 2 && supabase) {
                  await supabase.auth.refreshSession().catch(() => null);
                }
              } catch {
                // Retry transient network drop
              }
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
              }
            }

            if (optimizerAbortedToFallback || !chunkUploaded) {
              optimizerAbortedToFallback = true;
              break;
            }

            const uploadPct = Math.round(5 + ((i + 1) / totalChunks) * 40);
            params.onProgress?.({
              stage: 'uploading',
              percent: uploadPct,
              label: `Uploading video for 720p HD optimization (${i + 1}/${totalChunks})...`,
            });
          }

          if (!optimizerAbortedToFallback) {
            let startOk = false;
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const startToken = await getFreshToken();
                const startRes = await fetch('/api/classroom/optimize-start', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${startToken}`,
                  },
                  body: JSON.stringify({
                    jobId,
                    bucket,
                    targetPath: optimizedTargetPath,
                  }),
                });
                if (startRes.ok) {
                  startOk = true;
                  break;
                }
                if (startRes.status === 404 || startRes.status === 400 || startRes.status === 429) {
                  break;
                }
              } catch {
                // Retry transient error
              }
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
              }
            }

            if (startOk) {
              const maxWaitMs = 20 * 60 * 1000;
              const startedAt = Date.now();
              let consecutivePollFailures = 0;
              let lastMappedPct = 45;
              let activePollToken = await getFreshToken();

              while (Date.now() - startedAt < maxWaitMs) {
                await new Promise((r) =>
                  setTimeout(r, consecutivePollFailures > 0 ? 4500 : 4000)
                );

                try {
                  const statusRes = await fetch(
                    `/api/classroom/optimize-status/${encodeURIComponent(jobId)}`,
                    {
                      headers: { Authorization: `Bearer ${activePollToken}` },
                    }
                  );

                  if (statusRes.status === 404 || statusRes.status === 429) {
                    // Server restarted or proxy rate limit hit -> switch cleanly to direct HD upload
                    break;
                  }

                  if (statusRes.status === 401 && supabase) {
                    activePollToken = await getFreshToken();
                    consecutivePollFailures += 1;
                    if (consecutivePollFailures >= 4) break;
                    continue;
                  }

                  if (!statusRes.ok) {
                    consecutivePollFailures += 1;
                    params.onProgress?.({
                      stage: 'optimizing',
                      percent: lastMappedPct,
                      label: 'Optimizing video to crisp 720p HD...',
                    });
                    if (consecutivePollFailures >= 8) break;
                    continue;
                  }

                  consecutivePollFailures = 0;
                  const statusJson = (await statusRes.json()) as {
                    status?: string;
                    stage?: string;
                    progressPct?: number;
                    message?: string;
                    filePath?: string;
                    bucket?: string;
                    fileSize?: number;
                    error?: string;
                  };

                  lastMappedPct = Math.min(
                    96,
                    Math.round(45 + ((statusJson.progressPct || 0) / 100) * 51)
                  );
                  params.onProgress?.({
                    stage: statusJson.stage === 'saving' ? 'saving' : 'optimizing',
                    percent: lastMappedPct,
                    label: statusJson.message || 'Optimizing video to crisp 720p HD...',
                  });

                  if (statusJson.status === 'ready' && statusJson.filePath) {
                    return {
                      ok: true,
                      filePath: statusJson.filePath,
                      bucket: statusJson.bucket || bucket,
                      mimeType: 'video/mp4',
                      fileSize: statusJson.fileSize || params.file.size,
                    };
                  }
                  if (statusJson.status === 'error') {
                    // Fall back cleanly to direct HD chunked upload instead of failing
                    break;
                  }
                } catch {
                  consecutivePollFailures += 1;
                  params.onProgress?.({
                    stage: 'optimizing',
                    percent: lastMappedPct,
                    label: 'Reconnecting to video optimizer...',
                  });
                  if (consecutivePollFailures >= 10) break;
                }
              }
            }
          }
        }
      }
    } catch {
      // Fall through seamlessly to direct chunked Supabase upload
    }
  }

  // Reliable Direct Browser Chunked Upload (<40 MB parts + manifest) straight to Supabase Storage
  // Works 100% independently of container restarts, multi-instance routing, or server load.
  const totalParts = Math.ceil(params.file.size / DIRECT_CHUNK_PART_BYTES);
  const parts: string[] = [];

  for (let i = 0; i < totalParts; i++) {
    const start = i * DIRECT_CHUNK_PART_BYTES;
    const end = Math.min(params.file.size, start + DIRECT_CHUNK_PART_BYTES);
    const partBlob = params.file.slice(start, end);
    const partPath = `${basePath}.part${String(i).padStart(3, '0')}`;

    params.onProgress?.({
      stage: 'uploading',
      percent: Math.round(10 + (i / totalParts) * 78),
      label: `Uploading HD video part ${i + 1} of ${totalParts}...`,
    });

    let lastPartErr: string | null = null;
    let uploadedPart = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error: partErr } = await supabase.storage
        .from(bucket)
        .upload(partPath, partBlob, {
          contentType: 'application/octet-stream',
          cacheControl: '3600',
          upsert: true,
        });
      if (!partErr) {
        uploadedPart = true;
        break;
      }
      lastPartErr = partErr.message;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }
    }

    if (!uploadedPart) {
      if (parts.length > 0) {
        void supabase.storage.from(bucket).remove(parts);
      }
      return {
        ok: false,
        error: sanitizeErrorMessage(lastPartErr, 'Unable to upload video file parts.'),
      };
    }
    parts.push(partPath);
  }

  const manifestPath = `${basePath}.gcmanifest.json`;
  const manifestBlob = new Blob(
    [
      JSON.stringify({
        __gc_chunked: true,
        mimeType: params.mimeType,
        totalSize: params.file.size,
        parts,
      }),
    ],
    { type: 'application/json' }
  );

  let manifestErrMsg: string | null = null;
  let manifestOk = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error: manifestErr } = await supabase.storage
      .from(bucket)
      .upload(manifestPath, manifestBlob, {
        contentType: 'application/json',
        cacheControl: '3600',
        upsert: true,
      });
    if (!manifestErr) {
      manifestOk = true;
      break;
    }
    manifestErrMsg = manifestErr.message;
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  if (!manifestOk) {
    void supabase.storage.from(bucket).remove(parts);
    return {
      ok: false,
      error: sanitizeErrorMessage(manifestErrMsg, 'Unable to save video manifest.'),
    };
  }

  params.onProgress?.({
    stage: 'saving',
    percent: 94,
    label: 'Saving video record...',
  });

  return {
    ok: true,
    filePath: manifestPath,
    bucket,
    mimeType: params.mimeType,
    fileSize: params.file.size,
  };
}

async function removeClassroomStorageAssets(
  bucket: string,
  filePath: string | null | undefined,
  thumbnailPath?: string | null
): Promise<void> {
  if (!supabase || !bucket) return;
  const targets: string[] = [];
  if (filePath) {
    targets.push(filePath);
    if (filePath.endsWith('.gcmanifest.json')) {
      try {
        const { data: blob } = await supabase.storage.from(bucket).download(filePath);
        if (blob) {
          const text = await blob.text();
          const parsed = JSON.parse(text) as { parts?: unknown };
          if (Array.isArray(parsed.parts)) {
            for (const p of parsed.parts) {
              if (typeof p === 'string' && p.trim()) {
                targets.push(p.trim());
              }
            }
          }
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }
  if (thumbnailPath) targets.push(thumbnailPath);
  if (targets.length > 0) {
    await supabase.storage.from(bucket).remove(targets);
  }
}

function stripVideoExtension(name: string): string {
  return (name || '').replace(/\.(mp4|webm|mov|m4v)$/i, '').trim();
}

export async function uploadGoogleClassroomVideo(params: {
  subjectId: string;
  title: string;
  relatedTopic: string;
  linkUrl?: string;
  file?: File | null;
  isPublished: boolean;
  onProgress?: (progress: VideoUploadProgress) => void;
}): Promise<{ ok: boolean; item?: GoogleClassroomItem; error?: string }> {
  const cleanTopic = (params.relatedTopic || '').trim();
  const cleanLink = sanitizeExternalUrl(params.linkUrl);
  const encodedTopic = encodeClassroomMeta(cleanTopic, '', cleanLink);
  const cleanTitle =
    (params.title || '').trim() ||
    (params.file ? stripVideoExtension(params.file.name) : '') ||
    cleanTopic ||
    'Classroom Video';

  if (!params.file) {
    if (!supabase) {
      const id = `local-gc-video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: GoogleClassroomItem = {
        id,
        subjectId: params.subjectId,
        itemType: 'video',
        title: cleanTitle,
        relatedTopic: cleanTopic,
        ...(cleanLink ? { linkUrl: cleanLink } : {}),
        filePath: '',
        fileName: '',
        storageBucket: 'local',
        thumbnailPath: null,
        mimeType: 'video/mp4',
        fileSize: 0,
        isPublished: params.isPublished,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const existing = readLocalItemsMap()[params.subjectId] ?? [];
      writeLocalSubjectItems(params.subjectId, [item, ...existing]);
      broadcastGoogleClassroomChange(params.subjectId);
      return { ok: true, item };
    }

    params.onProgress?.({
      stage: 'saving',
      percent: 85,
      label: 'Saving video entry...',
    });

    return insertClassroomRecord({
      subjectId: params.subjectId,
      itemType: 'video',
      title: cleanTitle,
      relatedTopic: encodedTopic,
      filePath: '',
      fileName: '',
      storageBucket: VIDEO_BUCKET,
      thumbnailPath: null,
      mimeType: 'video/mp4',
      fileSize: 0,
      isPublished: params.isPublished,
    });
  }

  const videoCheck = validateVideoFile(params.file);
  if (!videoCheck.valid) {
    return { ok: false, error: videoCheck.error || 'Invalid video file.' };
  }

  params.onProgress?.({
    stage: 'preparing',
    percent: 2,
    label: 'Capturing video preview frame...',
  });
  const thumbnailBlob = await captureVideoThumbnail(params.file);

  if (!supabase) {
    const id = `local-gc-video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const fakePath = `local/gc_videos/${id}.mp4`;
    localPreviewBlobs.set(fakePath, params.file);
    let thumbPath: string | null = null;
    if (thumbnailBlob) {
      thumbPath = `local/gc_thumbs/${id}.webp`;
      localPreviewBlobs.set(thumbPath, thumbnailBlob);
    }
    const item: GoogleClassroomItem = {
      id,
      subjectId: params.subjectId,
      itemType: 'video',
      title: cleanTitle,
      relatedTopic: cleanTopic,
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
      filePath: fakePath,
      fileName: params.file.name,
      storageBucket: 'local',
      thumbnailPath: thumbPath,
      mimeType: videoCheck.mimeType,
      fileSize: params.file.size,
      isPublished: params.isPublished,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const existing = readLocalItemsMap()[params.subjectId] ?? [];
    writeLocalSubjectItems(params.subjectId, [item, ...existing]);
    broadcastGoogleClassroomChange(params.subjectId);
    return { ok: true, item };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  const ts = Date.now();
  const safeName = sanitizeStorageFileName(params.file.name, '.mp4');

  const uploadRes = await uploadVideoSmart({
    subjectId: params.subjectId,
    file: params.file,
    mimeType: videoCheck.mimeType,
    ts,
    safeName,
    onProgress: params.onProgress,
  });

  if (!uploadRes.ok || !uploadRes.filePath || !uploadRes.bucket) {
    return {
      ok: false,
      error: uploadRes.error || 'Unable to upload video file.',
    };
  }

  let thumbnailPath: string | null = null;
  if (thumbnailBlob) {
    const isWebp = thumbnailBlob.type === 'image/webp';
    const thumbFile = `google-classroom/${params.subjectId}/thumbs/${ts}_thumb.${
      isWebp ? 'webp' : 'jpg'
    }`;
    const { error: thumbErr } = await supabase.storage
      .from(uploadRes.bucket)
      .upload(thumbFile, thumbnailBlob, {
        contentType: thumbnailBlob.type || 'image/jpeg',
        cacheControl: '86400',
        upsert: false,
      });
    if (!thumbErr) {
      thumbnailPath = thumbFile;
    }
  }

  params.onProgress?.({
    stage: 'saving',
    percent: 98,
    label: 'Publishing video record...',
  });

  return insertClassroomRecord({
    subjectId: params.subjectId,
    itemType: 'video',
    title: cleanTitle,
    relatedTopic: encodedTopic,
    filePath: uploadRes.filePath,
    fileName: params.file.name || safeName,
    storageBucket: uploadRes.bucket,
    thumbnailPath,
    mimeType: uploadRes.mimeType || videoCheck.mimeType,
    fileSize: uploadRes.fileSize || params.file.size,
    isPublished: params.isPublished,
  });
}

async function insertClassroomRecord(params: {
  subjectId: string;
  itemType: GoogleClassroomItemType;
  title: string;
  relatedTopic: string;
  filePath: string;
  fileName: string;
  storageBucket: string;
  thumbnailPath: string | null;
  mimeType: string;
  fileSize: number;
  isPublished: boolean;
}): Promise<{ ok: boolean; item?: GoogleClassroomItem; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Database unavailable.' };
  }
  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  const { data: authData } = await supabase.auth.getUser();
  let { data, error } = await supabase
    .from('google_classroom_items')
    .insert([
      {
        subject_id: params.subjectId,
        item_type: params.itemType,
        title: params.title,
        related_topic: params.relatedTopic,
        file_path: params.filePath,
        file_name: params.fileName,
        storage_bucket: params.storageBucket,
        thumbnail_path: params.thumbnailPath,
        mime_type: params.mimeType,
        file_size: params.fileSize,
        is_published: params.isPublished,
        created_by: authData?.user?.id || null,
      },
    ])
    .select('*')
    .single();

  if (error && isPermissionDeniedError(error)) {
    const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed?.session?.access_token) {
      const retry = await supabase
        .from('google_classroom_items')
        .insert([
          {
            subject_id: params.subjectId,
            item_type: params.itemType,
            title: params.title,
            related_topic: params.relatedTopic,
            file_path: params.filePath,
            file_name: params.fileName,
            storage_bucket: params.storageBucket,
            thumbnail_path: params.thumbnailPath,
            mime_type: params.mimeType,
            file_size: params.fileSize,
            is_published: params.isPublished,
            created_by: refreshed.session.user?.id || authData?.user?.id || null,
          },
        ])
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  if (!error && data) {
    broadcastGoogleClassroomChange(params.subjectId);
    return { ok: true, item: normalizeDbItem(data as Record<string, unknown>) };
  }

  if (error && isMissingRelationOrColumn(error.message, error.code)) {
    const parsedMeta = parseClassroomMeta(params.relatedTopic);
    const sentinelPayload = JSON.stringify({
      itemType: params.itemType,
      relatedTopic: parsedMeta.relatedTopic,
      ...(parsedMeta.noteHtml ? { noteHtml: parsedMeta.noteHtml } : {}),
      ...(parsedMeta.linkUrl ? { linkUrl: parsedMeta.linkUrl } : {}),
      storageBucket: params.storageBucket,
      thumbnailPath: params.thumbnailPath,
      mimeType: params.mimeType,
      fileSize: params.fileSize,
      isPublished: params.isPublished,
    });
    const { data: sData, error: sErr } = await supabase
      .from('exam_portions')
      .insert([
        {
          subject_id: `${GC_ITEM_SENTINEL_PREFIX}${params.subjectId}`,
          title: params.title,
          instructions: sentinelPayload,
          file_path: params.filePath,
          file_name: params.fileName,
          created_by: authData?.user?.id || null,
        },
      ])
      .select('*')
      .single();

    if (!sErr && sData) {
      broadcastGoogleClassroomChange(params.subjectId);
      return {
        ok: true,
        item: {
          id: String((sData as Record<string, unknown>).id || ''),
          subjectId: params.subjectId,
          itemType: params.itemType,
          title: params.title,
          relatedTopic: parsedMeta.relatedTopic,
          ...(parsedMeta.noteHtml ? { noteHtml: parsedMeta.noteHtml } : {}),
          ...(parsedMeta.linkUrl ? { linkUrl: parsedMeta.linkUrl } : {}),
          filePath: params.filePath,
          fileName: params.fileName,
          storageBucket: params.storageBucket,
          thumbnailPath: params.thumbnailPath,
          mimeType: params.mimeType,
          fileSize: params.fileSize,
          isPublished: params.isPublished,
          createdAt: String((sData as Record<string, unknown>).created_at || new Date().toISOString()),
          updatedAt: String((sData as Record<string, unknown>).updated_at || new Date().toISOString()),
        },
      };
    }
  }

  return {
    ok: false,
    error: sanitizeErrorMessage(error?.message, 'Unable to save Google Classroom item.'),
  };
}

export async function updateGoogleClassroomItem(params: {
  item: GoogleClassroomItem;
  title: string;
  relatedTopic?: string;
  noteHtml?: string;
  linkUrl?: string;
  isPublished?: boolean;
  replacementFile?: File | null;
  onProgress?: (progress: VideoUploadProgress) => void;
}): Promise<{ ok: boolean; compression?: PdfCompressionResult; error?: string }> {
  const cleanTopic =
    params.item.itemType === 'video'
      ? (params.relatedTopic ?? '').trim()
      : '';
  const cleanNote =
    params.noteHtml !== undefined
      ? params.noteHtml.trim()
      : (params.item.noteHtml || '').trim();
  const cleanLink =
    params.linkUrl !== undefined
      ? sanitizeExternalUrl(params.linkUrl)
      : sanitizeExternalUrl(params.item.linkUrl);
  const encodedTopic = encodeClassroomMeta(cleanTopic, cleanNote, cleanLink);
  const cleanTitle =
    params.title.trim() ||
    (params.replacementFile ? stripVideoExtension(params.replacementFile.name) : '') ||
    cleanTopic ||
    (params.item.itemType === 'video' ? 'Classroom Video' : 'Classroom Note');

  const nextPublished =
    typeof params.isPublished === 'boolean'
      ? params.isPublished
      : params.item.isPublished;

  let nextFilePath = params.item.filePath;
  let nextFileName = params.item.fileName;
  let nextBucket = params.item.storageBucket;
  let nextThumbnailPath = params.item.thumbnailPath;
  let nextMimeType = params.item.mimeType;
  let nextFileSize = params.item.fileSize;
  let compression: PdfCompressionResult | undefined;

  if (params.replacementFile) {
    let uploadReplacementFile = params.replacementFile;
    if (params.item.itemType === 'note') {
      const pdfCheck = await validatePdfFile(params.replacementFile);
      if (!pdfCheck.valid) {
        return { ok: false, error: pdfCheck.error || 'Invalid PDF file.' };
      }
      compression = await compressPdfSmart(params.replacementFile, params.replacementFile.name);
      if (compression.ok) {
        uploadReplacementFile = compression.file;
      }
      nextMimeType = 'application/pdf';
    } else {
      const vCheck = validateVideoFile(params.replacementFile);
      if (!vCheck.valid) {
        return { ok: false, error: vCheck.error || 'Invalid video file.' };
      }
      nextMimeType = vCheck.mimeType;
    }

    if (!supabase) {
      localPreviewBlobs.set(nextFilePath, uploadReplacementFile);
      nextFileName = params.replacementFile.name;
      nextFileSize = uploadReplacementFile.size;
      if (params.item.itemType === 'video') {
        const thumb = await captureVideoThumbnail(params.replacementFile);
        if (thumb && nextThumbnailPath) {
          localPreviewBlobs.set(nextThumbnailPath, thumb);
        }
      }
    } else {
      if (!(await ensureAuthenticatedSupabaseSession())) {
        return {
          ok: false,
          error: 'Your session has expired. Please log out and sign in again.',
        };
      }
      const ts = Date.now();
      if (params.item.itemType === 'note') {
        const bucket = await resolveUploadBucketForMedia(false);
        if (!bucket) {
          return { ok: false, error: 'Storage is currently unavailable.' };
        }
        const safeName = sanitizeStorageFileName(params.replacementFile.name, '.pdf');
        const uploadedPath = `google-classroom/${params.item.subjectId}/notes/${ts}_${safeName}`;
        const { error: upErr } = await supabase.storage
          .from(bucket)
          .upload(uploadedPath, uploadReplacementFile, {
            contentType: nextMimeType,
            cacheControl: '3600',
            upsert: false,
          });
        if (upErr) {
          return {
            ok: false,
            error: sanitizeErrorMessage(upErr.message, 'Unable to replace PDF file.'),
          };
        }

        if (params.item.filePath && params.item.storageBucket) {
          void removeClassroomStorageAssets(params.item.storageBucket, params.item.filePath);
        }

        nextFilePath = uploadedPath;
        nextFileName = params.replacementFile.name || safeName;
        nextBucket = bucket;
        nextFileSize = uploadReplacementFile.size;
      } else {
        const safeName = sanitizeStorageFileName(params.replacementFile.name, '.mp4');
        const thumb = await captureVideoThumbnail(params.replacementFile);

        const uploadRes = await uploadVideoSmart({
          subjectId: params.item.subjectId,
          file: params.replacementFile,
          mimeType: nextMimeType,
          ts,
          safeName,
          onProgress: params.onProgress,
        });
        if (!uploadRes.ok || !uploadRes.filePath || !uploadRes.bucket) {
          return {
            ok: false,
            error: uploadRes.error || 'Unable to replace video file.',
          };
        }

        if (thumb) {
          const isWebp = thumb.type === 'image/webp';
          const newThumb = `google-classroom/${params.item.subjectId}/thumbs/${ts}_thumb.${
            isWebp ? 'webp' : 'jpg'
          }`;
          const { error: thumbErr } = await supabase.storage
            .from(uploadRes.bucket)
            .upload(newThumb, thumb, {
              contentType: thumb.type || 'image/jpeg',
              cacheControl: '86400',
              upsert: false,
            });
          if (!thumbErr) {
            if (params.item.thumbnailPath) {
              void supabase.storage
                .from(params.item.storageBucket)
                .remove([params.item.thumbnailPath]);
            }
            nextThumbnailPath = newThumb;
          }
        }

        if (params.item.filePath && params.item.storageBucket) {
          void removeClassroomStorageAssets(params.item.storageBucket, params.item.filePath);
        }

        const oldBlob = videoBlobUrlCache.get(params.item.id);
        if (oldBlob && oldBlob.startsWith('blob:')) {
          URL.revokeObjectURL(oldBlob);
        }
        videoBlobUrlCache.delete(params.item.id);

        nextFilePath = uploadRes.filePath;
        nextFileName = params.replacementFile.name || safeName;
        nextBucket = uploadRes.bucket;
        nextMimeType = uploadRes.mimeType || nextMimeType;
        nextFileSize = uploadRes.fileSize || params.replacementFile.size;
      }
    }
  }

  if (!supabase) {
    const map = readLocalItemsMap();
    const list = map[params.item.subjectId] ?? [];
    writeLocalSubjectItems(
      params.item.subjectId,
      list.map((row) =>
        row.id === params.item.id
          ? {
              ...row,
              title: cleanTitle,
              relatedTopic: cleanTopic,
              noteHtml: cleanNote || undefined,
              linkUrl: cleanLink || undefined,
              isPublished: nextPublished,
              filePath: nextFilePath,
              fileName: nextFileName,
              storageBucket: nextBucket,
              thumbnailPath: nextThumbnailPath,
              mimeType: nextMimeType,
              fileSize: nextFileSize,
              updatedAt: new Date().toISOString(),
            }
          : row
      )
    );
    broadcastGoogleClassroomChange(params.item.subjectId);
    return { ok: true, compression };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  const nowIso = new Date().toISOString();
  let { error } = await supabase
    .from('google_classroom_items')
    .update({
      title: cleanTitle,
      related_topic: encodedTopic,
      is_published: nextPublished,
      file_path: nextFilePath,
      file_name: nextFileName,
      storage_bucket: nextBucket,
      thumbnail_path: nextThumbnailPath,
      mime_type: nextMimeType,
      file_size: nextFileSize,
      updated_at: nowIso,
    })
    .eq('id', params.item.id);

  if (error && isPermissionDeniedError(error)) {
    const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed?.session?.access_token) {
      const retry = await supabase
        .from('google_classroom_items')
        .update({
          title: cleanTitle,
          related_topic: encodedTopic,
          is_published: nextPublished,
          file_path: nextFilePath,
          file_name: nextFileName,
          storage_bucket: nextBucket,
          thumbnail_path: nextThumbnailPath,
          mime_type: nextMimeType,
          file_size: nextFileSize,
          updated_at: nowIso,
        })
        .eq('id', params.item.id);
      error = retry.error;
    }
  }

  if (error && isMissingRelationOrColumn(error.message, error.code)) {
    const sentinelPayload = JSON.stringify({
      itemType: params.item.itemType,
      relatedTopic: cleanTopic,
      ...(cleanNote ? { noteHtml: cleanNote } : {}),
      ...(cleanLink ? { linkUrl: cleanLink } : {}),
      storageBucket: nextBucket,
      thumbnailPath: nextThumbnailPath,
      mimeType: nextMimeType,
      fileSize: nextFileSize,
      isPublished: nextPublished,
    });
    const { error: sErr } = await supabase
      .from('exam_portions')
      .update({
        title: cleanTitle,
        instructions: sentinelPayload,
        file_path: nextFilePath,
        file_name: nextFileName,
        updated_at: nowIso,
      })
      .eq('id', params.item.id);
    if (sErr) {
      return { ok: false, error: sanitizeErrorMessage(sErr.message, 'Unable to update item.') };
    }
    broadcastGoogleClassroomChange(params.item.subjectId);
    return { ok: true, compression };
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update item.') };
  }

  broadcastGoogleClassroomChange(params.item.subjectId);
  return { ok: true, compression };
}

export async function toggleGoogleClassroomPublish(
  item: GoogleClassroomItem,
  publish: boolean
): Promise<{ ok: boolean; error?: string }> {
  return updateGoogleClassroomItem({
    item,
    title: item.title,
    relatedTopic: item.relatedTopic,
    noteHtml: item.noteHtml,
    linkUrl: item.linkUrl,
    isPublished: publish,
  });
}

export async function deleteGoogleClassroomItem(
  item: GoogleClassroomItem
): Promise<{ ok: boolean; error?: string }> {
  const cachedUrl = videoBlobUrlCache.get(item.id);
  if (cachedUrl && cachedUrl.startsWith('blob:')) {
    URL.revokeObjectURL(cachedUrl);
  }
  videoBlobUrlCache.delete(item.id);

  if (item.thumbnailPath) {
    const tUrl = thumbnailUrlCache.get(item.thumbnailPath);
    if (tUrl && tUrl.startsWith('blob:')) {
      URL.revokeObjectURL(tUrl);
    }
    thumbnailUrlCache.delete(item.thumbnailPath);
  }

  if (!supabase) {
    localPreviewBlobs.delete(item.filePath);
    if (item.thumbnailPath) localPreviewBlobs.delete(item.thumbnailPath);
    const list = readLocalItemsMap()[item.subjectId] ?? [];
    writeLocalSubjectItems(
      item.subjectId,
      list.filter((row) => row.id !== item.id)
    );
    broadcastGoogleClassroomChange(item.subjectId);
    return { ok: true };
  }

  if (!(await ensureAuthenticatedSupabaseSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  if (item.filePath && item.storageBucket) {
    await removeClassroomStorageAssets(item.storageBucket, item.filePath, item.thumbnailPath);
  }

  let { error } = await supabase
    .from('google_classroom_items')
    .delete()
    .eq('id', item.id);

  if (error && isPermissionDeniedError(error)) {
    const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed?.session?.access_token) {
      const retry = await supabase
        .from('google_classroom_items')
        .delete()
        .eq('id', item.id);
      error = retry.error;
    }
  }

  if (error && isMissingRelationOrColumn(error.message, error.code)) {
    const { error: sErr } = await supabase
      .from('exam_portions')
      .delete()
      .eq('id', item.id);
    if (sErr) {
      return { ok: false, error: sanitizeErrorMessage(sErr.message, 'Unable to delete item.') };
    }
    broadcastGoogleClassroomChange(item.subjectId);
    return { ok: true };
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete item.') };
  }

  broadcastGoogleClassroomChange(item.subjectId);
  return { ok: true };
}

/**
 * Resolves a protected thumbnail preview image URL (private bucket blob URL cached in memory).
 */
export async function resolveClassroomThumbnailUrl(
  item: GoogleClassroomItem
): Promise<string | null> {
  if (!item.thumbnailPath) return null;
  const cached = thumbnailUrlCache.get(item.thumbnailPath);
  if (cached) return cached;

  const localBlob = localPreviewBlobs.get(item.thumbnailPath);
  if (localBlob) {
    const url = URL.createObjectURL(localBlob);
    thumbnailUrlCache.set(item.thumbnailPath, url);
    return url;
  }

  if (!supabase) return null;
  if (!(await ensureAuthenticatedSupabaseSession())) return null;
  if (await isCurrentSessionBlockedStudent()) return null;

  const buckets = Array.from(
    new Set([item.storageBucket, ...CANDIDATE_MEDIA_BUCKETS].filter(Boolean))
  );
  for (const bucket of buckets) {
    try {
      const { data: blob, error } = await supabase.storage
        .from(bucket)
        .download(item.thumbnailPath);
      if (!error && blob && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        thumbnailUrlCache.set(item.thumbnailPath, url);
        return url;
      }
    } catch {
      // Try next bucket
    }
  }
  return null;
}

/**
 * Resolves a protected PDF note view URL (in-memory blob / short-lived signed URL).
 */
export async function getClassroomNoteViewUrl(
  item: GoogleClassroomItem,
  options?: { bypassCache?: boolean }
): Promise<{ url: string | null; error?: string }> {
  const localBlob = localPreviewBlobs.get(item.filePath);
  if (localBlob) {
    return { url: URL.createObjectURL(localBlob) };
  }
  if (!supabase) {
    return { url: null, error: 'File service is currently unavailable.' };
  }
  if (!(await ensureAuthenticatedSupabaseSession())) {
    return { url: null, error: 'Your session has expired. Please log out and sign in again.' };
  }
  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }
  return resolveReliableStorageViewUrl({
    client: supabase,
    filePath: item.filePath,
    candidateBuckets: [item.storageBucket, ...CANDIDATE_MEDIA_BUCKETS],
    bypassCache: options?.bypassCache,
  });
}

async function fetchStorageObjectBytes(params: {
  accessToken: string;
  buckets: string[];
  objectPath: string;
  expectedTotalBytes?: number;
  onBytes?: (deltaBytes: number) => void;
}): Promise<{ buffer: ArrayBuffer | null; resolvedBucket: string | null }> {
  if (!supabase) return { buffer: null, resolvedBucket: null };

  const isOpaqueBinaryObject =
    /\.part\d{3}$/i.test(params.objectPath) ||
    params.objectPath.endsWith('.gcmanifest.json');

  const tryDirectStorageDownload = async (): Promise<{
    buffer: ArrayBuffer | null;
    resolvedBucket: string | null;
  }> => {
    if (!supabase) return { buffer: null, resolvedBucket: null };
    for (const bucket of params.buckets) {
      try {
        const { data: blob, error } = await supabase.storage
          .from(bucket)
          .download(params.objectPath);
        if (!error && blob && blob.size > 0) {
          const buf = await blob.arrayBuffer();
          params.onBytes?.(buf.byteLength);
          return { buffer: buf, resolvedBucket: bucket };
        }
      } catch {
        // Try next bucket
      }
    }
    return { buffer: null, resolvedBucket: null };
  };

  // Opaque binary chunks (.partXXX / .gcmanifest.json) already use application/octet-stream
  // so downloading straight from Supabase Storage CDN avoids app-proxy rate limits completely
  // while keeping zero video MIME/URL exposure to IDM or DOM.
  if (isOpaqueBinaryObject) {
    const directRes = await tryDirectStorageDownload();
    if (directRes.buffer) return directRes;
  }

  // Single MP4 files: stream via POST /api/classroom/stream-chunk (application/octet-stream)
  if (params.accessToken) {
    for (const bucket of params.buckets) {
      try {
        const resp = await fetch('/api/classroom/stream-chunk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.accessToken}`,
          },
          body: JSON.stringify({
            bucket,
            path: params.objectPath,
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
            params.onBytes?.(value.byteLength);
          }
        }

        if (total > 0) {
          const merged = new Uint8Array(total);
          let offset = 0;
          for (const c of chunks) {
            merged.set(c, offset);
            offset += c.byteLength;
          }
          return { buffer: merged.buffer, resolvedBucket: bucket };
        }
      } catch {
        // Fall through to SDK download
      }
    }
  }

  // Fallback: Authenticated Supabase Storage download into memory blob
  return tryDirectStorageDownload();
}

/**
 * Streams a Google Classroom video exclusively into an in-memory `blob:` URL so the
 * real storage URL is NEVER exposed in `<video src>`, DOM attributes, Inspect Element,
 * browser extensions, or IDM. Supports both single optimized 720p MP4s and multi-part chunked streams.
 */
export async function resolveClassroomVideoStreamBlobUrl(
  item: GoogleClassroomItem,
  onProgress?: (percent: number) => void
): Promise<{ url: string | null; error?: string }> {
  if (!item.filePath) {
    return { url: null, error: 'Video file not found.' };
  }

  if (await isCurrentSessionBlockedStudent()) {
    return { url: null, error: 'Your Account is Blocked. Please contact Admin.' };
  }

  const existingUrl = videoBlobUrlCache.get(item.id);
  if (existingUrl) {
    onProgress?.(100);
    return { url: existingUrl };
  }

  const localBlob = localPreviewBlobs.get(item.filePath);
  if (localBlob) {
    const objUrl = URL.createObjectURL(localBlob);
    videoBlobUrlCache.set(item.id, objUrl);
    onProgress?.(100);
    return { url: objUrl };
  }

  const inFlight = inFlightVideoLoads.get(item.id);
  if (inFlight) return inFlight;

  const work = (async (): Promise<{ url: string | null; error?: string }> => {
    try {
      if (!supabase) {
        return { url: null, error: 'Video service is currently unavailable.' };
      }
      if (!(await ensureAuthenticatedSupabaseSession())) {
        return { url: null, error: 'Your session has expired. Please log out and sign in again.' };
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token || '';
      const buckets = Array.from(
        new Set([item.storageBucket, ...CANDIDATE_MEDIA_BUCKETS].filter(Boolean))
      );
      const mimeType = item.mimeType || 'video/mp4';

      // Multi-part chunked stream manifest (.gcmanifest.json)
      if (item.filePath.endsWith('.gcmanifest.json')) {
        const manifestRes = await fetchStorageObjectBytes({
          accessToken,
          buckets,
          objectPath: item.filePath,
        });
        if (!manifestRes.buffer) {
          return {
            url: null,
            error: 'Unable to load video stream right now. Please try again.',
          };
        }

        let manifest: {
          __gc_chunked?: boolean;
          mimeType?: string;
          totalSize?: number;
          parts?: string[];
        };
        try {
          const text = new TextDecoder().decode(manifestRes.buffer);
          manifest = JSON.parse(text) as typeof manifest;
        } catch {
          return { url: null, error: 'Invalid video stream manifest.' };
        }

        const parts = Array.isArray(manifest.parts) ? manifest.parts : [];
        if (parts.length === 0) {
          return { url: null, error: 'Video stream contains no playable segments.' };
        }

        const partBuckets = manifestRes.resolvedBucket
          ? [manifestRes.resolvedBucket, ...buckets.filter((b) => b !== manifestRes.resolvedBucket)]
          : buckets;

        const totalSize = Number(manifest.totalSize || item.fileSize || 0);
        let loadedBytes = 0;
        const partBuffers: ArrayBuffer[] = [];

        for (const partPath of parts) {
          const partRes = await fetchStorageObjectBytes({
            accessToken,
            buckets: partBuckets,
            objectPath: partPath,
            onBytes: (delta) => {
              loadedBytes += delta;
              if (totalSize > 0) {
                onProgress?.(Math.min(99, Math.round((loadedBytes / totalSize) * 100)));
              }
            },
          });
          if (!partRes.buffer) {
            return {
              url: null,
              error: 'Unable to load full video stream. Please check your internet and retry.',
            };
          }
          partBuffers.push(partRes.buffer);
        }

        const videoBlob = new Blob(partBuffers, {
          type: manifest.mimeType || mimeType,
        });
        const objUrl = URL.createObjectURL(videoBlob);
        videoBlobUrlCache.set(item.id, objUrl);
        onProgress?.(100);
        return { url: objUrl };
      }

      // Single-file optimized MP4 stream
      let loadedBytes = 0;
      const totalExpected = Number(item.fileSize || 0);
      const singleRes = await fetchStorageObjectBytes({
        accessToken,
        buckets,
        objectPath: item.filePath,
        expectedTotalBytes: totalExpected,
        onBytes: (delta) => {
          loadedBytes += delta;
          if (totalExpected > 0) {
            onProgress?.(Math.min(99, Math.round((loadedBytes / totalExpected) * 100)));
          }
        },
      });

      if (singleRes.buffer) {
        const videoBlob = new Blob([singleRes.buffer], { type: mimeType });
        const objUrl = URL.createObjectURL(videoBlob);
        videoBlobUrlCache.set(item.id, objUrl);
        onProgress?.(100);
        return { url: objUrl };
      }

      return {
        url: null,
        error: 'Unable to load video stream right now. Please try again.',
      };
    } finally {
      inFlightVideoLoads.delete(item.id);
    }
  })();

  inFlightVideoLoads.set(item.id, work);
  return work;
}
