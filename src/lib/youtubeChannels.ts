import { supabase } from './supabase';
import { isCurrentSessionAdmin } from './blockedStudents';
import { sanitizeErrorMessage } from './errorUtils';

export interface SubjectYoutubeChannel {
  id: string;
  subjectId: string;
  channelName: string;
  channelUrl: string;
  isVisible: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const YOUTUBE_SENTINEL_SUBJECT = '__youtube_channels__';
const LOCAL_KEY_PREFIX = 'fyjc_subject_youtube_channels_v1_';
const EVENT_NAME = 'fyjc-youtube-channels-changed';
const CHANNEL_NAME = 'fyjc_youtube_channels_updates';

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'studio.youtube.com',
  'youtu.be',
]);

function isMissingTableError(message?: string, code?: string): boolean {
  const lower = (message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    lower.includes('does not exist') ||
    lower.includes('schema cache')
  );
}

/**
 * Validates and normalizes a YouTube channel URL (accepts with or without https://).
 */
export function validateYoutubeChannelUrl(raw: string): {
  valid: boolean;
  url: string;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, url: '', error: 'Please enter a YouTube Channel link.' };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        url: '',
        error: 'Please enter a valid YouTube link.',
      };
    }
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YOUTUBE_HOSTS.has(host) && !host.endsWith('.youtube.com')) {
      return {
        valid: false,
        url: '',
        error: 'Please enter a valid YouTube channel link (youtube.com or youtu.be).',
      };
    }
    parsed.protocol = 'https:';
    return { valid: true, url: parsed.toString() };
  } catch {
    return {
      valid: false,
      url: '',
      error: 'Please enter a valid YouTube channel link.',
    };
  }
}

/**
 * Builds native YouTube App deep link URI for Android/iOS without exposing raw URL in DOM.
 */
function buildYoutubeAppUri(safeHttpsUrl: string): {
  androidIntent: string;
  iosScheme: string;
  webFallback: string;
} {
  const parsed = new URL(safeHttpsUrl);
  const rawHost = parsed.hostname.toLowerCase();
  const normalizedHost = rawHost === 'youtu.be' ? 'www.youtube.com' : rawHost;
  const normalizedPath =
    rawHost === 'youtu.be'
      ? `/watch?v=${parsed.pathname.replace(/^\/+/, '')}`
      : `${parsed.pathname}${parsed.search}`;

  return {
    androidIntent: `intent://${normalizedHost}${normalizedPath}#Intent;package=com.google.android.youtube;scheme=https;end`,
    iosScheme: `youtube://${normalizedHost}${normalizedPath}`,
    webFallback: safeHttpsUrl,
  };
}

function triggerHiddenNavigation(uri: string, target: '_top' | '_blank' = '_top'): void {
  const link = document.createElement('a');
  link.href = uri;
  link.target = target;
  link.rel = 'noopener noreferrer nofollow';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Redirects directly to the Teacher's YouTube Channel inside the native YouTube App
 * on mobile/tablet (Android Intent / iOS youtube:// scheme), without rendering the URL
 * in the DOM or using window.open.
 */
export function openYoutubeChannelInApp(rawUrl: string): { ok: boolean; error?: string } {
  const checked = validateYoutubeChannelUrl(rawUrl);
  if (!checked.valid) {
    return { ok: false, error: checked.error || 'Invalid YouTube channel link.' };
  }

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { ok: false, error: 'Unable to launch YouTube app.' };
  }

  const { androidIntent, iosScheme, webFallback } = buildYoutubeAppUri(checked.url);
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isAndroid) {
    triggerHiddenNavigation(androidIntent, '_top');
    return { ok: true };
  }

  if (isIOS) {
    triggerHiddenNavigation(iosScheme, '_top');
    return { ok: true };
  }

  // Desktop / Laptop: launch via YouTube scheme first or channel URL directly
  triggerHiddenNavigation(webFallback, '_blank');
  return { ok: true };
}

function readLocalCache(subjectId: string): SubjectYoutubeChannel[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${LOCAL_KEY_PREFIX}${subjectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeChannels(parsed, subjectId) : [];
  } catch {
    return [];
  }
}

function writeLocalCache(subjectId: string, channels: SubjectYoutubeChannel[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_KEY_PREFIX}${subjectId}`, JSON.stringify(channels));
  } catch {
    // Ignore quota errors
  }
}

function normalizeChannels(raw: unknown[], subjectId: string): SubjectYoutubeChannel[] {
  const list: SubjectYoutubeChannel[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const row = raw[i];
    if (!row || typeof row !== 'object') continue;
    const rec = row as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const channelName =
      typeof rec.channel_name === 'string'
        ? rec.channel_name.trim()
        : typeof rec.channelName === 'string'
        ? rec.channelName.trim()
        : '';
    const channelUrl =
      typeof rec.channel_url === 'string'
        ? rec.channel_url.trim()
        : typeof rec.channelUrl === 'string'
        ? rec.channelUrl.trim()
        : '';
    if (!id || !channelName || !channelUrl) continue;

    const isVisible =
      typeof rec.is_visible === 'boolean'
        ? rec.is_visible
        : typeof rec.isVisible === 'boolean'
        ? rec.isVisible
        : true;
    const sortOrder =
      typeof rec.sort_order === 'number' && Number.isFinite(rec.sort_order)
        ? rec.sort_order
        : typeof rec.sortOrder === 'number' && Number.isFinite(rec.sortOrder)
        ? rec.sortOrder
        : i;
    const nowIso = new Date().toISOString();
    list.push({
      id,
      subjectId:
        typeof rec.subject_id === 'string' && rec.subject_id.trim()
          ? rec.subject_id.trim()
          : typeof rec.subjectId === 'string' && rec.subjectId.trim()
          ? rec.subjectId.trim()
          : subjectId,
      channelName,
      channelUrl,
      isVisible,
      sortOrder,
      createdAt:
        typeof rec.created_at === 'string'
          ? rec.created_at
          : typeof rec.createdAt === 'string'
          ? rec.createdAt
          : nowIso,
      updatedAt:
        typeof rec.updated_at === 'string'
          ? rec.updated_at
          : typeof rec.updatedAt === 'string'
          ? rec.updatedAt
          : nowIso,
    });
  }
  list.sort((a, b) => a.sortOrder - b.sortOrder || Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return list;
}

function broadcastChange(subjectId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { subjectId } }));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ subjectId, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore
    }
  }
}

function makeClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `yt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function readFallbackSentinel(subjectId: string): Promise<SubjectYoutubeChannel[]> {
  if (!supabase) return readLocalCache(subjectId);
  try {
    const { data, error } = await supabase
      .from('exam_portions')
      .select('id, instructions')
      .eq('subject_id', YOUTUBE_SENTINEL_SUBJECT)
      .eq('title', subjectId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) {
      return readLocalCache(subjectId);
    }
    const raw = typeof data[0].instructions === 'string' ? data[0].instructions.trim() : '';
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed) ? normalizeChannels(parsed, subjectId) : [];
    writeLocalCache(subjectId, list);
    return list;
  } catch {
    return readLocalCache(subjectId);
  }
}

async function writeFallbackSentinel(
  subjectId: string,
  channels: SubjectYoutubeChannel[]
): Promise<{ ok: boolean; error?: string }> {
  writeLocalCache(subjectId, channels);
  if (!supabase) return { ok: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { ok: true };

    const payload = JSON.stringify(channels);
    const nowIso = new Date().toISOString();
    const { data: existing } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', YOUTUBE_SENTINEL_SUBJECT)
      .eq('title', subjectId)
      .order('updated_at', { ascending: false });

    const existingIds = Array.isArray(existing)
      ? existing.map((r) => String(r.id)).filter(Boolean)
      : [];

    if (existingIds.length > 0) {
      const { error } = await supabase
        .from('exam_portions')
        .update({ instructions: payload, updated_at: nowIso })
        .eq('id', existingIds[0]);
      if (error) {
        return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save YouTube channel.') };
      }
      if (existingIds.length > 1) {
        await supabase.from('exam_portions').delete().in('id', existingIds.slice(1));
      }
      return { ok: true };
    }

    const { error } = await supabase.from('exam_portions').insert([
      {
        subject_id: YOUTUBE_SENTINEL_SUBJECT,
        title: subjectId,
        instructions: payload,
        created_by: userId,
      },
    ]);
    if (error) {
      return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save YouTube channel.') };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(err instanceof Error ? err.message : undefined, 'Unable to save YouTube channel.'),
    };
  }
}

export async function fetchSubjectYoutubeChannels(
  subjectId: string,
  options?: { isAdmin?: boolean }
): Promise<{ ok: boolean; channels: SubjectYoutubeChannel[]; error?: string }> {
  const isAdmin = Boolean(options?.isAdmin);
  const filterVisible = (list: SubjectYoutubeChannel[]) =>
    isAdmin ? list : list.filter((c) => c.isVisible);

  if (!supabase) {
    return { ok: true, channels: filterVisible(readLocalCache(subjectId)) };
  }

  try {
    let query = supabase
      .from('subject_youtube_channels')
      .select('id, subject_id, channel_name, channel_url, is_visible, sort_order, created_at, updated_at')
      .eq('subject_id', subjectId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!isAdmin) {
      query = query.eq('is_visible', true);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error.message, (error as { code?: string }).code)) {
        const fallback = await readFallbackSentinel(subjectId);
        return { ok: true, channels: filterVisible(fallback) };
      }
      return {
        ok: false,
        channels: filterVisible(readLocalCache(subjectId)),
        error: sanitizeErrorMessage(error.message, 'Unable to load YouTube channels.'),
      };
    }

    const normalized = normalizeChannels(Array.isArray(data) ? data : [], subjectId);
    if (isAdmin) {
      writeLocalCache(subjectId, normalized);
    }
    return { ok: true, channels: filterVisible(normalized) };
  } catch {
    const fallback = await readFallbackSentinel(subjectId);
    return { ok: true, channels: filterVisible(fallback) };
  }
}

export async function addSubjectYoutubeChannel(params: {
  subjectId: string;
  channelName: string;
  channelUrl: string;
  isVisible?: boolean;
}): Promise<{ ok: boolean; channels?: SubjectYoutubeChannel[]; error?: string }> {
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Only Admins can add YouTube channels.' };
  }
  const cleanName = params.channelName.trim();
  if (!cleanName) {
    return { ok: false, error: 'Please enter a YouTube Channel Name.' };
  }
  const urlCheck = validateYoutubeChannelUrl(params.channelUrl);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error };
  }

  const isVisible = params.isVisible ?? true;
  const currentRes = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
  const nextOrder = currentRes.channels.length;
  const nowIso = new Date().toISOString();

  if (supabase) {
    const { data: sess } = await supabase.auth.getSession();
    const userId = sess?.session?.user?.id ?? null;

    const { error } = await supabase.from('subject_youtube_channels').insert([
      {
        subject_id: params.subjectId,
        channel_name: cleanName,
        channel_url: urlCheck.url,
        is_visible: isVisible,
        sort_order: nextOrder,
        created_by: userId,
        updated_at: nowIso,
      },
    ]);

    if (!error) {
      broadcastChange(params.subjectId);
      const refreshed = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
      return { ok: true, channels: refreshed.channels };
    }

    if (!isMissingTableError(error.message, (error as { code?: string }).code)) {
      return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to add YouTube channel.') };
    }
  }

  const nextItem: SubjectYoutubeChannel = {
    id: makeClientUuid(),
    subjectId: params.subjectId,
    channelName: cleanName,
    channelUrl: urlCheck.url,
    isVisible,
    sortOrder: nextOrder,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const updated = [...currentRes.channels, nextItem];
  const saved = await writeFallbackSentinel(params.subjectId, updated);
  if (!saved.ok) return { ok: false, error: saved.error };
  broadcastChange(params.subjectId);
  return { ok: true, channels: updated };
}

export async function updateSubjectYoutubeChannel(params: {
  subjectId: string;
  id: string;
  channelName: string;
  channelUrl: string;
  isVisible?: boolean;
}): Promise<{ ok: boolean; channels?: SubjectYoutubeChannel[]; error?: string }> {
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Only Admins can edit YouTube channels.' };
  }
  const cleanName = params.channelName.trim();
  if (!cleanName) {
    return { ok: false, error: 'Please enter a YouTube Channel Name.' };
  }
  const urlCheck = validateYoutubeChannelUrl(params.channelUrl);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error };
  }

  const nowIso = new Date().toISOString();
  if (supabase) {
    const updatePayload: Record<string, unknown> = {
      channel_name: cleanName,
      channel_url: urlCheck.url,
      updated_at: nowIso,
    };
    if (typeof params.isVisible === 'boolean') {
      updatePayload.is_visible = params.isVisible;
    }

    const { error } = await supabase
      .from('subject_youtube_channels')
      .update(updatePayload)
      .eq('id', params.id)
      .eq('subject_id', params.subjectId);

    if (!error) {
      broadcastChange(params.subjectId);
      const refreshed = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
      return { ok: true, channels: refreshed.channels };
    }

    if (!isMissingTableError(error.message, (error as { code?: string }).code)) {
      return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update YouTube channel.') };
    }
  }

  const currentRes = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
  const updated = currentRes.channels.map((item) =>
    item.id === params.id
      ? {
          ...item,
          channelName: cleanName,
          channelUrl: urlCheck.url,
          isVisible: typeof params.isVisible === 'boolean' ? params.isVisible : item.isVisible,
          updatedAt: nowIso,
        }
      : item
  );
  const saved = await writeFallbackSentinel(params.subjectId, updated);
  if (!saved.ok) return { ok: false, error: saved.error };
  broadcastChange(params.subjectId);
  return { ok: true, channels: updated };
}

export async function toggleSubjectYoutubeChannelVisibility(params: {
  subjectId: string;
  id: string;
  isVisible: boolean;
}): Promise<{ ok: boolean; channels?: SubjectYoutubeChannel[]; error?: string }> {
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Only Admins can change channel visibility.' };
  }
  const nowIso = new Date().toISOString();

  if (supabase) {
    const { error } = await supabase
      .from('subject_youtube_channels')
      .update({ is_visible: params.isVisible, updated_at: nowIso })
      .eq('id', params.id)
      .eq('subject_id', params.subjectId);

    if (!error) {
      broadcastChange(params.subjectId);
      const refreshed = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
      return { ok: true, channels: refreshed.channels };
    }

    if (!isMissingTableError(error.message, (error as { code?: string }).code)) {
      return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update visibility.') };
    }
  }

  const currentRes = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
  const updated = currentRes.channels.map((item) =>
    item.id === params.id ? { ...item, isVisible: params.isVisible, updatedAt: nowIso } : item
  );
  const saved = await writeFallbackSentinel(params.subjectId, updated);
  if (!saved.ok) return { ok: false, error: saved.error };
  broadcastChange(params.subjectId);
  return { ok: true, channels: updated };
}

export async function deleteSubjectYoutubeChannel(params: {
  subjectId: string;
  id: string;
}): Promise<{ ok: boolean; channels?: SubjectYoutubeChannel[]; error?: string }> {
  if (!(await isCurrentSessionAdmin())) {
    return { ok: false, error: 'Only Admins can delete YouTube channels.' };
  }

  if (supabase) {
    const { error } = await supabase
      .from('subject_youtube_channels')
      .delete()
      .eq('id', params.id)
      .eq('subject_id', params.subjectId);

    if (!error) {
      broadcastChange(params.subjectId);
      const refreshed = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
      return { ok: true, channels: refreshed.channels };
    }

    if (!isMissingTableError(error.message, (error as { code?: string }).code)) {
      return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete YouTube channel.') };
    }
  }

  const currentRes = await fetchSubjectYoutubeChannels(params.subjectId, { isAdmin: true });
  const updated = currentRes.channels.filter((item) => item.id !== params.id);
  const saved = await writeFallbackSentinel(params.subjectId, updated);
  if (!saved.ok) return { ok: false, error: saved.error };
  broadcastChange(params.subjectId);
  return { ok: true, channels: updated };
}

export function subscribeSubjectYoutubeChannels(
  subjectId: string,
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let active = true;
  let timer: number | null = null;
  const trigger = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      if (active) onUpdate();
    }, 150);
  };

  const handleEvent = (e: Event) => {
    const ce = e as CustomEvent<{ subjectId?: string }>;
    if (!ce.detail?.subjectId || ce.detail.subjectId === subjectId) trigger();
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === `${LOCAL_KEY_PREFIX}${subjectId}`) trigger();
  };

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev) => {
        const d = ev.data as { subjectId?: string } | null;
        if (!d?.subjectId || d.subjectId === subjectId) trigger();
      };
    } catch {
      ch = null;
    }
  }

  let rt: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    const client = supabase;
    rt = client
      .channel(`yt-channels-rt-${subjectId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subject_youtube_channels' },
        trigger
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exam_portions',
          filter: `subject_id=eq.${YOUTUBE_SENTINEL_SUBJECT}`,
        },
        trigger
      )
      .subscribe();
  }

  window.addEventListener(EVENT_NAME, handleEvent as EventListener);
  window.addEventListener('storage', handleStorage);

  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(EVENT_NAME, handleEvent as EventListener);
    window.removeEventListener('storage', handleStorage);
    if (ch) {
      try {
        ch.close();
      } catch {
        // Ignore
      }
    }
    if (rt && supabase) {
      void supabase.removeChannel(rt);
    }
  };
}
