const TECHNICAL_ERROR_PATTERN =
  /supabase|postgres|postgrest|schema cache|pgrst|sql|relation\s+"|column\s+"|function\s+public\.|rpc|row-level security|rls|jwt|stack|syntax error|violates\s+/i;

const PERMISSION_ERROR_PATTERN =
  /row-level security|permission denied|not authorized|only the super admin|only administrators|insufficient privilege|42501/i;

const AUTH_SESSION_PATTERN =
  /jwt expired|invalid jwt|session expired|not authenticated|refresh token/i;

export function sanitizeErrorMessage(
  rawMessage?: string | null,
  fallback = 'Unable to complete this action. Please try again.'
): string {
  const raw = (rawMessage || '').trim();
  if (!raw) return fallback;

  if (/aborterror|signal is aborted|the user aborted a request/i.test(raw)) {
    return fallback;
  }

  if (PERMISSION_ERROR_PATTERN.test(raw)) {
    if (import.meta.env.DEV) {
      console.warn('[PortalError][Permission]', raw);
    }
    return 'You do not have permission to perform this action.';
  }

  if (AUTH_SESSION_PATTERN.test(raw)) {
    if (import.meta.env.DEV) {
      console.warn('[PortalError][Auth]', raw);
    }
    return 'Your session has expired. Please log out and sign in again.';
  }

  if (TECHNICAL_ERROR_PATTERN.test(raw)) {
    if (import.meta.env.DEV) {
      console.warn('[PortalError][Database]', raw);
    }
    return fallback;
  }

  if (/failed to fetch|networkerror|network request failed|load failed/i.test(raw)) {
    if (import.meta.env.DEV) {
      console.warn('[PortalError][Network]', raw);
    }
    return 'Network error. Please check your internet connection and try again.';
  }

  return raw;
}
