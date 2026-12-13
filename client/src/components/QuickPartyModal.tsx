import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle2, User, Phone, MapPin, Hash, Layers } from 'lucide-react';
import { Account, AccountGroup } from '../types';

interface QuickPartyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (account: Account) => void;
  partyType: 'CUSTOMER' | 'SUPPLIER';
  initialValues?: {
    name?: string;
    phone?: string;
    panNumber?: string;
    address?: string;
    contactPerson?: string;
  };
}

export const QuickPartyModal: React.FC<QuickPartyModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  partyType,
  initialValues
}) => {
  const { activeFiscalYear } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [openingBalanceType, setOpeningBalanceType] = useState<'DR' | 'CR'>('DR');

  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load account groups whenever modal opens
  useEffect(() => {
    if (!isOpen) return;

    setName(initialValues?.name || '');
    setPhone(initialValues?.phone || '');
    setPanNumber(initialValues?.panNumber || '');
    setAddress(initialValues?.address || '');
    setContactPerson(initialValues?.contactPerson || '');
    setError(null);

    setLoadingGroups(true);
    api.get('/accounts/groups')
      .then((res) => {
        if (res.success && res.groups) {
          const fetchedGroups: AccountGroup[] = res.groups;
          setGroups(fetchedGroups);

          // Find default group based on party type
          let defaultGroup: AccountGroup | undefined;
          if (partyType === 'CUSTOMER') {
            defaultGroup = fetchedGroups.find(
              (g) => g.name.toLowerCase().includes('debtor') || g.name.toLowerCase().includes('customer')
            ) || fetchedGroups.find((g) => g.nature === 'ASSET');
          } else {
            defaultGroup = fetchedGroups.find(
              (g) => g.name.toLowerCase().includes('creditor') || g.name.toLowerCase().includes('supplier')
            ) || fetchedGroups.find((g) => g.nature === 'LIABILITY');
          }

          if (defaultGroup) {
            setSelectedGroupId(defaultGroup.id);
          } else if (fetchedGroups.length > 0) {
            setSelectedGroupId(fetchedGroups[0].id);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingGroups(false));
  }, [isOpen, partyType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Party name is mandatory.');
      return;
    }

    if (!selectedGroupId) {
      setError('Please select an Account Group.');
      return;
    }

    setSaving(true);
    try {
      const codePrefix = partyType === 'CUSTOMER' ? 'CUST' : 'SUPP';
      const code = `${codePrefix}-${Date.now().toString().slice(-4)}`;

      const res = await api.post('/accounts', {
        code,
        name: name.trim(),
        print_name: name.trim(),
        group_id: Number(selectedGroupId),
        groupId: Number(selectedGroupId),
        address: address.trim() || null,
        phone: phone.trim() || null,
        pan_number: panNumber.trim() || null,
        panNumber: panNumber.trim() || null,
        contact_person: contactPerson.trim() || null,
        contactPerson: contactPerson.trim() || null,
        opening_balance: parseFloat(String(openingBalance)) || 0,
        opening_balance_type: openingBalanceType || 'DR',
        fiscalYearId: activeFiscalYear?.id
      });

      if (res.success && res.account) {
        onCreated(res.account);
        setName('');
        setPhone('');
        setPanNumber('');
        setAddress('');
        setContactPerson('');
        setOpeningBalance(0);
        onClose();
      } else {
        setError(res.error || 'Failed to create account.');
      }
    } catch (err: any) {
      setError(err.message || 'Error creating account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Quick Add ${partyType === 'CUSTOMER' ? 'Customer / Retailer' : 'Supplier / Publisher'}`}
      subtitle="Instantly register a new ledger account without leaving your bill"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Party / Business Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={partyType === 'CUSTOMER' ? 'e.g., Lumbini Pustak Bhandar' : 'e.g., Ekta Books Pvt Ltd'}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>
        </div>

        {/* Account Group Field */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Account Group <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <select
              required
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(Number(e.target.value))}
              disabled={loadingGroups}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500 font-medium text-slate-800"
            >
              {groups.length === 0 ? (
                <option value={0}>Loading account groups...</option>
              ) : (
                groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.nature})
                  </option>
                ))
              )}
            </select>
          </div>
          <span className="text-[10px] text-slate-500 mt-0.5 block">
            {partyType === 'CUSTOMER' ? 'Defaulted to Sundry Debtors (Receivables)' : 'Defaulted to Sundry Creditors (Payables)'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone / Mobile</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">PAN Number</label>
            <div className="relative">
              <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value)}
                placeholder="9-digit PAN"
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Address / Location</label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g., City Center, Main Road"
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Creating...' : 'Save & Select'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
