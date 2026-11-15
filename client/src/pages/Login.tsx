import React, { useState } from 'react';
import {
  LogIn,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Lock,
  ArrowRight,
  Building2,
  ShieldCheck,
  User,
  Mail,
  Phone,
  MapPin,
  FileText
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';

interface LoginProps {
  onLoginSuccess?: (mode: 'BUSINESS' | 'MASTER') => void;
  onOpenMasterPortal?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, onOpenMasterPortal }) => {
  const { login, loginAsMasterAdmin } = useAuth();
  const [tab, setTab] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Login form state
  const [username, setUsername] = useState('Rupandehi');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Register business form state
  const [regBizName, setRegBizName] = useState('');
  const [regBizType, setRegBizType] = useState('Wholesale Books & Stationery');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regOwnerEmail, setRegOwnerEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPan, setRegPan] = useState('');
  const [regCurrency, setRegCurrency] = useState('NPR');
  const [regDatePref, setRegDatePref] = useState<'BS' | 'AD'>('BS');
  const [registering, setRegistering] = useState(false);

  // Forgot password state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/auth/login', { username, password });
      if (res.isMasterAdmin && res.token && res.masterAdmin) {
        loginAsMasterAdmin(res.token, res.masterAdmin);
        if (onLoginSuccess) {
          onLoginSuccess('MASTER');
        }
        return;
      }

      if (res.token && res.user) {
        login(res.token, res.user, res.settings, res.activeBusinessId);
        if (onLoginSuccess) {
          onLoginSuccess('BUSINESS');
        }
      } else {
        setError(res.error || res.message || 'Invalid login response');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!regBizName.trim() || !regOwnerName.trim() || !regOwnerEmail.trim() || !regPassword) {
      setError('Business name, owner name, email, and password are required.');
      return;
    }

    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setRegistering(true);
    try {
      const res = await api.post('/auth/register-business', {
        businessName: regBizName.trim(),
        businessType: regBizType,
        ownerName: regOwnerName.trim(),
        ownerEmail: regOwnerEmail.trim(),
        password: regPassword,
        phone: regPhone.trim() || null,
        address: regAddress.trim() || null,
        panNumber: regPan.trim() || null,
        currency: regCurrency,
        datePreference: regDatePref
      });

      if (res.success && res.token && res.user) {
        login(res.token, res.user, res.settings, res.business?.businessId);
      } else {
        setError(res.error || 'Registration failed.');
      }
    } catch (err: any) {
      setError(err.message || 'Error creating business account.');
    } finally {
      setRegistering(false);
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
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="flex justify-center">
          <img
            src="/logo.png"
            alt="RSM Logo"
            className="w-16 h-16 object-contain shadow-xs rounded-lg bg-white p-1 border border-slate-200"
          />
        </div>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Rupandehi Smart Management
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Commercial Multi-Business Inventory & Double-Entry Accounting SaaS
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg px-4">
        <div className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
          {/* Tab Selector */}
          <div className="flex border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => {
                setTab('LOGIN');
                setError(null);
              }}
              className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                tab === 'LOGIN'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Log In to Existing Business</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('REGISTER');
                setError(null);
              }}
              className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                tab === 'REGISTER'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Create a New Business</span>
            </button>
          </div>

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'LOGIN' ? (
              <form className="space-y-4" onSubmit={handleLoginSubmit}>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Rupandehi or admin@yourcompany.com"
                    autoComplete="username"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    autoComplete="current-password"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-md shadow-xs text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-hidden disabled:opacity-50 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
                  </button>
                </div>

                {/* Setup Credential Helper notice */}
                <div className="mt-4 pt-3 border-t border-slate-100 bg-slate-50 -mx-6 -mb-6 sm:-mx-8 sm:-mb-8 p-4 rounded-b-xl">
                  <div className="flex items-start gap-2">
                    <KeyRound className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <div className="text-[11px] text-slate-600 leading-relaxed space-y-1">
                      <div>
                        <span className="font-semibold text-slate-800">Business Login:</span>{' '}
                        <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">Rupandehi</span> /{' '}
                        <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">Shriamsh</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Master Admin:</span>{' '}
                        <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">masteradmin</span> /{' '}
                        <span className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">MasterAdmin2026!PlatformSecure</span>
                        <span className="text-slate-400 ml-1">(auto-redirects to Master Admin)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <form className="space-y-3.5" onSubmit={handleRegisterSubmit}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Business Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kathmandu Educational Traders"
                      value={regBizName}
                      onChange={(e) => setRegBizName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Business Type *
                    </label>
                    <select
                      value={regBizType}
                      onChange={(e) => setRegBizType(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="Wholesale Books & Stationery">Wholesale Books & Stationery</option>
                      <option value="Bookstore & Retail Stationery">Bookstore & Retail Stationery</option>
                      <option value="Publishing & Distribution">Publishing & Distribution</option>
                      <option value="General Trading">General Trading</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Owner Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Suman Sharma"
                      value={regOwnerName}
                      onChange={(e) => setRegOwnerName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Verified Owner Email *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="owner@yourcompany.com"
                      value={regOwnerEmail}
                      onChange={(e) => setRegOwnerEmail(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (Min 8 Characters) *
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••••••"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      placeholder="98XXXXXXXX"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PAN / VAT (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="9 digits"
                      value={regPan}
                      onChange={(e) => setRegPan(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    placeholder="Ward No., City, District, Nepal"
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Currency
                    </label>
                    <select
                      value={regCurrency}
                      onChange={(e) => setRegCurrency(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="NPR">NPR (रू)</option>
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Calendar System
                    </label>
                    <select
                      value={regDatePref}
                      onChange={(e: any) => setRegDatePref(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="BS">Bikram Sambat (BS)</option>
                      <option value="AD">Anno Domini (AD)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={registering}
                    className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-md shadow-xs text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>{registering ? 'Creating Business...' : 'Complete Registration'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Modal */}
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
            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{forgotStatus}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Registered Email Address
            </label>
            <input
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="admin@yourcompany.com"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={forgotLoading}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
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
