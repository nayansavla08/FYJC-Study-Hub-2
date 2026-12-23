import { supabase } from './supabase';
import { detectClientDeviceInfo, getOrCreateDeviceId } from './accountTracking';

export const CONCURRENT_LOGIN_ERROR =
  'This account is already in use on another device. Please logout from other device first.';
export const PROFILE_INCOMPLETE_ERROR =
  'Please complete your profile (First Name and Surname) before joining a meeting.';
export const ACTIVE_SESSION_WINDOW_MS = 60 * 60 * 1000;

export function getClientDeviceId(): string {
  return getOrCreateDeviceId();
}

export function getFormattedClientDeviceInfo(): string {
  const info = detectClientDeviceInfo();
  return [info.deviceType, info.deviceName, info.browser].filter(Boolean).join(' · ').slice(0, 180);
}

export function formatLockedDisplayName(
  firstName?: string | null,
  surname?: string | null
): { fullName: string; complete: boolean } {
  const first = String(firstName || '').trim();
  const last = String(surname || '').trim();
  return {
    fullName: [first, last].filter(Boolean).join(' ').trim(),
    complete: Boolean(first && last),
  };
}

export function isDuplicateNameErrorMessage(name: string): string {
  const clean = name.trim() || 'Student';
  return `A participant with name '${clean}' is already in this meeting. Duplicate entry not allowed.`;
}

function isMissingSessionSchemaError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    code === '42883' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  );
}

export async function claimActiveDeviceSession(
  meetingId?: string | null
): Promise<{ ok: boolean; blocked?: boolean; message?: string }> {
  if (!supabase) return { ok: true };
  const deviceId = getClientDeviceId();
  const deviceInfo = getFormattedClientDeviceInfo();

  try {
    const { data, error } = await supabase.rpc('claim_active_session', {
      p_device_id: deviceId,
      p_device_info: deviceInfo,
      p_meeting_id: meetingId || null,
    });

    if (!error && data && typeof data === 'object') {
      const res = data as { ok?: boolean; blocked?: boolean; message?: string };
      if (res.blocked) {
        return {
          ok: false,
          blocked: true,
          message: res.message || CONCURRENT_LOGIN_ERROR,
        };
      }
      return { ok: true };
    }

    if (error && !isMissingSessionSchemaError(error)) {
      return { ok: true };
    }

    // Direct table fallback if RPC isn't installed yet
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return { ok: true };

    const { data: profileRow } = await supabase
      .from('profiles')
      .select('first_name, surname, email, role')
      .eq('id', user.id)
      .maybeSingle();
    const p = profileRow as Record<string, unknown> | null;
    const roleNorm = String(p?.role || '').trim().toLowerCase().replace(/\s+/g, '_');
    if (roleNorm === 'admin' || roleNorm === 'super_admin' || roleNorm === 'superadmin') {
      return { ok: true };
    }

    const { fullName } = formatLockedDisplayName(
      typeof p?.first_name === 'string' ? p.first_name : '',
      typeof p?.surname === 'string' ? p.surname : ''
    );
    const displayName = fullName || (user.email || '').split('@')[0] || 'Student';

    const { data: existing, error: selErr } = await supabase
      .from('active_sessions')
      .select('device_id, last_active, meeting_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (selErr && isMissingSessionSchemaError(selErr)) {
      return { ok: true };
    }

    if (existing) {
      const row = existing as { device_id?: string; last_active?: string; meeting_id?: string | null };
      const lastActiveMs = row.last_active ? Date.parse(row.last_active) : 0;
      const isFresh = Number.isFinite(lastActiveMs) && Date.now() - lastActiveMs < ACTIVE_SESSION_WINDOW_MS;
      if (row.device_id && row.device_id !== deviceId && isFresh) {
        return {
          ok: false,
          blocked: true,
          message: CONCURRENT_LOGIN_ERROR,
        };
      }
    }

    await supabase.from('active_sessions').upsert(
      [
        {
          user_id: user.id,
          device_id: deviceId,
          device_info: deviceInfo,
          student_name: displayName,
          student_email: (user.email || '').trim().toLowerCase(),
          meeting_id: meetingId || null,
          last_active: new Date().toISOString(),
        },
      ],
      { onConflict: 'user_id' }
    );

    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export async function heartbeatActiveDeviceSession(meetingId?: string | null): Promise<void> {
  if (!supabase) return;
  const deviceId = getClientDeviceId();
  try {
    const { error } = await supabase.rpc('heartbeat_active_session', {
      p_device_id: deviceId,
      p_meeting_id: meetingId || null,
    });
    if (error && !isMissingSessionSchemaError(error)) {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;
      await supabase
        .from('active_sessions')
        .update({
          last_active: new Date().toISOString(),
          ...(meetingId ? { meeting_id: meetingId } : {}),
        })
        .eq('user_id', userData.user.id)
        .eq('device_id', deviceId);
    }
  } catch {
    // Heartbeat must never break classroom UI
  }
}

export async function releaseActiveDeviceSession(): Promise<void> {
  if (!supabase) return;
  const deviceId = getClientDeviceId();
  try {
    const { error } = await supabase.rpc('release_active_session', {
      p_device_id: deviceId,
    });
    if (error && !isMissingSessionSchemaError(error)) {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;
      await supabase
        .from('active_sessions')
        .delete()
        .eq('user_id', userData.user.id);
    }
  } catch {
    // Ignore cleanup errors during sign-out
  }
}

export async function clearMeetingActiveSessions(meetingId: string): Promise<void> {
  if (!supabase || !meetingId) return;
  try {
    const { error } = await supabase.rpc('clear_meeting_active_sessions', {
      p_meeting_id: meetingId,
    });
    if (error && !isMissingSessionSchemaError(error)) {
      await supabase.from('active_sessions').delete().eq('meeting_id', meetingId);
    }
  } catch {
    // Ignore cleanup errors
  }
}
