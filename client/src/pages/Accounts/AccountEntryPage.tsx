import React, { useState, useEffect, useRef } from 'react';
import { Account, AccountGroup } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowLeft,
  Save,
  Users,
  Building2,
  Plus,
  AlertCircle,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  FileText
} from 'lucide-react';
import { handleFormEnterKeyDown } from '../../utils/keyboardNavigation';
import { showPopupAlert } from '../../services/alert';

interface AccountEntryPageProps {
  accountId?: number | null;
  onNavigate: (nav: any, params?: any) => void;
}

export const AccountEntryPage: React.FC<AccountEntryPageProps> = ({
  accountId = null,
  onNavigate
}) => {
  const { activeFiscalYear } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);

  // Auxiliary Groups
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Form Fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [alias, setAlias] = useState('');
  const [printName, setPrintName] = useState('');
  const [printNameManuallyEdited, setPrintNameManuallyEdited] = useState(false);
  const [groupId, setGroupId] = useState<number>(0);

  // Opening Balance for Active Fiscal Year
  const [openingBalance, setOpeningBalance] = useState<number | ''>('');
  const [openingBalanceType, setOpeningBalanceType] = useState<'DR' | 'CR'>('DR');

  // Contact & Statutory Details
  const [panNumber, setPanNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('Nepal');

  // Banking
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadMasters = async () => {
      try {
        const gRes = await api.get('/accounts/groups');
        if (gRes.success) {
          setGroups(gRes.groups || []);
        }

        if (accountId) {
          const accRes = await api.get(`/accounts/${accountId}?fiscalYearId=${activeFiscalYear?.id || 1}`);
          if (accRes.success && accRes.account) {
            populateAccount(accRes.account);
          }
        } else {
          // Check for draft saved before navigating to add account group
          const savedDraft = sessionStorage.getItem('rsm_account_entry_draft');
          if (savedDraft) {
            try {
              const parsed = JSON.parse(savedDraft);
              setName(parsed.name || '');
              setCode(parsed.code || '');
              setAlias(parsed.alias || '');
              setPrintName(parsed.printName || '');
              setPrintNameManuallyEdited(parsed.printNameManuallyEdited || false);
              setGroupId(parsed.groupId || (gRes.groups?.[0]?.id || 1));
              setOpeningBalance(parsed.openingBalance ?? '');
              setOpeningBalanceType(parsed.openingBalanceType || 'DR');
              setPanNumber(parsed.panNumber || '');
              setContactPerson(parsed.contactPerson || '');
              setPhone(parsed.phone || '');
              setWhatsappNumber(parsed.whatsappNumber || '');
              setEmail(parsed.email || '');
              setAddress(parsed.address || '');
              setCountry(parsed.country || 'Nepal');
              setBankName(parsed.bankName || '');
              setBankAccountNumber(parsed.bankAccountNumber || '');
              setNotes(parsed.notes || '');
            } catch {}
            sessionStorage.removeItem('rsm_account_entry_draft');
          } else {
            setCode(`ACC-${Date.now().toString().slice(-5)}`);
            setGroupId(gRes.groups?.[0]?.id || 1);
          }

          // Check if an account group was just created
          const justCreatedGroup = sessionStorage.getItem('rsm_last_created_account_group');
          if (justCreatedGroup) {
            try {
              const grp = JSON.parse(justCreatedGroup);
              setGroupId(grp.id);
            } catch {}
            sessionStorage.removeItem('rsm_last_created_account_group');
          }
        }
      } catch {
        setError('Failed to load account groups.');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadMasters();
  }, [accountId, activeFiscalYear]);

  const populateAccount = (acc: Account) => {
    setName(acc.name);
    setCode(acc.code);
    setAlias(acc.alias || '');
    setPrintName(acc.print_name || acc.name || '');
    setPrintNameManuallyEdited(Boolean(acc.print_name && acc.print_name !== acc.name));
    setGroupId(acc.group_id);
    setOpeningBalance(acc.openingBalance ?? '');
    setOpeningBalanceType(acc.openingBalanceType || 'DR');
    setPanNumber(acc.pan_number || '');
    setContactPerson(acc.contact_person || '');
    setPhone(acc.phone || '');
    setWhatsappNumber(acc.whatsapp_number || '');
    setEmail(acc.email || '');
    setAddress(acc.address || '');
    setCountry(acc.country || 'Nepal');
    setBankName(acc.bank_name || '');
    setBankAccountNumber(acc.bank_account_number || '');
    setNotes(acc.notes || '');
    setIsActive(acc.is_active === 1);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    if (!printNameManuallyEdited) {
      setPrintName(val);
    }
  };

  const handleReturn = () => {
    const returnNav = sessionStorage.getItem('rsm_return_nav');
    const returnParamsRaw = sessionStorage.getItem('rsm_return_params');
    let returnParams = undefined;
    if (returnParamsRaw) {
      try {
        returnParams = JSON.parse(returnParamsRaw);
      } catch {}
    }

    if (returnNav) {
      sessionStorage.removeItem('rsm_return_nav');
      sessionStorage.removeItem('rsm_return_params');
      onNavigate(returnNav, returnParams);
    } else {
      onNavigate('accounts');
    }
  };

  // Keyboard Esc handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleReturn();
      } else if (e.key === 's' && (e.ctrlKey || e.altKey)) {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleAddAccountGroupRedirect = () => {
    const draft = {
      name,
      code,
      alias,
      printName,
      printNameManuallyEdited,
      groupId,
      openingBalance,
      openingBalanceType,
      panNumber,
      contactPerson,
      phone,
      whatsappNumber,
      email,
      address,
      country,
      bankName,
      bankAccountNumber,
      notes
    };
    sessionStorage.setItem('rsm_account_entry_draft', JSON.stringify(draft));
    sessionStorage.setItem('rsm_group_return_nav', 'account-add');
    onNavigate('account-group-add');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      showPopupAlert('Account Name is required.', 'Missing Name');
      setError('Account Name is required.');
      return;
    }
    if (!groupId) {
      showPopupAlert('Please select or create an Account Group.', 'Missing Group');
      setError('Account Group is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        alias: alias.trim() || null,
        print_name: (printName && printName.trim()) ? printName.trim() : name.trim(),
        group_id: Number(groupId),
        opening_balance: openingBalance !== '' ? Number(openingBalance) : 0,
        opening_balance_type: openingBalanceType,
        pan_number: panNumber.trim() || null,
        contact_person: contactPerson.trim() || null,
        phone: phone.trim() || null,
        whatsapp_number: whatsappNumber.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        country: country.trim() || 'Nepal',
        bank_name: bankName.trim() || null,
        bank_account_number: bankAccountNumber.trim() || null,
        notes: notes.trim() || null,
        is_active: isActive ? 1 : 0,
        fiscalYearId: activeFiscalYear?.id || 1
      };

      let res;
      if (accountId) {
        res = await api.put(`/accounts/${accountId}`, payload);
      } else {
        res = await api.post('/accounts', payload);
      }

      if (res.success && res.account) {
        // Save created account in sessionStorage for voucher party auto-selection
        sessionStorage.setItem('rsm_last_created_account', JSON.stringify(res.account));
        handleReturn();
      } else {
        const msg = res.error || 'Failed to save account.';
        showPopupAlert(msg, 'Save Error');
        setError(msg);
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Error saving account.';
      showPopupAlert(msg, 'Save Failed');
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="p-8 text-center text-slate-500">
        <Users className="w-8 h-8 mx-auto mb-2 text-slate-400 animate-pulse" />
        <p className="text-xs">Loading account master form...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-12">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleReturn}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200"
            title="Step Back [Esc]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Accounts & Ledger</span>
              <span className="text-xs text-slate-300">/</span>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                {accountId ? 'Modify Account Master' : 'Add New Account / Party'}
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Full dedicated account master • Direct keyboard entry (<kbd className="px-1 py-0.5 bg-slate-100 rounded text-[10px]">Enter</kbd> to next field, <kbd className="px-1 py-0.5 bg-slate-100 rounded text-[10px]">Esc</kbd> to return)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReturn}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Cancel [Esc]
          </button>
          <button
            type="button"
            data-save-button="true"
            onClick={(e) => {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md shadow-xs transition-all disabled:opacity-50 focus:ring-4 focus:ring-rsm-500/50 focus:outline-hidden ring-offset-2 ring-2 ring-rsm-600 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Account (Alt+S)'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Form */}
      <form
        ref={formRef}
        onSubmit={handleSave}
        onKeyDown={(e) => handleFormEnterKeyDown(e, { onSave: () => formRef.current?.requestSubmit() })}
        className="space-y-6"
      >
        {/* Section 1: Basic Identity & Group */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <Users className="w-4 h-4 text-rsm-600" />
            <span>1. Account Identity & Category</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account / Party Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={handleNameChange}
                placeholder="e.g. Siddhartha Pustak Pasal / ABC Traders"
                autoFocus
                required
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs focus:ring-1 focus:ring-rsm-500 focus:border-rsm-500 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Code <span className="text-slate-400 font-normal">(Auto)</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ACC-1001"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Print Name on Bills
              </label>
              <input
                type="text"
                value={printName}
                onChange={(e) => {
                  setPrintName(e.target.value);
                  setPrintNameManuallyEdited(true);
                }}
                placeholder="Official billing name"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Account Group <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddAccountGroupRedirect}
                  className="text-[11px] font-semibold text-rsm-600 hover:text-rsm-800 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>+ Add Account Group</span>
                </button>
              </div>
              <select
                value={groupId}
                onChange={(e) => setGroupId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white font-medium"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.nature})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alias / Short Code
              </label>
              <input
                type="text"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="e.g. SID-BUTWAL"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Active Status
              </label>
              <select
                value={isActive ? '1' : '0'}
                onChange={(e) => setIsActive(e.target.value === '1')}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white"
              >
                <option value="1">Active Account</option>
                <option value="0">Inactive / Suspended</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Opening Balance & Statutory */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-4 h-4 text-emerald-600" />
            <span>2. Opening Balance & Tax Registration</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PAN / VAT Number (9 Digits)
              </label>
              <input
                type="text"
                maxLength={9}
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 601234567"
                className="w-full px-3 py-2 text-xs font-mono tracking-wider border border-slate-300 rounded-md shadow-2xs"
              />
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Required for tax audit invoices and sales confirmation letters.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Opening Balance ({activeFiscalYear?.name || 'Active FY'})
              </label>
              <input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono font-semibold border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Balance Type (Dr / Cr)
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOpeningBalanceType('DR')}
                  className={`flex-1 py-2 text-xs font-bold rounded border transition-colors ${
                    openingBalanceType === 'DR'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  DR (Receivable)
                </button>
                <button
                  type="button"
                  onClick={() => setOpeningBalanceType('CR')}
                  className={`flex-1 py-2 text-xs font-bold rounded border transition-colors ${
                    openingBalanceType === 'CR'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  CR (Payable)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Contact & Address Information */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <MapPin className="w-4 h-4 text-blue-600" />
            <span>3. Address & Communication Details</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address / Location</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Traffic Chowk, Butwal, Rupandehi"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Manager / Owner name"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Nepal"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / Mobile</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="071-XXXXXX / 98XXXXXXXX"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@store.com"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Banking & Additional Notes */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <CreditCard className="w-4 h-4 text-purple-600" />
            <span>4. Banking & Internal Notes</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. NIC Asia Bank / Global IME"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account Number</label>
              <input
                type="text"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder="e.g. 01234567890123"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Internal Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Credit terms, transport route, reference..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
          <span className="text-xs text-slate-400">
            Tip: Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono">Alt+S</kbd> to save or <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono">Esc</kbd> to cancel.
          </span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReturn}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Cancel & Return
            </button>
            <button
              type="submit"
              data-save-button="true"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md shadow-md transition-all disabled:opacity-50 focus:ring-4 focus:ring-rsm-500/50 focus:outline-hidden ring-offset-2 ring-2 ring-rsm-600 focus:scale-[1.02] cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save & Select Account'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
