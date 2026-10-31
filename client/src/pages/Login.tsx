import React, { useState } from 'react';
import { LogIn, KeyRound, AlertCircle, CheckCircle2, Lock, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('Rupandehi');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/auth/login', { username, password });
      if (res.token && res.user) {
        login(res.token, res.user, res.settings);
      } else {
        setError(res.message || 'Invalid login response');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      setForgotStatus(res.message || 'If that email belongs to an account, a reset link has been dispatched.');
    } catch (err: any) {
      setForgotStatus(err.message || 'If that email belongs to an account, a reset link has been dispatched.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <img
            src="/logo.png"
            alt="RSM Logo"
            className="w-20 h-20 object-contain shadow-xs rounded-lg bg-white p-1"
          />
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          Rupandehi Smart Management
        </h2>
        <p className="mt-1 text-center text-sm text-slate-600">
          New Rupandehi Books and Stationers
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-lg sm:px-10">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username or Email
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Rupandehi"
                autoComplete="username"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 font-medium"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs text-rsm-600 hover:text-rsm-800"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-md shadow-xs text-sm font-medium text-white bg-rsm-600 hover:bg-rsm-700 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-rsm-500 disabled:opacity-50 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
              </button>
            </div>
          </form>

          {/* Setup Credential Helper notice for fresh installation */}
          <div className="mt-6 pt-4 border-t border-slate-100 bg-slate-50 -mx-6 -mb-8 p-4 rounded-b-lg">
            <div className="flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">Initial Setup Access:</span>{' '}
                Use username <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">Rupandehi</span> and temporary password{' '}
                <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">Shriamsh</span>. You will be prompted to set a secure permanent password during onboarding.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        isOpen={forgotOpen}
        onClose={() => {
          setForgotOpen(false);
          setForgotStatus(null);
        }}
        title="Reset Password"
        subtitle="Enter the verified administrator email address."
      >
        <form onSubmit={handleForgotPassword} className="space-y-4">
          {forgotStatus && (
            <div className="p-3 bg-rsm-50 border border-rsm-200 text-rsm-800 text-xs rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{forgotStatus}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Registered Email Address
            </label>
            <input
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="admin@rupandehibooks.com.np"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={forgotLoading}
              className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <span>{forgotLoading ? 'Sending...' : 'Send Reset Link'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
