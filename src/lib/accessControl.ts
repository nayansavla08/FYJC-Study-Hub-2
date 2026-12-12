export const MAX_STUDENT_REGISTRATIONS = 700;

export interface AccessControlStatus {
  serverNow: string;
  isFrozen: boolean;
  registeredCount: number;
  maxStudents: number;
  limitReached: boolean;
  canRegister: boolean;
  message: string;
  clockOffsetMs: number;
}

export function isFrozenAtTimestamp(): boolean {
  return false;
}

export function getInitialAccessControlStatus(): AccessControlStatus {
  return {
    serverNow: new Date().toISOString(),
    isFrozen: false,
    registeredCount: 0,
    maxStudents: MAX_STUDENT_REGISTRATIONS,
    limitReached: false,
    canRegister: true,
    message: 'Registration is open',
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
    if (!data || typeof data.canRegister !== 'boolean') {
      return fallback;
    }

    const serverNowMs =
      typeof data.serverNow === 'string' && Number.isFinite(Date.parse(data.serverNow))
        ? Date.parse(data.serverNow)
        : Date.now();
    const clockOffsetMs = serverNowMs - Date.now();

    return {
      serverNow: data.serverNow || new Date(serverNowMs).toISOString(),
      isFrozen: false,
      registeredCount:
        typeof data.registeredCount === 'number' ? data.registeredCount : 0,
      maxStudents:
        typeof data.maxStudents === 'number'
          ? data.maxStudents
          : MAX_STUDENT_REGISTRATIONS,
      limitReached: false,
      canRegister: true,
      message: 'Registration is open',
      clockOffsetMs,
    };
  } catch {
    return fallback;
  }
}

export function getMillisecondsUntilAutoUnfreeze(): number | null {
  return null;
}
