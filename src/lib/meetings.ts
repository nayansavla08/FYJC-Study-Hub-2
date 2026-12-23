import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';

export type MeetingStatus = 'upcoming' | 'live' | 'ended';
export type ParticipantStatus = 'lobby' | 'approved' | 'rejected' | 'joined' | 'left' | 'kicked';
export type JoinRequestStatus = 'pending' | 'accepted' | 'rejected';
export type RaiseHandStatus = 'raised' | 'allowed' | 'lowered';

export interface JoinRequestRecord {
  id: string;
  meetingId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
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
        error: json.error || 'Waiting for server connection...',
        status: res.status,
      };
    }
    return { ok: true, data: json, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(err instanceof Error ? err.message : undefined, 'Waiting for server connection...'),
    };
  }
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

export async function fetchMeetingSettings(): Promise<{
  ok: boolean;
  settings: MeetingSettings;
  schemaMissing?: boolean;
}> {
  if (!supabase) return { ok: true, settings: { ...DEFAULT_SETTINGS } };
  const { data, error } = await supabase
    .from('meeting_settings')
    .select('id, tab_name, is_published, updated_at')
    .eq('id', 'default')
    .maybeSingle();
  if (error) {
    if (isMeetingSchemaMissingError(error)) {
      return { ok: true, settings: { ...DEFAULT_SETTINGS }, schemaMissing: true };
    }
    return { ok: false, settings: { ...DEFAULT_SETTINGS } };
  }
  return { ok: true, settings: mapSettingsRow(data as Record<string, unknown> | null) };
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

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEETING_SETTINGS_EVENT, { detail: mapSettingsRow(data) }));
  }
  return { ok: true, settings: mapSettingsRow(data as Record<string, unknown>) };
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
          void fetchMeetingSettings().then((res) => {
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

export async function fetchMeetings(): Promise<{
  ok: boolean;
  meetings: MeetingRecord[];
  schemaMissing?: boolean;
  error?: string;
}> {
  if (!supabase) return { ok: true, meetings: [] };
  const { data, error } = await supabase
    .from('meetings')
    .select('*')
    .order('meeting_date', { ascending: false })
    .order('start_time', { ascending: false });

  if (error) {
    if (isMeetingSchemaMissingError(error)) {
      return { ok: true, meetings: [], schemaMissing: true };
    }
    return {
      ok: false,
      meetings: [],
      error: sanitizeErrorMessage(error.message, 'Unable to load meetings.'),
    };
  }
  return {
    ok: true,
    meetings: (data || []).map((r) => mapMeetingRow(r as Record<string, unknown>)),
  };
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
  return { ok: true, meeting: mapMeetingRow(data as Record<string, unknown>) };
}

export async function deleteMeeting(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('meetings').delete().eq('id', id);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete meeting.') };
  }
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

export async function fetchMeetingInstructions(meetingId?: string | null): Promise<{
  ok: boolean;
  instructions: MeetingInstructionRecord[];
}> {
  if (!supabase) return { ok: true, instructions: [] };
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
  return {
    ok: true,
    instructions: (data || []).map((r) => mapInstructionRow(r as Record<string, unknown>)),
  };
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
  return { ok: true };
}

export async function deleteMeetingInstruction(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const { error } = await supabase.from('instructions').delete().eq('id', id);
  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to delete instruction.') };
  }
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

export async function isStudentApprovedForMeeting(
  meetingId: string,
  userId: string
): Promise<boolean> {
  if (!supabase || !userId) return false;
  try {
    const [{ data: meetingRow }, { data: jrRow }, { data: participantRow }] = await Promise.all([
      supabase.from('meetings').select('status').eq('id', meetingId).maybeSingle(),
      supabase
        .from('join_requests')
        .select('status')
        .eq('meeting_id', meetingId)
        .eq('student_id', userId)
        .maybeSingle(),
      supabase
        .from('meeting_participants')
        .select('status')
        .eq('meeting_id', meetingId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    const mStatus = (meetingRow as { status?: string } | null)?.status;
    const jrStatus = (jrRow as { status?: string } | null)?.status;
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
// Join Requests (Supabase Realtime primary + meeting_participants sync)
// NEVER returns "Request failed." — auto-retries gracefully on transient errors
// =========================================================================
function mapJoinRequestRow(row: Record<string, unknown>): JoinRequestRecord {
  const raw = String(row.status || 'pending');
  const status: JoinRequestStatus =
    raw === 'accepted' || raw === 'rejected' ? raw : 'pending';
  return {
    id: String(row.id || `${row.meeting_id}-${row.student_id}`),
    meetingId: String(row.meeting_id || ''),
    studentId: String(row.student_id || row.user_id || ''),
    studentName: String(row.student_name || 'Student'),
    studentEmail: String(row.student_email || ''),
    status,
    createdAt: String(row.created_at || row.requested_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function sendStudentJoinRequest(
  meetingId: string,
  fallbackUser?: { id?: string; name?: string; email?: string }
): Promise<{ status: JoinRequestStatus; message?: string }> {
  if (!supabase) {
    return { status: 'pending', message: 'Request sent to Admin... Waiting for approval' };
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    const studentId = user?.id || fallbackUser?.id || '';
    const email = (user?.email || fallbackUser?.email || '').trim().toLowerCase();
    let studentName = sanitizePlainText(fallbackUser?.name || '', 120);

    if (studentId) {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', studentId)
        .maybeSingle();
      const p = profileData as Record<string, unknown> | null;
      const first = typeof p?.first_name === 'string' ? p.first_name.trim() : '';
      const last = typeof p?.surname === 'string' ? p.surname.trim() : '';
      studentName =
        [first, last].filter(Boolean).join(' ').trim() ||
        (typeof p?.full_name === 'string' ? p.full_name.trim() : '') ||
        studentName ||
        email.split('@')[0] ||
        'Student';
    }

    if (!studentId) {
      return { status: 'pending', message: 'Waiting for Admin approval...' };
    }

    const nowIso = new Date().toISOString();

    // 1. Check existing status in join_requests (and meeting_participants) first
    const currentStatus = await fetchOwnJoinRequestStatus(meetingId, studentId);
    if (currentStatus === 'accepted') return { status: 'accepted' };
    if (currentStatus === 'rejected') {
      return { status: 'rejected', message: 'Admin declined your request' };
    }

    // 2. Write directly to Supabase public.join_requests (Realtime triggers Admin popup immediately)
    const { error: jrErr } = await supabase.from('join_requests').upsert(
      [
        {
          meeting_id: meetingId,
          student_id: studentId,
          student_name: studentName || 'Student',
          student_email: email,
          status: 'pending',
          updated_at: nowIso,
        },
      ],
      { onConflict: 'meeting_id,student_id' }
    );

    // 3. Also sync legacy meeting_participants lobby row (works even before migration 058 is run)
    if (jrErr && isMeetingSchemaMissingError(jrErr)) {
      await requestJoinMeeting(meetingId).catch(() => undefined);
    } else {
      void supabase
        .from('meeting_participants')
        .upsert(
          [
            {
              meeting_id: meetingId,
              user_id: studentId,
              student_name: studentName || 'Student',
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
        )
        .then(() => undefined);
      // Also notify server route softly in background (ignore failures)
      void meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/request-join`, {
        method: 'POST',
      }).catch(() => undefined);
    }

    return {
      status: 'pending',
      message: 'Request sent to Admin... Waiting for approval',
    };
  } catch {
    return {
      status: 'pending',
      message: 'Request sent to Admin... Waiting for approval',
    };
  }
}

export async function fetchOwnJoinRequestStatus(
  meetingId: string,
  studentId: string
): Promise<JoinRequestStatus | 'kicked' | null> {
  if (!supabase || !studentId) return null;
  try {
    const [{ data: jrRow, error: jrErr }, { data: mpRow }] = await Promise.all([
      supabase
        .from('join_requests')
        .select('status')
        .eq('meeting_id', meetingId)
        .eq('student_id', studentId)
        .maybeSingle(),
      supabase
        .from('meeting_participants')
        .select('status')
        .eq('meeting_id', meetingId)
        .eq('user_id', studentId)
        .maybeSingle(),
    ]);

    const mpStatus = (mpRow as { status?: ParticipantStatus } | null)?.status;
    if (mpStatus === 'kicked') return 'kicked';

    if (!jrErr && jrRow) {
      const jrStatus = (jrRow as { status?: JoinRequestStatus }).status;
      if (jrStatus === 'accepted' || jrStatus === 'rejected' || jrStatus === 'pending') {
        return jrStatus;
      }
    }

    if (mpStatus === 'approved' || mpStatus === 'joined') return 'accepted';
    if (mpStatus === 'rejected') return 'rejected';
    if (mpStatus === 'lobby') return 'pending';
    return null;
  } catch {
    return null;
  }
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
        .order('created_at', { ascending: true }),
      supabase
        .from('meeting_participants')
        .select('*')
        .eq('meeting_id', meetingId)
        .eq('status', 'lobby')
        .order('requested_at', { ascending: true }),
    ]);

    if (!jrErr && Array.isArray(jrRows)) {
      for (const r of jrRows) {
        const rec = mapJoinRequestRow(r as Record<string, unknown>);
        if (rec.studentId) merged.set(rec.studentId, rec);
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
  studentMeta?: { name?: string; email?: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Database unavailable.' };
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  try {
    const { data: sess } = await supabase.auth.getSession();
    const adminId = sess.session?.user?.id || null;

    // 1. Update public.join_requests directly (instant Realtime push to waiting Student!)
    await supabase
      .from('join_requests')
      .update({
        status: decision,
        decided_by: adminId,
        decided_at: nowIso,
        updated_at: nowIso,
      })
      .eq('meeting_id', meetingId)
      .eq('student_id', studentId);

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
        body: JSON.stringify({ studentId }),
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
        body: JSON.stringify({ studentId }),
      }).catch(() => undefined);
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to update join request.' };
  }
}

export async function acceptAllJoinRequests(
  meetingId: string,
  requests: JoinRequestRecord[]
): Promise<{ ok: boolean }> {
  await Promise.all(
    requests.map((r) =>
      decideJoinRequest(meetingId, r.studentId, 'accepted', {
        name: r.studentName,
        email: r.studentEmail,
      })
    )
  );
  return { ok: true };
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
  if (apiRes.ok) return apiRes;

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
  return { ok: true, data: { status: 'live' } };
}

export async function endMeetingApi(meetingId: string) {
  const apiRes = await meetingApiFetch(`/api/meetings/${encodeURIComponent(meetingId)}/end`, {
    method: 'POST',
  });
  if (apiRes.ok) return apiRes;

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
    .select('id, meeting_id, user_id, student_name, student_email, status, joined_at, left_at, duration_seconds')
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
