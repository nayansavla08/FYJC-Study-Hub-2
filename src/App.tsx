import { Suspense, useEffect, useState } from 'react';
import AuthPanel, { type AuthMode, type RecoveryViewStatus } from './components/AuthPanel';
import BrowserProtection from './components/BrowserProtection';
import { lazyWithRetry } from './lib/lazyWithRetry';
import {
  supabase,
  getSavedSession,
  saveSession,
  clearSession,
  fetchStudentProfile,
  fetchAdminProfile,
  isExplicitAdminRole,
  subscribeStudentProfile,
  logoutAccount,
  getInitialRecoveryLocationSnapshot,
  hasDetectedPasswordRecoveryEvent,
  clearDetectedPasswordRecoveryEvent,
  type AuthActionResult,
  type StudentProfile,
  type AdminProfile,
} from './lib/supabase';
import {
  establishRecoverySession,
  parseRecoveryLocation,
  type ParsedRecoveryLocation,
} from './lib/passwordReset';
import {
  removeLocalBlockedStudent,
} from './lib/blockedStudents';
import { ButtonLabelsProvider } from './components/EditableButtonLabel';
import {
  clearActiveTrackingSession,
  ensureOrHeartbeatStudentTracking,
  isApprovedActiveTrackingStudent,
  subscribeStudentForceLogout,
  triggerSynchronousLogoutTracking,
} from './lib/accountTracking';
import {
  claimActiveDeviceSession,
  CONCURRENT_LOGIN_ERROR,
  heartbeatActiveDeviceSession,
} from './lib/activeSession';
import { setSecurityAlertStudent } from './lib/securityAlerts';
import { checkCurrentStudentLoginRestricted } from './lib/loginRestrictions';

const Dashboard = lazyWithRetry(() => import('./components/Dashboard'));
const AdminAuthGate = lazyWithRetry(() =>
  import('./components/admin/AdminAuthGate').then((m) => ({ default: m.AdminAuthGate }))
);
const AdminPanel = lazyWithRetry(() =>
  import('./components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const SuperAdminView = lazyWithRetry(() => import('./components/SuperAdminView'));

function PortalFallbackSpinner() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#070922]">
      <div className="w-8 h-8 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
    </div>
  );
}

function isExamAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.replace(/\/+$/, '') === '/admin' ||
    window.location.hash.toLowerCase() === '#admin'
  );
}

function hasTamperedAdminOrRoleUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path.startsWith('/super') ||
    hash === '#admin' ||
    hash.includes('admin') ||
    params.has('admin') ||
    params.has('studentId') ||
    params.has('userId') ||
    params.has('uid') ||
    params.has('role')
  );
}

function isStudentRoleSessionActive(): boolean {
  const saved = getSavedSession();
  return saved?.role === 'student';
}

export default function App() {
  const [examAdminOpen, setExamAdminOpen] = useState<boolean>(() =>
    !isStudentRoleSessionActive() && isExamAdminLocation()
  );
  const [verifyingAdminRoute, setVerifyingAdminRoute] = useState<boolean>(() =>
    !isStudentRoleSessionActive() && isExamAdminLocation() && Boolean(supabase)
  );
  const [examAdminToken, setExamAdminToken] = useState<string>('');
  const [adminSubMode, setAdminSubMode] = useState<'exams' | 'marks'>('exams');

  // Strict URL & role check: logged-in students cannot open /admin, #admin, or Ctrl+Shift+A
  useEffect(() => {
    const scrubStudentTamperedUrl = () => {
      if (isStudentRoleSessionActive() && hasTamperedAdminOrRoleUrl()) {
        setExamAdminOpen(false);
        setVerifyingAdminRoute(false);
        setAdminSubMode('exams');
        window.history.replaceState(null, '', '/');
      }
    };

    const syncFromLocation = () => {
      if (isStudentRoleSessionActive()) {
        scrubStudentTamperedUrl();
        return;
      }
      if (isExamAdminLocation()) {
        setExamAdminOpen(true);
      } else {
        setExamAdminOpen(false);
        setVerifyingAdminRoute(false);
        setAdminSubMode('exams');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isStudentRoleSessionActive()) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        typeof e.key === 'string' &&
        e.key.toLowerCase() === 'a'
      ) {
        e.preventDefault();
        setExamAdminOpen(true);
        setAdminSubMode('exams');
        if (window.location.hash.toLowerCase() !== '#admin') {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}#admin`
          );
        }
      }
    };

    scrubStudentTamperedUrl();
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Verify against Supabase auth when admin URL is opened: if active session is student, redirect immediately
  useEffect(() => {
    if (!examAdminOpen || !supabase) {
      setVerifyingAdminRoute(false);
      return;
    }
    let active = true;
    setVerifyingAdminRoute(true);
    void (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!active) return;
        if (!data.user) {
          setVerifyingAdminRoute(false);
          return;
        }
        const adminProfile = await fetchAdminProfile();
        if (!active) return;
        if (!adminProfile || !isExplicitAdminRole(adminProfile.role)) {
          setExamAdminOpen(false);
          setAdminSubMode('exams');
          window.history.replaceState(null, '', '/');
        }
      } finally {
        if (active) setVerifyingAdminRoute(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [examAdminOpen]);

  const handleCloseExamAdmin = () => {
    setExamAdminOpen(false);
    setVerifyingAdminRoute(false);
    setAdminSubMode('exams');
    if (typeof window !== 'undefined') {
      if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
        window.history.replaceState(null, '', '/');
      } else if (window.location.hash.toLowerCase() === '#admin') {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`
        );
      }
    }
  };

  if (examAdminOpen) {
    if (verifyingAdminRoute) {
      return <PortalFallbackSpinner />;
    }
    if (adminSubMode === 'marks') {
      return (
        <ButtonLabelsProvider isAdmin={Boolean(examAdminToken)}>
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0A1633]">
          <div className="bg-slate-900 border-b border-slate-700 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
            <span className="font-semibold">
              My Result — Super Admin Marks Console
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAdminSubMode('exams')}
                className="px-3 py-1 rounded bg-[#0a368a] hover:bg-[#082c70] font-bold cursor-pointer"
              >
                Switch to IT Exam Controller
              </button>
              <button
                type="button"
                onClick={handleCloseExamAdmin}
                className="px-3 py-1 rounded bg-white text-slate-900 font-bold hover:bg-slate-200 cursor-pointer"
              >
                Return to Study Hub
              </button>
            </div>
          </div>
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#0A1633] flex items-center justify-center text-white text-sm font-bold">
                Loading...
              </div>
            }
          >
            <SuperAdminView />
          </Suspense>
        </div>
        </ButtonLabelsProvider>
      );
    }

    return (
      <ButtonLabelsProvider isAdmin={Boolean(examAdminToken)}>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f8fafc] text-slate-900">
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-slate-700 text-sm font-bold">
              Loading...
            </div>
          }
        >
          {!examAdminToken ? (
            <AdminAuthGate
              onAuthenticated={(token) => setExamAdminToken(token)}
              onBackToStudent={handleCloseExamAdmin}
              extraFooterAction={
                <button
                  type="button"
                  onClick={() => setAdminSubMode('marks')}
                  className="text-xs font-semibold text-slate-500 hover:text-[#0a368a] underline cursor-pointer"
                >
                  My Result Marks Console
                </button>
              }
            />
          ) : (
            <AdminPanel
              adminToken={examAdminToken}
              onLogout={() => setExamAdminToken('')}
              onBackToStudent={handleCloseExamAdmin}
              onExamsChanged={() => {
                window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
              }}
              extraHeaderActions={
                <button
                  type="button"
                  onClick={() => setAdminSubMode('marks')}
                  className="px-3 py-2 border border-slate-300 text-xs font-semibold rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  My Result Marks
                </button>
              }
            />
          )}
        </Suspense>
      </div>
      </ButtonLabelsProvider>
    );
  }

  return <MainPortalApp />;
}

interface EmailCallbackInfo {
  type: string;
  code: string;
  tokenHash: string;
  hasAccessToken: boolean;
  errorDesc: string;
  isConfirmationCallback: boolean;
  isErrorCallback: boolean;
}

function getEmailCallbackInfo(): EmailCallbackInfo {
  const empty: EmailCallbackInfo = {
    type: '',
    code: '',
    tokenHash: '',
    hasAccessToken: false,
    errorDesc: '',
    isConfirmationCallback: false,
    isErrorCallback: false,
  };
  if (typeof window === 'undefined') return empty;
  const searchParams = new URLSearchParams(window.location.search);
  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(rawHash);

  const type = (
    searchParams.get('type') ||
    hashParams.get('type') ||
    ''
  )
    .trim()
    .toLowerCase();
  const code = (searchParams.get('code') || '').trim();
  const tokenHash = (searchParams.get('token_hash') || '').trim();
  const hasAccessToken = hashParams.has('access_token');
  const errorDesc = (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    ''
  ).trim();

  const isRecovery = type === 'recovery';
  const isConfirmationCallback =
    !isRecovery &&
    (type === 'signup' ||
      type === 'email' ||
      hasAccessToken ||
      Boolean(code) ||
      Boolean(tokenHash));
  const isErrorCallback = !isRecovery && Boolean(errorDesc);

  return {
    type,
    code,
    tokenHash,
    hasAccessToken,
    errorDesc,
    isConfirmationCallback,
    isErrorCallback,
  };
}

function getEffectiveRecoverySnapshot(): ParsedRecoveryLocation | null {
  if (typeof window === 'undefined') return null;
  const live = parseRecoveryLocation(
    window.location.pathname,
    window.location.search,
    window.location.hash
  );
  const initial = getInitialRecoveryLocationSnapshot();
  if (!initial) return live;
  return {
    pathname: live.pathname,
    isResetPasswordPath: live.isResetPasswordPath || initial.isResetPasswordPath,
    isForgotPasswordPath: live.isForgotPasswordPath || initial.isForgotPasswordPath,
    type: live.type || initial.type,
    code: live.code || initial.code,
    tokenHash: live.tokenHash || initial.tokenHash,
    accessToken: live.accessToken || initial.accessToken,
    refreshToken: live.refreshToken || initial.refreshToken,
    error: live.error || initial.error,
    errorCode: live.errorCode || initial.errorCode,
    errorDescription: live.errorDescription || initial.errorDescription,
    hasToken: live.hasToken || initial.hasToken,
    hasError: live.hasError || initial.hasError,
    isRecoveryContext: live.isRecoveryContext || initial.isRecoveryContext,
  };
}

function hasLocalAuthCandidate(): boolean {
  if (!supabase || typeof window === 'undefined') return false;
  const rec = getEffectiveRecoverySnapshot();
  if (rec?.isResetPasswordPath || rec?.isForgotPasswordPath || rec?.isRecoveryContext) {
    return false;
  }
  const cb = getEmailCallbackInfo();
  if (cb.isConfirmationCallback || cb.isErrorCallback) return true;
  if (getSavedSession()) return true;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(k);
        if (val && val.includes('access_token')) return true;
      }
    }
  } catch {
    return Boolean(getSavedSession());
  }
  return false;
}

function getInitialAuthMode(): AuthMode {
  if (typeof window === 'undefined') return 'register';
  const rec = getEffectiveRecoverySnapshot();
  if (rec) {
    const hasRecTokenOrErr =
      rec.hasToken || rec.hasError || hasDetectedPasswordRecoveryEvent();
    if (rec.isResetPasswordPath || rec.isRecoveryContext) {
      return hasRecTokenOrErr ? 'reset' : 'forgot';
    }
    if (rec.isForgotPasswordPath) {
      return 'forgot';
    }
  }
  const searchParams = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  const modeParam = (searchParams.get('mode') || '').trim().toLowerCase();
  if (modeParam === 'login' || hash === '#login') return 'login';
  if (modeParam === 'forgot') return 'forgot';
  return 'register';
}

function MainPortalApp() {
  const [mode, setMode] = useState<AuthMode>(() => getInitialAuthMode());
  const [recoveryStatus, setRecoveryStatus] = useState<RecoveryViewStatus>('verifying');
  const [recoveryErrorMessage, setRecoveryErrorMessage] = useState<string | null>(null);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [authErrorNotice, setAuthErrorNotice] = useState<string | null>(null);
  const [authSuccessNotice, setAuthSuccessNotice] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(() =>
    hasLocalAuthCandidate()
  );

  async function isStudentLicenseDeactivated(
    profile: StudentProfile
  ): Promise<boolean> {
    if (profile.is_blocked === true || profile.license_status === 'deactivated') {
      return true;
    }
    if (profile.license_status === 'activated' || profile.license_status === 'awaiting') {
      removeLocalBlockedStudent(profile.id, profile.email);
      return false;
    }
    if (supabase && profile.id) {
      const { data, error } = await supabase
        .from('student_licenses')
        .select('license_status')
        .eq('student_id', String(profile.id))
        .maybeSingle();
      if (!error && data) {
        const st = String((data as { license_status?: string }).license_status || '')
          .trim()
          .toUpperCase();
        if (st === 'DEACTIVATED') return true;
      }
    }
    return false;
  }

  // Keep browser path synced when navigating Forgot Password / Login / Register
  const handleAuthModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    if (typeof window === 'undefined') return;
    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
    if (nextMode === 'forgot' && currentPath !== '/forgot-password') {
      window.history.pushState(null, '', '/forgot-password');
    } else if (
      (nextMode === 'login' || nextMode === 'register') &&
      (currentPath === '/forgot-password' || currentPath === '/reset-password')
    ) {
      window.history.replaceState(null, '', '/');
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      if (student || admin) return;
      const p = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
      if (p === '/forgot-password') {
        setMode('forgot');
      } else if (p === '/reset-password') {
        window.history.replaceState(null, '', '/forgot-password');
        setMode('forgot');
      } else if (p === '/' || p === '') {
        setMode('login');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [student, admin]);

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      const rec = getEffectiveRecoverySnapshot();
      const recoveryEventFired = hasDetectedPasswordRecoveryEvent();

      // 1. Handle /reset-password & password recovery callbacks FIRST (isolated from dashboard login)
      if (rec && (rec.isResetPasswordPath || rec.isRecoveryContext || recoveryEventFired)) {
        const hasAnyTokenOrError =
          rec.hasToken || rec.hasError || recoveryEventFired;

        if (!hasAnyTokenOrError) {
          // Step 5.4: Opened /reset-password without token -> show Forgot Password Page directly
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/forgot-password');
          }
          if (mounted) {
            setStudent(null);
            setAdmin(null);
            setRecoveryStatus('verifying');
            setRecoveryErrorMessage(null);
            setMode('forgot');
            setCheckingSession(false);
          }
          return;
        }

        if (mounted) {
          setStudent(null);
          setAdmin(null);
          setMode('reset');
          setRecoveryStatus('verifying');
          setRecoveryErrorMessage(null);
        }

        const res = await establishRecoverySession(supabase, rec, recoveryEventFired);
        if (!mounted) return;

        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', '/reset-password');
        }

        if (res.status === 'ready') {
          setRecoveryErrorMessage(null);
          setRecoveryStatus('ready');
          setCheckingSession(false);
          return;
        }

        if (res.status === 'missing_token') {
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/forgot-password');
          }
          setMode('forgot');
          setRecoveryStatus('verifying');
          setRecoveryErrorMessage(null);
          setCheckingSession(false);
          return;
        }

        setRecoveryErrorMessage(res.message);
        setRecoveryStatus('error');
        setCheckingSession(false);
        return;
      }

      // 2. If user directly opened /forgot-password, show Forgot Password Page immediately
      if (rec?.isForgotPasswordPath) {
        if (mounted) {
          setStudent(null);
          setAdmin(null);
          setMode('forgot');
          setCheckingSession(false);
        }
        return;
      }

      const saved = getSavedSession();
      const cb = getEmailCallbackInfo();

      if (!supabase) {
        clearSession();
        if (mounted) setCheckingSession(false);
        return;
      }

      if (cb.isErrorCallback) {
        clearSession();
        await supabase.auth.signOut();
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', '/');
        }
        if (mounted) {
          setStudent(null);
          setAdmin(null);
          setMode('login');
          setAuthErrorNotice(
            /expired|invalid/i.test(cb.errorDesc)
              ? 'Verification link expired or invalid. Please log in or request a new link.'
              : 'Unable to verify email link. Please try logging in.'
          );
          setCheckingSession(false);
        }
        return;
      }

      if (cb.isConfirmationCallback) {
        let verifiedOk = false;
        try {
          if (cb.code) {
            const existingSession = await supabase.auth.getSession();
            if (!existingSession.data.session) {
              const exRes = await supabase.auth.exchangeCodeForSession(cb.code);
              verifiedOk = Boolean(exRes.data.session || exRes.data.user);
            } else {
              verifiedOk = true;
            }
          } else if (cb.tokenHash) {
            const otpType = cb.type === 'email' ? 'email' : 'signup';
            const otpRes = await supabase.auth.verifyOtp({
              token_hash: cb.tokenHash,
              type: otpType,
            });
            verifiedOk = !otpRes.error;
          } else if (cb.hasAccessToken) {
            const sesRes = await supabase.auth.getSession();
            verifiedOk = Boolean(sesRes.data.session);
          }

          if (!verifiedOk) {
            const { data: checkUser } = await supabase.auth.getUser();
            verifiedOk = Boolean(checkUser.user?.email_confirmed_at);
          }
        } catch {
          verifiedOk = false;
        }

        // Redirect verified Student directly to the Login Page (not logged in yet)
        clearSession();
        await supabase.auth.signOut();
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', '/');
        }
        if (mounted) {
          setStudent(null);
          setAdmin(null);
          setMode('login');
          if (verifiedOk || cb.type === 'signup' || cb.type === 'email') {
            setAuthSuccessNotice(
              'Your email verification is successful. Please Login now and complete your profile.'
            );
          } else {
            setAuthErrorNotice(
              'Verification link could not be confirmed. Please try logging in or register again.'
            );
          }
          setCheckingSession(false);
        }
        return;
      }

      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        clearSession();
        if (mounted) {
          setStudent(null);
          setAdmin(null);
          setCheckingSession(false);
        }
        return;
      }

      if (saved?.role === 'student') {
        const studentProfile = await fetchStudentProfile(
          authData.user.email || saved.email,
          saved.id
        );
        if (!mounted) return;
        const isRejectedOnly =
          (studentProfile?.approval_status || '').toLowerCase() === 'rejected' &&
          studentProfile?.license_status !== 'activated' &&
          studentProfile?.license_status !== 'awaiting' &&
          !studentProfile?.is_blocked;
        const isDeactivated = studentProfile
          ? await isStudentLicenseDeactivated(studentProfile)
          : false;
        if (!mounted) return;
        if (
          studentProfile &&
          studentProfile.role === 'student' &&
          !isRejectedOnly &&
          !isDeactivated
        ) {
          const isLoginRestricted = await checkCurrentStudentLoginRestricted(
            studentProfile.email,
            studentProfile.login_restricted
          );
          if (!mounted) return;
          if (isLoginRestricted) {
            clearSession();
            await supabase.auth.signOut().catch(() => undefined);
            setStudent(null);
            setAdmin(null);
            setMode('login');
            if (mounted) setCheckingSession(false);
            return;
          }
          const lockRes = await claimActiveDeviceSession();
          if (!mounted) return;
          if (lockRes.blocked) {
            clearSession();
            await supabase.auth.signOut();
            setStudent(null);
            setAdmin(null);
            setAuthErrorNotice(lockRes.message || CONCURRENT_LOGIN_ERROR);
            setMode('login');
          } else {
            setStudent({ ...studentProfile, is_blocked: false });
            setAdmin(null);
          }
        } else {
          clearSession();
          await supabase.auth.signOut();
          setStudent(null);
          setAdmin(null);
          if (isDeactivated) {
            setAuthErrorNotice('Your Account License is Deactivated, Contact Admin');
            setMode('login');
          }
        }
        if (mounted) setCheckingSession(false);
        return;
      }

      if (saved?.role === 'admin') {
        const adminProfile = await fetchAdminProfile(saved.email, saved.id);
        if (!mounted) return;
        if (adminProfile && isExplicitAdminRole(adminProfile.role)) {
          setAdmin(adminProfile);
          setStudent(null);
        } else {
          clearSession();
          await supabase.auth.signOut();
          setAdmin(null);
          setStudent(null);
        }
        if (mounted) setCheckingSession(false);
        return;
      }

      // No saved descriptor: check verified profiles directly
      const [adminProfile, studentProfile] = await Promise.all([
        fetchAdminProfile(),
        fetchStudentProfile(),
      ]);
      if (!mounted) return;
      if (adminProfile && isExplicitAdminRole(adminProfile.role)) {
        saveSession({
          role: 'admin',
          email: adminProfile.email,
          id: adminProfile.id,
        });
        setAdmin(adminProfile);
        setStudent(null);
      } else {
        const isRejectedOnly =
          (studentProfile?.approval_status || '').toLowerCase() === 'rejected' &&
          studentProfile?.license_status !== 'activated' &&
          studentProfile?.license_status !== 'awaiting' &&
          !studentProfile?.is_blocked;
        const isDeactivated = studentProfile
          ? await isStudentLicenseDeactivated(studentProfile)
          : false;
        if (!mounted) return;
        if (
          studentProfile &&
          studentProfile.role === 'student' &&
          !isRejectedOnly &&
          !isDeactivated
        ) {
          const isLoginRestricted = await checkCurrentStudentLoginRestricted(
            studentProfile.email,
            studentProfile.login_restricted
          );
          if (!mounted) return;
          if (isLoginRestricted) {
            clearSession();
            await supabase.auth.signOut().catch(() => undefined);
            setStudent(null);
            setAdmin(null);
            setMode('login');
            if (mounted) setCheckingSession(false);
            return;
          }
          saveSession({
            role: 'student',
            email: studentProfile.email,
            id: studentProfile.id,
          });
          setStudent({ ...studentProfile, is_blocked: false });
          setAdmin(null);
        } else {
          clearSession();
          await supabase.auth.signOut();
          setStudent(null);
          setAdmin(null);
          if (isDeactivated) {
            setAuthErrorNotice('Your Account License is Deactivated, Contact Admin');
            setMode('login');
          }
        }
      }

      if (mounted) {
        setCheckingSession(false);
      }
    }

    void restoreSession();

    const authListener = supabase?.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setStudent(null);
        setAdmin(null);
        setMode('reset');
        setRecoveryErrorMessage(null);
        setRecoveryStatus('ready');
        setCheckingSession(false);
      }
    });

    return () => {
      mounted = false;
      authListener?.data.subscription.unsubscribe();
    };
  }, []);

  // Live subscription + visibility/periodic check for the logged-in student's status in Supabase profiles table
  useEffect(() => {
    if (!student?.email) return;
    let active = true;
    const targetEmail = student.email;
    const targetId = student.id;

    let lastProfileRefreshAt = Date.now();
    let lastRestrictionCheckAt = Date.now();

    const refreshStudent = async (force = false) => {
      if (!force && document.visibilityState === 'hidden') return;
      if (!force && Date.now() - lastProfileRefreshAt < 60_000) return;
      lastProfileRefreshAt = Date.now();

      const latest = await fetchStudentProfile(targetEmail, targetId, undefined, { force });
      if (!active) return;
      const isRejectedOnly =
        (latest?.approval_status || '').toLowerCase() === 'rejected' &&
        latest?.license_status !== 'activated' &&
        latest?.license_status !== 'awaiting' &&
        !latest?.is_blocked;
      const isDeactivated = latest
        ? await isStudentLicenseDeactivated(latest)
        : false;
      if (!active) return;
      if (!latest || isRejectedOnly || isDeactivated) {
        // Student was deleted, rejected, or deactivated by Admin
        clearSession();
        if (supabase) {
          await supabase.auth.signOut();
        }
        setStudent(null);
        if (isDeactivated) {
          setAuthErrorNotice('Your Account License is Deactivated, Contact Admin');
        }
        setMode('login');
      } else {
        // Only run login-restriction RPC when forced, changed, or every 5 minutes
        const shouldCheckRestriction =
          force ||
          Boolean(latest.login_restricted) ||
          Date.now() - lastRestrictionCheckAt > 5 * 60_000;
        if (shouldCheckRestriction) {
          lastRestrictionCheckAt = Date.now();
          const isLoginRestricted = await checkCurrentStudentLoginRestricted(
            latest.email,
            latest.login_restricted
          );
          if (!active) return;
          if (isLoginRestricted) {
            clearSession();
            if (supabase) {
              await supabase.auth.signOut().catch(() => undefined);
            }
            setStudent(null);
            setMode('login');
            return;
          }
        }
        const synced = { ...latest, is_blocked: false };
        setStudent((prev) => (JSON.stringify(prev) === JSON.stringify(synced) ? prev : synced));
      }
    };

    const unsubscribe = subscribeStudentProfile(
      targetEmail,
      () => {
        void refreshStudent(true);
      },
      targetId
    );

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshStudent(false);
      }
    };
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    // Fallback safety poll every 5 minutes (instant updates arrive via filtered Realtime)
    const pollTimer = window.setInterval(() => {
      void refreshStudent(false);
    }, 5 * 60_000);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.clearInterval(pollTimer);
    };
  }, [student?.email, student?.id]);

  // Background session tracking for Approved Active students (strictly silent on student side)
  useEffect(() => {
    if (!isApprovedActiveTrackingStudent(student)) {
      clearActiveTrackingSession();
      return;
    }

    let active = true;
    const handleForcedSignOut = async () => {
      if (!active) return;
      active = false;
      clearActiveTrackingSession();
      clearSession();
      if (supabase) {
        await supabase.auth.signOut().catch(() => undefined);
      }
      setStudent(null);
      setAuthErrorNotice('Your session has ended. Please log in again.');
      setMode('login');
    };

    let lastTrackingRunAt = 0;
    const runTrackingCheck = (force = false) => {
      if (!active || !student) return;
      if (!force && document.visibilityState === 'hidden') return;
      if (!force && Date.now() - lastTrackingRunAt < 60_000) return;
      lastTrackingRunAt = Date.now();

      void heartbeatActiveDeviceSession();
      void ensureOrHeartbeatStudentTracking(student).then((res) => {
        if (!active) return;
        if (res.forceLogout) {
          void handleForcedSignOut();
        }
      });
    };

    runTrackingCheck(true);

    const unsubRealtime = subscribeStudentForceLogout(
      student?.id,
      () => {
        void handleForcedSignOut();
      },
      student?.email
    );

    // Heartbeat every 3 minutes while active (forced logout arrives instantaneously via filtered Realtime)
    const hbTimer = window.setInterval(() => runTrackingCheck(false), 3 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        runTrackingCheck(false);
      }
    };
    const onPageShow = () => {
      runTrackingCheck(false);
    };
    const onFocus = () => {
      runTrackingCheck(false);
    };
    const onPageHide = (event: PageTransitionEvent) => {
      if (event.persisted) return;
      triggerSynchronousLogoutTracking();
    };
    const onBeforeUnload = () => {
      triggerSynchronousLogoutTracking();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      active = false;
      unsubRealtime();
      window.clearInterval(hbTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [
    student?.id,
    student?.email,
    student?.role,
    student?.approval_status,
    student?.license_status,
    student?.is_blocked,
  ]);

  // Sync active student identity for silent Admin-only security alerts (strictly cleared for Admins)
  useEffect(() => {
    if (admin && isExplicitAdminRole(admin.role)) {
      setSecurityAlertStudent(null);
      return;
    }
    if (
      student &&
      student.role === 'student' &&
      !student.is_blocked &&
      student.license_status !== 'deactivated'
    ) {
      setSecurityAlertStudent({
        id: String(student.id || ''),
        name: String(student.full_name || student.email || 'Student'),
        email: String(student.email || ''),
        division: String(student.division || '').trim(),
      });
      return;
    }
    setSecurityAlertStudent(null);
  }, [admin, student]);

  // Re-verify active admin session on auth state change (fail-closed)
  useEffect(() => {
    if (!admin || !supabase) return;
    let active = true;
    const client = supabase;

    const verifyAdmin = async () => {
      const latest = await fetchAdminProfile();
      if (!active) return;
      if (!latest || !isExplicitAdminRole(latest.role)) {
        clearSession();
        await client.auth.signOut();
        if (!active) return;
        setAdmin(null);
        setMode('login');
      } else {
        setAdmin((prev) => (JSON.stringify(prev) === JSON.stringify(latest) ? prev : latest));
      }
    };

    const { data: authSub } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        if (!active) return;
        clearSession();
        setAdmin(null);
        setMode('login');
      } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void verifyAdmin();
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [admin?.email, admin?.id]);

  const handleLoginSuccess = (
    result: Extract<AuthActionResult, { ok: true }>
  ) => {
    if (result.role === 'admin' && isExplicitAdminRole(result.admin.role)) {
      clearActiveTrackingSession();
      setAdmin(result.admin);
      setStudent(null);
    } else if (
      result.role === 'student' &&
      result.student.role === 'student'
    ) {
      clearActiveTrackingSession();
      setStudent(result.student);
      setAdmin(null);
    } else {
      clearActiveTrackingSession();
      clearSession();
      setStudent(null);
      setAdmin(null);
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    setStudent(null);
    setAdmin(null);
    setMode('login');
  };

  // Warm Dashboard chunk in background on login/register screen so opening Dashboard is instant
  useEffect(() => {
    if (checkingSession || admin || student) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        void import('./components/Dashboard');
      }, { timeout: 2000 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleId);
        }
      };
    }
    const timer = window.setTimeout(() => {
      void import('./components/Dashboard');
    }, 900);
    return () => window.clearTimeout(timer);
  }, [checkingSession, admin, student]);

  const protectPortal = !(admin && isExplicitAdminRole(admin.role));
  const isVerifiedAdmin = Boolean(admin && isExplicitAdminRole(admin.role));

  if (checkingSession) {
    return (
      <ButtonLabelsProvider isAdmin={false}>
        <BrowserProtection enabled={protectPortal} />
        <div className="min-h-screen w-full flex items-center justify-center bg-[#070922]">
          <div className="w-8 h-8 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
        </div>
      </ButtonLabelsProvider>
    );
  }

  if (isVerifiedAdmin && admin) {
    return (
      <ButtonLabelsProvider isAdmin={true}>
        <Suspense fallback={<PortalFallbackSpinner />}>
          <Dashboard
            role="admin"
            admin={admin}
            onLogout={handleLogout}
          />
        </Suspense>
      </ButtonLabelsProvider>
    );
  }

  if (
    student &&
    student.role === 'student' &&
    !student.is_blocked &&
    student.license_status !== 'deactivated'
  ) {
    return (
      <ButtonLabelsProvider isAdmin={false}>
        <BrowserProtection enabled={protectPortal} />
        <Suspense fallback={<PortalFallbackSpinner />}>
          <Dashboard
            role="student"
            student={student}
            onStudentChange={setStudent}
            onLogout={handleLogout}
          />
        </Suspense>
      </ButtonLabelsProvider>
    );
  }

  return (
    <ButtonLabelsProvider isAdmin={false}>
      <BrowserProtection enabled={protectPortal} />
      <AuthPanel
        mode={mode}
        onToggleMode={handleAuthModeChange}
        onLoginSuccess={(result) => {
          setAuthErrorNotice(null);
          setAuthSuccessNotice(null);
          handleLoginSuccess(result);
        }}
        externalError={authErrorNotice}
        onClearExternalError={() => setAuthErrorNotice(null)}
        externalSuccess={authSuccessNotice}
        onClearExternalSuccess={() => setAuthSuccessNotice(null)}
        recoveryStatus={recoveryStatus}
        recoveryErrorMessage={recoveryErrorMessage}
        onRecoveryExpiredOrInvalid={(msg) => {
          clearDetectedPasswordRecoveryEvent();
          setRecoveryErrorMessage(msg);
          setRecoveryStatus('error');
        }}
        onPasswordResetComplete={() => {
          clearDetectedPasswordRecoveryEvent();
          setStudent(null);
          setAdmin(null);
          setRecoveryErrorMessage(null);
          setRecoveryStatus('verifying');
          setAuthErrorNotice(null);
          setAuthSuccessNotice('Please login with your new password.');
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/');
          }
          setMode('login');
        }}
      />
    </ButtonLabelsProvider>
  );
}
