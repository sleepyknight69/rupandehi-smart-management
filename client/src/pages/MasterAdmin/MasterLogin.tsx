import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Lock, User, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface MasterLoginProps {
  onSuccess?: () => void;
  onBackToPortal?: () => void;
}

export const MasterLogin: React.FC<MasterLoginProps> = ({ onSuccess, onBackToPortal }) => {
  const { loginMasterAdmin, verifyMasterAdminMfa } = useAuth();

  const [step, setStep] = useState<'CREDENTIALS' | 'MFA'>('CREDENTIALS');
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaHint, setMfaHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await loginMasterAdmin(emailOrUsername.trim(), password);
      if (res.requiresMfa) {
        setMfaToken(res.mfaToken || '');
        if (res.mfaCodePreview) {
          setMfaHint(res.mfaCodePreview);
        }
        setStep('MFA');
      } else {
        if (onSuccess) onSuccess();
      }
    } catch (err: any) {
      setError(err.message || 'Invalid credentials or access denied.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await verifyMasterAdminMfa(mfaToken, mfaCode.trim());
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message || 'Invalid or expired MFA verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="bg-slate-950 p-6 text-white text-center border-b border-slate-800">
          <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center mx-auto mb-3 shadow-xs">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-lg font-bold tracking-tight">Master Admin Portal</h1>
          <p className="text-xs text-slate-400 mt-1">Platform Operator & Infrastructure Management</p>
        </div>

        {/* Form Container */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md font-medium">
              {error}
            </div>
          )}

          {step === 'CREDENTIALS' ? (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Operator Email or Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={emailOrUsername}
                    onChange={(e) => setEmailOrUsername(e.target.value)}
                    placeholder="masteradmin@platform.local"
                    className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Master Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>{loading ? 'Authenticating...' : 'Authenticate Operator'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="pt-2 text-[11px] text-slate-500 bg-slate-50 p-3 rounded border border-slate-200">
                <span className="font-semibold text-slate-700 block mb-0.5">Initial Operator Bootstrap:</span>
                <div>Username: <code className="font-mono text-slate-800 bg-white px-1 border border-slate-200 rounded">masteradmin</code></div>
                <div>Password: <code className="font-mono text-slate-800 bg-white px-1 border border-slate-200 rounded">MasterAdmin2026!PlatformSecure</code></div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 text-xs rounded-md">
                Multi-Factor Authentication required. Enter the 6-digit one-time code generated for this session.
              </div>

              {mfaHint && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center justify-between">
                  <span>Local OTP Code: <strong className="font-mono text-sm tracking-wider">{mfaHint}</strong></span>
                  <button
                    type="button"
                    onClick={() => setMfaCode(mfaHint)}
                    className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded cursor-pointer"
                  >
                    Autofill
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    autoFocus
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full text-xs font-mono tracking-widest pl-9 pr-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-600 focus:outline-hidden text-center text-base"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('CREDENTIALS')}
                  className="w-1/3 py-2 px-3 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold rounded-md"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || mfaCode.length !== 6}
                  className="w-2/3 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : 'Verify MFA Code'}
                </button>
              </div>
            </form>
          )}

          {onBackToPortal && (
            <div className="mt-6 pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={onBackToPortal}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                Return to Business Portal
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
