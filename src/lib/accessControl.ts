export const FREEZE_UNTIL_ISO = '2026-12-12T20:00:00+05:30';
export const FREEZE_STARTED_ISO = '2026-12-09T14:40:00+05:30';
export const MAX_STUDENT_REGISTRATIONS = 700;

export interface AccessControlStatus {
  serverNow: string;
  freezeUntil: string;
  freezeStartedCutoff: string;
  isFrozen: boolean;
  registeredCount: number;
  maxStudents: number;
  limitReached: boolean;
  canRegister: boolean;
  message: string;
  clockOffsetMs: number;
}

export function isFrozenAtTimestamp(nowMs = Date.now()): boolean {
  const freezeUntilMs = Date.parse(FREEZE_UNTIL_ISO);
  return Number.isFinite(freezeUntilMs) ? nowMs < freezeUntilMs : false;
}

export function getInitialAccessControlStatus(): AccessControlStatus {
  const nowMs = Date.now();
  const isFrozen = isFrozenAtTimestamp(nowMs);
  return {
    serverNow: new Date(nowMs).toISOString(),
    freezeUntil: FREEZE_UNTIL_ISO,
    freezeStartedCutoff: FREEZE_STARTED_ISO,
    isFrozen,
    registeredCount: 1,
    maxStudents: MAX_STUDENT_REGISTRATIONS,
    limitReached: false,
    canRegister: !isFrozen,
    message: isFrozen ? 'Registration is closed' : 'Registration is open',
    clockOffsetMs: 0,
  };
}

export async function fetchAccessControlStatus(): Promise<AccessControlStatus> {
  const fallback = getInitialAccessControlStatus();
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const res = await fetch('/api/access-control/status', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return fallback;
    }
    const data = (await res.json()) as Partial<AccessControlStatus> & { ok?: boolean };
    if (!data || typeof data.isFrozen !== 'boolean') {
      return fallback;
    }

    const serverNowMs =
      typeof data.serverNow === 'string' && Number.isFinite(Date.parse(data.serverNow))
        ? Date.parse(data.serverNow)
        : Date.now();
    const clockOffsetMs = serverNowMs - Date.now();

    return {
      serverNow: data.serverNow || new Date(serverNowMs).toISOString(),
      freezeUntil: data.freezeUntil || FREEZE_UNTIL_ISO,
      freezeStartedCutoff: data.freezeStartedCutoff || FREEZE_STARTED_ISO,
      isFrozen: data.isFrozen,
      registeredCount:
        typeof data.registeredCount === 'number' ? data.registeredCount : 1,
      maxStudents:
        typeof data.maxStudents === 'number'
          ? data.maxStudents
          : MAX_STUDENT_REGISTRATIONS,
      limitReached: Boolean(data.limitReached),
      canRegister: Boolean(data.canRegister),
      message:
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : data.isFrozen
          ? 'Registration is closed'
          : 'Registration is open',
      clockOffsetMs,
    };
  } catch {
    return fallback;
  }
}

export function getMillisecondsUntilAutoUnfreeze(clockOffsetMs = 0): number | null {
  const freezeUntilMs = Date.parse(FREEZE_UNTIL_ISO);
  if (!Number.isFinite(freezeUntilMs)) return null;
  const effectiveNowMs = Date.now() + clockOffsetMs;
  const remaining = freezeUntilMs - effectiveNowMs;
  return remaining > 0 ? remaining : 0;
}
