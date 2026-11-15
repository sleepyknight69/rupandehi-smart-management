import React, { useState, useEffect } from 'react';
import { Account, AccountGroup } from '../../types';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle } from 'lucide-react';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (createdAccount?: any) => void;
  account: Account | null;
  groups: AccountGroup[];
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  account,
  groups
}) => {
  const { activeFiscalYear } = useAuth();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [alias, setAlias] = useState('');
  const [printName, setPrintName] = useState('');
  const [printNameManuallyEdited, setPrintNameManuallyEdited] = useState(false);
  const [groupId, setGroupId] = useState<number>(0);
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [openingBalanceType, setOpeningBalanceType] = useState<'DR' | 'CR'>('DR');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('Nepal');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (account) {
      setName(account.name);
      setCode(account.code);
      setAlias(account.alias || '');
      setPrintName(account.print_name || account.name || '');
      setPrintNameManuallyEdited(Boolean(account.print_name && account.print_name !== account.name));
      setGroupId(account.group_id);
      setOpeningBalance(account.openingBalance || 0);
      setOpeningBalanceType(account.openingBalanceType || 'DR');
      setAddress(account.address || '');
      setCountry(account.country || 'Nepal');
      setContactPerson(account.contact_person || '');
      setPhone(account.phone || '');
      setWhatsappNumber(account.whatsapp_number || '');
      setEmail(account.email || '');
      setPanNumber(account.pan_number || '');
      setBankName(account.bank_name || '');
      setBankAccountNumber(account.bank_account_number || '');
      setNotes(account.notes || '');
      setIsActive(account.is_active === 1);
    } else {
      setName('');
      setCode(`ACC-${Date.now().toString().slice(-4)}`);
      setAlias('');
      setPrintName('');
      setPrintNameManuallyEdited(false);
      setGroupId(groups[0]?.id || 1);
      setOpeningBalance(0);
      setOpeningBalanceType('DR');
      setAddress('');
      setCountry('Nepal');
      setContactPerson('');
      setPhone('');
      setWhatsappNumber('');
      setEmail('');
      setPanNumber('');
      setBankName('');
      setBankAccountNumber('');
      setNotes('');
      setIsActive(true);
    }
    setError(null);
  }, [account, groups, isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Account name is required.');
      return;
    }
    if (!groupId) {
      setError('Account group is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        alias: alias.trim() || null,
        print_name: printName.trim() || name.trim(),
        group_id: Number(groupId),
        address: address.trim() || null,
        country: country.trim() || 'Nepal',
        contact_person: contactPerson.trim() || null,
        phone: phone.trim() || null,
        whatsapp_number: whatsappNumber.trim() || null,
        email: email.trim() || null,
        pan_number: panNumber.trim() || null,
        bank_name: bankName.trim() || null,
        bank_account_number: bankAccountNumber.trim() || null,
        notes: notes.trim() || null,
        is_active: isActive ? 1 : 0,
        fiscalYearId: activeFiscalYear?.id,
        opening_balance: Number(openingBalance) || 0,
        opening_balance_type: openingBalanceType
      };

      if (account) {
        await api.put(`/accounts/${account.id}`, payload);
        onSaved();
      } else {
        const res = await api.post('/accounts', payload);
        onSaved(res?.account);
      }

      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={account ? `Edit Account: ${account.name}` : 'Create New Account'}
      subtitle={`Fiscal Year: ${activeFiscalYear?.name || ''} • Wholesale Ledger`}
      size="lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Account Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (!printNameManuallyEdited) {
                  setPrintName(val);
                }
              }}
              placeholder="e.g. Lumbini Pustak Pasal"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Account Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Account Group <span className="text-red-500">*</span>
            </label>
            <select
              value={groupId}
              onChange={(e) => setGroupId(Number(e.target.value))}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 bg-white"
            >
              {groups.map((grp) => (
                <option key={grp.id} value={grp.id}>
                  {grp.name} ({grp.nature})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Print Name / Invoice Display Name <span className="text-slate-400 font-normal">(Defaults to Account Name)</span>
            </label>
            <input
              type="text"
              value={printName}
              onChange={(e) => {
                setPrintName(e.target.value);
                setPrintNameManuallyEdited(true);
              }}
              placeholder="Same as Account Name"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>
        </div>

        {/* Opening Balance */}
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
          <div className="text-xs font-semibold text-slate-800 mb-2">
            Fiscal Year Opening Balance ({activeFiscalYear?.name})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Opening Balance Amount (NPR)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Balance Nature
              </label>
              <div className="flex items-center gap-3 mt-1">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="opBalType"
                    value="DR"
                    checked={openingBalanceType === 'DR'}
                    onChange={() => setOpeningBalanceType('DR')}
                    className="text-rsm-600"
                  />
                  <span>Debit (Dr - Customer / Asset)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="opBalType"
                    value="CR"
                    checked={openingBalanceType === 'CR'}
                    onChange={() => setOpeningBalanceType('CR')}
                    className="text-rsm-600"
                  />
                  <span>Credit (Cr - Supplier / Liability)</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Contact & Address */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone / Mobile</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">PAN / VAT Number</label>
            <input
              type="text"
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value)}
              placeholder="9-digit PAN"
              maxLength={9}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. City Center, Main Road"
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g. Nabil Bank Ltd."
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bank Account No.</label>
            <input
              type="text"
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded text-rsm-600 focus:ring-rsm-500"
            />
            <span>Account is Active</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
