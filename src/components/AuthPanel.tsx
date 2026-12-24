import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  registerStudent,
  loginAccount,
  loginAdminOnly,
  requestPasswordReset,
  completePasswordResetUpdate,
  type AuthActionResult,
} from '../lib/supabase';
import { FORGOT_PASSWORD_SUCCESS_MESSAGE } from '../lib/passwordReset';
import {
  fetchActiveAdvertisement,
  subscribeAdvertisementUpdates,
  type SiteAdvertisement,
} from '../lib/advertisements';
import AdvertisementPopupModal from './AdvertisementPopupModal';

export type AuthMode = 'register' | 'login' | 'forgot' | 'reset';

export type RecoveryViewStatus = 'verifying' | 'ready' | 'error';

interface AuthPanelProps {
  mode: AuthMode;
  onToggleMode: (nextMode: AuthMode) => void;
  onLoginSuccess?: (
    result: Extract<AuthActionResult, { ok: true }>
  ) => void;
  externalError?: string | null;
  onClearExternalError?: () => void;
  externalSuccess?: string | null;
  onClearExternalSuccess?: () => void;
  recoveryStatus?: RecoveryViewStatus;
  recoveryErrorMessage?: string | null;
  onRecoveryExpiredOrInvalid?: (message: string) => void;
  onPasswordResetComplete?: () => void;
}

type AdminModalStep = 'closed' | 'portal' | 'login';

export default function AuthPanel({
  mode,
  onToggleMode,
  onLoginSuccess,
  externalError,
  onClearExternalError,
  externalSuccess,
  onClearExternalSuccess,
  recoveryStatus = 'verifying',
  recoveryErrorMessage,
  onRecoveryExpiredOrInvalid,
  onPasswordResetComplete,
}: AuthPanelProps) {

  // Registration state (Email ID -> Password -> Confirm Password -> I Agree -> Register)
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [regError, setRegError] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState('');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccessMsg, setLoginSuccessMsg] = useState('');

  // Submission loading
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Terms modal
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Forgot Password page state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotFeedback, setForgotFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [forgotSubmitting, setForgotSubmitting] = useState(false);

  // Reset Password page state (/reset-password)
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  // Admin Portal & Admin Login Modal
  const [adminStep, setAdminStep] = useState<AdminModalStep>('closed');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  // Optional Admin-published popup advertisement state (no registration freeze)
  const [activeAd, setActiveAd] = useState<SiteAdvertisement | null>(null);
  const [popupDismissed, setPopupDismissed] = useState(false);
  const [showPopup, setShowPopup] = useState(false);

  useEffect(() => {
    let active = true;
    let adExpireTimerId: number | null = null;
    const popupDelayTimerId = window.setTimeout(() => {
      if (active) {
        setShowPopup(true);
      }
    }, 6000);

    const loadAd = async () => {
      const adRes = await fetchActiveAdvertisement();
      if (!active) return;

      setActiveAd(adRes.advertisement);

      if (adRes.advertisement?.expiresAt) {
        const expMs = Date.parse(adRes.advertisement.expiresAt);
        const adRemaining = expMs - adRes.serverNowMs;
        if (Number.isFinite(adRemaining) && adRemaining > 0) {
          const cappedAdDelay = Math.min(adRemaining + 250, 2_147_483_000);
          adExpireTimerId = window.setTimeout(() => {
            void fetchActiveAdvertisement().then((fresh) => {
              if (active) setActiveAd(fresh.advertisement);
            });
          }, cappedAdDelay);
        }
      }
    };

    void loadAd();
    const unsubAd = subscribeAdvertisementUpdates(() => {
      void fetchActiveAdvertisement().then((fresh) => {
        if (!active) return;
        setActiveAd(fresh.advertisement);
        if (fresh.advertisement) {
          setPopupDismissed(false);
        }
      });
    });

    return () => {
      active = false;
      window.clearTimeout(popupDelayTimerId);
      if (adExpireTimerId !== null) window.clearTimeout(adExpireTimerId);
      unsubAd();
    };
  }, []);

  const switchMode = (target: AuthMode) => {
    setRegError('');
    setLoginError('');
    setLoginSuccessMsg('');
    setVerifyNotice('');
    setPendingVerifyEmail(null);
    setForgotFeedback(null);
    setResetError('');
    setResetSuccessMsg('');
    onClearExternalError?.();
    onClearExternalSuccess?.();
    onToggleMode(target);
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegError('');
    onClearExternalError?.();
    onClearExternalSuccess?.();

    const normalizedEmail = regEmail.trim().toLowerCase();

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setRegError('Please enter a valid email ID.');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Passwords do not match. Please confirm your password.');
      return;
    }
    if (!agreedTerms) {
      setRegError('Please agree to the Terms & Conditions before registering.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await registerStudent({
        email: normalizedEmail,
        password: regPassword,
      });
      if (!result.ok) {
        setRegError(result.message || 'Could not register account. Please try again.');
        return;
      }

      setRegEmail('');
      setRegPassword('');
      setRegConfirmPassword('');
      setAgreedTerms(false);

      // If email confirmation is disabled / auto-confirmed, open Dashboard smoothly
      if (result.autoLoggedIn && result.student && onLoginSuccess) {
        onLoginSuccess({
          ok: true,
          role: 'student',
          message: result.message,
          student: result.student,
        });
        return;
      }

      // Smoothly redirect to Login page with clear verification guidance
      setPendingVerifyEmail(null);
      setVerifyNotice('');
      setLoginEmail(normalizedEmail);
      setLoginError('');
      setLoginSuccessMsg(
        result.message ||
          'Registration successful! Please check your email (including Spam folder) to verify your account.'
      );
      onToggleMode('login');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToLoginAfterVerify = () => {
    const emailToPrefill = pendingVerifyEmail || regEmail.trim().toLowerCase();
    setPendingVerifyEmail(null);
    setVerifyNotice('');
    setRegEmail('');
    setRegError('');
    setLoginError('');
    if (emailToPrefill) {
      setLoginEmail(emailToPrefill);
    }
    setLoginSuccessMsg(
      'Registration successful! Please check your email (including Spam folder) to verify your account.'
    );
    onToggleMode('login');
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccessMsg('');
    onClearExternalError?.();
    onClearExternalSuccess?.();

    const normalizedEmail = loginEmail.trim().toLowerCase();
    if (!normalizedEmail || !loginPassword) {
      setLoginError('Invalid Login Details');
      return;
    }

    setIsSubmitting(true);
    let holdLoading = false;
    try {
      const result = await loginAccount(normalizedEmail, loginPassword);
      if (result.ok) {
        setLoginSuccessMsg(result.message);
        if (onLoginSuccess) {
          onLoginSuccess(result);
        }
      } else if (result.silentHold) {
        holdLoading = true;
      } else {
        setLoginError(result.message || 'Invalid Login Details');
      }
    } catch {
      setLoginError('Invalid Login Details');
    } finally {
      if (!holdLoading) {
        setIsSubmitting(false);
      }
    }
  };

  const openAdminModal = () => {
    setAdminEmail('');
    setAdminPassword('');
    setShowAdminPassword(false);
    setAdminError('');
    setAdminStep('portal');
  };

  const closeAdminModal = () => {
    setAdminStep('closed');
    setAdminError('');
  };

  const handleAdminLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError('');

    const normalized = adminEmail.trim().toLowerCase();
    if (!normalized) {
      setAdminError('Enter your email ID');
      return;
    }
    if (!adminPassword) {
      setAdminError('Enter your password');
      return;
    }

    setAdminSubmitting(true);
    try {
      const result = await loginAdminOnly(normalized, adminPassword);
      if (result.ok && onLoginSuccess) {
        setAdminStep('closed');
        onLoginSuccess(result);
      } else {
        setAdminError(result.message || 'Access denied');
      }
    } finally {
      setAdminSubmitting(false);
    }
  };

  const openForgotPage = () => {
    setForgotEmail(loginEmail.trim());
    setForgotFeedback(null);
    setLoginError('');
    setLoginSuccessMsg('');
    onClearExternalError?.();
    onClearExternalSuccess?.();
    onToggleMode('forgot');
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (forgotSubmitting) return;
    setForgotFeedback(null);

    const normalized = forgotEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setForgotFeedback({
        type: 'error',
        text: 'Please enter a valid registered email ID.',
      });
      return;
    }

    setForgotSubmitting(true);
    try {
      await requestPasswordReset(normalized);
    } catch {
      // Intentionally fall through to generic non-enumerating confirmation message
    } finally {
      setForgotFeedback({
        type: 'success',
        text: FORGOT_PASSWORD_SUCCESS_MESSAGE,
      });
      setForgotSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (resetSubmitting || resetSuccessMsg) return;
    setResetError('');

    if (resetPassword.length < 6) {
      setResetError('Password must be at least 6 characters long.');
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match');
      return;
    }

    setResetSubmitting(true);
    try {
      const result = await completePasswordResetUpdate(resetPassword);
      if (result.ok) {
        setResetPassword('');
        setResetConfirmPassword('');
        setResetError('');
        setResetSuccessMsg(result.message);
        if (redirectTimerRef.current !== null) {
          window.clearTimeout(redirectTimerRef.current);
        }
        redirectTimerRef.current = window.setTimeout(() => {
          setResetSuccessMsg('');
          setLoginPassword('');
          setLoginError('');
          setLoginSuccessMsg('');
          if (onPasswordResetComplete) {
            onPasswordResetComplete();
          } else {
            onToggleMode('login');
          }
        }, 2000);
        return;
      }

      if (result.kind === 'expired' || result.kind === 'invalid') {
        if (onRecoveryExpiredOrInvalid) {
          onRecoveryExpiredOrInvalid(result.message);
        } else {
          setResetError(result.message);
        }
        return;
      }

      setResetError(result.message);
    } finally {
      setResetSubmitting(false);
    }
  };

  const liveResetMismatch =
    resetConfirmPassword.length > 0 && resetPassword !== resetConfirmPassword;

  const passwordStrengthWidth =
    regPassword.length === 0
      ? 'w-1/4'
      : regPassword.length < 6
      ? 'w-2/4'
      : regPassword.length < 10
      ? 'w-3/4'
      : 'w-full';

  return (
    <div className="relative min-h-dvh md:h-dvh w-full overflow-x-hidden md:overflow-y-auto bg-[#070922] text-white flex flex-col items-center justify-center gap-2 md:gap-2.5 lg:gap-4 px-3 py-2.5 sm:px-5 sm:py-2.5 lg:px-6 lg:py-4 selection:bg-cyan-400/30">
      {/* Deep royal ambient backdrop gradients (static, clean) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(37,99,235,0.28),transparent_46%),radial-gradient(circle_at_84%_28%,rgba(124,58,237,0.26),transparent_50%),radial-gradient(circle_at_50%_92%,rgba(6,182,212,0.20),transparent_48%)]"
      />

      {/* TOP LOGO + HEADING + TAGLINE (Proper vertical clearance above card) */}
      <header className="relative z-20 flex flex-col items-center text-center shrink-0">
        <div className="flex items-center justify-center gap-2.5 sm:gap-3.5">
          {/* Sharp 3D Graduation Cap & Book Logo placed on the left of FYJC Study Hub */}
          <div className="relative w-11 h-11 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-2xl bg-[#060a2a] border border-cyan-300/45 shadow-[0_10px_28px_rgba(34,211,238,0.38),inset_0_1px_1px_rgba(255,255,255,0.35)] overflow-hidden flex items-center justify-center shrink-0">
            <picture className="w-full h-full block">
              <source srcSet="/assets/fyjc_logo_crisp.webp" type="image/webp" />
              <img
                src="/assets/fyjc_logo_crisp.png"
                alt="FYJC Study Hub Logo"
                width={56}
                height={56}
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </picture>
          </div>

          <h1 className="font-display text-xl sm:text-2xl lg:text-[32px] font-semibold tracking-wide text-slate-100 leading-none">
            FYJC Study Hub
          </h1>
        </div>

        <p className="mt-1 sm:mt-1.5 lg:mt-2 text-xs sm:text-sm font-medium tracking-wide text-cyan-200 drop-shadow-sm">
          Don&apos;t Just Aim Higher, Become The Standard
        </p>
      </header>

      {/* MAIN SINGLE-SCREEN CONTAINER (Static, Stick, Stable — Zero Wobble / Tilt) */}
      <main className="relative z-10 w-full max-w-[1180px] flex items-center justify-center">
        {/* Static subtle ambient 3D glow accents behind main card */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute -bottom-8 -left-10 w-52 h-52 rounded-full border-[24px] border-blue-500/45 shadow-[0_0_70px_rgba(37,99,235,0.4)] z-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute -top-6 -right-8 w-36 h-36 rounded-full bg-gradient-to-tr from-indigo-600/45 via-blue-500/40 to-cyan-400/45 blur-xl z-0"
        />

        {/* Stable Outer 3D Glass Stage */}
        <div className="relative z-10 w-full rounded-[26px] glass-3d-card p-3 sm:p-3.5 lg:p-5 overflow-hidden">
          {/* Specular top glass rim highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent"
          />
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 lg:gap-6 items-start">
            {/* SHOWCASE FEATURE IMAGE: Mobile Order 1 | Tablet/PC Left Top */}
            <div className="order-1 md:col-span-7 md:col-start-1 md:row-start-1 flex flex-col items-center justify-start">
              <div className="w-full rounded-2xl overflow-hidden border border-cyan-300/30 bg-[#060924]/80 shadow-[0_20px_50px_-10px_rgba(6,182,212,0.34),inset_0_1px_0_rgba(255,255,255,0.28)]">
                <picture className="w-full block">
                  <source srcSet="/assets/fyjc_portal_showcase.webp" type="image/webp" />
                  <img
                    src="/assets/fyjc_portal_showcase.png"
                    alt="FYJC Study Hub Features: Classroom Notes, Exam Arena, PassPulse, Track Progress, Online I.T. Test (as per MSBSHSE Interface)"
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto max-h-[165px] sm:max-h-[205px] md:max-h-[45dvh] lg:max-h-[365px] object-contain mx-auto block"
                  />
                </picture>
              </div>
            </div>

            {/* 3 TRUST BADGES: Mobile Order 3 (Below Reg Box) | Tablet/PC Left Bottom (Directly Below Image) */}
            <div className="order-3 md:col-span-7 md:col-start-1 md:row-start-2 w-full flex flex-wrap lg:flex-nowrap items-center justify-center lg:justify-between gap-x-3 xl:gap-x-4 gap-y-1.5 px-1 pt-0.5 text-[11px] xl:text-xs text-slate-200/95">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <Shield className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-400 shrink-0" />
                <span className="font-medium">Your Data Is Safe And Secure</span>
              </div>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-cyan-300 shrink-0" />
                <span className="font-medium">Admin Approval Required</span>
              </div>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <Star className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-400 fill-amber-400 shrink-0" />
                <span className="font-medium">Trusted By FYJC Students</span>
              </div>
            </div>

            {/* STUDENT REGISTRATION / LOGIN BOX: Mobile Order 2 (Below Image) | Tablet/PC Right Column */}
            <div className="order-2 md:col-span-5 md:col-start-8 md:row-start-1 md:row-span-2 flex flex-col justify-center self-center">
              <div className="relative glass-3d-subcard rounded-2xl p-3.5 sm:p-4 lg:p-5 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/55 to-transparent"
                />
                {/* Title + Multi-Color Accent Line */}
                <div className="mb-2.5 sm:mb-3 lg:mb-3.5">
                  <h2 className="font-display text-lg sm:text-[20px] font-semibold tracking-normal text-slate-100 leading-snug">
                    {pendingVerifyEmail
                      ? 'Verify Your Email ID'
                      : mode === 'register'
                      ? 'Student Registration'
                      : mode === 'forgot'
                      ? 'Forgot Password'
                      : mode === 'reset'
                      ? 'Reset Password'
                      : 'Welcome Back'}
                  </h2>

                  <div className="mt-1.5 flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-1 w-8 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" />
                    <span className="h-1 w-4 rounded-full bg-indigo-400" />
                    <span className="h-1 w-6 rounded-full bg-cyan-400" />
                  </div>

                  <p className="mt-1.5 text-[11px] sm:text-xs text-slate-300/90">
                    {pendingVerifyEmail
                      ? 'Check your inbox and confirm your email address to activate your account.'
                      : mode === 'register'
                      ? 'Join FYJC Study Hub and take your learning journey to the next level.'
                      : mode === 'forgot'
                      ? 'Enter your registered email ID to receive a password reset link.'
                      : mode === 'reset'
                      ? 'Create a strong new password (minimum 6 characters).'
                      : 'Login to continue your learning journey.'}
                  </p>
                </div>

                {/* STEP 5: EMAIL VERIFICATION CONFIRMATION NOTICE (REAL SUPABASE LINK) */}
                {pendingVerifyEmail ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-white/[0.07] border border-cyan-400/30 p-3.5 space-y-2">
                      <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>Email Verification Required</span>
                      </div>
                      <p className="text-[11.5px] sm:text-xs text-slate-200 leading-relaxed">
                        {verifyNotice}
                      </p>
                      <p className="text-[11px] text-cyan-200/90 font-medium">
                        Registered Email: <span className="font-semibold text-white">{pendingVerifyEmail}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleGoToLoginAfterVerify}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Proceed to Login</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : mode === 'register' ? (
                  /* REGISTRATION FORM — 24x7 Open:
                     Email ID -> Password -> Confirm Password -> I Agree -> Register */
                  <form
                    onSubmit={handleRegisterSubmit}
                    noValidate
                    className="space-y-2 lg:space-y-2.5"
                  >
                    {regError && (
                      <div
                        role="status"
                        className="flex items-center gap-2 text-[11px] text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-lg px-3 py-1.5"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                        <span>{regError}</span>
                      </div>
                    )}

                    {/* 1. Email ID */}
                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="reg-email" className="block text-[10px] font-medium text-slate-300/80">
                        Email ID
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="reg-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="Enter your email ID"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* 2. Password */}
                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="reg-password" className="block text-[10px] font-medium text-slate-300/80">
                        Password
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Lock className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="reg-password"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Create a strong password (min 6 chars)"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((v) => !v)}
                          aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                          className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        >
                          {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* 3. Confirm Password */}
                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="reg-confirm" className="block text-[10px] font-medium text-slate-300/80">
                        Confirm Password
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Lock className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="reg-confirm"
                          type={showRegConfirm ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Confirm your password"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirm((v) => !v)}
                          aria-label={showRegConfirm ? 'Hide confirm password' : 'Show confirm password'}
                          className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        >
                          {showRegConfirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Strength indicator */}
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-1 w-2 rounded-full bg-blue-500" />
                      <span className="h-1 w-2 rounded-full bg-indigo-400" />
                      <div className="h-1 w-20 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300 ${passwordStrengthWidth}`}
                        />
                      </div>
                    </div>

                    {/* 4. Terms and Conditions */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        id="terms-checkbox"
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-white/30 bg-white/10 accent-cyan-400 cursor-pointer shrink-0"
                      />
                      <label htmlFor="terms-checkbox" className="text-[11px] sm:text-xs text-slate-200 select-none">
                        I agree to{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2 font-medium cursor-pointer"
                        >
                          Terms &amp; Conditions
                        </button>
                      </label>
                    </div>

                    {/* 5. Register Button */}
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer disabled:opacity-65 whitespace-nowrap"
                    >
                      <span>{isSubmitting ? 'Registering...' : 'Register'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {/* 5. Verify email hint & Login Switch */}
                    <div className="pt-0.5 space-y-1 text-center">
                      <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-cyan-200/90">
                        <ShieldCheck className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>Verify your email after registration</span>
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-300">
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="text-cyan-300 hover:text-white font-semibold underline-offset-2 hover:underline cursor-pointer"
                        >
                          Login
                        </button>
                      </p>
                    </div>
                  </form>
                ) : mode === 'forgot' ? (
                  /* FORGOT PASSWORD PAGE — Single Registered Email Field + Universal Security Notice + Back to Login */
                  <form onSubmit={handleForgotSubmit} noValidate className="space-y-3">
                    {forgotFeedback && (
                      <div
                        role="status"
                        className={`flex items-start gap-2 text-[11.5px] leading-relaxed rounded-lg px-3 py-2.5 border ${
                          forgotFeedback.type === 'success'
                            ? 'text-emerald-200 bg-emerald-500/15 border-emerald-400/30'
                            : 'text-rose-200 bg-rose-500/15 border-rose-400/30'
                        }`}
                      >
                        {forgotFeedback.type === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                        )}
                        <span>{forgotFeedback.text}</span>
                      </div>
                    )}

                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="forgot-email" className="block text-[10px] font-medium text-slate-300/80">
                        Registered Email ID
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="forgot-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="Enter Your Registered Email ID"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={forgotSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer disabled:opacity-65 whitespace-nowrap"
                    >
                      {forgotSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{forgotSubmitting ? 'Sending...' : 'Send Reset Link'}</span>
                      {!forgotSubmitting && <ArrowRight className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      disabled={forgotSubmitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Login</span>
                    </button>
                  </form>
                ) : mode === 'reset' ? (
                  /* RESET PASSWORD PAGE (/reset-password) */
                  recoveryStatus === 'verifying' ? (
                    <div className="py-8 flex flex-col items-center justify-center text-center gap-3">
                      <Loader2 className="w-7 h-7 text-cyan-300 animate-spin" />
                      <p className="text-xs sm:text-sm text-slate-200 font-medium">
                        Verifying your reset link...
                      </p>
                    </div>
                  ) : recoveryStatus === 'error' ? (
                    <div className="space-y-3.5">
                      <div
                        role="status"
                        className="flex items-start gap-2.5 text-xs text-rose-200 bg-rose-500/15 border border-rose-400/35 rounded-xl px-3.5 py-3 leading-relaxed"
                      >
                        <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                        <span>
                          {recoveryErrorMessage ||
                            'This link has expired. Please request a new reset link.'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
                      >
                        <span>Request New Link</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Login</span>
                      </button>
                    </div>
                  ) : resetSuccessMsg ? (
                    <div className="space-y-3 py-2">
                      <div
                        role="status"
                        className="flex items-start gap-2.5 text-xs sm:text-[13px] text-emerald-200 bg-emerald-500/15 border border-emerald-400/35 rounded-xl px-3.5 py-3 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                        <span>{resetSuccessMsg}</span>
                      </div>
                      <div className="flex items-center justify-center gap-2 text-[11px] text-cyan-200/90">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Redirecting to Login Page...</span>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleResetPasswordSubmit} noValidate className="space-y-3">
                      {(resetError || liveResetMismatch) && (
                        <div
                          role="status"
                          className="flex items-center gap-2 text-[11.5px] text-rose-200 bg-rose-500/15 border border-rose-400/35 rounded-lg px-3 py-2"
                        >
                          <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                          <span>
                            {resetError || 'Passwords do not match'}
                          </span>
                        </div>
                      )}

                      <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                        <label htmlFor="reset-new-password" className="block text-[10px] font-medium text-slate-300/80">
                          New Password
                        </label>
                        <div className="flex items-center gap-2 pb-1">
                          <Lock className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                          <input
                            id="reset-new-password"
                            type={showResetPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={resetPassword}
                            onChange={(e) => {
                              setResetPassword(e.target.value);
                              if (resetError) setResetError('');
                            }}
                            placeholder="Enter new password (min 6 chars)"
                            className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPassword((v) => !v)}
                            aria-label={showResetPassword ? 'Hide new password' : 'Show new password'}
                            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                          >
                            {showResetPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                        <label htmlFor="reset-confirm-password" className="block text-[10px] font-medium text-slate-300/80">
                          Confirm New Password
                        </label>
                        <div className="flex items-center gap-2 pb-1">
                          <Lock className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                          <input
                            id="reset-confirm-password"
                            type={showResetConfirmPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={resetConfirmPassword}
                            onChange={(e) => {
                              setResetConfirmPassword(e.target.value);
                              if (resetError) setResetError('');
                            }}
                            placeholder="Confirm your new password"
                            className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetConfirmPassword((v) => !v)}
                            aria-label={showResetConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                          >
                            {showResetConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={resetSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer disabled:opacity-65 whitespace-nowrap"
                      >
                        {resetSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{resetSubmitting ? 'Updating...' : 'Update Password'}</span>
                        {!resetSubmitting && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </form>
                  )
                ) : (
                  /* LOGIN FORM (All links active: Login, Forgot Password, Admin Login, Register Now) */
                  <form onSubmit={handleLoginSubmit} noValidate className="space-y-2 lg:space-y-2.5">
                    {(loginSuccessMsg || externalSuccess) && (
                      <div
                        role="status"
                        className="flex items-center gap-2 text-[11px] text-emerald-200 bg-emerald-500/15 border border-emerald-400/30 rounded-lg px-3 py-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>{loginSuccessMsg || externalSuccess}</span>
                      </div>
                    )}
                    {(loginError || externalError) && (
                      <div
                        role="status"
                        className="flex items-center gap-2 text-[11px] text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-lg px-3 py-2"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                        <span>{loginError || externalError}</span>
                      </div>
                    )}

                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="login-email" className="block text-[10px] font-medium text-slate-300/80">
                        Email ID
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="login-email"
                          type="email"
                          required
                          disabled={isSubmitting}
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="Enter your email ID"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none disabled:opacity-70"
                        />
                      </div>
                    </div>

                    <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                      <label htmlFor="login-password" className="block text-[10px] font-medium text-slate-300/80">
                        Password
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        <Lock className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyan-300 shrink-0" />
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          disabled={isSubmitting}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-white placeholder:text-slate-400/80 focus:outline-none disabled:opacity-70"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        <span className="h-1 w-2 rounded-full bg-blue-500" />
                        <span className="h-1 w-10 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" />
                      </div>
                      <button
                        type="button"
                        onClick={openForgotPage}
                        disabled={isSubmitting}
                        className="text-[11px] font-medium text-cyan-300 hover:text-white transition-colors cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>

                    {/* Primary Login Button */}
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer disabled:opacity-80 whitespace-nowrap"
                    >
                      {isSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                      <span>{isSubmitting ? 'Logging in...' : 'Login'}</span>
                      {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                    </button>

                    {/* Admin Login & Register Now Links */}
                    <div className="pt-0.5 flex flex-col items-center gap-1.5 text-center">
                      <button
                        type="button"
                        onClick={openAdminModal}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Admin Login</span>
                      </button>
                      <p className="text-[11px] sm:text-xs text-slate-300">
                        Don&apos;t have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="text-cyan-300 hover:text-white font-semibold underline-offset-2 hover:underline cursor-pointer"
                        >
                          Register Now
                        </button>
                      </p>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* COPYRIGHT LINE — Centered at the bottom across Mobile, Tablet, Laptop, PC */}
      <footer className="relative z-20 shrink-0 pt-1 sm:pt-1.5 text-center w-full">
        <p className="text-xs sm:text-[13px] font-normal tracking-wide text-slate-300/90">
          &copy; 2026 FYJC Study Hub. All Rights Reserved.
        </p>
      </footer>

      {/* ADMIN PORTAL / ADMIN LOGIN MODAL */}
      {adminStep !== 'closed' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Portal"
        >
          <div className="relative w-full max-w-md rounded-3xl glass-3d-card p-6 sm:p-8 text-white">
            <button
              type="button"
              onClick={closeAdminModal}
              aria-label="Close Admin modal"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {adminStep === 'portal' ? (
              <div className="flex flex-col items-center text-center py-4 space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(56,189,248,0.45)]">
                  <Shield className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold">Admin Portal</h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Authorized FYJC Study Hub faculty &amp; administrator access
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminStep('login')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-6 py-3 text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" />
                  <span>Admin Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleAdminLoginSubmit} noValidate className="space-y-4">
                <div className="flex flex-col items-center text-center mb-2">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-400 flex items-center justify-center shadow-lg mb-3">
                    <ShieldCheck className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-display text-2xl font-bold">Admin Login</h3>
                </div>

                {adminError && (
                  <div
                    role="status"
                    className="flex items-center gap-2 text-xs text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3.5 py-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>{adminError}</span>
                  </div>
                )}

                <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                  <label htmlFor="admin-email" className="block text-[11px] text-slate-300/80 mb-0.5">
                    Admin Email ID
                  </label>
                  <div className="flex items-center gap-2.5 pb-1.5">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="admin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="Enter admin email ID"
                      className="w-full bg-transparent py-1.5 text-sm text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="group border-b border-white/25 focus-within:border-cyan-400 transition-colors">
                  <label htmlFor="admin-password" className="block text-[11px] text-slate-300/80 mb-0.5">
                    Admin Password
                  </label>
                  <div className="flex items-center gap-2.5 pb-1.5">
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="admin-password"
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="w-full bg-transparent py-1.5 text-sm text-white placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      aria-label={showAdminPassword ? 'Hide admin password' : 'Show admin password'}
                      className="text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={adminSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-6 py-3 text-sm font-semibold text-white btn-3d-glow transition-all hover:brightness-110 cursor-pointer disabled:opacity-65 whitespace-nowrap"
                >
                  <span>{adminSubmitting ? 'Logging in...' : 'Admin Login'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TERMS & CONDITIONS MODAL */}
      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Terms and Conditions"
        >
          <div className="relative w-full max-w-lg rounded-3xl glass-3d-card p-6 sm:p-8 text-white">
            <button
              type="button"
              onClick={() => setShowTermsModal(false)}
              aria-label="Close terms"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-display text-xl font-bold mb-3">FYJC Study Hub — Terms &amp; Conditions</h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-200 leading-relaxed list-disc pl-5">
              <li>
                All rights are reserved by the Admin. If any malpractice is found, your account will be suspended immediately without prior notice.
              </li>
              <li>
                Study materials, PDFs, and previous papers are strictly for personal FYJC educational use.
              </li>
              <li>
                Students must verify their email ID after registration and complete their profile for administrator approval.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setAgreedTerms(true);
                setShowTermsModal(false);
              }}
              className="mt-6 w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 px-5 py-2.5 text-sm font-semibold text-white btn-3d-glow cursor-pointer whitespace-nowrap"
            >
              Accept &amp; Continue
            </button>
          </div>
        </div>
      )}
      {/* LANDING POPUP ADVERTISEMENT (Delayed 6s over visible Blue page, dimmed overlay + centered white box) */}
      <AdvertisementPopupModal
        advertisement={activeAd}
        isOpen={showPopup && !popupDismissed && Boolean(activeAd && activeAd.text.trim())}
        onClose={() => setPopupDismissed(true)}
      />
    </div>
  );
}
