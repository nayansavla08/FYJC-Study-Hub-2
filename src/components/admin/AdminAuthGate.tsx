import React, { useEffect, useState } from 'react';
import { Lock, ArrowLeft, KeyRound } from 'lucide-react';
import { BoardCrest } from '../BoardCrest';

interface AdminAuthGateProps {
  onAuthenticated: (token: string) => void;
  onBackToStudent: () => void;
  extraFooterAction?: React.ReactNode;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  onAuthenticated,
  onBackToStudent,
  extraFooterAction,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean }) => {
        if (mounted) {
          setConfigured(Boolean(data.configured));
          setLoadingStatus(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setError('Unable to reach authentication service.');
          setLoadingStatus(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!configured) {
      if (passcode.trim().length < 6) {
        setError('Passcode must be at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Passcodes do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = configured
        ? '/api/admin/auth/login'
        : '/api/admin/auth/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Network error during authentication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="bg-[#0a368a] text-white px-6 py-5 flex items-center gap-3">
          <BoardCrest size={42} />
          <div>
            <h1 className="text-base font-bold leading-tight">
              Staff &amp; Examination Portal
            </h1>
            <p className="text-xs text-blue-100 mt-0.5">
              Authorized Personnel Access Only
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {loadingStatus ? (
            <p className="text-sm text-slate-500 text-center py-4">
              Checking access configuration...
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!configured ? (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-slate-700 space-y-1">
                  <div className="font-bold text-[#0a368a] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Initial Staff Setup</span>
                  </div>
                  <p>
                    No passcode has been set yet. Create the administrator
                    passcode below (minimum 6 characters) to secure this portal.
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <Lock className="w-4 h-4 text-[#0a368a]" />
                  <span>Enter your administrator passcode to continue.</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="adminPasscodeInput"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {configured ? 'Passcode' : 'Create Passcode'}
                </label>
                <input
                  id="adminPasscodeInput"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  className="w-full h-10 px-3 border border-slate-300 rounded-md text-sm text-slate-900 bg-white focus:outline-none focus:border-[#0a368a]"
                  autoFocus
                  required
                />
              </div>

              {!configured && (
                <div>
                  <label
                    htmlFor="adminConfirmPasscodeInput"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Confirm Passcode
                  </label>
                  <input
                    id="adminConfirmPasscodeInput"
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full h-10 px-3 border border-slate-300 rounded-md text-sm text-slate-900 bg-white focus:outline-none focus:border-[#0a368a]"
                    required
                  />
                </div>
              )}

              {error && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 bg-[#0a368a] hover:bg-[#082c70] disabled:opacity-60 text-white text-sm font-bold rounded-md cursor-pointer transition-colors"
              >
                {submitting
                  ? 'Verifying...'
                  : configured
                  ? 'Sign In'
                  : 'Set Passcode & Continue'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={onBackToStudent}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0a368a] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Student Dashboard</span>
            </button>
            {extraFooterAction}
          </div>
        </div>
      </div>
    </div>
  );
};
