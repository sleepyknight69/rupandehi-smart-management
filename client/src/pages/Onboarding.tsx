import React, { useState } from 'react';
import {
  ShieldCheck,
  Building2,
  Calendar,
  Lock,
  Mail,
  ArrowRight,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const Onboarding: React.FC = () => {
  const { refreshMe } = useAuth();

  // Wizard Steps: 1: Security (Password & Email), 2: Business Profile, 3: Fiscal Year & Date Preferences
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Security
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');

  // Step 2: Business details
  const [businessName, setBusinessName] = useState('New Rupandehi Books and Stationers');
  const [address, setAddress] = useState('Ward No. 4, Butwal, Rupandehi, Nepal');
  const [phone, setPhone] = useState('9857020000');
  const [panNumber, setPanNumber] = useState('300670905');

  // Step 3: Fiscal year & Preferences
  const [initialFiscalYear, setInitialFiscalYear] = useState('2082/83 BS');
  const [datePreference, setDatePreference] = useState<'BS' | 'AD'>('BS');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!email || !email.includes('@')) {
      setError('Please provide a valid administrator email address.');
      return;
    }
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!businessName.trim()) {
      setError('Business name is required.');
      return;
    }
    setStep(3);
  };

  const handleFinishOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/auth/onboarding', {
        newPassword,
        email: email.trim(),
        businessName: businessName.trim(),
        address: address.trim(),
        phone: phone.trim(),
        panNumber: panNumber.trim(),
        datePreference,
        initialFiscalYear
      });

      if (res.success) {
        await refreshMe();
      } else {
        setError(res.error || 'Failed to complete onboarding setup');
      }
    } catch (err: any) {
      setError(err.message || 'Error completing onboarding');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="flex justify-center mb-3">
          <img
            src="/logo.png"
            alt="RSM Logo"
            className="w-16 h-16 object-contain rounded-lg bg-white p-1 shadow-2xs"
          />
        </div>
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900">
          Initial System Setup
        </h2>
        <p className="mt-1 text-center text-sm text-slate-600">
          Welcome to Rupandehi Smart Management (RSM). Let's configure your wholesale system.
        </p>

        {/* Stepper Progress */}
        <div className="mt-6 flex items-center justify-between max-w-sm mx-auto px-4">
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                step >= 1 ? 'bg-rsm-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              1
            </div>
            <span className="text-[11px] font-medium text-slate-600 mt-1">Security</span>
          </div>
          <div className={`h-0.5 w-16 ${step >= 2 ? 'bg-rsm-600' : 'bg-slate-200'}`} />
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                step >= 2 ? 'bg-rsm-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              2
            </div>
            <span className="text-[11px] font-medium text-slate-600 mt-1">Business</span>
          </div>
          <div className={`h-0.5 w-16 ${step >= 3 ? 'bg-rsm-600' : 'bg-slate-200'}`} />
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                step >= 3 ? 'bg-rsm-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              3
            </div>
            <span className="text-[11px] font-medium text-slate-600 mt-1">Preferences</span>
          </div>
        </div>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-xl px-4">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-lg sm:px-10">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: Security & Email */}
          {step === 1 && (
            <form onSubmit={handleStep1Next} className="space-y-4">
              <div className="border-b border-slate-100 pb-2 mb-4">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rsm-600" />
                  <span>Update Temporary Credentials</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Replace temporary setup credentials with a strong permanent administrator password.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Administrator Real Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. contact@rupandehibooks.com.np"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Required for emergency password recovery and security audits.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Permanent Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: Business Profile */}
          {step === 2 && (
            <form onSubmit={handleStep2Next} className="space-y-4">
              <div className="border-b border-slate-100 pb-2 mb-4">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-rsm-600" />
                  <span>Business & Tax Information</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Confirm the official entity details shown on invoices, tax registers, and vouchers.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Legal Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    PAN / VAT Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value)}
                    placeholder="300670905"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Verified from Inland Revenue Dept</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Official Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9857020000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ward No. 4, Butwal, Rupandehi, Nepal"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                />
              </div>

              <div className="pt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Fiscal Year & Preferences */}
          {step === 3 && (
            <form onSubmit={handleFinishOnboarding} className="space-y-4">
              <div className="border-b border-slate-100 pb-2 mb-4">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-rsm-600" />
                  <span>Fiscal Year & Calendar Display</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set default operating fiscal year and Bikram Sambat (BS) or Gregorian (AD) view.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Initial Fiscal Year
                </label>
                <input
                  type="text"
                  value={initialFiscalYear}
                  onChange={(e) => setInitialFiscalYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono focus:ring-rsm-500 focus:border-rsm-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Runs from 2082-04-01 BS (Shrawan 1) to 2083-03-31 BS (Ashadh 31).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Date Calendar Display
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-md border cursor-pointer ${
                      datePreference === 'BS'
                        ? 'border-rsm-600 bg-rsm-50/50'
                        : 'border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="datePref"
                      value="BS"
                      checked={datePreference === 'BS'}
                      onChange={() => setDatePreference('BS')}
                      className="text-rsm-600 focus:ring-rsm-500"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Bikram Sambat (BS)</div>
                      <div className="text-[10px] text-slate-500">Standard wholesale billing in Nepal</div>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-md border cursor-pointer ${
                      datePreference === 'AD'
                        ? 'border-rsm-600 bg-rsm-50/50'
                        : 'border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="datePref"
                      value="AD"
                      checked={datePreference === 'AD'}
                      onChange={() => setDatePreference('AD')}
                      className="text-rsm-600 focus:ring-rsm-500"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Gregorian (AD)</div>
                      <div className="text-[10px] text-slate-500">International standard format</div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 space-y-1">
                <div className="flex justify-between">
                  <span>Currency:</span>
                  <span className="font-semibold text-slate-800">NPR (Nepalese Rupee)</span>
                </div>
                <div className="flex justify-between">
                  <span>Timezone:</span>
                  <span className="font-semibold text-slate-800">Asia/Kathmandu (+05:45)</span>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{loading ? 'Finalizing Setup...' : 'Complete Setup & Open RSM'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
