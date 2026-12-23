import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  AccessToken,
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  EncodingOptionsPreset,
  RoomServiceClient,
  S3Upload,
  TrackSource,
} from 'livekit-server-sdk';

interface VerifiedMeetingUser {
  id: string;
  email: string;
  name: string;
  firstName: string;
  surname: string;
  hasCompleteProfile: boolean;
  role: 'admin' | 'super_admin' | 'student';
  isAdmin: boolean;
  isApprovedActiveStudent: boolean;
  bearerToken: string;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

const MAX_MEETING_PARTICIPANTS = 150;
const MAX_MEETING_DURATION_MINUTES = 60;
const ACTIVE_SESSION_WINDOW_MS = 60 * 60 * 1000;
const CONCURRENT_LOGIN_MESSAGE =
  'This account is already in use on another device. Please logout from other device first.';
const PROFILE_INCOMPLETE_MESSAGE =
  'Please complete your profile (First Name and Surname) before joining a meeting.';

const rateBuckets = new Map<string, RateEntry>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 4000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
    if (rateBuckets.size > 4000) rateBuckets.clear();
  }
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isValidUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}

function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:/gi, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function getSupabaseEnv() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const configured =
    Boolean(url) &&
    Boolean(anonKey) &&
    url !== 'YOUR_SUPABASE_URL' &&
    anonKey !== 'YOUR_SUPABASE_ANON_KEY';
  return { url, anonKey, serviceKey, configured };
}

function getLivekitEnv() {
  const url = (process.env.LIVEKIT_URL || '').trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  const configured = Boolean(url && apiKey && apiSecret);
  return { url, apiKey, apiSecret, configured };
}

function getLivekitEgressEnv() {
  const lk = getLivekitEnv();
  const bucket = (process.env.LIVEKIT_EGRESS_S3_BUCKET || '').trim();
  const region = (process.env.LIVEKIT_EGRESS_S3_REGION || '').trim();
  const accessKey = (process.env.LIVEKIT_EGRESS_S3_ACCESS_KEY || '').trim();
  const secret = (process.env.LIVEKIT_EGRESS_S3_SECRET || '').trim();
  const endpoint = (process.env.LIVEKIT_EGRESS_S3_ENDPOINT || '').trim();
  const forcePathStyle =
    String(process.env.LIVEKIT_EGRESS_S3_FORCE_PATH_STYLE || '').trim().toLowerCase() === 'true';
  const configured = Boolean(lk.configured && bucket && region && accessKey && secret);
  return {
    configured,
    bucket,
    region,
    accessKey,
    secret,
    endpoint,
    forcePathStyle,
  };
}

function getBearer(req: Request): string {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

function supabaseHeaders(apiKey: string, bearer: string, extra?: Record<string, string>) {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

function restAuth(fallbackToken: string) {
  const env = getSupabaseEnv();
  if (env.serviceKey) {
    return { key: env.serviceKey, bearer: env.serviceKey };
  }
  return { key: env.anonKey, bearer: fallbackToken };
}

function normalizeRoleString(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '_') : '';
}

function isProfileAdminRow(
  p: Record<string, unknown> | null | undefined,
  authEmail: string
): { isAdmin: boolean; isSuperAdmin: boolean } {
  const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const normalizedAuthEmail = authEmail.trim().toLowerCase();
  const envEmailMatch =
    Boolean(configuredAdminEmail) &&
    Boolean(normalizedAuthEmail) &&
    normalizedAuthEmail === configuredAdminEmail;

  if (!p) {
    return { isAdmin: envEmailMatch, isSuperAdmin: envEmailMatch };
  }

  const roleRaw = normalizeRoleString(p.role);
  const isSuperAdminFlag = p.is_super_admin === true || roleRaw === 'super_admin' || roleRaw === 'superadmin';
  const isAdminFlag =
    p.is_admin === true ||
    isSuperAdminFlag ||
    roleRaw === 'admin' ||
    envEmailMatch;

  return { isAdmin: isAdminFlag, isSuperAdmin: isSuperAdminFlag || envEmailMatch };
}

function extractDisplayName(
  p: Record<string, unknown> | null | undefined,
  authUser: { email?: string; user_metadata?: Record<string, unknown> },
  isAdmin: boolean
): string {
  const first = typeof p?.first_name === 'string' ? p.first_name.trim() : '';
  const last = typeof p?.surname === 'string' ? p.surname.trim() : '';
  const combined = [first, last].filter(Boolean).join(' ').trim();
  if (combined) return combined;
  if (typeof p?.full_name === 'string' && p.full_name.trim()) return p.full_name.trim();
  if (typeof p?.name === 'string' && p.name.trim()) return p.name.trim();
  const metaFull = typeof authUser.user_metadata?.full_name === 'string' ? authUser.user_metadata.full_name.trim() : '';
  if (metaFull) return metaFull;
  const metaName = typeof authUser.user_metadata?.name === 'string' ? authUser.user_metadata.name.trim() : '';
  if (metaName) return metaName;
  if (authUser.email) return authUser.email.split('@')[0];
  return isAdmin ? 'Teacher / Admin' : 'Student';
}

async function fetchProfileRowForServerUser(
  env: { url: string; anonKey: string; serviceKey: string },
  bearerToken: string,
  userId: string,
  userEmail: string
): Promise<Record<string, unknown> | null> {
  const auth = env.serviceKey
    ? { key: env.serviceKey, bearer: env.serviceKey }
    : { key: env.anonKey, bearer: bearerToken };

  // 1. Always use select=* so missing/renamed optional columns (e.g. full_name, is_admin) never trigger 400
  const byIdRes = await fetch(
    `${env.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
    { headers: { apikey: auth.key, Authorization: `Bearer ${auth.bearer}` } }
  );
  if (byIdRes.ok) {
    const rows = (await byIdRes.json().catch(() => [])) as Array<Record<string, unknown>>;
    if (rows[0]) return rows[0];
  }

  // 2. Fallback lookup by verified email (matches client fetchVerifiedProfileRow behavior)
  if (userEmail) {
    const byEmailRes = await fetch(
      `${env.url}/rest/v1/profiles?email=ilike.${encodeURIComponent(userEmail)}&select=*&limit=1`,
      { headers: { apikey: auth.key, Authorization: `Bearer ${auth.bearer}` } }
    );
    if (byEmailRes.ok) {
      const rows = (await byEmailRes.json().catch(() => [])) as Array<Record<string, unknown>>;
      const matched = rows[0];
      const rowEmail = typeof matched?.email === 'string' ? matched.email.trim().toLowerCase() : '';
      if (matched && rowEmail === userEmail.trim().toLowerCase()) {
        return matched;
      }
    }
  }

  return null;
}

async function verifyAuthenticatedUser(req: Request): Promise<VerifiedMeetingUser | null> {
  const env = getSupabaseEnv();
  if (!env.configured) return null;
  const token = getBearer(req);
  if (!token) return null;

  try {
    const authRes = await fetch(`${env.url}/auth/v1/user`, {
      headers: {
        apikey: env.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!authRes.ok) return null;
    const authUser = (await authRes.json()) as {
      id?: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    };
    if (!authUser?.id || typeof authUser.id !== 'string') return null;

    const authEmail = (authUser.email || '').trim().toLowerCase();
    const p = await fetchProfileRowForServerUser(env, token, authUser.id, authEmail);
    const { isAdmin, isSuperAdmin } = isProfileAdminRow(p, authEmail);

    const roleRaw = normalizeRoleString(p?.role);
    const statusRaw = typeof p?.approval_status === 'string' ? p.approval_status.trim().toLowerCase() : '';
    const licRaw = typeof p?.license_status === 'string' ? p.license_status.trim().toLowerCase() : '';
    const isBlocked = Boolean(p?.is_blocked);
    const isStudentRole = !roleRaw || roleRaw === 'student';
    const isApprovedActiveStudent =
      !isAdmin &&
      Boolean(p) &&
      isStudentRole &&
      !isBlocked &&
      licRaw !== 'deactivated' &&
      statusRaw !== 'pending' &&
      statusRaw !== 'rejected' &&
      (statusRaw === 'approved' || licRaw === 'activated');

    const profileEmail = typeof p?.email === 'string' ? p.email.trim().toLowerCase() : '';
    const firstName = typeof p?.first_name === 'string' ? p.first_name.trim() : '';
    const surname = typeof p?.surname === 'string' ? p.surname.trim() : '';
    const strictFullName = [firstName, surname].filter(Boolean).join(' ').trim();
    const hasCompleteProfile = Boolean(firstName && surname);

    return {
      id: authUser.id,
      email: profileEmail || authEmail,
      name: isAdmin
        ? extractDisplayName(p, authUser, isAdmin)
        : strictFullName || extractDisplayName(p, authUser, isAdmin),
      firstName,
      surname,
      hasCompleteProfile,
      role: isAdmin ? (isSuperAdmin ? 'super_admin' : 'admin') : 'student',
      isAdmin,
      isApprovedActiveStudent,
      bearerToken: token,
    };
  } catch {
    return null;
  }
}

async function verifyMeetingCaller(req: Request): Promise<VerifiedMeetingUser | null> {
  const user = await verifyAuthenticatedUser(req);
  if (!user) return null;
  if (!user.isAdmin && !user.isApprovedActiveStudent) return null;
  return user;
}

async function getServerMeetingParticipantCount(
  env: { url: string; anonKey: string; serviceKey: string },
  auth: { key: string; bearer: string },
  meetingId: string
): Promise<number> {
  try {
    const rpcRes = await fetch(`${env.url}/rest/v1/rpc/get_meeting_participant_count`, {
      method: 'POST',
      headers: supabaseHeaders(auth.key, auth.bearer),
      body: JSON.stringify({ p_meeting_id: meetingId }),
    });
    if (rpcRes.ok) {
      const count = await rpcRes.json().catch(() => null);
      if (typeof count === 'number' && Number.isFinite(count)) {
        return Math.max(1, Math.floor(count));
      }
    }
    const listRes = await fetch(
      `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
        meetingId
      )}&status=in.(approved,joined)&select=user_id`,
      { headers: supabaseHeaders(auth.key, auth.bearer) }
    );
    if (listRes.ok) {
      const rows = (await listRes.json().catch(() => [])) as Array<{ user_id?: string }>;
      const unique = new Set(rows.map((r) => r.user_id).filter(Boolean));
      return 1 + unique.size;
    }
  } catch {
    // Fallback to 1 (host only)
  }
  return 1;
}

function normalizeDisplayNameForCompare(name: string): string {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractBodyDeviceFields(body: unknown): { deviceId: string; deviceInfo: string } {
  const b = (body && typeof body === 'object' ? body : {}) as {
    deviceId?: unknown;
    deviceInfo?: unknown;
  };
  return {
    deviceId: sanitizePlainText(b.deviceId, 120),
    deviceInfo: sanitizePlainText(b.deviceInfo, 180),
  };
}

async function checkServerActiveSessionLock(
  env: { url: string; anonKey: string; serviceKey: string },
  auth: { key: string; bearer: string },
  user: VerifiedMeetingUser,
  meetingId: string,
  deviceId: string,
  deviceInfo: string
): Promise<{ blocked: boolean; message?: string }> {
  if (user.isAdmin || !deviceId) return { blocked: false };
  try {
    const res = await fetch(
      `${env.url}/rest/v1/active_sessions?user_id=eq.${encodeURIComponent(
        user.id
      )}&select=device_id,device_info,last_active,meeting_id&limit=1`,
      { headers: supabaseHeaders(auth.key, auth.bearer) }
    );
    if (!res.ok) return { blocked: false };
    const rows = (await res.json().catch(() => [])) as Array<{
      device_id?: string;
      device_info?: string;
      last_active?: string;
      meeting_id?: string | null;
    }>;
    const row = rows[0];
    if (row?.device_id && row.device_id !== deviceId) {
      const lastMs = row.last_active ? Date.parse(row.last_active) : 0;
      if (Number.isFinite(lastMs) && Date.now() - lastMs < ACTIVE_SESSION_WINDOW_MS) {
        await writeAuditLog(user, meetingId, 'account_sharing_detected', user.id, {
          display_name: user.name,
          active_device_id: row.device_id.slice(0, 24),
          attempted_device_id: deviceId.slice(0, 24),
          active_device_info: row.device_info || '',
          attempted_device_info: deviceInfo,
          alert: `${user.name} - Possible account sharing detected - Second device login attempt`,
        });
        return { blocked: true, message: CONCURRENT_LOGIN_MESSAGE };
      }
    }

    // Claim / refresh active_sessions row for this device
    await fetch(`${env.url}/rest/v1/active_sessions?on_conflict=user_id`, {
      method: 'POST',
      headers: supabaseHeaders(auth.key, auth.bearer, {
        Prefer: 'resolution=merge-duplicates',
      }),
      body: JSON.stringify({
        user_id: user.id,
        device_id: deviceId,
        device_info: deviceInfo,
        student_name: sanitizePlainText(user.name, 120),
        student_email: user.email,
        meeting_id: meetingId,
        last_active: new Date().toISOString(),
      }),
    }).catch(() => undefined);
  } catch {
    // Allow gracefully if migration 060 isn't applied yet
  }
  return { blocked: false };
}

async function checkServerDuplicateParticipant(
  env: { url: string; anonKey: string; serviceKey: string },
  auth: { key: string; bearer: string },
  meetingId: string,
  userId: string,
  displayName: string,
  deviceId: string
): Promise<{ duplicate: boolean; reason?: 'display_name' | 'second_device'; message?: string }> {
  const normName = normalizeDisplayNameForCompare(displayName);
  try {
    const res = await fetch(
      `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
        meetingId
      )}&status=in.(approved,joined)&select=user_id,student_name,device_id`,
      { headers: supabaseHeaders(auth.key, auth.bearer) }
    );
    if (!res.ok) return { duplicate: false };
    const rows = (await res.json().catch(() => [])) as Array<{
      user_id?: string;
      student_name?: string;
      device_id?: string;
    }>;

    for (const r of rows) {
      if (r.user_id === userId && r.device_id && deviceId && r.device_id !== deviceId) {
        return {
          duplicate: true,
          reason: 'second_device',
          message: CONCURRENT_LOGIN_MESSAGE,
        };
      }
      if (
        r.user_id !== userId &&
        normName &&
        normalizeDisplayNameForCompare(r.student_name || '') === normName
      ) {
        return {
          duplicate: true,
          reason: 'display_name',
          message: `A participant with name '${displayName.trim()}' is already in this meeting. Duplicate entry not allowed.`,
        };
      }
    }
  } catch {
    // Fallback allow
  }
  return { duplicate: false };
}

async function isMeetingCreator(
  env: { url: string; anonKey: string; serviceKey: string },
  bearerToken: string,
  meetingId: string,
  userId: string
): Promise<boolean> {
  const auth = env.serviceKey
    ? { key: env.serviceKey, bearer: env.serviceKey }
    : { key: env.anonKey, bearer: bearerToken };
  try {
    const res = await fetch(
      `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=id,created_by&limit=1`,
      { headers: { apikey: auth.key, Authorization: `Bearer ${auth.bearer}` } }
    );
    if (!res.ok) return false;
    const rows = (await res.json().catch(() => [])) as Array<{ created_by?: string | null }>;
    return Boolean(rows[0]?.created_by && rows[0].created_by === userId);
  } catch {
    return false;
  }
}

async function writeAuditLog(
  user: VerifiedMeetingUser,
  meetingId: string | null,
  action: string,
  targetUserId?: string | null,
  details?: Record<string, unknown>
): Promise<void> {
  const env = getSupabaseEnv();
  if (!env.configured) return;
  const auth = restAuth(user.bearerToken);
  try {
    await fetch(`${env.url}/rest/v1/meeting_audit_logs`, {
      method: 'POST',
      headers: supabaseHeaders(auth.key, auth.bearer),
      body: JSON.stringify({
        meeting_id: meetingId,
        actor_id: user.id,
        actor_role: user.role,
        actor_name: user.name,
        action: sanitizePlainText(action, 100),
        target_user_id: targetUserId && isValidUuid(targetUserId) ? targetUserId : null,
        details: details || {},
      }),
    });
  } catch {
    // Audit write should never crash request flow
  }
}

function getLivekitRoomService(): RoomServiceClient | null {
  const lk = getLivekitEnv();
  if (!lk.configured) return null;
  const httpUrl = lk.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  return new RoomServiceClient(httpUrl, lk.apiKey, lk.apiSecret);
}

function getLivekitEgressClient(): EgressClient | null {
  const lk = getLivekitEnv();
  const egress = getLivekitEgressEnv();
  if (!lk.configured || !egress.configured) return null;
  const httpUrl = lk.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  return new EgressClient(httpUrl, lk.apiKey, lk.apiSecret);
}

// Track active LiveKit Cloud Egress recordings per meeting
const activeEgressByMeeting = new Map<
  string,
  { egressId: string; filePath: string; title: string; startedAtMs: number; startedBy: string }
>();

async function stopActiveEgressIfAny(
  meetingId: string,
  roomName: string
): Promise<{ egressId: string | null; filePath: string; title: string; durationSeconds: number }> {
  const tracked = activeEgressByMeeting.get(meetingId);
  const egressClient = getLivekitEgressClient();
  if (!egressClient) {
    activeEgressByMeeting.delete(meetingId);
    return { egressId: null, filePath: '', title: '', durationSeconds: 0 };
  }

  let egressId = tracked?.egressId || '';
  if (!egressId && roomName) {
    try {
      const list = await egressClient.listEgress({ roomName, active: true });
      egressId = list[0]?.egressId || '';
    } catch {
      egressId = '';
    }
  }

  if (egressId) {
    await egressClient.stopEgress(egressId).catch(() => undefined);
  }

  activeEgressByMeeting.delete(meetingId);
  const durationSeconds = tracked
    ? Math.max(1, Math.floor((Date.now() - tracked.startedAtMs) / 1000))
    : 0;
  return {
    egressId: egressId || null,
    filePath: tracked?.filePath || '',
    title: tracked?.title || '',
    durationSeconds,
  };
}

// In-memory single-use join token fallback when SUPABASE_SERVICE_ROLE_KEY is absent
const ephemeralJoinTokens = new Map<
  string,
  { tokenHash: string; expiresAtMs: number; used: boolean }
>();

function pruneEphemeralTokens() {
  const now = Date.now();
  for (const [k, v] of ephemeralJoinTokens.entries()) {
    if (v.expiresAtMs <= now || v.used) ephemeralJoinTokens.delete(k);
  }
}

export function registerMeetingRoutes(app: Express): void {
  // Public config status (no secrets leaked)
  app.get('/api/meetings/config', async (req: Request, res: Response) => {
    const lk = getLivekitEnv();
    const egress = getLivekitEgressEnv();
    const env = getSupabaseEnv();
    const user = await verifyMeetingCaller(req);
    if (!user && env.configured) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    res.json({
      ok: true,
      livekitConfigured: lk.configured,
      livekitUrl: lk.configured && user ? lk.url : '',
      egressConfigured: egress.configured,
      serviceRoleConfigured: Boolean(env.serviceKey),
    });
  });

  // Student join request -> Lobby (Rate limited: max 6 requests/min per user/IP)
  app.post('/api/meetings/:id/request-join', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    const rateKey = `join_req:${meetingId}:${user.id}:${getClientIp(req)}`;
    if (!checkRateLimit(rateKey, 6, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many join requests. Please wait a moment.' });
      return;
    }

    const env = getSupabaseEnv();
    const auth = restAuth(user.bearerToken);

    try {
      // Verify meeting is Live and published for students
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=id,title,status,room_name&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      if (!mRes.ok) {
        res.status(403).json({ ok: false, error: 'Meeting unavailable.' });
        return;
      }
      const mRows = (await mRes.json()) as Array<{ id: string; status: string; title: string }>;
      const meeting = mRows[0];
      if (!meeting || meeting.status !== 'live') {
        res.status(409).json({ ok: false, error: 'This meeting is not live yet.' });
        return;
      }

      if (!user.isAdmin) {
        const setRes = await fetch(
          `${env.url}/rest/v1/meeting_settings?id=eq.default&select=is_published&limit=1`,
          { headers: supabaseHeaders(auth.key, auth.bearer) }
        );
        const setRows = (await setRes.json().catch(() => [])) as Array<{ is_published?: boolean }>;
        if (!setRows[0]?.is_published) {
          res.status(403).json({ ok: false, error: 'Meetings are not published right now.' });
          return;
        }
      }

      const { deviceId, deviceInfo } = extractBodyDeviceFields(req.body);

      if (!user.isAdmin) {
        // 1. Require First Name + Surname from verified Profile (no editing/blank names)
        if (!user.hasCompleteProfile) {
          res.status(400).json({
            ok: false,
            profileIncomplete: true,
            error: PROFILE_INCOMPLETE_MESSAGE,
          });
          return;
        }

        // 2. Enforce single-device 60-min active session lock & alert Admin on sharing attempt
        const lockRes = await checkServerActiveSessionLock(
          env,
          auth,
          user,
          meetingId,
          deviceId,
          deviceInfo
        );
        if (lockRes.blocked) {
          res.status(409).json({
            ok: false,
            secondDevice: true,
            error: lockRes.message || CONCURRENT_LOGIN_MESSAGE,
          });
          return;
        }

        // 3. Enforce NO duplicate user_id (other device) or duplicate display_name in same meeting
        const dupRes = await checkServerDuplicateParticipant(
          env,
          auth,
          meetingId,
          user.id,
          user.name,
          deviceId
        );
        if (dupRes.duplicate) {
          await writeAuditLog(
            user,
            meetingId,
            dupRes.reason === 'second_device' ? 'account_sharing_detected' : 'duplicate_entry_blocked',
            user.id,
            {
              display_name: user.name,
              reason: dupRes.reason,
              attempted_device_info: deviceInfo,
              alert:
                dupRes.reason === 'second_device'
                  ? `${user.name} - Possible account sharing detected - Second device login attempt`
                  : `Duplicate entry blocked for ${user.name}`,
            }
          );
          res.status(409).json({
            ok: false,
            duplicate: true,
            secondDevice: dupRes.reason === 'second_device',
            error: dupRes.message,
          });
          return;
        }
      }

      // Check live 150-participant cap BEFORE notifying Admin (151st student cannot send request)
      const existingRes = await fetch(
        `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&user_id=eq.${encodeURIComponent(user.id)}&select=id,status&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      const existingRows = (await existingRes.json().catch(() => [])) as Array<{
        id: string;
        status: string;
      }>;
      const existing = existingRows[0];
      if (existing?.status === 'kicked') {
        res.status(403).json({ ok: false, error: 'You were removed from this meeting by Admin.' });
        return;
      }

      const alreadyInRoom = existing?.status === 'approved' || existing?.status === 'joined';
      if (!user.isAdmin && !alreadyInRoom) {
        const currentCount = await getServerMeetingParticipantCount(env, auth, meetingId);
        if (currentCount >= MAX_MEETING_PARTICIPANTS) {
          res.status(409).json({
            ok: false,
            full: true,
            participantCount: currentCount,
            error: 'Meeting is full - 150 participants limit reached',
          });
          return;
        }
      }

      const nowIso = new Date().toISOString();

      // Always supersede old pending/rejected join_requests and INSERT a brand-new pending row
      // so Admin receives a fresh Realtime notification even if previously declined!
      let newRequestId: string | null = null;
      await fetch(
        `${env.url}/rest/v1/join_requests?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&student_id=eq.${encodeURIComponent(user.id)}&status=in.(pending,rejected)`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(auth.key, auth.bearer),
          body: JSON.stringify({ status: 'superseded', updated_at: nowIso }),
        }
      ).catch(() => undefined);

      const jrInsRes = await fetch(`${env.url}/rest/v1/join_requests`, {
        method: 'POST',
        headers: supabaseHeaders(auth.key, auth.bearer, {
          Prefer: 'return=representation',
        }),
        body: JSON.stringify({
          meeting_id: meetingId,
          student_id: user.id,
          student_name: sanitizePlainText(user.name, 120),
          student_email: user.email,
          device_id: deviceId,
          device_info: deviceInfo,
          status: alreadyInRoom ? 'accepted' : 'pending',
          created_at: nowIso,
          updated_at: nowIso,
        }),
      }).catch(() => null);

      if (jrInsRes?.ok) {
        const jrCreated = (await jrInsRes.json().catch(() => [])) as Array<{ id?: string }>;
        newRequestId = jrCreated[0]?.id || null;
      }

      // Keep meeting_participants cleanly reset to 'lobby' (never stuck on old 'rejected')
      if (existing) {
        const targetStatus = alreadyInRoom ? existing.status : 'lobby';
        await fetch(
          `${env.url}/rest/v1/meeting_participants?id=eq.${encodeURIComponent(existing.id)}`,
          {
            method: 'PATCH',
            headers: supabaseHeaders(auth.key, auth.bearer),
            body: JSON.stringify({
              status: targetStatus,
              student_name: sanitizePlainText(user.name, 120),
              student_email: user.email,
              device_id: deviceId,
              device_info: deviceInfo,
              requested_at: nowIso,
              updated_at: nowIso,
            }),
          }
        ).catch(() => undefined);
        await writeAuditLog(user, meetingId, 'join_requested', user.id, {
          status: targetStatus,
          requestId: newRequestId,
          deviceInfo,
        });
        res.json({ ok: true, status: targetStatus, requestId: newRequestId, displayName: user.name });
        return;
      }

      await fetch(`${env.url}/rest/v1/meeting_participants`, {
        method: 'POST',
        headers: supabaseHeaders(auth.key, auth.bearer, {
          Prefer: 'return=representation',
        }),
        body: JSON.stringify({
          meeting_id: meetingId,
          user_id: user.id,
          student_name: sanitizePlainText(user.name, 120),
          student_email: user.email,
          device_id: deviceId,
          device_info: deviceInfo,
          status: 'lobby',
          mic_muted: true,
          video_off: false,
          can_speak: false,
          requested_at: nowIso,
          updated_at: nowIso,
        }),
      }).catch(() => undefined);

      await writeAuditLog(user, meetingId, 'join_requested', user.id, {
        requestId: newRequestId,
        deviceInfo,
      });
      res.json({ ok: true, status: 'lobby', requestId: newRequestId, displayName: user.name });
    } catch {
      res.status(500).json({ ok: false, error: 'Waiting for Admin approval...' });
    }
  });

  // Admin: Approve student from Lobby & issue short-lived single-use join token
  app.post('/api/meetings/:id/approve', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    const studentId = (req.body as { studentId?: unknown })?.studentId;
    if (!isValidUuid(meetingId) || !isValidUuid(studentId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting or student ID.' });
      return;
    }
    const admin = await verifyAuthenticatedUser(req);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const isHost =
      admin.isAdmin || (await isMeetingCreator(env, admin.bearerToken, meetingId, admin.id));
    if (!isHost) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const auth = restAuth(admin.bearerToken);
    const requestId = (req.body as { requestId?: unknown })?.requestId;

    // Enforce hard 150-participant limit before approving
    const currentCount = await getServerMeetingParticipantCount(env, auth, meetingId);
    if (currentCount >= MAX_MEETING_PARTICIPANTS) {
      res.status(409).json({
        ok: false,
        full: true,
        participantCount: currentCount,
        error: 'Meeting is full - 150 participants limit reached',
      });
      return;
    }

    // Enforce duplicate display_name check before Admin approves
    const targetRes = await fetch(
      `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
        meetingId
      )}&user_id=eq.${encodeURIComponent(studentId)}&select=student_name,device_id&limit=1`,
      { headers: supabaseHeaders(auth.key, auth.bearer) }
    );
    const targetRows = (await targetRes.json().catch(() => [])) as Array<{
      student_name?: string;
      device_id?: string;
    }>;
    const targetName = targetRows[0]?.student_name || '';
    const targetDeviceId = targetRows[0]?.device_id || '';
    if (targetName) {
      const dupCheck = await checkServerDuplicateParticipant(
        env,
        auth,
        meetingId,
        studentId,
        targetName,
        targetDeviceId
      );
      if (dupCheck.duplicate) {
        res.status(409).json({
          ok: false,
          duplicate: true,
          error: dupCheck.message,
        });
        return;
      }
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAtMs = Date.now() + 15 * 60 * 1000; // 15-minute short-lived single-use TTL
    const expiresAtIso = new Date(expiresAtMs).toISOString();
    const nowIso = new Date().toISOString();

    pruneEphemeralTokens();
    ephemeralJoinTokens.set(`${meetingId}:${studentId}`, {
      tokenHash,
      expiresAtMs,
      used: false,
    });

    try {
      const patchRes = await fetch(
        `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&user_id=eq.${encodeURIComponent(studentId)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(auth.key, auth.bearer, {
            Prefer: 'return=representation',
          }),
          body: JSON.stringify({
            status: 'approved',
            approved_at: nowIso,
            join_token_hash: tokenHash,
            join_token_expires_at: expiresAtIso,
            join_token_used: false,
            updated_at: nowIso,
          }),
        }
      );
      const patchedRows = patchRes.ok
        ? ((await patchRes.json().catch(() => [])) as unknown[])
        : [];
      if (patchedRows.length === 0) {
        await fetch(`${env.url}/rest/v1/meeting_participants?on_conflict=meeting_id,user_id`, {
          method: 'POST',
          headers: supabaseHeaders(auth.key, auth.bearer, {
            Prefer: 'resolution=merge-duplicates',
          }),
          body: JSON.stringify({
            meeting_id: meetingId,
            user_id: studentId,
            status: 'approved',
            approved_at: nowIso,
            join_token_hash: tokenHash,
            join_token_expires_at: expiresAtIso,
            join_token_used: false,
            updated_at: nowIso,
          }),
        }).catch(() => undefined);
      }

      // Sync latest pending join_requests row(s) -> accepted
      const jrFilter = isValidUuid(requestId)
        ? `id=eq.${encodeURIComponent(requestId)}`
        : `meeting_id=eq.${encodeURIComponent(meetingId)}&student_id=eq.${encodeURIComponent(
            studentId
          )}&status=eq.pending`;
      await fetch(`${env.url}/rest/v1/join_requests?${jrFilter}`, {
        method: 'PATCH',
        headers: supabaseHeaders(auth.key, auth.bearer),
        body: JSON.stringify({
          status: 'accepted',
          decided_by: admin.id,
          decided_at: nowIso,
          updated_at: nowIso,
        }),
      }).catch(() => undefined);

      await writeAuditLog(admin, meetingId, 'student_approved', studentId, {
        tokenExpiresAt: expiresAtIso,
      });
      res.json({ ok: true, status: 'approved', expiresAt: expiresAtIso });
    } catch {
      res.status(500).json({ ok: false, error: 'Approval failed.' });
    }
  });

  // Admin: Reject student
  app.post('/api/meetings/:id/reject', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    const studentId = (req.body as { studentId?: unknown })?.studentId;
    if (!isValidUuid(meetingId) || !isValidUuid(studentId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting or student ID.' });
      return;
    }
    const admin = await verifyAuthenticatedUser(req);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const isHost =
      admin.isAdmin || (await isMeetingCreator(env, admin.bearerToken, meetingId, admin.id));
    if (!isHost) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }
    const auth = restAuth(admin.bearerToken);
    ephemeralJoinTokens.delete(`${meetingId}:${studentId}`);
    const nowIso = new Date().toISOString();
    try {
      await fetch(
        `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&user_id=eq.${encodeURIComponent(studentId)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(auth.key, auth.bearer),
          body: JSON.stringify({
            status: 'rejected',
            join_token_hash: null,
            join_token_expires_at: null,
            join_token_used: true,
            updated_at: nowIso,
          }),
        }
      ).catch(() => undefined);

      const requestId = (req.body as { requestId?: unknown })?.requestId;
      const jrFilter = isValidUuid(requestId)
        ? `id=eq.${encodeURIComponent(requestId)}`
        : `meeting_id=eq.${encodeURIComponent(meetingId)}&student_id=eq.${encodeURIComponent(
            studentId
          )}&status=eq.pending`;
      await fetch(`${env.url}/rest/v1/join_requests?${jrFilter}`, {
        method: 'PATCH',
        headers: supabaseHeaders(auth.key, auth.bearer),
        body: JSON.stringify({
          status: 'rejected',
          decided_by: admin.id,
          decided_at: nowIso,
          updated_at: nowIso,
        }),
      }).catch(() => undefined);

      await writeAuditLog(admin, meetingId, 'student_rejected', studentId);
      res.json({ ok: true, status: 'rejected' });
    } catch {
      res.status(500).json({ ok: false, error: 'Reject failed.' });
    }
  });

  // Admin: Kick / Remove student from live meeting
  app.post('/api/meetings/:id/kick', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    const studentId = (req.body as { studentId?: unknown })?.studentId;
    if (!isValidUuid(meetingId) || !isValidUuid(studentId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting or student ID.' });
      return;
    }
    const admin = await verifyMeetingCaller(req);
    if (!admin || !admin.isAdmin) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const env = getSupabaseEnv();
    const nowIso = new Date().toISOString();
    ephemeralJoinTokens.delete(`${meetingId}:${studentId}`);
    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=room_name&limit=1`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{ room_name?: string }>;
      const roomName = mRows[0]?.room_name;

      await fetch(
        `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&user_id=eq.${encodeURIComponent(studentId)}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(env.anonKey, admin.bearerToken),
          body: JSON.stringify({
            status: 'kicked',
            can_speak: false,
            mic_muted: true,
            video_off: true,
            join_token_hash: null,
            join_token_expires_at: null,
            join_token_used: true,
            left_at: nowIso,
            updated_at: nowIso,
          }),
        }
      );

      // Update attendance record as removed
      const attRes = await fetch(
        `${env.url}/rest/v1/attendance?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&user_id=eq.${encodeURIComponent(studentId)}&left_at=is.null&order=joined_at.desc&limit=1`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      const attRows = (await attRes.json().catch(() => [])) as Array<{
        id: string;
        joined_at: string;
      }>;
      if (attRows[0]) {
        const duration = Math.max(
          0,
          Math.floor((Date.now() - Date.parse(attRows[0].joined_at)) / 1000)
        );
        await fetch(
          `${env.url}/rest/v1/attendance?id=eq.${encodeURIComponent(attRows[0].id)}`,
          {
            method: 'PATCH',
            headers: supabaseHeaders(env.anonKey, admin.bearerToken),
            body: JSON.stringify({
              status: 'removed',
              left_at: nowIso,
              duration_seconds: duration,
              updated_at: nowIso,
            }),
          }
        );
      }

      if (roomName) {
        const rs = getLivekitRoomService();
        if (rs) {
          await rs.removeParticipant(roomName, studentId).catch(() => undefined);
        }
      }

      await writeAuditLog(admin, meetingId, 'student_removed', studentId);
      res.json({ ok: true, status: 'kicked' });
    } catch {
      res.status(500).json({ ok: false, error: 'Remove failed.' });
    }
  });

  // Exchange approved state for short-lived LiveKit WebRTC token & auto-mark attendance
  app.post('/api/meetings/:id/join-token', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }

    const rateKey = `join_tok:${meetingId}:${user.id}:${getClientIp(req)}`;
    if (!checkRateLimit(rateKey, 10, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many token requests.' });
      return;
    }

    const env = getSupabaseEnv();
    const auth = restAuth(user.bearerToken);
    const nowIso = new Date().toISOString();

    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(
          meetingId
        )}&select=id,title,subject,status,room_name,chat_disabled,is_recording,started_at&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{
        id: string;
        title: string;
        subject: string;
        status: string;
        room_name: string;
        chat_disabled: boolean;
        is_recording: boolean;
        started_at?: string | null;
      }>;
      const meeting = mRows[0];
      if (!meeting) {
        res.status(404).json({ ok: false, error: 'Meeting not found.' });
        return;
      }
      if (meeting.status !== 'live') {
        res.status(409).json({ ok: false, error: 'Meeting is not live.' });
        return;
      }

      // Enforce 60-minute max live meeting duration
      if (meeting.started_at) {
        const startedMs = Date.parse(meeting.started_at);
        if (
          Number.isFinite(startedMs) &&
          Date.now() - startedMs >= MAX_MEETING_DURATION_MINUTES * 60 * 1000
        ) {
          await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
            method: 'PATCH',
            headers: supabaseHeaders(auth.key, auth.bearer),
            body: JSON.stringify({ status: 'ended', ended_at: nowIso, updated_at: nowIso }),
          }).catch(() => undefined);
          res.status(409).json({
            ok: false,
            ended: true,
            error: 'Meeting ended - 60 minutes completed',
          });
          return;
        }
      }

      const isHost =
        user.isAdmin || (await isMeetingCreator(env, user.bearerToken, meetingId, user.id));

      const { deviceId, deviceInfo } = extractBodyDeviceFields(req.body);

      if (!isHost) {
        // Require verified First Name + Surname from Profile
        if (!user.hasCompleteProfile) {
          res.status(400).json({
            ok: false,
            profileIncomplete: true,
            error: PROFILE_INCOMPLETE_MESSAGE,
          });
          return;
        }

        // Enforce single-device 60-min lock & log Admin alert on second-device attempt
        const lockRes = await checkServerActiveSessionLock(
          env,
          auth,
          user,
          meetingId,
          deviceId,
          deviceInfo
        );
        if (lockRes.blocked) {
          res.status(409).json({
            ok: false,
            secondDevice: true,
            error: lockRes.message || CONCURRENT_LOGIN_MESSAGE,
          });
          return;
        }

        // Enforce NO duplicate display_name or same user_id on another device
        const dupRes = await checkServerDuplicateParticipant(
          env,
          auth,
          meetingId,
          user.id,
          user.name,
          deviceId
        );
        if (dupRes.duplicate) {
          await writeAuditLog(
            user,
            meetingId,
            dupRes.reason === 'second_device' ? 'account_sharing_detected' : 'duplicate_entry_blocked',
            user.id,
            {
              display_name: user.name,
              reason: dupRes.reason,
              attempted_device_info: deviceInfo,
              alert:
                dupRes.reason === 'second_device'
                  ? `${user.name} - Possible account sharing detected - Second device login attempt`
                  : `Duplicate entry blocked for ${user.name}`,
            }
          );
          res.status(409).json({
            ok: false,
            duplicate: true,
            secondDevice: dupRes.reason === 'second_device',
            error: dupRes.message,
          });
          return;
        }

        // Strictly check LATEST non-superseded join_requests row + meeting_participants
        const [jrRes, pRes] = await Promise.all([
          fetch(
            `${env.url}/rest/v1/join_requests?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&student_id=eq.${encodeURIComponent(
              user.id
            )}&status=neq.superseded&select=id,status,created_at&order=created_at.desc&limit=1`,
            { headers: supabaseHeaders(auth.key, auth.bearer) }
          ).catch(() => null),
          fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(
              user.id
            )}&select=id,status,join_token_hash,join_token_expires_at,join_token_used,device_id,device_info&limit=1`,
            { headers: supabaseHeaders(auth.key, auth.bearer) }
          ),
        ]);

        const jrRows = jrRes?.ok
          ? ((await jrRes.json().catch(() => [])) as Array<{ id: string; status: string }>)
          : [];
        const joinRequest = jrRows[0];

        const pRows = (await pRes.json().catch(() => [])) as Array<{
          id: string;
          status: string;
          join_token_hash: string | null;
          join_token_expires_at: string | null;
          join_token_used: boolean;
          device_id?: string;
          device_info?: string;
        }>;
        const participant = pRows[0];

        if (participant?.status === 'kicked') {
          res.status(403).json({ ok: false, error: 'You were removed from this meeting.' });
          return;
        }

        const acceptedViaJoinRequest = joinRequest?.status === 'accepted';
        const acceptedViaParticipant =
          participant?.status === 'approved' || participant?.status === 'joined';

        if (!acceptedViaJoinRequest && !acceptedViaParticipant) {
          if (joinRequest?.status === 'rejected') {
            res.status(403).json({ ok: false, error: 'Admin declined your request' });
            return;
          }
          res.status(403).json({ ok: false, error: 'Waiting for Admin approval...' });
          return;
        }

        // Enforce 150-participant limit for new entrants (already-joined students can reconnect)
        if (participant?.status !== 'joined' && participant?.status !== 'approved') {
          const currentCount = await getServerMeetingParticipantCount(env, auth, meetingId);
          if (currentCount >= MAX_MEETING_PARTICIPANTS) {
            res.status(409).json({
              ok: false,
              full: true,
              error: 'Meeting is full - 150 participants limit reached',
            });
            return;
          }
        }

        const finalDeviceId = deviceId || participant?.device_id || '';
        const finalDeviceInfo = deviceInfo || participant?.device_info || '';

        // Record joined state & real verified attendance with user_id + device_info
        if (env.serviceKey && participant?.status !== 'joined') {
          if (participant?.id) {
            await fetch(
              `${env.url}/rest/v1/meeting_participants?id=eq.${encodeURIComponent(participant.id)}`,
              {
                method: 'PATCH',
                headers: supabaseHeaders(env.serviceKey, env.serviceKey),
                body: JSON.stringify({
                  status: 'joined',
                  student_name: sanitizePlainText(user.name, 120),
                  device_id: finalDeviceId,
                  device_info: finalDeviceInfo,
                  join_token_used: true,
                  joined_at: nowIso,
                  updated_at: nowIso,
                }),
              }
            ).catch(() => undefined);
          } else {
            await fetch(`${env.url}/rest/v1/meeting_participants?on_conflict=meeting_id,user_id`, {
              method: 'POST',
              headers: supabaseHeaders(env.serviceKey, env.serviceKey, {
                Prefer: 'resolution=merge-duplicates',
              }),
              body: JSON.stringify({
                meeting_id: meetingId,
                user_id: user.id,
                student_name: sanitizePlainText(user.name, 120),
                student_email: user.email,
                device_id: finalDeviceId,
                device_info: finalDeviceInfo,
                status: 'joined',
                mic_muted: true,
                video_off: false,
                can_speak: false,
                approved_at: nowIso,
                joined_at: nowIso,
                join_token_used: true,
                updated_at: nowIso,
              }),
            }).catch(() => undefined);
          }

          // Auto mark verified attendance on Join (bound to user_id + full profile name + device info)
          const openAttRes = await fetch(
            `${env.url}/rest/v1/attendance?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(user.id)}&left_at=is.null&limit=1`,
            { headers: supabaseHeaders(env.serviceKey, env.serviceKey) }
          );
          const openAtt = (await openAttRes.json().catch(() => [])) as unknown[];
          if (openAtt.length === 0) {
            await fetch(`${env.url}/rest/v1/attendance`, {
              method: 'POST',
              headers: supabaseHeaders(env.serviceKey, env.serviceKey),
              body: JSON.stringify({
                meeting_id: meetingId,
                user_id: user.id,
                student_name: sanitizePlainText(user.name, 120),
                student_email: user.email,
                device_id: finalDeviceId,
                device_info: finalDeviceInfo,
                status: 'present',
                joined_at: nowIso,
                updated_at: nowIso,
              }),
            }).catch(() => undefined);
          }
        }
      }

      await writeAuditLog(user, meetingId, isHost ? 'admin_joined' : 'student_joined', user.id);

      const lk = getLivekitEnv();
      if (!lk.configured) {
        res.json({
          ok: true,
          livekitConfigured: false,
          roomName: meeting.room_name,
          role: isHost ? 'admin' : 'student',
        });
        return;
      }

      // Mint short-lived role-scoped LiveKit JWT (host vs strict participant)
      const at = new AccessToken(lk.apiKey, lk.apiSecret, {
        identity: user.id,
        name: sanitizePlainText(user.name, 80),
        ttl: '10m',
        metadata: JSON.stringify({
          role: isHost ? 'admin' : 'student',
        }),
      });

      at.addGrant({
        roomJoin: true,
        room: meeting.room_name,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomCreate: isHost,
        roomList: isHost,
        roomAdmin: isHost,
        roomRecord: isHost,
        canUpdateOwnMetadata: isHost,
        canPublishSources: isHost
          ? [
              TrackSource.CAMERA,
              TrackSource.MICROPHONE,
              TrackSource.SCREEN_SHARE,
              TrackSource.SCREEN_SHARE_AUDIO,
            ]
          : [TrackSource.CAMERA, TrackSource.MICROPHONE],
      });

      const livekitToken = await at.toJwt();

      res.json({
        ok: true,
        livekitConfigured: true,
        livekitUrl: lk.url,
        token: livekitToken,
        roomName: meeting.room_name,
        role: isHost ? 'admin' : 'student',
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to issue meeting join token.' });
    }
  });

  // Leave meeting (auto mark leave_time & duration)
  app.post('/api/meetings/:id/leave', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }

    const env = getSupabaseEnv();
    const auth = restAuth(user.bearerToken);
    const nowIso = new Date().toISOString();

    try {
      if (!user.isAdmin) {
        await fetch(
          `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
            meetingId
          )}&user_id=eq.${encodeURIComponent(user.id)}&status=in.(approved,joined)`,
          {
            method: 'PATCH',
            headers: supabaseHeaders(env.anonKey, user.bearerToken),
            body: JSON.stringify({
              status: 'left',
              left_at: nowIso,
              updated_at: nowIso,
            }),
          }
        );

        const attRes = await fetch(
          `${env.url}/rest/v1/attendance?meeting_id=eq.${encodeURIComponent(
            meetingId
          )}&user_id=eq.${encodeURIComponent(user.id)}&left_at=is.null&order=joined_at.desc&limit=1`,
          { headers: supabaseHeaders(auth.key, auth.bearer) }
        );
        const attRows = (await attRes.json().catch(() => [])) as Array<{
          id: string;
          joined_at: string;
        }>;
        if (attRows[0] && env.serviceKey) {
          const duration = Math.max(
            0,
            Math.floor((Date.now() - Date.parse(attRows[0].joined_at)) / 1000)
          );
          await fetch(
            `${env.url}/rest/v1/attendance?id=eq.${encodeURIComponent(attRows[0].id)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.serviceKey, env.serviceKey),
              body: JSON.stringify({
                status: 'left',
                left_at: nowIso,
                duration_seconds: duration,
                updated_at: nowIso,
              }),
            }
          );
        }
      }

      await writeAuditLog(user, meetingId, user.isAdmin ? 'admin_left' : 'student_left', user.id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to record leave event.' });
    }
  });

  // Admin or Meeting Creator: Start meeting
  app.post('/api/meetings/:id/start', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const caller = await verifyAuthenticatedUser(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const creatorAllowed = caller.isAdmin
      ? true
      : await isMeetingCreator(env, caller.bearerToken, meetingId, caller.id);
    if (!caller.isAdmin && !creatorAllowed) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const auth = restAuth(caller.bearerToken);
    try {
      const patchRes = await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
        method: 'PATCH',
        headers: supabaseHeaders(auth.key, auth.bearer, { Prefer: 'return=representation' }),
        body: JSON.stringify({
          status: 'live',
          started_at: nowIso,
          updated_at: nowIso,
        }),
      });
      if (!patchRes.ok) {
        const errText = await patchRes.text().catch(() => '');
        res.status(patchRes.status || 500).json({
          ok: false,
          error: errText ? 'Unable to start meeting in database.' : 'Could not start meeting.',
        });
        return;
      }
      await writeAuditLog(caller, meetingId, 'meeting_started', null, {
        viaCreatorFallback: !caller.isAdmin && creatorAllowed,
      });
      res.json({ ok: true, status: 'live' });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not start meeting.' });
    }
  });

  // Admin or Meeting Creator: End meeting for ALL
  app.post('/api/meetings/:id/end', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const caller = await verifyAuthenticatedUser(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const creatorAllowed = caller.isAdmin
      ? true
      : await isMeetingCreator(env, caller.bearerToken, meetingId, caller.id);
    if (!caller.isAdmin && !creatorAllowed) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }
    const admin = caller;
    const nowIso = new Date().toISOString();

    for (const k of ephemeralJoinTokens.keys()) {
      if (k.startsWith(`${meetingId}:`)) ephemeralJoinTokens.delete(k);
    }

    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=room_name&limit=1`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{ room_name?: string }>;

      await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
        method: 'PATCH',
        headers: supabaseHeaders(env.anonKey, admin.bearerToken),
        body: JSON.stringify({
          status: 'ended',
          is_recording: false,
          ended_at: nowIso,
          updated_at: nowIso,
        }),
      });

      // Expire all pending/active tokens & mark remaining participants left
      await fetch(
        `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&status=in.(lobby,approved,joined)`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(env.anonKey, admin.bearerToken),
          body: JSON.stringify({
            status: 'left',
            join_token_hash: null,
            join_token_expires_at: null,
            join_token_used: true,
            left_at: nowIso,
            updated_at: nowIso,
          }),
        }
      );

      // Close open attendance rows
      const openAttRes = await fetch(
        `${env.url}/rest/v1/attendance?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&left_at=is.null`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      const openAttRows = (await openAttRes.json().catch(() => [])) as Array<{
        id: string;
        joined_at: string;
      }>;
      for (const row of openAttRows) {
        const dur = Math.max(0, Math.floor((Date.now() - Date.parse(row.joined_at)) / 1000));
        await fetch(`${env.url}/rest/v1/attendance?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          headers: supabaseHeaders(env.anonKey, admin.bearerToken),
          body: JSON.stringify({
            status: 'left',
            left_at: nowIso,
            duration_seconds: dur,
            updated_at: nowIso,
          }),
        });
      }

      const roomName = mRows[0]?.room_name;
      if (roomName) {
        await stopActiveEgressIfAny(meetingId, roomName).catch(() => undefined);
        const rs = getLivekitRoomService();
        if (rs) {
          await rs.deleteRoom(roomName).catch(() => undefined);
        }
      }

      // Clear active_sessions tied to this meeting so students can log in cleanly afterwards
      const authEnd = restAuth(admin.bearerToken);
      await fetch(
        `${env.url}/rest/v1/active_sessions?meeting_id=eq.${encodeURIComponent(meetingId)}`,
        {
          method: 'DELETE',
          headers: supabaseHeaders(authEnd.key, authEnd.bearer),
        }
      ).catch(() => undefined);

      await writeAuditLog(admin, meetingId, 'meeting_ended');
      res.json({ ok: true, status: 'ended' });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not end meeting.' });
    }
  });

  // Admin / Creator: Start server-side LiveKit Cloud Egress recording
  app.post('/api/meetings/:id/recording/start', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const caller = await verifyAuthenticatedUser(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const allowed =
      caller.isAdmin || (await isMeetingCreator(env, caller.bearerToken, meetingId, caller.id));
    if (!allowed) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const egressCfg = getLivekitEgressEnv();
    const egressClient = getLivekitEgressClient();
    if (!egressCfg.configured || !egressClient) {
      res.status(503).json({
        ok: false,
        egressConfigured: false,
        error: 'Recording will be enabled after Egress setup.',
      });
      return;
    }

    const auth = restAuth(caller.bearerToken);
    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(
          meetingId
        )}&select=id,title,room_name,status&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{
        id: string;
        title?: string;
        room_name?: string;
        status?: string;
      }>;
      const meeting = mRows[0];
      if (!meeting || !meeting.room_name || meeting.status !== 'live') {
        res.status(409).json({ ok: false, error: 'Meeting must be live to start recording.' });
        return;
      }

      const existing = activeEgressByMeeting.get(meetingId);
      if (existing) {
        res.json({
          ok: true,
          egressConfigured: true,
          egressId: existing.egressId,
          startedAt: new Date(existing.startedAtMs).toISOString(),
        });
        return;
      }

      const filePath = `${meetingId}/${Date.now()}.mp4`;
      const requestedTitle = sanitizePlainText(
        (req.body as { title?: unknown })?.title ||
          `${meeting.title || 'Live Class'} - ${new Date().toLocaleDateString('en-IN')}`,
        180
      );

      const s3Upload = new S3Upload({
        bucket: egressCfg.bucket,
        region: egressCfg.region,
        accessKey: egressCfg.accessKey,
        secret: egressCfg.secret,
        ...(egressCfg.endpoint ? { endpoint: egressCfg.endpoint } : {}),
        forcePathStyle: egressCfg.forcePathStyle,
      });

      const fileOutput = new EncodedFileOutput({
        fileType: EncodedFileType.MP4,
        filepath: filePath,
        output: { case: 's3', value: s3Upload },
      });

      const info = await egressClient.startRoomCompositeEgress(
        meeting.room_name,
        { file: fileOutput },
        {
          layout: 'speaker',
          encodingOptions: EncodingOptionsPreset.H264_1080P_30,
        }
      );

      const startedAtMs = Date.now();
      activeEgressByMeeting.set(meetingId, {
        egressId: info.egressId,
        filePath,
        title: requestedTitle,
        startedAtMs,
        startedBy: caller.id,
      });

      await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
        method: 'PATCH',
        headers: supabaseHeaders(auth.key, auth.bearer),
        body: JSON.stringify({ is_recording: true, updated_at: new Date(startedAtMs).toISOString() }),
      });

      await writeAuditLog(caller, meetingId, 'recording_started', null, {
        egressId: info.egressId,
      });

      res.json({
        ok: true,
        egressConfigured: true,
        egressId: info.egressId,
        startedAt: new Date(startedAtMs).toISOString(),
      });
    } catch {
      res.status(502).json({
        ok: false,
        egressConfigured: true,
        error: 'Unable to start server recording right now. Check LiveKit Egress configuration.',
      });
    }
  });

  // Admin / Creator: Stop server-side LiveKit Cloud Egress recording
  app.post('/api/meetings/:id/recording/stop', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const caller = await verifyAuthenticatedUser(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Please login again.' });
      return;
    }
    const env = getSupabaseEnv();
    const allowed =
      caller.isAdmin || (await isMeetingCreator(env, caller.bearerToken, meetingId, caller.id));
    if (!allowed) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const egressCfg = getLivekitEgressEnv();
    if (!egressCfg.configured) {
      res.status(503).json({
        ok: false,
        egressConfigured: false,
        error: 'Recording will be enabled after Egress setup.',
      });
      return;
    }

    const auth = restAuth(caller.bearerToken);
    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=room_name&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{ room_name?: string }>;
      const stopped = await stopActiveEgressIfAny(meetingId, mRows[0]?.room_name || '');

      await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
        method: 'PATCH',
        headers: supabaseHeaders(auth.key, auth.bearer),
        body: JSON.stringify({ is_recording: false, updated_at: new Date().toISOString() }),
      });

      if (stopped.filePath) {
        await fetch(`${env.url}/rest/v1/recordings`, {
          method: 'POST',
          headers: supabaseHeaders(auth.key, auth.bearer),
          body: JSON.stringify({
            meeting_id: meetingId,
            title: stopped.title || 'Class Recording',
            storage_bucket: egressCfg.bucket,
            storage_path: stopped.filePath,
            duration_seconds: stopped.durationSeconds,
            file_size_bytes: 0,
            is_published: false,
            recorded_by: caller.id,
          }),
        }).catch(() => undefined);
      }

      await writeAuditLog(caller, meetingId, 'recording_stopped', null, {
        egressId: stopped.egressId,
        durationSeconds: stopped.durationSeconds,
      });

      res.json({
        ok: true,
        egressId: stopped.egressId,
        durationSeconds: stopped.durationSeconds,
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to stop server recording.',
      });
    }
  });

  // Admin: Moderation & Media Controls
  app.post('/api/meetings/:id/control', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const admin = await verifyMeetingCaller(req);
    if (!admin || !admin.isAdmin) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const body = (req.body || {}) as {
      action?: string;
      targetUserId?: string;
      messageId?: string;
      chatDisabled?: boolean;
    };
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const env = getSupabaseEnv();
    const nowIso = new Date().toISOString();

    try {
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}&select=room_name&limit=1`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{ room_name?: string }>;
      const roomName = mRows[0]?.room_name || '';

      switch (action) {
        case 'mute_all': {
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&status=in.(approved,joined)`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ mic_muted: true, can_speak: false, updated_at: nowIso }),
            }
          );
          await writeAuditLog(admin, meetingId, 'mute_all');
          break;
        }
        case 'mute_one': {
          if (!isValidUuid(body.targetUserId)) {
            res.status(400).json({ ok: false, error: 'Invalid target user.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ mic_muted: true, can_speak: false, updated_at: nowIso }),
            }
          );
          await writeAuditLog(admin, meetingId, 'mute_student', body.targetUserId);
          break;
        }
        case 'video_off_all': {
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&status=in.(approved,joined)`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ video_off: true, updated_at: nowIso }),
            }
          );
          await writeAuditLog(admin, meetingId, 'video_off_all');
          break;
        }
        case 'video_off_one': {
          if (!isValidUuid(body.targetUserId)) {
            res.status(400).json({ ok: false, error: 'Invalid target user.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ video_off: true, updated_at: nowIso }),
            }
          );
          await writeAuditLog(admin, meetingId, 'video_off_student', body.targetUserId);
          break;
        }
        case 'allow_speak': {
          if (!isValidUuid(body.targetUserId)) {
            res.status(400).json({ ok: false, error: 'Invalid target user.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ can_speak: true, mic_muted: false, updated_at: nowIso }),
            }
          );
          await fetch(
            `${env.url}/rest/v1/raise_hand?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ status: 'allowed', resolved_at: nowIso, resolved_by: admin.id }),
            }
          );
          await writeAuditLog(admin, meetingId, 'allow_speak', body.targetUserId);
          break;
        }
        case 'disallow_speak': {
          if (!isValidUuid(body.targetUserId)) {
            res.status(400).json({ ok: false, error: 'Invalid target user.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/meeting_participants?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ can_speak: false, mic_muted: true, updated_at: nowIso }),
            }
          );
          await writeAuditLog(admin, meetingId, 'disallow_speak', body.targetUserId);
          break;
        }
        case 'lower_hand': {
          if (!isValidUuid(body.targetUserId)) {
            res.status(400).json({ ok: false, error: 'Invalid target user.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/raise_hand?meeting_id=eq.${encodeURIComponent(
              meetingId
            )}&user_id=eq.${encodeURIComponent(body.targetUserId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ status: 'lowered', resolved_at: nowIso, resolved_by: admin.id }),
            }
          );
          await writeAuditLog(admin, meetingId, 'lower_hand', body.targetUserId);
          break;
        }
        case 'toggle_chat': {
          const disabled = Boolean(body.chatDisabled);
          await fetch(`${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(meetingId)}`, {
            method: 'PATCH',
            headers: supabaseHeaders(env.anonKey, admin.bearerToken),
            body: JSON.stringify({ chat_disabled: disabled, updated_at: nowIso }),
          });
          await writeAuditLog(admin, meetingId, disabled ? 'chat_disabled' : 'chat_enabled');
          break;
        }
        case 'delete_chat': {
          if (!isValidUuid(body.messageId)) {
            res.status(400).json({ ok: false, error: 'Invalid message ID.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/chat_messages?id=eq.${encodeURIComponent(
              body.messageId
            )}&meeting_id=eq.${encodeURIComponent(meetingId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ is_deleted: true }),
            }
          );
          await writeAuditLog(admin, meetingId, 'chat_message_deleted', null, {
            messageId: body.messageId,
          });
          break;
        }
        case 'delete_private_message': {
          if (!isValidUuid(body.messageId)) {
            res.status(400).json({ ok: false, error: 'Invalid message ID.' });
            return;
          }
          await fetch(
            `${env.url}/rest/v1/private_messages?id=eq.${encodeURIComponent(
              body.messageId
            )}&meeting_id=eq.${encodeURIComponent(meetingId)}`,
            {
              method: 'PATCH',
              headers: supabaseHeaders(env.anonKey, admin.bearerToken),
              body: JSON.stringify({ is_deleted: true }),
            }
          );
          await writeAuditLog(admin, meetingId, 'private_message_deleted', null, {
            messageId: body.messageId,
          });
          break;
        }
        default:
          res.status(400).json({ ok: false, error: 'Unknown control action.' });
          return;
      }

      // Broadcast instant control signal to LiveKit data channel when configured
      if (roomName) {
        const rs = getLivekitRoomService();
        if (rs && ['mute_all', 'mute_one', 'video_off_all', 'video_off_one', 'allow_speak', 'disallow_speak'].includes(action)) {
          const payload = Buffer.from(
            JSON.stringify({ type: action, targetUserId: body.targetUserId || null })
          );
          await rs
            .sendData(roomName, payload, 1, {
              destinationIdentities: body.targetUserId ? [body.targetUserId] : undefined,
            })
            .catch(() => undefined);
        }
      }

      res.json({ ok: true, action });
    } catch {
      res.status(500).json({ ok: false, error: 'Control action failed.' });
    }
  });

  // Public chat GET (uses SECURITY DEFINER RPC enforcing approved participant or Admin)
  app.get('/api/meetings/:id/chat', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    const env = getSupabaseEnv();
    try {
      const rpcRes = await fetch(`${env.url}/rest/v1/rpc/get_meeting_chat_messages`, {
        method: 'POST',
        headers: supabaseHeaders(env.anonKey, user.bearerToken),
        body: JSON.stringify({ p_meeting_id: meetingId }),
      });
      if (!rpcRes.ok) {
        res.status(403).json({ ok: false, error: 'Not authorized to view chat.' });
        return;
      }
      const messages = await rpcRes.json();
      res.json({ ok: true, messages: Array.isArray(messages) ? messages : [] });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to load chat.' });
    }
  });

  // Text-only sanitized chat POST (no attachments, XSS stripped)
  app.post('/api/meetings/:id/chat', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    const rateKey = `chat:${meetingId}:${user.id}`;
    if (!checkRateLimit(rateKey, 25, 60_000)) {
      res.status(429).json({ ok: false, error: 'Sending messages too fast.' });
      return;
    }
    const cleanText = sanitizePlainText((req.body as { content?: unknown })?.content, 600);
    if (!cleanText) {
      res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
      return;
    }
    const env = getSupabaseEnv();
    try {
      const insRes = await fetch(`${env.url}/rest/v1/chat_messages`, {
        method: 'POST',
        headers: supabaseHeaders(env.anonKey, user.bearerToken, {
          Prefer: 'return=representation',
        }),
        body: JSON.stringify({
          meeting_id: meetingId,
          user_id: user.id,
          sender_name: sanitizePlainText(user.name, 80),
          sender_role: user.role,
          content: cleanText,
          is_deleted: false,
        }),
      });
      if (!insRes.ok) {
        res.status(403).json({ ok: false, error: 'Chat is disabled or you are not approved.' });
        return;
      }
      const rows = (await insRes.json()) as unknown[];
      res.json({ ok: true, message: rows[0] ?? null });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to send message.' });
    }
  });

  // Private chat GET (Student sees ONLY own thread + Announcements; Admin sees ALL private queries + Announcements)
  app.get('/api/meetings/:id/private-messages', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    const env = getSupabaseEnv();
    const auth = restAuth(user.bearerToken);
    try {
      const isHost =
        user.isAdmin || (await isMeetingCreator(env, user.bearerToken, meetingId, user.id));
      const filter = isHost
        ? `meeting_id=eq.${encodeURIComponent(meetingId)}&is_deleted=eq.false`
        : `meeting_id=eq.${encodeURIComponent(
            meetingId
          )}&is_deleted=eq.false&or=(is_announcement.eq.true,sender_id.eq.${encodeURIComponent(
            user.id
          )},receiver_id.eq.${encodeURIComponent(user.id)})`;

      const fetchRes = await fetch(
        `${env.url}/rest/v1/private_messages?${filter}&order=timestamp.asc&limit=300`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      if (!fetchRes.ok) {
        res.status(200).json({ ok: true, messages: [] });
        return;
      }
      const messages = await fetchRes.json();
      res.json({ ok: true, messages: Array.isArray(messages) ? messages : [] });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to load messages.' });
    }
  });

  // Private chat POST (Student -> Admin ONLY; Admin -> specific Student OR broadcast Announcement)
  app.post('/api/meetings/:id/private-messages', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    const rateKey = `pchat:${meetingId}:${user.id}`;
    if (!checkRateLimit(rateKey, 40, 60_000)) {
      res.status(429).json({ ok: false, error: 'Sending messages too fast.' });
      return;
    }
    const body = (req.body || {}) as {
      message?: unknown;
      content?: unknown;
      receiverId?: unknown;
      isAnnouncement?: unknown;
    };
    const cleanText = sanitizePlainText(body.message ?? body.content, 1000);
    if (!cleanText) {
      res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
      return;
    }

    const env = getSupabaseEnv();
    const auth = restAuth(user.bearerToken);
    try {
      const isHost =
        user.isAdmin || (await isMeetingCreator(env, user.bearerToken, meetingId, user.id));

      // Resolve target meeting host so Student queries go strictly to Host/Admin
      const mRes = await fetch(
        `${env.url}/rest/v1/meetings?id=eq.${encodeURIComponent(
          meetingId
        )}&select=id,created_by,room_name,status,chat_disabled&limit=1`,
        { headers: supabaseHeaders(auth.key, auth.bearer) }
      );
      const mRows = (await mRes.json().catch(() => [])) as Array<{
        created_by?: string | null;
        room_name?: string;
        status?: string;
        chat_disabled?: boolean;
      }>;
      const meeting = mRows[0];
      if (!isHost && meeting?.chat_disabled) {
        res.status(403).json({ ok: false, error: 'Chat is currently disabled by Admin.' });
        return;
      }

      const isAnnouncement = isHost ? Boolean(body.isAnnouncement) || !isValidUuid(body.receiverId) : false;
      const receiverId = isHost
        ? isAnnouncement
          ? null
          : String(body.receiverId)
        : meeting?.created_by || null;

      const nowIso = new Date().toISOString();
      const insRes = await fetch(`${env.url}/rest/v1/private_messages`, {
        method: 'POST',
        headers: supabaseHeaders(auth.key, auth.bearer, {
          Prefer: 'return=representation',
        }),
        body: JSON.stringify({
          meeting_id: meetingId,
          sender_id: user.id,
          receiver_id: receiverId,
          sender_name: sanitizePlainText(user.name, 120),
          sender_role: isHost ? user.role : 'student',
          is_announcement: isAnnouncement,
          message: cleanText,
          is_deleted: false,
          timestamp: nowIso,
        }),
      });
      if (!insRes.ok) {
        res.status(403).json({ ok: false, error: 'Unable to send message right now.' });
        return;
      }
      const rows = (await insRes.json().catch(() => [])) as Array<Record<string, unknown>>;
      const saved = rows[0] ?? null;

      // Also push over LiveKit Data Channel to ONLY intended recipients when configured
      if (saved && meeting?.room_name) {
        const rs = getLivekitRoomService();
        if (rs) {
          const payload = Buffer.from(
            JSON.stringify({
              type: isAnnouncement ? 'announcement' : 'private_message',
              message: saved,
            })
          );
          const destinationIdentities = isAnnouncement
            ? undefined
            : isHost && receiverId
            ? [receiverId]
            : receiverId
            ? [receiverId]
            : undefined;
          // Only push targeted private message via server when destinationIdentities is known
          if (isAnnouncement || destinationIdentities) {
            await rs
              .sendData(meeting.room_name, payload, 1, {
                destinationIdentities,
              })
              .catch(() => undefined);
          }
        }
      }

      res.json({ ok: true, message: saved });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to send message.' });
    }
  });

  // Admin-only Attendance CSV download (formula-injection protected)
  app.get('/api/meetings/:id/attendance-csv', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const admin = await verifyMeetingCaller(req);
    if (!admin || !admin.isAdmin) {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return;
    }

    const env = getSupabaseEnv();
    try {
      const attRes = await fetch(
        `${env.url}/rest/v1/attendance?meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&select=user_id,student_name,student_email,status,device_info,joined_at,left_at,duration_seconds&order=joined_at.asc`,
        { headers: supabaseHeaders(env.anonKey, admin.bearerToken) }
      );
      if (!attRes.ok) {
        res.status(500).json({ ok: false, error: 'Could not load attendance.' });
        return;
      }
      const rows = (await attRes.json()) as Array<{
        user_id?: string;
        student_name?: string;
        student_email?: string;
        status?: string;
        device_info?: string;
        joined_at?: string;
        left_at?: string | null;
        duration_seconds?: number;
      }>;

      const header = [
        'User ID',
        'Student Name',
        'Email',
        'Status',
        'Device Info',
        'Joined At',
        'Left At',
        'Duration (min)',
      ];
      const csvLines = [
        header.map(csvSafeCell).join(','),
        ...rows.map((r) =>
          [
            r.user_id || '',
            r.student_name || '',
            r.student_email || '',
            r.status || '',
            r.device_info || '',
            r.joined_at ? new Date(r.joined_at).toLocaleString('en-IN') : '',
            r.left_at ? new Date(r.left_at).toLocaleString('en-IN') : 'Still Live',
            typeof r.duration_seconds === 'number'
              ? (r.duration_seconds / 60).toFixed(1)
              : '0.0',
          ]
            .map(csvSafeCell)
            .join(',')
        ),
      ];

      await writeAuditLog(admin, meetingId, 'attendance_csv_exported', null, {
        rowCount: rows.length,
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="meeting-attendance-${meetingId.slice(0, 8)}.csv"`
      );
      res.setHeader('Cache-Control', 'no-store, private');
      res.send(csvLines.join('\r\n'));
    } catch {
      res.status(500).json({ ok: false, error: 'CSV export failed.' });
    }
  });

  // Secure Recording Stream Proxy (no raw Supabase URLs, no download header)
  app.post('/api/meetings/:id/recordings/stream', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    const recordingId = (req.body as { recordingId?: unknown })?.recordingId;
    if (!isValidUuid(meetingId) || !isValidUuid(recordingId)) {
      res.status(400).json({ ok: false, error: 'Invalid recording ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    if (!checkRateLimit(`rec_stream:${user.id}`, 120, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }

    const env = getSupabaseEnv();
    try {
      const recRes = await fetch(
        `${env.url}/rest/v1/recordings?id=eq.${encodeURIComponent(
          recordingId
        )}&meeting_id=eq.${encodeURIComponent(
          meetingId
        )}&select=id,storage_bucket,storage_path,is_published&limit=1`,
        { headers: supabaseHeaders(env.anonKey, user.bearerToken) }
      );
      const recRows = (await recRes.json().catch(() => [])) as Array<{
        id: string;
        storage_bucket: string;
        storage_path: string;
        is_published: boolean;
      }>;
      const rec = recRows[0];
      if (!rec) {
        res.status(404).json({ ok: false, error: 'Recording not found.' });
        return;
      }
      if (!user.isAdmin && !rec.is_published) {
        res.status(403).json({ ok: false, error: 'This recording is not published.' });
        return;
      }

      const rawPath = (rec.storage_path || '').trim();
      const bucket = (rec.storage_bucket || 'meeting-recordings').trim();
      if (
        bucket !== 'meeting-recordings' ||
        !rawPath ||
        rawPath.startsWith('/') ||
        rawPath.includes('..') ||
        rawPath.includes('\\') ||
        !/^[a-zA-Z0-9._/-]+$/.test(rawPath)
      ) {
        res.status(400).json({ ok: false, error: 'Invalid recording path.' });
        return;
      }

      const encodedPath = rawPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

      const auth = restAuth(user.bearerToken);
      const storageRes = await fetch(
        `${env.url}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
        {
          headers: {
            apikey: auth.key,
            Authorization: `Bearer ${auth.bearer}`,
          },
        }
      );

      if (!storageRes.ok || !storageRes.body) {
        res.status(storageRes.status || 404).json({ ok: false, error: 'Recording unavailable.' });
        return;
      }

      const contentLength = storageRes.headers.get('content-length');
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex, noarchive, nosnippet');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }

      const reader = storageRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (!res.write(Buffer.from(value))) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
      } finally {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: 'Recording stream error.' });
      } else {
        res.end();
      }
    }
  });

  // Audit event logger for controlled client security events (screenshot/right-click/etc.)
  app.post('/api/meetings/:id/audit', async (req: Request, res: Response) => {
    const meetingId = req.params.id;
    if (!isValidUuid(meetingId)) {
      res.status(400).json({ ok: false, error: 'Invalid meeting ID.' });
      return;
    }
    const user = await verifyMeetingCaller(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    if (!checkRateLimit(`audit:${user.id}`, 30, 60_000)) {
      res.status(429).json({ ok: false });
      return;
    }
    const body = (req.body || {}) as { action?: unknown; details?: Record<string, unknown> };
    const allowedActions = new Set([
      'recording_started',
      'recording_stopped',
      'recording_uploaded',
      'recording_published',
      'recording_unpublished',
      'security_right_click',
      'security_print_screen',
      'security_tab_blur',
      'security_copy_attempt',
      'hand_raised',
      'hand_lowered',
    ]);
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!allowedActions.has(action)) {
      res.status(400).json({ ok: false, error: 'Unsupported audit action.' });
      return;
    }
    await writeAuditLog(user, meetingId, action, user.id, body.details);
    res.json({ ok: true });
  });
}
