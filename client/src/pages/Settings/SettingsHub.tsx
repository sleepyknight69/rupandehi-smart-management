import React, { useState, useEffect } from 'react';
import {
  Building2,
  Calendar,
  ShieldCheck,
  Database,
  FileCheck,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Type,
  Check,
  UserX,
  AlertTriangle,
  QrCode,
  ScanLine,
  KeyRound,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { FiscalYearsSettings } from './FiscalYearsSettings';
import { AuditLogsView } from './AuditLogsView';
import { BackupRestoreView } from './BackupRestoreView';
import { TermsOfService } from '../Legal/TermsOfService';
import { PrivacyPolicy } from '../Legal/PrivacyPolicy';
import { Modal } from '../../components/Modal';
import { FONT_SIZE_OPTIONS, getStoredFontSize, applyFontSize, FontSizeKey } from '../../utils/fontSize';
import { parsePaymentProviders, PaymentProviderConfig } from '../../services/fonepayQr';
import { NEPALI_BANKS } from '../../data/nepaliBanks';

export const SettingsHub: React.FC = () => {
  const { settings, updateSettings, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'appearance' | 'fiscal_years' | 'audit' | 'backup' | 'legal'>('profile');
  const [currentFontSize, setCurrentFontSize] = useState<FontSizeKey>(getStoredFontSize());

  // Business profile form
  const [businessName, setBusinessName] = useState('');
  const [shortName, setShortName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [datePreference, setDatePreference] = useState<'BS' | 'AD'>('BS');
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [fonepayQrString, setFonepayQrString] = useState('');
  const [esewaQrString, setEsewaQrString] = useState('');
  const [khaltiQrString, setKhaltiQrString] = useState('');
  const [bankProviders, setBankProviders] = useState<PaymentProviderConfig[]>([]);
  const [selectedBank, setSelectedBank] = useState(NEPALI_BANKS[0]);
  const [customBankName, setCustomBankName] = useState('');
  const [bankQrString, setBankQrString] = useState('');
  const [billScanApiKey, setBillScanApiKey] = useState('');
  const [billScanModel, setBillScanModel] = useState('gemini-3.5-flash-lite');
  const [billScanEndpoint, setBillScanEndpoint] = useState(
    'https://generativelanguage.googleapis.com/v1beta/openai'
  );

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Purge Business Data modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [purgeError, setPurgeError] = useState<string | null>(null);
  const [purging, setPurging] = useState(false);

  // Delete Account modal
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState('');
  const [deleteAccountConfirmation, setDeleteAccountConfirmation] = useState('');
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (settings) {
      setBusinessName(settings.business_name);
      setShortName(settings.short_name);
      setPanNumber(settings.pan_number || '');
      setAddress(settings.address || '');
      setPhone(settings.phone || '');
      setEmail(settings.email || '');
      setDatePreference(settings.date_preference || 'BS');
      setAllowNegativeStock(settings.allow_negative_stock === 1);
      setFonepayQrString(settings.fonepay_qr_string || '');
      setBillScanApiKey(settings.bill_scan_api_key || '');
      setBillScanModel(settings.bill_scan_model || 'gemini-3.5-flash-lite');
      setBillScanEndpoint(
        settings.bill_scan_endpoint || 'https://generativelanguage.googleapis.com/v1beta/openai'
      );

      const providers = parsePaymentProviders(settings.payment_qr_providers);
      setEsewaQrString(providers.find((provider) => provider.kind === 'esewa')?.template || '');
      setKhaltiQrString(providers.find((provider) => provider.kind === 'khalti')?.template || '');
      setBankProviders(providers.filter((provider) => provider.id.startsWith('bank-')));
    }
  }, [settings]);

  useEffect(() => {
    const bankName = selectedBank === 'Other bank' ? customBankName.trim() : selectedBank;
    if (!bankName) {
      setBankQrString('');
      return;
    }
    const existing = bankProviders.find(
      (provider) => provider.label.toLowerCase() === bankName.toLowerCase()
    );
    setBankQrString(existing?.template || '');
  }, [selectedBank, customBankName, bankProviders]);

  const resolveBankName = () =>
    (selectedBank === 'Other bank' ? customBankName : selectedBank).trim();

  const handleAddBankProvider = () => {
    const bankName = resolveBankName();
    if (!bankName) {
      setError('Enter a bank name before adding its QR.');
      return;
    }
    if (!bankQrString.trim()) {
      setError('Paste the bank QR string before adding it.');
      return;
    }

    const id = `bank-${bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
    const provider: PaymentProviderConfig = {
      id,
      label: bankName,
      kind: 'emvco',
      template: bankQrString.trim(),
      enabled: true,
    };

    setBankProviders((prev) => [...prev.filter((item) => item.id !== id), provider]);
    setError(null);
  };

  const handleRemoveBankProvider = (id: string) => {
    setBankProviders((prev) => prev.filter((provider) => provider.id !== id));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaveSuccess(false);
    setSaving(true);

    try {
      const otherProviders: PaymentProviderConfig[] = [];

      if (esewaQrString.trim()) {
        otherProviders.push({
          id: 'esewa',
          label: 'eSewa',
          kind: 'esewa',
          template: esewaQrString.trim(),
          enabled: true,
        });
      }

      if (khaltiQrString.trim()) {
        otherProviders.push({
          id: 'khalti',
          label: 'Khalti',
          kind: 'khalti',
          template: khaltiQrString.trim(),
          enabled: true,
        });
      }

      let finalBankProviders = [...bankProviders];
      const bankName = resolveBankName();
      if (bankName && bankQrString.trim()) {
        const id = `bank-${bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
        finalBankProviders = [
          ...finalBankProviders.filter((provider) => provider.id !== id),
          {
            id,
            label: bankName,
            kind: 'emvco',
            template: bankQrString.trim(),
            enabled: true,
          },
        ];
      }
      otherProviders.push(...finalBankProviders);

      const res = await api.put('/settings', {
        business_name: businessName.trim(),
        short_name: shortName.trim(),
        pan_number: panNumber.trim() || null,
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        date_preference: datePreference,
        allow_negative_stock: allowNegativeStock ? 1 : 0,
        fonepay_qr_string: fonepayQrString.trim() || null,
        payment_qr_providers: otherProviders.length ? JSON.stringify(otherProviders) : null,
        bill_scan_api_key: billScanApiKey.trim() || null,
        bill_scan_model: billScanModel.trim() || 'gemini-3.5-flash-lite',
        bill_scan_endpoint:
          billScanEndpoint.trim() || 'https://generativelanguage.googleapis.com/v1beta/openai'
      });

      if (res.success && res.settings) {
        updateSettings(res.settings);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2000);
      } else {
        setError(res.error || 'Failed to update settings');
      }
    } catch (err: any) {
      setError(err.message || 'Error updating settings');
    } finally {
      setSaving(false);
    }
  };

  const handleExecutePurge = async (e: React.FormEvent) => {
    e.preventDefault();
    setPurgeError(null);
    setPurging(true);

    try {
      const res = await api.post('/auth/delete-account', { password: confirmPassword, confirmationText: 'DELETE NEW RUPANDEHI BOOKS DATA' });
      if (res.success) {
        alert('All business records have been purged. You will be redirected to initial setup.');
        logout();
        window.location.reload();
      } else {
        setPurgeError(res.error || 'Failed to purge database');
      }
    } catch (err: any) {
      setPurgeError(err.message || 'Error purging database');
    } finally {
      setPurging(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteAccountError(null);
    setDeletingAccount(true);

    try {
      const res = await api.post('/auth/delete-account', { 
        password: deleteAccountPassword, 
        confirmationText: 'DELETE MY ACCOUNT' 
      });
      if (res.success) {
        alert('Your account has been permanently deleted.');
        logout();
        window.location.href = '/login';
      } else {
        setDeleteAccountError(res.error || 'Failed to delete account');
      }
    } catch (err: any) {
      setDeleteAccountError(err.message || 'Error deleting account');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">System Settings & Controls</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Business configuration, fiscal-year profiles, audit trail, and database recovery
          </p>
        </div>

        {/* Settings Tab Navigation */}
        <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'profile' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Profile & Tax</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('appearance')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'appearance' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>UI & Fonts</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fiscal_years')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'fiscal_years' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Fiscal Years</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'audit' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Audit Trail</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'backup' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Backup & Restore</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('legal')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'legal' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Terms & Privacy</span>
          </button>
        </div>
      </div>

      {/* Tab: Business Profile & Tax Settings */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs space-y-4 max-w-3xl">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Business settings saved successfully.</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Short Name / Acronym
              </label>
              <input
                type="text"
                required
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                PAN / VAT Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">Tax identifier registered with IRD</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Official Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Official Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Registered Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
              <QrCode className="h-3.5 w-3.5 text-rose-600" />
              FonePay Merchant QR String
            </label>
            <textarea
              value={fonepayQrString}
              onChange={(e) => setFonepayQrString(e.target.value)}
              rows={3}
              placeholder="00020101021126350011fonepay.com..."
              className="w-full px-3 py-2 font-mono text-[11px] leading-5 border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
            />
            <p className="mt-1 text-[10px] leading-5 text-slate-500">
              Paste your static FonePay merchant QR string. RSM will create a dynamic QR for the
              exact invoice amount by inserting the amount and recalculating the EMVCo CRC.
            </p>
            {fonepayQrString.trim() && (
              <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-emerald-600">
                <CheckCircle2 className="h-3 w-3" />
                QR string entered — save the form to apply it to invoices.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <QrCode className="h-4 w-4 text-purple-600" />
                Dynamic Payment QR — Other Providers
              </h3>
              <p className="mt-1 text-[10px] leading-5 text-slate-500">
                These appear under the invoice <strong>Other</strong> button, alongside FonePay.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3">
                <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                  eSewa QR / payload
                </label>
                <textarea
                  value={esewaQrString}
                  onChange={(event) => setEsewaQrString(event.target.value)}
                  rows={3}
                  placeholder='{"eSewa_id":"9867747781","name":"Gita Oli"}'
                  className="w-full rounded-md border border-emerald-200 bg-white px-2.5 py-2 font-mono text-[10.5px] leading-5 focus:border-emerald-400 focus:ring-emerald-500"
                />
                <p className="mt-1 text-[9.5px] leading-4 text-emerald-700">
                  JSON amount/remarks are added automatically. You can also use{' '}
                  <code>{'{{amount}}'}</code>, <code>{'{{bill}}'}</code> or{' '}
                  <code>{'{{remarks}}'}</code> placeholders.
                </p>
              </div>

              <div className="rounded-lg border border-purple-100 bg-purple-50/50 p-3">
                <label className="block text-[11px] font-semibold text-purple-800 mb-1">
                  Khalti QR / payload
                </label>
                <textarea
                  value={khaltiQrString}
                  onChange={(event) => setKhaltiQrString(event.target.value)}
                  rows={3}
                  placeholder='{"khalti_id":"...","name":"..."} or https://...'
                  className="w-full rounded-md border border-purple-200 bg-white px-2.5 py-2 font-mono text-[10.5px] leading-5 focus:border-purple-400 focus:ring-purple-500"
                />
                <p className="mt-1 text-[9.5px] leading-4 text-purple-700">
                  JSON or URL payloads are supported. Add placeholders if your merchant QR needs
                  a specific field layout.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                  <Building2 className="h-3.5 w-3.5 text-sky-600" />
                  Bank QR
                </h4>
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-semibold text-sky-700 ring-1 ring-sky-100">
                  EMVCo / NepalPay
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedBank}
                  onChange={(event) => setSelectedBank(event.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-[11px]"
                >
                  {NEPALI_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>

                {selectedBank === 'Other bank' && (
                  <input
                    type="text"
                    value={customBankName}
                    onChange={(event) => setCustomBankName(event.target.value)}
                    placeholder="Bank name"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-[11px]"
                  />
                )}
              </div>

              <textarea
                value={bankQrString}
                onChange={(event) => setBankQrString(event.target.value)}
                rows={2}
                placeholder="000201... bank-issued QR string"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-[10.5px] leading-5"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="max-w-md text-[9.5px] leading-4 text-slate-500">
                  Paste the QR string issued by your bank. Most Nepali bank QRs use EMVCo or
                  NepalPay, so the amount and bill remark are embedded automatically.
                </p>
                <button
                  type="button"
                  onClick={handleAddBankProvider}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-slate-800"
                >
                  Add / update bank
                </button>
              </div>

              {bankProviders.length > 0 && (
                <div className="space-y-1">
                  {bankProviders.map((provider) => (
                    <div
                      key={provider.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <span className="truncate text-[10.5px] font-medium text-slate-700">
                        {provider.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBankProvider(provider.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove bank QR"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[9.5px] leading-4 text-slate-400">
              eSewa and Khalti QR payloads vary by merchant. Test one small payment with each
              provider before using it live.
            </p>
          </div>

          <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ScanLine className="h-4 w-4 text-indigo-600" />
                  Bill Scanner (Gemini Flash-Lite)
                </h3>
                <p className="mt-1 max-w-xl text-[10px] leading-5 text-slate-600">
                  Paste a free Google AI Studio API key to enable <strong>Scan Bill</strong> in
                  purchase, sales, purchase return and sales return forms. The scanned bill fills
                  the form — nothing is saved until you press the save button.
                </p>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-300 bg-white px-2.5 py-1.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-50"
              >
                Get free key
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <KeyRound className="h-3 w-3" />
                Gemini API key
                {billScanApiKey.trim() && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-800">
                    SAVED
                  </span>
                )}
              </label>
              <input
                type="password"
                value={billScanApiKey}
                onChange={(event) => setBillScanApiKey(event.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                className="w-full rounded-md border border-indigo-200 bg-white px-2.5 py-2 font-mono text-[11px] focus:border-indigo-400 focus:ring-indigo-500"
              />
              <p className="mt-1 text-[9.5px] leading-4 text-slate-500">
                Create it at aistudio.google.com → Get API key. No credit card is required. The
                key is stored with your business settings and is never shown to other businesses.
              </p>
            </div>

            <details className="rounded-md border border-indigo-100 bg-white px-2.5 py-2">
              <summary className="cursor-pointer text-[10px] font-semibold text-slate-500">
                Advanced — model and API endpoint
              </summary>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-0.5 block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Model
                  </label>
                  <input
                    type="text"
                    value={billScanModel}
                    onChange={(event) => setBillScanModel(event.target.value)}
                    placeholder="gemini-3.5-flash-lite"
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-[10.5px]"
                  />
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    Try gemini-3.1-flash-lite if this model is not available.
                  </p>
                </div>
                <div>
                  <label className="mb-0.5 block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Endpoint
                  </label>
                  <input
                    type="text"
                    value={billScanEndpoint}
                    onChange={(event) => setBillScanEndpoint(event.target.value)}
                    placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-[10.5px]"
                  />
                </div>
              </div>
            </details>

            <div className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-2 text-[9.5px] leading-4 text-amber-800 ring-1 ring-amber-100">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                On Gemini's free tier, Google may use uploaded bill photos to improve its
                products. Use a paid key or test with non-sensitive bills if that matters to you.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Calendar Format
              </label>
              <select
                value={datePreference}
                onChange={(e) => setDatePreference(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="BS">Bikram Sambat (BS) - Recommended</option>
                <option value="AD">Gregorian (AD)</option>
              </select>
            </div>

            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="rounded text-rsm-600 focus:ring-rsm-500"
                />
                <span>Allow Negative Stock Overrides (Not Recommended)</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Purge Business Data</span>
              </button>

              <button
                type="button"
                onClick={() => setDeleteAccountModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:text-red-800 hover:bg-red-50 rounded transition-colors"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Delete My Account</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Business Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab: UI Appearance & Font Size */}
      {activeTab === 'appearance' && (
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs space-y-6 max-w-3xl">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Type className="w-4 h-4 text-rsm-600" />
              <span>UI Font Size & Visual Scaling</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Select your preferred text size for Rupandehi Smart Management. Adjusting this scales tables, forms, vouchers, and lists instantly across your device.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FONT_SIZE_OPTIONS.map((opt) => {
              const isSelected = currentFontSize === opt.key;
              return (
                <div
                  key={opt.key}
                  onClick={() => {
                    setCurrentFontSize(opt.key);
                    applyFontSize(opt.key);
                  }}
                  className={`p-4 rounded-lg border-2 cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-rsm-600 bg-rsm-50/60 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{opt.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{opt.description}</div>
                    </div>
                    {isSelected && (
                      <span className="p-1 rounded-full bg-rsm-600 text-white shrink-0 ml-2">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span>Base Size: {opt.sizePx}</span>
                    <span className="font-semibold text-slate-700">Sample Text: रु. १२,५००</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scrollbar & Display Notice */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <span>Noticeable Desktop Scrollbars</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-medium">Active (12px)</span>
            </div>
            <p className="text-slate-600">
              Scrollbars are set to 12px with high-contrast slate thumbs and rounded tracks so you can easily navigate long account ledgers, voucher item lists, and sales registers.
            </p>
          </div>
        </div>
      )}

      {/* Tab: Fiscal Years */}
      {activeTab === 'fiscal_years' && <FiscalYearsSettings />}

      {/* Tab: Audit Logs */}
      {activeTab === 'audit' && <AuditLogsView />}

      {/* Tab: Backup & Restore */}
      {activeTab === 'backup' && <BackupRestoreView />}

      {/* Tab: Legal Documents */}
      {activeTab === 'legal' && (
        <div className="space-y-6">
          <TermsOfService />
          <PrivacyPolicy />
        </div>
      )}

      {/* Purge Confirmation Modal */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Purge Business Database"
        subtitle="Irreversible operation resetting all transactions, stock, and vouchers."
      >
        <form onSubmit={handleExecutePurge} className="space-y-4">
          {purgeError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{purgeError}</span>
            </div>
          )}

          <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 space-y-1">
            <strong>Warning:</strong> This will erase all invoices, purchases, stock movements, and customer ledger records. This action cannot be undone. Enter your administrator password to proceed.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Administrator Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rose-500 focus:border-rose-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={purging}
              className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded hover:bg-rose-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{purging ? 'Purging Data...' : 'Confirm Purge Everything'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal
        isOpen={deleteAccountModalOpen}
        onClose={() => setDeleteAccountModalOpen(false)}
        title="Delete My Account"
        subtitle="Permanently delete your user account and all associated access."
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          {deleteAccountError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{deleteAccountError}</span>
            </div>
          )}

          <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800 space-y-1">
            <strong>Warning:</strong> This will permanently delete your user account. You will lose access to all businesses you belong to. This action cannot be undone. Enter your password and type "DELETE MY ACCOUNT" to confirm.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={deleteAccountPassword}
              onChange={(e) => setDeleteAccountPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-red-500 focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Confirmation Text <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={deleteAccountConfirmation}
              onChange={(e) => setDeleteAccountConfirmation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-red-500 focus:border-red-500 font-mono"
              placeholder="DELETE MY ACCOUNT"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setDeleteAccountModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deletingAccount}
              className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <UserX className="w-3.5 h-3.5" />
              <span>{deletingAccount ? 'Deleting Account...' : 'Confirm Delete Account'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
