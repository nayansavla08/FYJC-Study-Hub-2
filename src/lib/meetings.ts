import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import {
  claimActiveDeviceSession,
  clearMeetingActiveSessions,
  CONCURRENT_LOGIN_ERROR,
  formatLockedDisplayName,
  getClientDeviceId,
  getFormattedClientDeviceInfo,
  isDuplicateNameErrorMessage,
  PROFILE_INCOMPLETE_ERROR,
} from './activeSession';

export type MeetingStatus = 'upcoming' | 'live' | 'ended';
export type ParticipantStatus = 'lobby' | 'approved' | 'rejected' | 'joined' | 'left' | 'kicked';
export type JoinRequestStatus = 'pending' | 'accepted' | 'rejected' | 'superseded';
export type RaiseHandStatus = 'raised' | 'allowed' | 'lowered';

export const MAX_MEETING_DURATION_MINUTES = 60;
export const MEETING_WARNING_SECONDS = 5 * 60;
export const MAX_MEETING_PARTICIPANTS = 150;
export const PARTICIPANT_WARNING_THRESHOLD = 140;

export interface JoinRequestRecord {
  id: string;
  meetingId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  deviceId?: string;
  deviceInfo?: string;
  status: JoinRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingSettings {
  id: string;
  tabName: string;
  isPublished: boolean;
  updatedAt?: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  subject: string;
  meetingDate: string; // YYYY-MM-DD
  startTime: string;   // HH:MM:SS or HH:MM
  endTime: string;     // HH:MM:SS or HH:MM
  description: string;
  status: MeetingStatus;
  chatDisabled: boolean;
  isRecording: boolean;
  roomName: string;
  startedAt: string | null;
  endedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingInstructionRecord {
  id: string;
  meetingId: string | null;
  title: string;
  content: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingParticipantRecord {
  id: string;
  meetingId: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  deviceId?: string;
  deviceInfo?: string;
  status: ParticipantStatus;
  micMuted: boolean;
  videoOff: boolean;
  canSpeak: boolean;
  requestedAt: string;
  approvedAt: string | null;
  joinedAt: string | null;
  leftAt: string | null;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  meetingId: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  deviceId?: string;
  deviceInfo?: string;
  status: 'present' | 'left' | 'removed';
  joinedAt: string;
  leftAt: string | null;
  durationSeconds: number;
}

export interface MeetingChatMessage {
  id: string;
  meetingId: string;
  userId?: string;
  senderName: string;
  senderRole: 'admin' | 'super_admin' | 'student';
  content: string;
  isDeleted?: boolean;
  createdAt: string;
}

export interface PrivateMeetingMessage {
  id: string;
  meetingId: string;
  senderId: string;
  receiverId: string | null;
  senderName: string;
  senderRole: 'admin' | 'super_admin' | 'student';
  isAnnouncement: boolean;
  message: string;
  timestamp: string;
  localStatus?: 'sending' | 'retrying' | 'sent' | 'failed';
  clientTempId?: string;
}

export interface RaiseHandRecord {
  id: string;
  meetingId: string;
  userId: string;
  studentName: string;
  status: RaiseHandStatus;
  raisedAt: string;
  resolvedAt: string | null;
}

export interface RecordingRecord {
  id: string;
  meetingId: string;
  title: string;
  storageBucket: string;
  storagePath: string;
  durationSeconds: number;
  fileSizeBytes: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingAuditLogRecord {
  id: string;
  meetingId: string | null;
  actorRole: string;
  actorName: string;
  action: string;
  targetUserId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

const DEFAULT_SETTINGS: MeetingSettings = {
  id: 'default',
  tabName: 'Meeting',
  isPublished: false,
};

const MEETING_SETTINGS_EVENT = 'fyjc-meeting-settings-changed';
export const MEETING_RECORDINGS_BUCKET = 'meeting-recordings';

export function sanitizePlainText(input: string, maxLen = 600): string {
  return String(input || '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:/gi, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function formatMeetingTime(timeStr: string): string {
  const parts = String(timeStr || '').split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1] || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatMeetingDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatElapsedTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseTimeToMinutes(timeStr: string): number | null {
  const parts = String(timeStr || '').trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function clampMeetingEndTime(
  startTime: string,
  endTime: string
): { clampedEndTime: string; exceeded: boolean; invalid: boolean } {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null) {
    return { clampedEndTime: endTime, exceeded: false, invalid: true };
  }
  if (endMin <= startMin) {
    return { clampedEndTime: endTime, exceeded: false, invalid: true };
  }
  if (endMin - startMin > MAX_MEETING_DURATION_MINUTES) {
    return {
      clampedEndTime: formatMinutesToTime(startMin + MAX_MEETING_DURATION_MINUTES),
      exceeded: true,
      invalid: false,
    };
  }
  return {
    clampedEndTime: formatMinutesToTime(endMin),
    exceeded: false,
    invalid: false,
  };
}

export function computeEffectiveMeetingStatus(meeting: MeetingRecord): MeetingStatus {
  if (meeting.status === 'live') return 'live';
  if (meeting.status === 'ended') return 'ended';
  try {
    const endDt = new Date(`${meeting.meetingDate}T${meeting.endTime}`);
    if (!Number.isNaN(endDt.getTime()) && endDt.getTime() < Date.now() - 3600_000) {
      return 'ended';
    }
  } catch {
    // Keep stored status
  }
  return meeting.status;
}

export function playAdminChime(kind: 'join' | 'hand' = 'join'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'hand' ? 784 : 587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(kind === 'hand' ? 1046.5 : 880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    window.setTimeout(() => void ctx.close().catch(() => undefined), 500);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export function isMeetingSchemaMissingError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

async function getBearerToken(): Promise<string> {
  if (!supabase) return '';
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data.session?.access_token) {
      return data.session.access_token;
    }
    const refreshed = await supabase.auth.refreshSession();
    return refreshed.data.session?.access_token || '';
  } catch {
    return '';
  }
}

async function meetingApiFetch<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; data?: T; error?: string; status?: number }> {
  const token = await getBearerToken();
  if (!token) {
    return { ok: false, error: 'Please sign in again to continue.', status: 401 };
  }
  try {
    const res = await fetch(path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
    if (!res.ok || json.ok === false) {
      return {
        ok: false,
        error: json.error || 'Connection interrupted. Retrying...',
        status: res.status,
      };
    }
    return { ok: true, data: json, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Connection interrupted. Retrying...'
      ),
    };
  }
}

// =========================================================================
// Fast In-Memory Cache + In-Flight Deduplication (Instant Tab Switches)
// =========================================================================
const SETTINGS_CACHE_TTL_MS = 60_000;
const MEETINGS_CACHE_TTL_MS = 30_000;
const INSTRUCTIONS_CACHE_TTL_MS = 60_000;
const PROFILE_CACHE_TTL_MS = 120_000;

let cachedSettingsEntry: { at: number; value: { ok: boolean; settings: MeetingSettings; schemaMissing?: boolean } } | null = null;
let inflightSettingsPromise: Promise<{ ok: boolean; settings: MeetingSettings; schemaMissing?: boolean }> | null = null;

let cachedMeetingsEntry: { at: number; value: { ok: boolean; meetings: MeetingRecord[]; schemaMissing?: boolean; error?: string } } | null = null;
let inflightMeetingsPromise: Promise<{ ok: boolean; meetings: MeetingRecord[]; schemaMissing?: boolean; error?: string }> | null = null;

const cachedInstructionsMap = new Map<string, { at: number; value: { ok: boolean; instructions: MeetingInstructionRecord[] } }>();
const inflightInstructionsMap = new Map<string, Promise<{ ok: boolean; instructions: MeetingInstructionRecord[] }>>();

type LockedProfileResult = {
  firstName: string;
  surname: string;
  fullName: string;
  email: string;
  complete: boolean;
};
const cachedProfilesMap = new Map<string, { at: number; value: LockedProfileResult }>();
const inflightProfilesMap = new Map<string, Promise<LockedProfileResult>>();
const cachedHostIdByMeeting = new Map<string, string>();

export function invalidateMeetingCaches(scope?: 'all' | 'settings' | 'meetings' | 'instructions' | 'profiles'): void {
  if (!scope || scope === 'all' || scope === 'settings') {
    cachedSettingsEntry = null;
    inflightSettingsPromise = null;
  }
  if (!scope || scope === 'all' || scope === 'meetings') {
    cachedMeetingsEntry = null;
    inflightMeetingsPromise = null;
  }
  if (!scope || scope === 'all' || scope === 'instructions') {
    cachedInstructionsMap.clear();
    inflightInstructionsMap.clear();
  }
  if (!scope || scope === 'all' || scope === 'profiles') {
    cachedProfilesMap.clear();
    inflightProfilesMap.clear();
  }
}

export function getCachedMeetingsSnapshot(): MeetingRecord[] | null {
  return cachedMeetingsEntry ? cachedMeetingsEntry.value.meetings : null;
}

export function getCachedMeetingSettingsSnapshot(): MeetingSettings | null {
  return cachedSettingsEntry ? cachedSettingsEntry.value.settings : null;
}

// =========================================================================
// Settings (Tab Name & Publish/Unpublish)
// =========================================================================
function mapSettingsRow(row: Record<string, unknown> | null): MeetingSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    id: String(row.id || 'default'),
    tabName: String(row.tab_name || 'Meeting').trim() || 'Meeting',
    isPublished: row.is_published === true,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

export async function fetchMeetingSettings(options?: { force?: boolean }): Promise<{
  ok: boolean;
  settings: MeetingSettings;
  schemaMissing?: boolean;
}> {
  if (!supabase) return { ok: true, settings: { ...DEFAULT_SETTINGS } };
  const force = options?.force === true;
  if (!force && cachedSettingsEntry && Date.now() - cachedSettingsEntry.at < SETTINGS_CACHE_TTL_MS) {
    return cachedSettingsEntry.value;
  }
  if (!force && inflightSettingsPromise) {
    return inflightSettingsPromise;
  }
  inflightSettingsPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('meeting_settings')
        .select('id, tab_name, is_published, updated_at')
        .eq('id', 'default')
        .maybeSingle();
      if (error) {
        if (isMeetingSchemaMissingError(error)) {
          const val = { ok: true, settings: { ...DEFAULT_SETTINGS }, schemaMissing: true };
          cachedSettingsEntry = { at: Date.now(), value: val };
          return val;
        }
        return { ok: false, settings: { ...DEFAULT_SETTINGS } };
      }
      const val = { ok: true, settings: mapSettingsRow(data as Record<string, unknown> | null) };
      cachedSettingsEntry = { at: Date.now(), value: val };
      return val;
    } finally {
      inflightSettingsPromise = null;
    }
  })();
  return inflightSettingsPromise;
}

export async function saveMeetingSettings(patch: {
  tabName?: string;
  isPublished?: boolean;
}): Promise<{ ok: boolean; settings?: MeetingSettings; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { data: sess } = await supabase.auth.getSession();
  const userId = sess.session?.user?.id || null;

  const updatePayload: Record<string, unknown> = {
    id: 'default',
    updated_by: userId,
    updated_at: new Date().toISOString(),
  };
  if (typeof patch.tabName === 'string') {
    const clean = sanitizePlainText(patch.tabName, 40);
    if (!clean) return { ok: false, error: 'Tab name cannot be empty.' };
    updatePayload.tab_name = clean;
  }
  if (typeof patch.isPublished === 'boolean') {
    updatePayload.is_published = patch.isPublished;
  }

  const { data, error } = await supabase
    .from('meeting_settings')
    .upsert([updatePayload], { onConflict: 'id' })
    .select('id, tab_name, is_published, updated_at')
    .single();

  if (error) {
    return {
      ok: false,
      error: isMeetingSchemaMissingError(error)
        ? 'Please run migration 20261223_057_live_meetings_complete.sql in Supabase first.'
        : sanitizeErrorMessage(error.message, 'Unable to save meeting settings.'),
    };
  }

  const mapped = mapSettingsRow(data as Record<string, unknown>);
  cachedSettingsEntry = { at: Date.now(), value: { ok: true, settings: mapped } };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEETING_SETTINGS_EVENT, { detail: mapped }));
  }
  return { ok: true, settings: mapped };
}

export function subscribeMeetingSettings(onChange: (settings: MeetingSettings) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleLocal = (e: Event) => {
    const detail = (e as CustomEvent<MeetingSettings>).detail;
    if (detail) onChange(detail);
  };
  window.addEventListener(MEETING_SETTINGS_EVENT, handleLocal);

  let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    channel = supabase
      .channel(`meeting-settings-live-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meeting_settings' },
        () => {
          invalidateMeetingCaches('settings');
          void fetchMeetingSettings({ force: true }).then((res) => {
            if (res.ok) onChange(res.settings);
          });
        }
      )
      .subscribe();
  }

  return () => {
    window.removeEventListener(MEETING_SETTINGS_EVENT, handleLocal);
    if (channel && supabase) void supabase.removeChannel(channel);
  };
}

// =========================================================================
// Meetings CRUD
// =========================================================================
function mapMeetingRow(row: Record<string, unknown>): MeetingRecord {
  const statusRaw = String(row.status || 'upcoming');
  const status: MeetingStatus =
    statusRaw === 'live' || statusRaw === 'ended' ? statusRaw : 'upcoming';
  return {
    id: String(row.id),
    title: String(row.title || 'Live Meeting'),
    subject: String(row.subject || 'General'),
    meetingDate: String(row.meeting_date || ''),
    startTime: String(row.start_time || ''),
    endTime: String(row.end_time || ''),
    description: String(row.description || ''),
    status,
    chatDisabled: row.chat_disabled === true,
    isRecording: row.is_recording === true,
    roomName: String(row.room_name || ''),
    startedAt: typeof row.started_at === 'string' ? row.started_at : null,
    endedAt: typeof row.ended_at === 'string' ? row.ended_at : null,
    createdBy: typeof row.created_by === 'string' ? row.created_by : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function fetchMeetings(options?: { force?: boolean }): Promise<{
  ok: boolean;
  meetings: MeetingRecord[];
  schemaMissing?: boolean;
  error?: string;
}> {
  if (!supabase) return { ok: true, meetings: [] };
  const force = options?.force === true;
  if (!force && cachedMeetingsEntry && Date.now() - cachedMeetingsEntry.at < MEETINGS_CACHE_TTL_MS) {
    return cachedMeetingsEntry.value;
  }
  if (!force && inflightMeetingsPromise) {
    return inflightMeetingsPromise;
  }
  inflightMeetingsPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .order('meeting_date', { ascending: false })
        .order('start_time', { ascending: false });

      if (error) {
        if (isMeetingSchemaMissingError(error)) {
          const val = { ok: true, meetings: [], schemaMissing: true };
          cachedMeetingsEntry = { at: Date.now(), value: val };
          return val;
        }
        return {
          ok: false,
          meetings: [],
          error: sanitizeErrorMessage(error.message, 'Unable to load meetings.'),
        };
      }
      const mapped = (data || []).map((r) => mapMeetingRow(r as Record<string, unknown>));
      for (const m of mapped) {
        if (m.createdBy) cachedHostIdByMeeting.set(m.id, m.createdBy);
      }
      const val = { ok: true, meetings: mapped };
      cachedMeetingsEntry = { at: Date.now(), value: val };
      return val;
    } finally {
      inflightMeetingsPromise = null;
    }
  })();
  return inflightMeetingsPromise;
}

export async function createMeeting(input: {
  title: string;
  subject: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  description: string;
}): Promise<{ ok: boolean; meeting?: MeetingRecord; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const title = sanitizePlainText(input.title, 160);
  const subject = sanitizePlainText(input.subject, 100) || 'General';
  const description = sanitizePlainText(input.description, 2000);
  if (!title || !input.meetingDate || !input.startTime || !input.endTime) {
    return { ok: false, error: 'Please fill Meeting Name, Date, Start Time, and End Time.' };
  }

  const timeCheck = clampMeetingEndTime(input.startTime, input.endTime);
  if (timeCheck.invalid) {
    return { ok: false, error: 'End time must be after start time.' };
  }
  if (timeCheck.exceeded) {
    return { ok: false, error: 'Max meeting time is 60 minutes' };
  }

  const { data: sess } = await supabase.auth.getSession();
  const roomName = `fyjc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const { data, error } = await supabase
    .from('meetings')
    .insert([
      {
        title,
        subject,
        meeting_date: input.meetingDate,
        start_time: input.startTime,
        end_time: input.endTime,
        description,
        status: 'upcoming',
        room_name: roomName,
        created_by: sess.session?.user?.id || null,
      },
    ])
    .select('*')
    .single();

  if (error) {
    return {
      ok: false,
      error: isMeetingSchemaMissingError(error)
        ? 'Please run migration 20261223_057_live_meetings_complete.sql in Supabase first.'
        : sanitizeErrorMessage(error.message, 'Unable to create meeting.'),
    };
  }
  invalidateMeetingCaches('meetings');
  return { ok: true, meeting: mapMeetingRow(data as Record<string, unknown>) };
}

export async function updateMeeting(
  id: string,
  input: {
    title: string;
    subject: string;
    meetingDate: string;
    startTime: string;
    endTime: string;
    description: string;
  }
): Promise<{ ok: boolean; meeting?: MeetingRecord; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const timeCheck = clampMeetingEndTime(input.startTime, input.endTime);
  if (timeCheck.invalid) {
    return { ok: false, error: 'End time must be after start time.' };
  }
  if (timeCheck.exceeded) {
    return { ok: false, error: 'Max meeting time is 60 minutes' };
  }
  const { data, error } = await supabase
    .from('meetings')
    .update({
      title: sanitizePlainText(input.title, 160),
      subject: sanitizePlainText(input.subject, 100) || 'General',
      meeting_date: input.meetingDate,
      start_time: input.startTime,
      end_time: input.endTime,
      description: sanitizePlainText(input.description, 2000),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update meeting.') };
  }
  invalidateMeetingCaches('meetings');
  return { ok: true, meeting: mapMeetingRow(data as Record<string, unknown>) };
}

export async function deleteMeeting(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('meetings').delete().eq('id', id);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete meeting.') };
  }
  invalidateMeetingCaches('meetings');
  return { ok: true };
}

// =========================================================================
// Instructions CRUD (Global or per-meeting)
// =========================================================================
function mapInstructionRow(row: Record<string, unknown>): MeetingInstructionRecord {
  return {
    id: String(row.id),
    meetingId: typeof row.meeting_id === 'string' ? row.meeting_id : null,
    title: String(row.title || 'Instruction'),
    content: String(row.content || ''),
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function fetchMeetingInstructions(
  meetingId?: string | null,
  options?: { force?: boolean }
): Promise<{
  ok: boolean;
  instructions: MeetingInstructionRecord[];
}> {
  if (!supabase) return { ok: true, instructions: [] };
  const key = meetingId || '__all__';
  const force = options?.force === true;
  const cached = cachedInstructionsMap.get(key);
  if (!force && cached && Date.now() - cached.at < INSTRUCTIONS_CACHE_TTL_MS) {
    return cached.value;
  }
  const existingPromise = inflightInstructionsMap.get(key);
  if (!force && existingPromise) {
    return existingPromise;
  }
  const promise = (async () => {
    try {
      let query = supabase
        .from('instructions')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (meetingId) {
        query = query.or(`meeting_id.is.null,meeting_id.eq.${meetingId}`);
      }
      const { data, error } = await query;
      if (error) return { ok: false, instructions: [] };
      const val = {
        ok: true,
        instructions: (data || []).map((r) => mapInstructionRow(r as Record<string, unknown>)),
      };
      cachedInstructionsMap.set(key, { at: Date.now(), value: val });
      return val;
    } finally {
      inflightInstructionsMap.delete(key);
    }
  })();
  inflightInstructionsMap.set(key, promise);
  return promise;
}

export async function saveMeetingInstruction(input: {
  id?: string;
  meetingId?: string | null;
  title: string;
  content: string;
  sortOrder?: number;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const title = sanitizePlainText(input.title, 160);
  const content = sanitizePlainText(input.content, 5000);
  if (!title || !content) return { ok: false, error: 'Title and instruction content are required.' };

  const { data: sess } = await supabase.auth.getSession();
  const payload = {
    meeting_id: input.meetingId || null,
    title,
    content,
    sort_order: typeof input.sortOrder === 'number' ? input.sortOrder : 0,
    updated_by: sess.session?.user?.id || null,
    updated_at: new Date().toISOString(),
  };

  const res = input.id
    ? await supabase.from('instructions').update(payload).eq('id', input.id)
    : await supabase.from('instructions').insert([payload]);

  if (res.error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(res.error.message, 'Unable to save instruction.'),
    };
  }
  invalidateMeetingCaches('instructions');
  return { ok: true };
}

export async function deleteMeetingInstruction(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('instructions').delete().eq('id', id);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete instruction.') };
  }
  invalidateMeetingCaches('instructions');
  return { ok: true };
}

// =========================================================================
// Lobby, Approval, Kick, Tokens & Room Controls (Server-Verified)
// =========================================================================
function isUnreachableApiStatus(status?: number): boolean {
  return !status || status === 404 || status >= 502;
}

export async function fetchMeetingServerConfig() {
  return meetingApiFetch<{
    livekitConfigured: boolean;
    livekitUrl: string;
    egressConfigured?: boolean;
    serviceRoleConfigured: boolean;
  }>('/api/meetings/config');
}

export async function startMeetingRecordingApi(meetingId: string, title?: string) {
  return meetingApiFetch<{
    egressConfigured?: boolean;
    egressId?: string;
    startedAt?: string;
  }>(`/api/meetings/${encodeURIComponent(meetingId)}/recording/start`, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export async function stopMeetingRecordingApi(meetingId: string) {
  return meetingApiFetch<{
    egressId?: string | null;
    durationSeconds?: number;
  }>(`/api/meetings/${encodeURIComponent(meetingId)}/recording/stop`, {
    method: 'POST',
  });
}

export async function fetchActiveParticipantCount(meetingId: string): Promise<number> {
  if (!supabase || !meetingId) return 1;
  try {
    const { data: rpcCount, error: rpcErr } = await supabase.rpc('get_meeting_participant_count', {
      p_meeting_id: meetingId,
    });
    if (!rpcErr && typeof rpcCount === 'number' && Number.isFinite(rpcCount)) {
      return Math.max(1, Math.floor(rpcCount));
    }
  } catch {
    // Fallback below if migration 059 RPC is not yet installed
  }

  try {
    const { data } = await supabase
      .from('meeting_participants')
      .select('user_id')
      .eq('meeting_id', meetingId)
      .in('status', ['approved', 'joined']);
    if (!Array.isArray(data)) return 1;
    const uniqueIds = new Set(data.map((r) => String((r as { user_id?: string }).user_id || '')).filter(Boolean));
    return 1 + uniqueIds.size;
  } catch {
    return 1;
  }
}

export async function isStudentApprovedForMeeting(
  meetingId: string,
  userId: string
): Promise<boolean> {
  if (!supabase || !userId) return false;
  try {
    const [{ data: meetingRow }, { data: jrRows }, { data: participantRow }] = await Promise.all([
      supabase.from('meetings').select('status').eq('id', meetingId).maybeSingle(),
      supabase
        .from('join_requests')
        .select('status, created_at')
        .eq('meeting_id', meetingId)
        .eq('student_id', userId)
        .neq('status', 'superseded')
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('meeting_participants')
        .select('status')
        .eq('meeting_id', meetingId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    const mStatus = (meetingRow as { status?: string } | null)?.status;
    const jrStatus = (Array.isArray(jrRows) ? (jrRows[0] as { status?: string } | undefined) : undefined)?.status;
    const pStatus = (participantRow as { status?: string } | null)?.status;
    return (
      mStatus === 'live' &&
      pStatus !== 'kicked' &&
      jrStatus !== 'rejected' &&
      pStatus !== 'rejected' &&
      (jrStatus === 'accepted' || pStatus === 'approved' || pStatus === 'joined')
    );
  } catch {
    return false;
  }
}

// =========================================================================
// Join Requests (Supabase Realtime primary + fresh retry + 150 cap)
// NEVER returns "Request failed." and NEVER blocks retry after a decline
// =========================================================================
function mapJoinRequestRow(row: Record<string, unknown>): JoinRequestRecord {
  const raw = String(row.status || 'pending');
  const status: JoinRequestStatus =
    raw === 'accepted' || raw === 'rejected' || raw === 'superseded' ? raw : 'pending';
  return {
    id: String(row.id || `${row.meeting_id}-${row.student_id}`),
    meetingId: String(row.meeting_id || ''),
    studentId: String(row.student_id || row.user_id || ''),
    studentName: String(row.student_name || 'Student'),
    studentEmail: String(row.student_email || ''),
    deviceId: typeof row.device_id === 'string' ? row.device_id : '',
    deviceInfo: typeof row.device_info === 'string' ? row.device_info : '',
    status,
    createdAt: String(row.created_at || row.requested_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function fetchLockedStudentProfile(
  userId: string,
  options?: { force?: boolean }
): Promise<LockedProfileResult> {
  if (!supabase || !userId) {
    return { firstName: '', surname: '', fullName: '', email: '', complete: false };
  }
  const force = options?.force === true;
  const cached = cachedProfilesMap.get(userId);
  if (!force && cached && Date.now() - cached.at < PROFILE_CACHE_TTL_MS) {
    return cached.value;
  }
  const inflight = inflightProfilesMap.get(userId);
  if (!force && inflight) {
    return inflight;
  }
  const promise = (async (): Promise<LockedProfileResult> => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('first_name, surname, email')
        .eq('id', userId)
        .maybeSingle();
      const p = data as Record<string, unknown> | null;
      const firstName = typeof p?.first_name === 'string' ? p.first_name.trim() : '';
      const surname = typeof p?.surname === 'string' ? p.surname.trim() : '';
      const email = typeof p?.email === 'string' ? p.email.trim().toLowerCase() : '';
      const formatted = formatLockedDisplayName(firstName, surname);
      const value: LockedProfileResult = {
        firstName,
        surname,
        fullName: formatted.fullName,
        email,
        complete: formatted.complete,
      };
      cachedProfilesMap.set(userId, { at: Date.now(), value });
      return value;
    } catch {
      return { firstName: '', surname: '', fullName: '', email: '', complete: false };
    } finally {
      inflightProfilesMap.delete(userId);
    }
  })();
  inflightProfilesMap.set(userId, promise);
  return promise;
}

export async function sendStudentJoinRequest(
  meetingId: string,
  fallbackUser?: { id?: string; name?: string; email?: string }
): Promise<{
  status: 'pending' | 'accepted' | 'full' | 'duplicate' | 'second_device' | 'profile_incomplete';
  displayName?: string;
  requestId?: string;
  createdAt?: string;
  message?: string;
}> {
  if (!supabase) {
    return { status: 'pending', message: 'Request sent to Admin... Waiting for approval' };
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    const studentId = user?.id || fallbackUser?.id || '';
    if (!studentId) {
      return { status: 'pending', message: 'Waiting for Admin approval...' };
    }

    // 1. Always read fresh First Name + Surname strictly from profiles (NO custom editing allowed)
    const profile = await fetchLockedStudentProfile(studentId);
    const email = (user?.email || profile.email || fallbackUser?.email || '').trim().toLowerCase();

    if (!profile.complete || !profile.fullName) {
      return {
        status: 'profile_incomplete',
        message: PROFILE_INCOMPLETE_ERROR,
      };
    }

    const lockedName = sanitizePlainText(profile.fullName, 120);
    const deviceId = getClientDeviceId();
    const deviceInfo = getFormattedClientDeviceInfo();
    const nowIso = new Date().toISOString();

    // 2. Prefer atomic SECURITY DEFINER RPC from migration 060 (checks profile, device lock, duplicate name/id, 150 cap)
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('submit_student_join_request', {
        p_meeting_id: meetingId,
        p_student_name: lockedName,
        p_student_email: email,
        p_device_id: deviceId,
        p_device_info: deviceInfo,
      });
      if (!rpcErr && rpcData && typeof rpcData === 'object') {
        const res = rpcData as {
          ok?: boolean;
          full?: boolean;
          duplicate?: boolean;
          blocked?: boolean;
          id?: string;
          status?: string;
          request_id?: string;
          created_at?: string;
          message?: string;
          error?: string;
        };
        const msg = res.message || res.error || '';
        const msgLow = msg.toLowerCase();

        if (res.status === 'profile_incomplete' || msgLow.includes('complete your profile')) {
          return {
            status: 'profile_incomplete',
            displayName: lockedName,
            message: msg || PROFILE_INCOMPLETE_ERROR,
          };
        }
        if (
          res.status === 'second_device' ||
          (res.blocked && msgLow.includes('another device')) ||
          msgLow.includes('another device')
        ) {
          return {
            status: 'second_device',
            displayName: lockedName,
            message: msg || CONCURRENT_LOGIN_ERROR,
          };
        }
        if (
          res.status === 'duplicate' ||
          res.duplicate ||
          msgLow.includes('already in this meeting') ||
          msgLow.includes('duplicate entry')
        ) {
          return {
            status: 'duplicate',
            displayName: lockedName,
            message: msg || isDuplicateNameErrorMessage(lockedName),
          };
        }
        if (res.full || res.status === 'full') {
          return {
            status: 'full',
            displayName: lockedName,
            message: msg || 'Meeting is full - 150 participants limit reached',
          };
        }
        if (res.status === 'accepted') {
          return {
            status: 'accepted',
            displayName: lockedName,
            requestId: res.id || res.request_id,
            createdAt: res.created_at,
          };
        }
        if (res.ok) {
          void meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/request-join`, {
            method: 'POST',
            body: JSON.stringify({ deviceId, deviceInfo }),
          }).catch(() => undefined);
          return {
            status: 'pending',
            displayName: lockedName,
            requestId: res.id || res.request_id,
            createdAt: res.created_at || nowIso,
            message: 'Request sent to Admin... Waiting for approval',
          };
        }
      }
    } catch {
      // Fallback below when migration 060 RPC is not yet installed
    }

    // 3. Fallback path: verify single-device active session lock
    const sessionClaim = await claimActiveDeviceSession(meetingId);
    if (sessionClaim.blocked) {
      return {
        status: 'second_device',
        displayName: lockedName,
        message: sessionClaim.message || CONCURRENT_LOGIN_ERROR,
      };
    }

    // 4. Fallback path: check 150 participant cap & duplicate user_id / display_name
    const [{ data: activeParticipants }, currentCount] = await Promise.all([
      supabase
        .from('meeting_participants')
        .select('*')
        .eq('meeting_id', meetingId)
        .in('status', ['approved', 'joined']),
      fetchActiveParticipantCount(meetingId),
    ]);

    const normLockedName = lockedName.trim().toLowerCase();
    let alreadyApprovedSameDevice = false;

    if (Array.isArray(activeParticipants)) {
      for (const rowRaw of activeParticipants) {
        const row = rowRaw as Record<string, unknown>;
        const rowUserId = String(row.user_id || '');
        const rowDeviceId = typeof row.device_id === 'string' ? row.device_id : '';
        const rowNameNorm = String(row.student_name || '').trim().toLowerCase();

        if (rowUserId === studentId) {
          if (rowDeviceId && rowDeviceId !== deviceId) {
            return {
              status: 'second_device',
              displayName: lockedName,
              message: CONCURRENT_LOGIN_ERROR,
            };
          }
          alreadyApprovedSameDevice = true;
          continue;
        }
        if (rowNameNorm && rowNameNorm === normLockedName) {
          return {
            status: 'duplicate',
            displayName: lockedName,
            message: isDuplicateNameErrorMessage(lockedName),
          };
        }
      }
    }

    if (alreadyApprovedSameDevice) {
      return { status: 'accepted', displayName: lockedName };
    }
    if (currentCount >= MAX_MEETING_PARTICIPANTS) {
      return {
        status: 'full',
        displayName: lockedName,
        message: 'Meeting is full - 150 participants limit reached',
      };
    }

    // 5. Notify server route first (performs authoritative checks + creates fresh row)
    const serverRes = await meetingApiFetch<{
      status?: string;
      requestId?: string;
      full?: boolean;
      code?: string;
    }>(`/api/meetings/${encodeURIComponent(meetingId)}/request-join`, {
      method: 'POST',
      body: JSON.stringify({ deviceId, deviceInfo }),
    }).catch(() => null);

    if (serverRes && !serverRes.ok) {
      const errMsg = serverRes.error || '';
      const errLow = errMsg.toLowerCase();
      if (serverRes.status === 400 && errLow.includes('complete your profile')) {
        return {
          status: 'profile_incomplete',
          displayName: lockedName,
          message: errMsg || PROFILE_INCOMPLETE_ERROR,
        };
      }
      if (serverRes.status === 409) {
        if (errLow.includes('another device')) {
          return {
            status: 'second_device',
            displayName: lockedName,
            message: errMsg || CONCURRENT_LOGIN_ERROR,
          };
        }
        if (errLow.includes('already in this meeting') || errLow.includes('duplicate')) {
          return {
            status: 'duplicate',
            displayName: lockedName,
            message: errMsg || isDuplicateNameErrorMessage(lockedName),
          };
        }
        return {
          status: 'full',
          displayName: lockedName,
          message: errMsg || 'Meeting is full - 150 participants limit reached',
        };
      }
    }

    // 6. Direct DB fallback (supersede old declined/pending rows & insert brand-new pending row)
    let newRequestId: string | undefined = serverRes?.ok ? serverRes.data?.requestId : undefined;
    let newCreatedAt = nowIso;

    if (!newRequestId) {
      await supabase
        .from('join_requests')
        .update({ status: 'superseded', updated_at: nowIso })
        .eq('meeting_id', meetingId)
        .eq('student_id', studentId)
        .in('status', ['pending', 'rejected']);

      const { data: insertedRow, error: insErr } = await supabase
        .from('join_requests')
        .insert([
          {
            meeting_id: meetingId,
            student_id: studentId,
            student_name: lockedName,
            student_email: email,
            device_id: deviceId,
            device_info: deviceInfo,
            status: 'pending',
            created_at: nowIso,
            updated_at: nowIso,
          },
        ])
        .select('id, created_at')
        .maybeSingle();

      if (!insErr && insertedRow) {
        newRequestId = String((insertedRow as { id?: string }).id || '');
        newCreatedAt = String((insertedRow as { created_at?: string }).created_at || nowIso);
      } else if (insErr) {
        // Retry without optional device columns in case migration 060 isn't applied yet
        const { data: legacyRow } = await supabase
          .from('join_requests')
          .insert([
            {
              meeting_id: meetingId,
              student_id: studentId,
              student_name: lockedName,
              student_email: email,
              status: 'pending',
              created_at: nowIso,
              updated_at: nowIso,
            },
          ])
          .select('id, created_at')
          .maybeSingle();
        if (legacyRow) {
          newRequestId = String((legacyRow as { id?: string }).id || '');
          newCreatedAt = String((legacyRow as { created_at?: string }).created_at || nowIso);
        } else if (!isMeetingSchemaMissingError(insErr)) {
          const { data: upRow } = await supabase
            .from('join_requests')
            .upsert(
              [
                {
                  meeting_id: meetingId,
                  student_id: studentId,
                  student_name: lockedName,
                  student_email: email,
                  status: 'pending',
                  created_at: nowIso,
                  updated_at: nowIso,
                },
              ],
              { onConflict: 'meeting_id,student_id' }
            )
            .select('id, created_at')
            .maybeSingle();
          if (upRow) {
            newRequestId = String((upRow as { id?: string }).id || '');
            newCreatedAt = String((upRow as { created_at?: string }).created_at || nowIso);
          }
        }
      }

      const { error: mpErr } = await supabase
        .from('meeting_participants')
        .upsert(
          [
            {
              meeting_id: meetingId,
              user_id: studentId,
              student_name: lockedName,
              student_email: email,
              device_id: deviceId,
              device_info: deviceInfo,
              status: 'lobby',
              mic_muted: true,
              video_off: false,
              can_speak: false,
              requested_at: nowIso,
              updated_at: nowIso,
            },
          ],
          { onConflict: 'meeting_id,user_id' }
        );
      if (mpErr) {
        await supabase
          .from('meeting_participants')
          .upsert(
            [
              {
                meeting_id: meetingId,
                user_id: studentId,
                student_name: lockedName,
                student_email: email,
                status: 'lobby',
                mic_muted: true,
                video_off: false,
                can_speak: false,
                requested_at: nowIso,
                updated_at: nowIso,
              },
            ],
            { onConflict: 'meeting_id,user_id' }
          );
      }
    }

    return {
      status: 'pending',
      displayName: lockedName,
      requestId: newRequestId,
      createdAt: newCreatedAt,
      message: 'Request sent to Admin... Waiting for approval',
    };
  } catch {
    return {
      status: 'pending',
      message: 'Request sent to Admin... Waiting for approval',
    };
  }
}

export async function fetchOwnLatestJoinRequest(
  meetingId: string,
  studentId: string
): Promise<{
  id: string | null;
  status: JoinRequestStatus | 'kicked';
  createdAt: string | null;
} | null> {
  if (!supabase || !studentId) return null;
  try {
    const [{ data: jrRows, error: jrErr }, { data: mpRow }] = await Promise.all([
      supabase
        .from('join_requests')
        .select('id, status, created_at')
        .eq('meeting_id', meetingId)
        .eq('student_id', studentId)
        .neq('status', 'superseded')
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('meeting_participants')
        .select('status, updated_at')
        .eq('meeting_id', meetingId)
        .eq('user_id', studentId)
        .maybeSingle(),
    ]);

    const mp = mpRow as { status?: ParticipantStatus; updated_at?: string } | null;
    const mpStatus = mp?.status;
    if (mpStatus === 'kicked') {
      return { id: null, status: 'kicked', createdAt: mp?.updated_at || null };
    }

    const latestJr = !jrErr && Array.isArray(jrRows) && jrRows.length > 0
      ? (jrRows[0] as { id?: string; status?: JoinRequestStatus; created_at?: string })
      : null;

    if (latestJr && (latestJr.status === 'accepted' || latestJr.status === 'rejected' || latestJr.status === 'pending')) {
      return {
        id: latestJr.id ? String(latestJr.id) : null,
        status: latestJr.status,
        createdAt: latestJr.created_at || null,
      };
    }

    if (mpStatus === 'approved' || mpStatus === 'joined') {
      return { id: null, status: 'accepted', createdAt: mp?.updated_at || null };
    }
    if (mpStatus === 'rejected') {
      return { id: null, status: 'rejected', createdAt: mp?.updated_at || null };
    }
    if (mpStatus === 'lobby') {
      return { id: null, status: 'pending', createdAt: mp?.updated_at || null };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchOwnJoinRequestStatus(
  meetingId: string,
  studentId: string
): Promise<JoinRequestStatus | 'kicked' | null> {
  const latest = await fetchOwnLatestJoinRequest(meetingId, studentId);
  return latest ? latest.status : null;
}

export async function fetchPendingJoinRequests(meetingId: string): Promise<JoinRequestRecord[]> {
  if (!supabase || !meetingId) return [];
  const merged = new Map<string, JoinRequestRecord>();

  try {
    const [{ data: jrRows, error: jrErr }, { data: mpRows }] = await Promise.all([
      supabase
        .from('join_requests')
        .select('*')
        .eq('meeting_id', meetingId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('meeting_participants')
        .select('*')
        .eq('meeting_id', meetingId)
        .eq('status', 'lobby')
        .order('requested_at', { ascending: false }),
    ]);

    // Keep the NEWEST pending request per student so req.id always reflects retries
    if (!jrErr && Array.isArray(jrRows)) {
      for (const r of jrRows) {
        const rec = mapJoinRequestRow(r as Record<string, unknown>);
        if (rec.studentId && !merged.has(rec.studentId)) {
          merged.set(rec.studentId, rec);
        }
      }
    }

    if (Array.isArray(mpRows)) {
      for (const r of mpRows) {
        const row = r as Record<string, unknown>;
        const sid = String(row.user_id || '');
        if (sid && !merged.has(sid)) {
          merged.set(sid, {
            id: String(row.id),
            meetingId: String(row.meeting_id || meetingId),
            studentId: sid,
            studentName: String(row.student_name || 'Student'),
            studentEmail: String(row.student_email || ''),
            deviceId: typeof row.device_id === 'string' ? row.device_id : '',
            deviceInfo: typeof row.device_info === 'string' ? row.device_info : '',
            status: 'pending',
            createdAt: String(row.requested_at || ''),
            updatedAt: String(row.updated_at || ''),
          });
        }
      }
    }
  } catch {
    // Return best-effort list
  }

  return Array.from(merged.values()).sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || '')
  );
}

export async function decideJoinRequest(
  meetingId: string,
  studentId: string,
  decision: 'accepted' | 'rejected',
  studentMeta?: { name?: string; email?: string },
  requestId?: string
): Promise<{ ok: boolean; full?: boolean; duplicate?: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  try {
    if (decision === 'accepted') {
      const currentCount = await fetchActiveParticipantCount(meetingId);
      if (currentCount >= MAX_MEETING_PARTICIPANTS) {
        return {
          ok: false,
          full: true,
          error: 'Meeting is full - 150 participants limit reached',
        };
      }

      const normTargetName = sanitizePlainText(studentMeta?.name || '', 120).trim().toLowerCase();
      if (normTargetName) {
        const { data: activeRows } = await supabase
          .from('meeting_participants')
          .select('user_id, student_name')
          .eq('meeting_id', meetingId)
          .in('status', ['approved', 'joined']);
        if (Array.isArray(activeRows)) {
          const dup = activeRows.find((r) => {
            const row = r as { user_id?: string; student_name?: string };
            return (
              row.user_id !== studentId &&
              String(row.student_name || '').trim().toLowerCase() === normTargetName
            );
          });
          if (dup) {
            return {
              ok: false,
              duplicate: true,
              error: isDuplicateNameErrorMessage(studentMeta?.name || 'Student'),
            };
          }
        }
      }
    }

    const { data: sess } = await supabase.auth.getSession();
    const adminId = sess.session?.user?.id || null;

    // 1. Update matching request row (or latest pending rows for this student)
    const jrQuery = supabase
      .from('join_requests')
      .update({
        status: decision,
        decided_by: adminId,
        decided_at: nowIso,
        updated_at: nowIso,
      })
      .eq('meeting_id', meetingId)
      .eq('student_id', studentId);

    const { error: jrErr } = requestId
      ? await jrQuery.eq('id', requestId)
      : await jrQuery.eq('status', 'pending');

    if (jrErr && !isMeetingSchemaMissingError(jrErr)) {
      await supabase
        .from('join_requests')
        .update({
          status: decision,
          decided_by: adminId,
          decided_at: nowIso,
          updated_at: nowIso,
        })
        .eq('meeting_id', meetingId)
        .eq('student_id', studentId)
        .eq('status', 'pending');
    }

    // 2. Sync public.meeting_participants for attendance/moderation/token compatibility
    if (decision === 'accepted') {
      await supabase.from('meeting_participants').upsert(
        [
          {
            meeting_id: meetingId,
            user_id: studentId,
            student_name: sanitizePlainText(studentMeta?.name || 'Student', 120),
            student_email: studentMeta?.email || '',
            status: 'approved',
            approved_at: nowIso,
            join_token_expires_at: expiresAt,
            join_token_used: false,
            updated_at: nowIso,
          },
        ],
        { onConflict: 'meeting_id,user_id' }
      );
      void meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ studentId, requestId }),
      }).catch(() => undefined);
    } else {
      await supabase
        .from('meeting_participants')
        .update({
          status: 'rejected',
          join_token_hash: null,
          join_token_expires_at: null,
          join_token_used: true,
          updated_at: nowIso,
        })
        .eq('meeting_id', meetingId)
        .eq('user_id', studentId);
      void meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ studentId, requestId }),
      }).catch(() => undefined);
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to update join request.' };
  }
}

export async function acceptAllJoinRequests(
  meetingId: string,
  requests: JoinRequestRecord[],
  currentCount?: number
): Promise<{ ok: boolean; accepted: number; skippedFull: number }> {
  const count =
    typeof currentCount === 'number' && Number.isFinite(currentCount)
      ? currentCount
      : await fetchActiveParticipantCount(meetingId);
  const availableSlots = Math.max(0, MAX_MEETING_PARTICIPANTS - count);
  const toAccept = requests.slice(0, availableSlots);
  const skippedFull = Math.max(0, requests.length - toAccept.length);

  await Promise.all(
    toAccept.map((r) =>
      decideJoinRequest(
        meetingId,
        r.studentId,
        'accepted',
        {
          name: r.studentName,
          email: r.studentEmail,
        },
        r.id
      )
    )
  );
  return { ok: true, accepted: toAccept.length, skippedFull };
}

export function subscribeJoinRequestsRealtime(
  meetingId: string,
  onChange: () => void
): () => void {
  if (!supabase || !meetingId) return () => {};
  const client = supabase;
  const ch = client
    .channel(`join-requests-${meetingId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'join_requests', filter: `meeting_id=eq.${meetingId}` },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'meeting_participants', filter: `meeting_id=eq.${meetingId}` },
      () => onChange()
    )
    .subscribe();

  return () => {
    void client.removeChannel(ch);
  };
}

export async function requestJoinMeeting(meetingId: string): Promise<{
  ok: boolean;
  data?: { status: ParticipantStatus };
  error?: string;
  status?: number;
}> {
  const apiRes = await meetingApiFetch<{ status: ParticipantStatus }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/request-join`,
    { method: 'POST' }
  );
  if (apiRes.ok) return apiRes;

  // Fallback to direct RLS-protected Supabase lobby request ONLY if API route is unreachable
  if (!supabase || !isUnreachableApiStatus(apiRes.status)) return apiRes;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return { ok: false, error: 'Please sign in again to continue.', status: 401 };

    const { data: existing } = await supabase
      .from('meeting_participants')
      .select('id, status')
      .eq('meeting_id', meetingId)
      .eq('user_id', user.id)
      .maybeSingle();

    const existingRow = existing as { id?: string; status?: ParticipantStatus } | null;
    if (existingRow?.status === 'kicked') {
      return { ok: false, error: 'You were removed from this meeting by Admin.', status: 403 };
    }
    if (existingRow?.status === 'rejected') {
      return { ok: false, error: 'Admin has not approved your request', status: 403 };
    }
    if (existingRow?.status === 'approved' || existingRow?.status === 'joined') {
      return { ok: true, data: { status: existingRow.status } };
    }

    const email = (user.email || '').trim().toLowerCase();
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    const p = profileData as Record<string, unknown> | null;
    const first = typeof p?.first_name === 'string' ? p.first_name.trim() : '';
    const last = typeof p?.surname === 'string' ? p.surname.trim() : '';
    const name =
      [first, last].filter(Boolean).join(' ').trim() ||
      (typeof p?.full_name === 'string' ? p.full_name.trim() : '') ||
      email.split('@')[0] ||
      'Student';
    const nowIso = new Date().toISOString();

    if (existingRow?.id) {
      const { error } = await supabase
        .from('meeting_participants')
        .update({
          status: 'lobby',
          student_name: sanitizePlainText(name, 120),
          student_email: email,
          updated_at: nowIso,
        })
        .eq('id', existingRow.id);
      if (error) {
        return {
          ok: false,
          error: sanitizeErrorMessage(error.message, apiRes.error || 'Could not submit join request.'),
        };
      }
      return { ok: true, data: { status: 'lobby' } };
    }

    const { error } = await supabase.from('meeting_participants').insert([
      {
        meeting_id: meetingId,
        user_id: user.id,
        student_name: sanitizePlainText(name, 120),
        student_email: email,
        status: 'lobby',
        mic_muted: true,
        video_off: false,
        can_speak: false,
        requested_at: nowIso,
        updated_at: nowIso,
      },
    ]);
    if (error) {
      return {
        ok: false,
        error: sanitizeErrorMessage(error.message, apiRes.error || 'Could not submit join request.'),
      };
    }
    return { ok: true, data: { status: 'lobby' } };
  } catch {
    return apiRes;
  }
}

export async function approveMeetingStudent(meetingId: string, studentId: string) {
  const apiRes = await meetingApiFetch<{ status: ParticipantStatus; expiresAt: string }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }
  );
  if (apiRes.ok || !supabase || !isUnreachableApiStatus(apiRes.status)) return apiRes;

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('meeting_participants')
    .update({
      status: 'approved',
      approved_at: nowIso,
      join_token_expires_at: expiresAt,
      join_token_used: false,
      updated_at: nowIso,
    })
    .eq('meeting_id', meetingId)
    .eq('user_id', studentId);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Failed to approve student.') };
  }
  return { ok: true, data: { status: 'approved' as ParticipantStatus, expiresAt } };
}

export async function rejectMeetingStudent(meetingId: string, studentId: string) {
  const apiRes = await meetingApiFetch<{ status: ParticipantStatus }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }
  );
  if (apiRes.ok || !supabase || !isUnreachableApiStatus(apiRes.status)) return apiRes;

  const { error } = await supabase
    .from('meeting_participants')
    .update({
      status: 'rejected',
      join_token_hash: null,
      join_token_expires_at: null,
      join_token_used: true,
      updated_at: new Date().toISOString(),
    })
    .eq('meeting_id', meetingId)
    .eq('user_id', studentId);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Reject failed.') };
  }
  return { ok: true, data: { status: 'rejected' as ParticipantStatus } };
}

export async function kickMeetingStudent(meetingId: string, studentId: string) {
  return meetingApiFetch<{ status: ParticipantStatus }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/kick`,
    {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }
  );
}

export async function fetchMeetingJoinToken(meetingId: string) {
  return meetingApiFetch<{
    livekitConfigured: boolean;
    livekitUrl?: string;
    token?: string;
    roomName: string;
    role: 'admin' | 'student';
  }>(`/api/meetings/${encodeURIComponent(meetingId)}/join-token`, {
    method: 'POST',
    body: JSON.stringify({
      deviceId: getClientDeviceId(),
      deviceInfo: getFormattedClientDeviceInfo(),
    }),
  });
}

export async function leaveMeetingApi(meetingId: string) {
  return meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/leave`, {
    method: 'POST',
  });
}

async function isCurrentUserAdminOrMeetingCreator(meetingId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return false;

    const email = (user.email || '').trim().toLowerCase();
    // Always fetch latest profile row from Supabase (no cache)
    const { data: byId } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    let profileRow = byId as Record<string, unknown> | null;
    if (!profileRow && email) {
      const { data: byEmail } = await supabase
        .from('profiles')
        .select('*')
        .ilike('email', email)
        .maybeSingle();
      profileRow = byEmail as Record<string, unknown> | null;
    }

    if (profileRow) {
      const roleNorm = String(profileRow.role || '').trim().toLowerCase().replace(/\s+/g, '_');
      if (
        roleNorm === 'admin' ||
        roleNorm === 'super_admin' ||
        roleNorm === 'superadmin' ||
        profileRow.is_admin === true ||
        profileRow.is_super_admin === true
      ) {
        return true;
      }
    }

    // Meeting creator fallback
    const { data: meetingRow } = await supabase
      .from('meetings')
      .select('created_by')
      .eq('id', meetingId)
      .maybeSingle();
    return Boolean(meetingRow && (meetingRow as { created_by?: string | null }).created_by === user.id);
  } catch {
    return false;
  }
}

export async function startMeetingApi(meetingId: string) {
  const apiRes = await meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/start`, {
    method: 'POST',
  });
  if (apiRes.ok) {
    invalidateMeetingCaches('meetings');
    return apiRes;
  }

  // Fallback to direct RLS-protected Supabase update when API route is unavailable (e.g. static Vercel)
  // or when caller is verified Admin / meeting creator in fresh Supabase profiles data
  if (!supabase) return apiRes;
  const allowed = await isCurrentUserAdminOrMeetingCreator(meetingId);
  if (!allowed) return apiRes;

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('meetings')
    .update({ status: 'live', started_at: nowIso, updated_at: nowIso })
    .eq('id', meetingId);
  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, apiRes.error || 'Could not start meeting.'),
    };
  }
  invalidateMeetingCaches('meetings');
  return { ok: true, data: { status: 'live' } };
}

export async function endMeetingApi(meetingId: string) {
  const apiRes = await meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/end`, {
    method: 'POST',
  });
  if (apiRes.ok) {
    invalidateMeetingCaches('meetings');
    void clearMeetingActiveSessions(meetingId);
    return apiRes;
  }

  if (!supabase) return apiRes;
  const allowed = await isCurrentUserAdminOrMeetingCreator(meetingId);
  if (!allowed) return apiRes;

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('meetings')
    .update({ status: 'ended', is_recording: false, ended_at: nowIso, updated_at: nowIso })
    .eq('id', meetingId);
  if (error) {
    return {
      ok: false,
      error: sanitizeErrorMessage(error.message, apiRes.error || 'Could not end meeting.'),
    };
  }
  invalidateMeetingCaches('meetings');
  await clearMeetingActiveSessions(meetingId);
  return { ok: true, data: { status: 'ended' } };
}

export async function sendMeetingControl(
  meetingId: string,
  payload: {
    action:
      | 'mute_all'
      | 'mute_one'
      | 'video_off_all'
      | 'video_off_one'
      | 'allow_speak'
      | 'disallow_speak'
      | 'lower_hand'
      | 'toggle_chat'
      | 'delete_chat';
    targetUserId?: string;
    messageId?: string;
    chatDisabled?: boolean;
  }
) {
  return meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/control`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMeetingChat(meetingId: string) {
  const res = await meetingApiFetch<{ messages: Array<Record<string, unknown>> }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/chat`
  );
  if (!res.ok || !res.data) {
    return { ok: false, messages: [] as MeetingChatMessage[], error: res.error };
  }
  const messages: MeetingChatMessage[] = (res.data.messages || []).map((m) => ({
    id: String(m.id),
    meetingId: String(m.meeting_id || meetingId),
    senderName: String(m.sender_name || 'User'),
    senderRole:
      m.sender_role === 'admin' || m.sender_role === 'super_admin'
        ? (m.sender_role as 'admin' | 'super_admin')
        : 'student',
    content: String(m.content || ''),
    createdAt: String(m.created_at || ''),
  }));
  return { ok: true, messages };
}

export async function sendMeetingChatMessage(meetingId: string, content: string) {
  const clean = sanitizePlainText(content, 600);
  if (!clean) return { ok: false, error: 'Message cannot be empty.' };
  return meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/chat`, {
    method: 'POST',
    body: JSON.stringify({ content: clean }),
  });
}

// =========================================================================
// Private Student-to-Admin Messages & Announcements (Supabase Realtime Direct)
// NEVER shows "Waiting for server connection" and NEVER leaks student queries
// =========================================================================
function mapPrivateMessageRow(row: Record<string, unknown>, fallbackMeetingId: string): PrivateMeetingMessage {
  const roleRaw = String(row.sender_role || 'student');
  const senderRole: 'admin' | 'super_admin' | 'student' =
    roleRaw === 'super_admin' || roleRaw === 'admin' ? roleRaw : 'student';
  return {
    id: String(row.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    meetingId: String(row.meeting_id || fallbackMeetingId),
    senderId: String(row.sender_id || ''),
    receiverId: typeof row.receiver_id === 'string' && row.receiver_id ? row.receiver_id : null,
    senderName: String(row.sender_name || (senderRole === 'student' ? 'Student' : 'Admin')),
    senderRole,
    isAnnouncement: row.is_announcement === true,
    message: String(row.message ?? row.content ?? ''),
    timestamp: String(row.timestamp || row.created_at || new Date().toISOString()),
    localStatus: 'sent',
  };
}

export async function fetchMeetingHostId(meetingId: string, fallbackCreatedBy?: string | null): Promise<string | null> {
  if (fallbackCreatedBy) {
    cachedHostIdByMeeting.set(meetingId, fallbackCreatedBy);
    return fallbackCreatedBy;
  }
  const cached = cachedHostIdByMeeting.get(meetingId);
  if (cached) return cached;
  if (!supabase) return null;
  try {
    const { data: rpcHost, error: rpcErr } = await supabase.rpc('get_meeting_host_id', {
      p_meeting_id: meetingId,
    });
    if (!rpcErr && typeof rpcHost === 'string' && rpcHost) {
      cachedHostIdByMeeting.set(meetingId, rpcHost);
      return rpcHost;
    }
    const { data: mRow } = await supabase
      .from('meetings')
      .select('created_by')
      .eq('id', meetingId)
      .maybeSingle();
    const createdBy = (mRow as { created_by?: string | null } | null)?.created_by || null;
    if (createdBy) {
      cachedHostIdByMeeting.set(meetingId, createdBy);
      return createdBy;
    }
  } catch {
    // Ignore lookup failures; trigger on private_messages also populates receiver_id
  }
  return null;
}

export async function fetchPrivateMessages(
  meetingId: string,
  userId: string,
  isAdmin: boolean
): Promise<{ ok: boolean; messages: PrivateMeetingMessage[]; schemaMissing?: boolean }> {
  if (!supabase) return { ok: false, messages: [] };
  try {
    let query = supabase
      .from('private_messages')
      .select('id, meeting_id, sender_id, receiver_id, sender_name, sender_role, is_announcement, message, timestamp, is_deleted')
      .eq('meeting_id', meetingId)
      .eq('is_deleted', false)
      .order('timestamp', { ascending: true })
      .limit(300);

    // Defense-in-depth client filter (RLS already enforces this server-side)
    if (!isAdmin && userId) {
      query = query.or(`is_announcement.eq.true,sender_id.eq.${userId},receiver_id.eq.${userId}`);
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      return {
        ok: true,
        messages: data.map((r) => mapPrivateMessageRow(r as Record<string, unknown>, meetingId)),
      };
    }

    if (error && isMeetingSchemaMissingError(error)) {
      return { ok: true, messages: [], schemaMissing: true };
    }
  } catch {
    // Fall back softly to API route below
  }

  // Secondary API route fallback (never throws or shows stuck error)
  const apiRes = await meetingApiFetch<{ messages: Array<Record<string, unknown>> }>(
    `/api/meetings/${encodeURIComponent(meetingId)}/private-messages`
  ).catch(() => null);
  if (apiRes?.ok && apiRes.data) {
    return {
      ok: true,
      messages: (apiRes.data.messages || []).map((r) => mapPrivateMessageRow(r, meetingId)),
    };
  }
  return { ok: false, messages: [] };
}

export async function sendPrivateMessage(input: {
  meetingId: string;
  senderId: string;
  senderName: string;
  senderRole: 'admin' | 'super_admin' | 'student';
  receiverId: string | null;
  isAnnouncement: boolean;
  message: string;
  meetingCreatedBy?: string | null;
}): Promise<{ ok: boolean; saved?: PrivateMeetingMessage; error?: string; schemaMissing?: boolean }> {
  const clean = sanitizePlainText(input.message, 1000);
  if (!clean) return { ok: false, error: 'Message cannot be empty.' };

  const isAdmin = input.senderRole === 'admin' || input.senderRole === 'super_admin';
  const nowIso = new Date().toISOString();
  const resolvedReceiverId = isAdmin
    ? input.isAnnouncement
      ? null
      : input.receiverId
    : input.receiverId || (await fetchMeetingHostId(input.meetingId, input.meetingCreatedBy));

  // Primary path: direct RLS-protected Supabase insert (instant, works on static Vercel!)
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('private_messages')
        .insert([
          {
            meeting_id: input.meetingId,
            sender_id: input.senderId,
            receiver_id: resolvedReceiverId,
            sender_name: sanitizePlainText(input.senderName, 120) || (isAdmin ? 'Admin' : 'Student'),
            sender_role: input.senderRole,
            is_announcement: isAdmin ? input.isAnnouncement : false,
            message: clean,
            is_deleted: false,
            timestamp: nowIso,
          },
        ])
        .select('id, meeting_id, sender_id, receiver_id, sender_name, sender_role, is_announcement, message, timestamp')
        .single();

      if (!error && data) {
        return {
          ok: true,
          saved: mapPrivateMessageRow(data as Record<string, unknown>, input.meetingId),
        };
      }
      if (error && isMeetingSchemaMissingError(error)) {
        return { ok: false, schemaMissing: true, error: 'Private chat migration pending.' };
      }
    } catch {
      // Soft fallback to backend route below
    }
  }

  // Secondary path: backend API route (also forwards over LiveKit Data Channel)
  const apiRes = await meetingApiFetch<{ message?: Record<string, unknown> }>(
    `/api/meetings/${encodeURIComponent(input.meetingId)}/private-messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        message: clean,
        receiverId: resolvedReceiverId,
        isAnnouncement: isAdmin ? input.isAnnouncement : false,
      }),
    }
  ).catch(() => null);

  if (apiRes?.ok && apiRes.data?.message) {
    return {
      ok: true,
      saved: mapPrivateMessageRow(apiRes.data.message, input.meetingId),
    };
  }
  return {
    ok: false,
    error: apiRes?.error || 'Failed to send',
  };
}

export async function deletePrivateMessage(meetingId: string, messageId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('private_messages')
      .update({ is_deleted: true })
      .eq('id', messageId)
      .eq('meeting_id', meetingId);
    return !error;
  } catch {
    return false;
  }
}

export function subscribePrivateMessagesRealtime(
  meetingId: string,
  handlers: {
    onUpsert: (msg: PrivateMeetingMessage) => void;
    onDelete?: (messageId: string) => void;
    onStatusChange?: (status: 'connected' | 'reconnecting') => void;
  }
): () => void {
  if (!supabase || !meetingId) return () => {};
  const client = supabase;
  let active = true;
  let reconnectTimer: number | null = null;
  let currentChannel: ReturnType<typeof client.channel> | null = null;

  const connect = () => {
    if (!active) return;
    if (currentChannel) {
      void client.removeChannel(currentChannel);
      currentChannel = null;
    }
    const ch = client
      .channel(`private-messages-${meetingId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'private_messages',
          filter: `meeting_id=eq.${meetingId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string } | null;
            if (oldRow?.id) handlers.onDelete?.(String(oldRow.id));
            return;
          }
          const newRow = (payload.new || {}) as Record<string, unknown>;
          if (newRow.is_deleted === true) {
            if (newRow.id) handlers.onDelete?.(String(newRow.id));
            return;
          }
          handlers.onUpsert(mapPrivateMessageRow(newRow, meetingId));
        }
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          handlers.onStatusChange?.('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          handlers.onStatusChange?.('reconnecting');
          if (!reconnectTimer) {
            reconnectTimer = window.setTimeout(() => {
              reconnectTimer = null;
              connect();
            }, 2000);
          }
        }
      });
    currentChannel = ch;
  };

  connect();

  return () => {
    active = false;
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (currentChannel) {
      void client.removeChannel(currentChannel);
      currentChannel = null;
    }
  };
}

export async function setStudentRaiseHand(
  meetingId: string,
  userId: string,
  studentName: string,
  status: 'raised' | 'lowered'
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('raise_hand').upsert(
    [
      {
        meeting_id: meetingId,
        user_id: userId,
        student_name: sanitizePlainText(studentName, 120),
        status,
        raised_at: new Date().toISOString(),
      },
    ],
    { onConflict: 'meeting_id,user_id' }
  );
  if (error) return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update hand status.') };
  void logMeetingAudit(meetingId, status === 'raised' ? 'hand_raised' : 'hand_lowered');
  return { ok: true };
}

export async function updateOwnParticipantMedia(
  meetingId: string,
  userId: string,
  media: { micMuted?: boolean; videoOff?: boolean }
): Promise<void> {
  if (!supabase) return;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof media.micMuted === 'boolean') patch.mic_muted = media.micMuted;
  if (typeof media.videoOff === 'boolean') patch.video_off = media.videoOff;
  await supabase
    .from('meeting_participants')
    .update(patch)
    .eq('meeting_id', meetingId)
    .eq('user_id', userId);
}

export async function fetchParticipants(meetingId: string): Promise<MeetingParticipantRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('meeting_participants')
    .select('*')
    .eq('meeting_id', meetingId)
    .order('requested_at', { ascending: true });
  if (error || !data) return [];
  return data.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      meetingId: String(row.meeting_id),
      userId: String(row.user_id),
      studentName: String(row.student_name || 'Student'),
      studentEmail: String(row.student_email || ''),
      deviceId: typeof row.device_id === 'string' ? row.device_id : '',
      deviceInfo: typeof row.device_info === 'string' ? row.device_info : '',
      status: String(row.status || 'lobby') as ParticipantStatus,
      micMuted: row.mic_muted !== false,
      videoOff: row.video_off === true,
      canSpeak: row.can_speak === true,
      requestedAt: String(row.requested_at || ''),
      approvedAt: typeof row.approved_at === 'string' ? row.approved_at : null,
      joinedAt: typeof row.joined_at === 'string' ? row.joined_at : null,
      leftAt: typeof row.left_at === 'string' ? row.left_at : null,
      updatedAt: String(row.updated_at || ''),
    };
  });
}

export async function fetchRaiseHandQueue(meetingId: string): Promise<RaiseHandRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('raise_hand')
    .select('*')
    .eq('meeting_id', meetingId)
    .order('raised_at', { ascending: true });
  if (error || !data) return [];
  return data.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      meetingId: String(row.meeting_id),
      userId: String(row.user_id),
      studentName: String(row.student_name || 'Student'),
      status: String(row.status || 'lowered') as RaiseHandStatus,
      raisedAt: String(row.raised_at || ''),
      resolvedAt: typeof row.resolved_at === 'string' ? row.resolved_at : null,
    };
  });
}

export async function fetchAttendanceRecords(meetingId?: string): Promise<AttendanceRecord[]> {
  if (!supabase) return [];
  let q = supabase
    .from('attendance')
    .select('*')
    .order('joined_at', { ascending: false });
  if (meetingId) q = q.eq('meeting_id', meetingId);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      meetingId: String(row.meeting_id),
      userId: String(row.user_id),
      studentName: String(row.student_name || 'Student'),
      studentEmail: String(row.student_email || ''),
      deviceId: typeof row.device_id === 'string' ? row.device_id : '',
      deviceInfo: typeof row.device_info === 'string' ? row.device_info : '',
      status: (row.status === 'left' || row.status === 'removed' ? row.status : 'present'),
      joinedAt: String(row.joined_at || ''),
      leftAt: typeof row.left_at === 'string' ? row.left_at : null,
      durationSeconds: typeof row.duration_seconds === 'number' ? row.duration_seconds : 0,
    };
  });
}

export async function downloadAttendanceCsv(meetingId: string, meetingTitle: string): Promise<{ ok: boolean; error?: string }> {
  const token = await getBearerToken();
  if (!token) return { ok: false, error: 'Unauthorized.' };
  try {
    const res = await fetch(`/api/meetings/${encodeURIComponent(meetingId)}/attendance-csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { ok: false, error: 'Only Admin can download attendance reports.' };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = meetingTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'meeting';
    a.href = url;
    a.download = `attendance_${safeName}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Failed to download CSV.' };
  }
}

// =========================================================================
// Recordings (Private Supabase Storage + Admin Publish + Secure Stream)
// =========================================================================
export async function fetchRecordings(meetingId?: string): Promise<RecordingRecord[]> {
  if (!supabase) return [];
  let q = supabase.from('recordings').select('*').order('created_at', { ascending: false });
  if (meetingId) q = q.eq('meeting_id', meetingId);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      meetingId: String(row.meeting_id),
      title: String(row.title || 'Class Recording'),
      storageBucket: String(row.storage_bucket || MEETING_RECORDINGS_BUCKET),
      storagePath: String(row.storage_path || ''),
      durationSeconds: typeof row.duration_seconds === 'number' ? row.duration_seconds : 0,
      fileSizeBytes: typeof row.file_size_bytes === 'number' ? row.file_size_bytes : 0,
      isPublished: row.is_published === true,
      createdAt: String(row.created_at || ''),
      updatedAt: String(row.updated_at || ''),
    };
  });
}

export async function uploadMeetingRecording(
  meetingId: string,
  title: string,
  blob: Blob,
  durationSeconds: number
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Storage unavailable.' };
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const safePath = `${meetingId}/${Date.now()}.${ext}`;
  const { error: uploadErr } = await supabase.storage
    .from(MEETING_RECORDINGS_BUCKET)
    .upload(safePath, blob, {
      contentType: blob.type || 'video/webm',
      upsert: false,
    });
  if (uploadErr) {
    return { ok: false, error: sanitizeErrorMessage(uploadErr.message, 'Failed to save recording.') };
  }

  const { data: sess } = await supabase.auth.getSession();
  const { error: dbErr } = await supabase.from('recordings').insert([
    {
      meeting_id: meetingId,
      title: sanitizePlainText(title, 180) || 'Class Recording',
      storage_bucket: MEETING_RECORDINGS_BUCKET,
      storage_path: safePath,
      duration_seconds: Math.max(0, Math.floor(durationSeconds)),
      file_size_bytes: blob.size,
      is_published: false,
      recorded_by: sess.session?.user?.id || null,
    },
  ]);
  if (dbErr) {
    return { ok: false, error: sanitizeErrorMessage(dbErr.message, 'Uploaded file, failed to save record.') };
  }
  void logMeetingAudit(meetingId, 'recording_uploaded', { durationSeconds, sizeBytes: blob.size });
  return { ok: true };
}

export async function toggleRecordingPublished(
  recording: RecordingRecord,
  isPublished: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase
    .from('recordings')
    .update({ is_published: isPublished, updated_at: new Date().toISOString() })
    .eq('id', recording.id);
  if (error) return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update recording.') };
  void logMeetingAudit(
    recording.meetingId,
    isPublished ? 'recording_published' : 'recording_unpublished',
    { recordingId: recording.id }
  );
  return { ok: true };
}

export async function deleteRecording(recording: RecordingRecord): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  await supabase.storage.from(recording.storageBucket).remove([recording.storagePath]);
  const { error } = await supabase.from('recordings').delete().eq('id', recording.id);
  if (error) return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete recording.') };
  return { ok: true };
}

export async function fetchRecordingBlobUrl(
  meetingId: string,
  recordingId: string
): Promise<{ ok: boolean; blobUrl?: string; error?: string }> {
  const token = await getBearerToken();
  if (!token) return { ok: false, error: 'Authentication required.' };
  try {
    const res = await fetch(
      `/api/meetings/${encodeURIComponent(meetingId)}/recordings/stream`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recordingId }),
      }
    );
    if (!res.ok) {
      return { ok: false, error: 'Recording is unavailable or not published.' };
    }
    const raw = await res.blob();
    const typedBlob = new Blob([raw], { type: 'video/webm' });
    return { ok: true, blobUrl: URL.createObjectURL(typedBlob) };
  } catch {
    return { ok: false, error: 'Unable to stream recording.' };
  }
}

export async function fetchAuditLogs(meetingId?: string): Promise<MeetingAuditLogRecord[]> {
  if (!supabase) return [];
  let q = supabase
    .from('meeting_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (meetingId) q = q.eq('meeting_id', meetingId);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      meetingId: typeof row.meeting_id === 'string' ? row.meeting_id : null,
      actorRole: String(row.actor_role || ''),
      actorName: String(row.actor_name || ''),
      action: String(row.action || ''),
      targetUserId: typeof row.target_user_id === 'string' ? row.target_user_id : null,
      details: (row.details && typeof row.details === 'object' ? row.details : {}) as Record<string, unknown>,
      createdAt: String(row.created_at || ''),
    };
  });
}

export async function logMeetingAudit(
  meetingId: string,
  action: string,
  details?: Record<string, unknown>
): Promise<void> {
  await meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/audit`, {
    method: 'POST',
    body: JSON.stringify({ action, details }),
  }).catch(() => undefined);
}

// Realtime subscription helper for a specific meeting room
export function subscribeMeetingRoomRealtime(
  meetingId: string,
  handlers: {
    onMeetingChange?: () => void;
    onParticipantsChange?: () => void;
    onChatChange?: () => void;
    onRaiseHandChange?: () => void;
    onAttendanceChange?: () => void;
  }
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = client
    .channel(`meeting-room-${meetingId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'meetings', filter: `id=eq.${meetingId}` },
      () => handlers.onMeetingChange?.()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'meeting_participants', filter: `meeting_id=eq.${meetingId}` },
      () => handlers.onParticipantsChange?.()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chat_messages', filter: `meeting_id=eq.${meetingId}` },
      () => handlers.onChatChange?.()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'raise_hand', filter: `meeting_id=eq.${meetingId}` },
      () => handlers.onRaiseHandChange?.()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'attendance', filter: `meeting_id=eq.${meetingId}` },
      () => handlers.onAttendanceChange?.()
    )
    .subscribe();

  return () => {
    void client.removeChannel(ch);
  };
}

export function subscribeMeetingSecurityAlerts(
  meetingId: string,
  onAlert: (alert: MeetingAuditLogRecord) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = client
    .channel(`meeting-security-alerts-${meetingId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'meeting_audit_logs' },
      (payload) => {
        const row = (payload.new || {}) as Record<string, unknown>;
        const action = String(row.action || '');
        if (action !== 'account_sharing_detected' && action !== 'duplicate_entry_blocked') {
          return;
        }
        const rowMeetingId = typeof row.meeting_id === 'string' ? row.meeting_id : null;
        if (rowMeetingId && rowMeetingId !== meetingId) {
          return;
        }
        onAlert({
          id: String(row.id || `${Date.now()}`),
          meetingId: rowMeetingId,
          actorRole: String(row.actor_role || 'student'),
          actorName: String(row.actor_name || 'Student'),
          action,
          targetUserId: typeof row.target_user_id === 'string' ? row.target_user_id : null,
          details: (row.details && typeof row.details === 'object' ? row.details : {}) as Record<
            string,
            unknown
          >,
          createdAt: String(row.created_at || new Date().toISOString()),
        });
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(ch);
  };
}
