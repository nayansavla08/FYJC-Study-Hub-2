import type { SupabaseClient } from '@supabase/supabase-js';

export const PASSWORD_RESET_REDIRECT_URL = 'https://myfyjc.vercel.app/reset-password';

export const FORGOT_PASSWORD_SUCCESS_MESSAGE =
  'If this email is registered, a password reset link has been sent. Please check your Inbox and Spam Folder.';

export const RECOVERY_EXPIRED_MESSAGE =
  'This link has expired. Please request a new reset link.';

export const RECOVERY_INVALID_MESSAGE =
  'Invalid link. Please request a new reset link.';

export interface ParsedRecoveryLocation {
  pathname: string;
  isResetPasswordPath: boolean;
  isForgotPasswordPath: boolean;
  type: string;
  code: string;
  tokenHash: string;
  accessToken: string;
  refreshToken: string;
  error: string;
  errorCode: string;
  errorDescription: string;
  hasToken: boolean;
  hasError: boolean;
  isRecoveryContext: boolean;
}

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').replace(/\/+$/, '').toLowerCase();
  return cleaned || '/';
}

export function parseRecoveryLocation(
  pathname: string,
  search: string,
  hash: string
): ParsedRecoveryLocation {
  const normPath = normalizePathname(pathname);
  const isResetPasswordPath = normPath === '/reset-password';
  const isForgotPasswordPath = normPath === '/forgot-password';

  const searchParams = new URLSearchParams(search || '');
  const rawHash = (hash || '').startsWith('#') ? (hash || '').slice(1) : hash || '';
  const hashParams = new URLSearchParams(rawHash);

  const type = (searchParams.get('type') || hashParams.get('type') || '')
    .trim()
    .toLowerCase();
  const code = (searchParams.get('code') || hashParams.get('code') || '').trim();
  const tokenHash = (
    searchParams.get('token_hash') ||
    hashParams.get('token_hash') ||
    ''
  ).trim();
  const accessToken = (
    hashParams.get('access_token') ||
    searchParams.get('access_token') ||
    ''
  ).trim();
  const refreshToken = (
    hashParams.get('refresh_token') ||
    searchParams.get('refresh_token') ||
    ''
  ).trim();
  const error = (
    searchParams.get('error') ||
    hashParams.get('error') ||
    ''
  ).trim();
  const errorCode = (
    searchParams.get('error_code') ||
    hashParams.get('error_code') ||
    ''
  ).trim();
  const errorDescription = (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    ''
  ).trim();

  const hasToken = Boolean(code || tokenHash || accessToken);
  const hasError = Boolean(error || errorCode || errorDescription);
  const isRecoveryContext =
    type === 'recovery' || (isResetPasswordPath && (hasToken || hasError));

  return {
    pathname: normPath,
    isResetPasswordPath,
    isForgotPasswordPath,
    type,
    code,
    tokenHash,
    accessToken,
    refreshToken,
    error,
    errorCode,
    errorDescription,
    hasToken,
    hasError,
    isRecoveryContext,
  };
}

export function classifyRecoveryError(
  codeOrMessage: string
): { kind: 'expired' | 'invalid'; message: string } {
  const combined = (codeOrMessage || '').toLowerCase();
  if (
    /otp_expired|expired|already[\s_-]*used|consumed|used|token[\s_-]*is[\s_-]*invalid|invalid[\s_-]*or[\s_-]*has[\s_-]*expired|link[\s_-]*is[\s_-]*invalid[\s_-]*or[\s_-]*has[\s_-]*expired/i.test(
      combined
    )
  ) {
    return {
      kind: 'expired',
      message: RECOVERY_EXPIRED_MESSAGE,
    };
  }
  return {
    kind: 'invalid',
    message: RECOVERY_INVALID_MESSAGE,
  };
}

export type EstablishRecoverySessionResult =
  | { status: 'ready'; email: string }
  | { status: 'missing_token' }
  | { status: 'error'; kind: 'expired' | 'invalid'; message: string };

export async function establishRecoverySession(
  client: SupabaseClient | null,
  parsed: ParsedRecoveryLocation,
  detectedRecoveryEvent: boolean
): Promise<EstablishRecoverySessionResult> {
  if (!client) {
    return {
      status: 'error',
      kind: 'invalid',
      message: RECOVERY_INVALID_MESSAGE,
    };
  }

  // 1. Check explicit URL error parameters first (e.g. otp_expired / access_denied)
  if (parsed.hasError) {
    const combined = `${parsed.errorCode} ${parsed.error} ${parsed.errorDescription}`;
    const classified = classifyRecoveryError(combined);
    return {
      status: 'error',
      kind: classified.kind,
      message: classified.message,
    };
  }

  // 2. Check if Supabase SDK already hydrated recovery session from URL before React mounted
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let { data: sessionData } = await client.auth.getSession();

  if (sessionData.session && (detectedRecoveryEvent || parsed.isRecoveryContext)) {
    return {
      status: 'ready',
      email: sessionData.session.user?.email || '',
    };
  }

  // 3. Handle explicit ?token_hash=...&type=recovery (works reliably across mobile email clients)
  if (parsed.tokenHash) {
    const { data, error } = await client.auth.verifyOtp({
      token_hash: parsed.tokenHash,
      type: 'recovery',
    });
    if (error || !data.session) {
      const classified = classifyRecoveryError(
        `${(error as { code?: string } | null)?.code || ''} ${error?.message || ''}`
      );
      return {
        status: 'error',
        kind: classified.kind,
        message: classified.message,
      };
    }
    return {
      status: 'ready',
      email: data.session.user?.email || data.user?.email || '',
    };
  }

  // 4. Handle PKCE ?code=... recovery callback
  if (parsed.code) {
    // Allow GoTrue auto-detect a brief moment if it's currently exchanging code
    if (!sessionData.session) {
      await wait(120);
      sessionData = (await client.auth.getSession()).data;
    }
    if (sessionData.session) {
      return {
        status: 'ready',
        email: sessionData.session.user?.email || '',
      };
    }
    const { data, error } = await client.auth.exchangeCodeForSession(parsed.code);
    if (error || !data.session) {
      const classified = classifyRecoveryError(
        `${(error as { code?: string } | null)?.code || ''} ${error?.message || ''}`
      );
      return {
        status: 'error',
        kind: classified.kind,
        message: classified.message,
      };
    }
    return {
      status: 'ready',
      email: data.session.user?.email || data.user?.email || '',
    };
  }

  // 5. Handle implicit hash/query #access_token=...&refresh_token=...&type=recovery
  if (parsed.accessToken) {
    // Wait briefly in case detectSessionInUrl is finishing asynchronously
    if (!sessionData.session) {
      await wait(180);
      sessionData = (await client.auth.getSession()).data;
    }
    if (sessionData.session) {
      return {
        status: 'ready',
        email: sessionData.session.user?.email || '',
      };
    }

    if (parsed.refreshToken) {
      const { data, error } = await client.auth.setSession({
        access_token: parsed.accessToken,
        refresh_token: parsed.refreshToken,
      });
      if (error || !data.session) {
        const classified = classifyRecoveryError(
          `${(error as { code?: string } | null)?.code || ''} ${error?.message || ''}`
        );
        return {
          status: 'error',
          kind: classified.kind,
          message: classified.message,
        };
      }
      return {
        status: 'ready',
        email: data.session.user?.email || data.user?.email || '',
      };
    }

    // Fallback check when only access_token was provided
    const { data: userRes, error: userErr } = await client.auth.getUser(parsed.accessToken);
    if (userErr || !userRes.user) {
      const classified = classifyRecoveryError(
        `${(userErr as { code?: string } | null)?.code || ''} ${userErr?.message || ''}`
      );
      return {
        status: 'error',
        kind: classified.kind,
        message: classified.message,
      };
    }
    return {
      status: 'ready',
      email: userRes.user.email || '',
    };
  }

  // 6. If PASSWORD_RECOVERY event fired right after getSession, wait one beat before giving up
  if (detectedRecoveryEvent) {
    await wait(200);
    sessionData = (await client.auth.getSession()).data;
    if (sessionData.session) {
      return {
        status: 'ready',
        email: sessionData.session.user?.email || '',
      };
    }
    return {
      status: 'error',
      kind: 'expired',
      message: RECOVERY_EXPIRED_MESSAGE,
    };
  }

  // 7. No token or error anywhere in URL -> direct student to Forgot Password Page
  return { status: 'missing_token' };
}
