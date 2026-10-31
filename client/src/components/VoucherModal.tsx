import React, { useState, useEffect } from 'react';
import { Account } from '../types';
import { Modal } from './Modal';
import { DatePickerBS } from './DatePickerBS';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { roundMoney } from '../services/accounting';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Banknote,
  Calendar,
  Save,
  Plus
} from 'lucide-react';
import { SearchableCombobox, ComboboxOption } from './SearchableCombobox';
import { QuickPartyModal } from './QuickPartyModal';
import { getTodayDatePair } from '../services/dateUtils';
import { showPopupAlert } from '../services/alert';

interface VoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  voucherType: 'PAYMENT' | 'RECEIPT';
}

interface OutstandingInvoice {
  id: number;
  doc_number: string;
  date_bs: string;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
}

export const VoucherModal: React.FC<VoucherModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  voucherType
}) => {
  const { activeFiscalYear, datePreference } = useAuth();

  const today = getTodayDatePair();
  const [dateAd, setDateAd] = useState(today.ad);
  const [dateBs, setDateBs] = useState(today.bs);
  const [partyAccountId, setPartyAccountId] = useState<number>(0);
  const [partyBalance, setPartyBalance] = useState<{ balance: number; type: string } | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState<number>(0);
  const [amount, setAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'MOBILE_BANKING'>('CASH');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [narration, setNarration] = useState('');

  // Cheque specific fields
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDateBs, setChequeDateBs] = useState('');
  const [chequeDateAd, setChequeDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [chequeBankName, setChequeBankName] = useState('');

  // Quick Party Modal state
  const [quickPartyModalOpen, setQuickPartyModalOpen] = useState(false);

  // Auxiliary accounts
  const [parties, setParties] = useState<Account[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);

  // Outstanding Invoices & Allocations
  const [outstandingInvoices, setOutstandingInvoices] = useState<OutstandingInvoice[]>([]);
  const [allocations, setAllocations] = useState<Record<number, number>>({});
  const [showDoubleEntry, setShowDoubleEntry] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAccounts = () => {
    if (!activeFiscalYear) return;
    api.get(`/accounts?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) {
          const accs: Account[] = res.accounts || [];

          // For RECEIPT: Parties are Debtors/Customers (Assets)
          // For PAYMENT: Parties are Creditors/Suppliers (Liabilities) or Expense Accounts
          let pList: Account[] = [];
          if (voucherType === 'RECEIPT') {
            pList = accs.filter(a => a.group_nature === 'ASSET' || a.group_name?.toLowerCase().includes('debtor'));
          } else {
            pList = accs.filter(a => a.group_nature === 'LIABILITY' || a.group_nature === 'EXPENSE' || a.group_name?.toLowerCase().includes('creditor'));
          }
          setParties(pList.length > 0 ? pList : accs);

          const cb = accs.filter(a => a.group_name?.toLowerCase().includes('cash') || a.group_name?.toLowerCase().includes('bank'));
          setCashBankAccounts(cb);
          if (cb.length > 0 && !cashBankAccountId) {
            setCashBankAccountId(cb[0].id);
          }
        }
      })
      .catch(() => {});
  };

  const resetForm = () => {
    const t = getTodayDatePair();
    setDateAd(t.ad);
    setDateBs(t.bs);
    setPartyAccountId(0);
    setAmount(0);
    setPaymentMethod('CASH');
    setReferenceNumber('');
    setChequeNumber('');
    setChequeDateBs('');
    setChequeDateAd(new Date().toISOString().slice(0, 10));
    setChequeBankName('');
    setNarration('');
    setAllocations({});
    setError(null);
    setSuccessMsg(null);
  };

  useEffect(() => {
    if (!isOpen || !activeFiscalYear) return;
    loadAccounts();
    resetForm();
  }, [isOpen, activeFiscalYear, voucherType]);

  // Load party balance & outstanding invoices when party changes
  useEffect(() => {
    if (!partyAccountId || !activeFiscalYear) {
      setPartyBalance(null);
      setOutstandingInvoices([]);
      setAllocations({});
      return;
    }

    // Party Balance
    api.get(`/accounts/${partyAccountId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setPartyBalance({
            balance: res.account.currentBalance || 0,
            type: res.account.currentBalanceType || 'DR'
          });
        }
      })
      .catch(() => {});

    // Outstanding Invoices
    api.get(`/vouchers/outstanding-invoices?partyAccountId=${partyAccountId}&voucherType=${voucherType}&fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) {
          setOutstandingInvoices(res.outstandingInvoices || []);
        }
      })
      .catch(() => {});
  }, [partyAccountId, activeFiscalYear, voucherType]);

  const handleAllocationChange = (docId: number, val: number, maxVal: number) => {
    const safeVal = Math.min(Math.max(0, val), maxVal);
    setAllocations(prev => ({
      ...prev,
      [docId]: safeVal
    }));
  };

  // Auto-allocate entered amount across outstanding invoices FIFO
  const handleAutoAllocate = () => {
    let remaining = Number(amount) || 0;
    const newAllocs: Record<number, number> = {};

    for (const inv of outstandingInvoices) {
      if (remaining <= 0) break;
      const alloc = Math.min(remaining, inv.outstanding_balance);
      newAllocs[inv.id] = alloc;
      remaining -= alloc;
    }
    setAllocations(newAllocs);
  };

  const totalAllocated = Object.values(allocations).reduce((acc, v) => acc + (v || 0), 0);
  const unallocatedAdvance = Math.max(0, (amount || 0) - totalAllocated);

  const partyComboboxOptions: ComboboxOption[] = parties.map((p) => ({
    id: p.id,
    label: p.address?.trim() ? `${p.name} (${p.address.trim()})` : p.name,
    subLabel: [p.phone ? `Phone: ${p.phone}` : '', p.address || '', p.code ? `Code: ${p.code}` : ''].filter(Boolean).join(' • '),
    badge: p.currentBalance !== undefined ? `NPR ${p.currentBalance.toFixed(0)} ${p.currentBalanceType || ''}` : undefined,
    badgeColor: p.currentBalanceType === 'CR' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
  }));

  const handleSaveVoucher = async (andAddAnother: boolean = false) => {
    setError(null);
    setSuccessMsg(null);

    if (!partyAccountId) {
      const msg = `Please select a ${voucherType === 'RECEIPT' ? 'customer / debtor' : 'supplier / payee'} account.`;
      showPopupAlert(msg, 'Account Required');
      setError(msg);
      return;
    }
    if (!cashBankAccountId) {
      showPopupAlert('Please select a Cash or Bank account.', 'Payment Account Required');
      setError('Please select a Cash or Bank account.');
      return;
    }
    if (amount <= 0) {
      showPopupAlert('Voucher amount must be greater than zero.', 'Invalid Amount');
      setError('Voucher amount must be greater than zero.');
      return;
    }

    if (totalAllocated > amount) {
      showPopupAlert('Allocated invoice sum cannot exceed the total voucher amount.', 'Allocation Exceeded');
      setError('Allocated invoice sum cannot exceed the total voucher amount.');
      return;
    }

    if (paymentMethod === 'CHEQUE' && !chequeNumber.trim() && !referenceNumber.trim()) {
      showPopupAlert('Cheque Number is required when choosing Cheque payment.', 'Cheque Number Required');
      setError('Cheque Number is required when choosing Cheque payment.');
      return;
    }

    setSaving(true);
    try {
      const allocationArray = Object.entries(allocations)
        .filter(([_, allocAmount]) => allocAmount > 0)
        .map(([docId, allocAmount]) => ({
          documentType: voucherType === 'RECEIPT' ? 'SALES_INVOICE' : 'PURCHASE_INVOICE',
          documentId: Number(docId),
          allocatedAmount: allocAmount
        }));

      const payload = {
        fiscalYearId: activeFiscalYear?.id,
        voucherType,
        dateBs,
        dateAd,
        partyAccountId: Number(partyAccountId),
        cashBankAccountId: Number(cashBankAccountId),
        amount: Number(amount),
        paymentMethod,
        referenceNumber: referenceNumber.trim() || null,
        chequeNumber: chequeNumber.trim() || referenceNumber.trim() || null,
        chequeDateBs: chequeDateBs || dateBs || null,
        chequeDateAd: chequeDateAd || dateAd || null,
        chequeBankName: chequeBankName.trim() || null,
        shortNarration: narration.trim() || null,
        allocations: allocationArray
      };

      const res = await api.post('/vouchers', payload);
      if (res.success) {
        window.dispatchEvent(new CustomEvent('rsm-data-updated'));
        onSaved();
        if (andAddAnother) {
          setSuccessMsg(`Voucher recorded successfully! Ready for next voucher.`);
          resetForm();
          setTimeout(() => setSuccessMsg(null), 3000);
        } else {
          onClose();
        }
      } else {
        setError(res.error || 'Failed to save voucher.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to record voucher.');
    } finally {
      setSaving(false);
    }
  };

  const selectedParty = parties.find(p => p.id === partyAccountId);
  const selectedCashBank = cashBankAccounts.find(cb => cb.id === cashBankAccountId);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={voucherType === 'RECEIPT' ? 'Record Receipt Voucher (Inward Money)' : 'Record Payment Voucher (Outward Money)'}
        subtitle={`Fiscal Year: ${activeFiscalYear?.name} • Continuous Entry Supported`}
        size="xl"
      >
        <div className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-start gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span className="font-medium">{successMsg}</span>
            </div>
          )}

          {/* Party and Date Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  {voucherType === 'RECEIPT' ? 'Received From (Customer / Debtor)' : 'Paid To (Supplier / Creditor)'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                {partyBalance && (
                  <span className="text-[11px] font-mono">
                    Current Balance:{' '}
                    <strong className={partyBalance.type === 'DR' ? 'text-blue-700' : 'text-rose-700'}>
                      NPR {partyBalance.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {partyBalance.type}
                    </strong>
                  </span>
                )}
              </div>
              <SearchableCombobox
                options={partyComboboxOptions}
                value={partyAccountId}
                onChange={(val) => setPartyAccountId(Number(val))}
                placeholder={voucherType === 'RECEIPT' ? 'Type customer name, phone, or code...' : 'Type supplier name, phone, or code...'}
                onAddNew={() => setQuickPartyModalOpen(true)}
                addNewText={voucherType === 'RECEIPT' ? '+ Add New Customer' : '+ Add New Supplier'}
              />
            </div>

            <div>
              <DatePickerBS
                label="Voucher Date"
                valueAd={dateAd}
                valueBs={dateBs}
                onChange={(ad, bs) => {
                  setDateAd(ad);
                  setDateBs(bs);
                }}
                required
              />
            </div>
          </div>

          {/* Cash/Bank, Method & Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Through Account <span className="text-red-500">*</span>
              </label>
              <select
                value={cashBankAccountId}
                onChange={(e) => setCashBankAccountId(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-medium"
              >
                {cashBankAccounts.map((cb) => (
                  <option key={cb.id} value={cb.id}>
                    {cb.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white font-medium"
              >
                <option value="CASH">Cash in Hand</option>
                <option value="CHEQUE">Bank Cheque</option>
                <option value="BANK_TRANSFER">Bank Transfer / ConnectIPS</option>
                <option value="MOBILE_BANKING">eSewa / Khalti / Mobile Banking</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (NPR) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount || ''}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono font-bold text-slate-900 border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 bg-white"
              />
            </div>
          </div>

          {/* Cheque Details Section when CHEQUE is chosen */}
          {paymentMethod === 'CHEQUE' && (
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Banknote className="w-4 h-4 text-amber-600" />
                <span>Cheque Details & Calendar Reminder</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Cheque Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="e.g. 0048291"
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                  />
                </div>

                <div>
                  <DatePickerBS
                    label="Cheque Maturity Date"
                    valueAd={chequeDateAd}
                    valueBs={chequeDateBs}
                    onChange={(ad, bs) => {
                      setChequeDateAd(ad);
                      setChequeDateBs(bs);
                    }}
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Issuing Bank</label>
                  <input
                    type="text"
                    value={chequeBankName}
                    onChange={(e) => setChequeBankName(e.target.value)}
                    placeholder="e.g. NIC Asia Bank, Nabil"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  />
                </div>
              </div>
              <p className="text-[11px] text-amber-800 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                <span>A reminder event will automatically be scheduled in the Calendar for this maturity date.</span>
              </p>
            </div>
          )}

          {/* Reference & Narration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reference / Receipt No
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. Money Receipt #102"
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Narration</label>
              <input
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="e.g. Payment received against invoice with thanks"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              />
            </div>
          </div>

          {/* Invoice Allocation Grid */}
          {outstandingInvoices.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs space-y-2 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
                    Outstanding {voucherType === 'RECEIPT' ? 'Sales Invoices' : 'Purchase Bills'} ({outstandingInvoices.length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Allocate against invoices or leave unallocated as an on-account advance
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoAllocate}
                  className="text-xs font-medium text-rsm-600 hover:text-rsm-800 bg-rsm-50 hover:bg-rsm-100 px-2.5 py-1 rounded transition-colors"
                >
                  Auto-Allocate (FIFO)
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-1.5">Document No</th>
                      <th className="px-3 py-1.5">Date ({datePreference})</th>
                      <th className="px-3 py-1.5 text-right">Invoiced Total</th>
                      <th className="px-3 py-1.5 text-right font-semibold">Due Balance</th>
                      <th className="px-3 py-1.5 text-right w-32">Allocate (NPR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-sans">
                    {outstandingInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 font-bold text-slate-900">{inv.doc_number}</td>
                        <td className="px-3 py-1.5">{inv.date_bs}</td>
                        <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums">
                          {inv.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold text-rose-700 tabular-nums">
                          {inv.outstanding_balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <input
                            type="number"
                            min="0"
                            max={inv.outstanding_balance}
                            step="0.01"
                            value={allocations[inv.id] || ''}
                            onChange={(e) =>
                              handleAllocationChange(inv.id, parseFloat(e.target.value) || 0, inv.outstanding_balance)
                            }
                            placeholder="0.00"
                            className="w-28 px-2 py-0.5 text-right border border-slate-300 rounded tabular-nums font-semibold text-xs bg-white"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center text-xs font-mono pt-1">
                <span className="text-slate-600">
                  Allocated to Invoices:{' '}
                  <strong className="text-slate-900">NPR {totalAllocated.toFixed(2)}</strong>
                </span>
                <span className="text-slate-600">
                  Unallocated Advance on Account:{' '}
                  <strong className={unallocatedAdvance > 0 ? 'text-blue-700' : 'text-slate-700'}>
                    NPR {unallocatedAdvance.toFixed(2)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* Expandable Double-Entry Accounting Preview */}
          <div className="border border-slate-200 rounded-md bg-slate-50 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setShowDoubleEntry(!showDoubleEntry)}
              className="w-full px-3 py-2 text-left font-medium text-slate-700 flex items-center justify-between hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-rsm-600" />
                <span>Accounting Engine Double-Entry Breakdown</span>
              </span>
              {showDoubleEntry ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </button>

            {showDoubleEntry && (
              <div className="p-3 border-t border-slate-200 bg-white font-mono">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-1">Account Title</th>
                      <th className="py-1 text-right">Debit (Dr)</th>
                      <th className="py-1 text-right">Credit (Cr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {voucherType === 'RECEIPT' ? (
                      <>
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-900">
                            {selectedCashBank ? selectedCashBank.name : 'Cash/Bank Account'}
                          </td>
                          <td className="py-1.5 text-right font-bold text-slate-900">NPR {amount.toFixed(2)}</td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-900">
                            {selectedParty ? selectedParty.name : 'Customer Account'}
                          </td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                          <td className="py-1.5 text-right font-bold text-slate-900">NPR {amount.toFixed(2)}</td>
                        </tr>
                      </>
                    ) : (
                      <>
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-900">
                            {selectedParty ? selectedParty.name : 'Supplier/Payee Account'}
                          </td>
                          <td className="py-1.5 text-right font-bold text-slate-900">NPR {amount.toFixed(2)}</td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-900">
                            {selectedCashBank ? selectedCashBank.name : 'Cash/Bank Account'}
                          </td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                          <td className="py-1.5 text-right font-bold text-slate-900">NPR {amount.toFixed(2)}</td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Action Buttons: Save & Add Another, Save, Cancel */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSaveVoucher(true)}
                disabled={saving || amount <= 0}
                className="px-4 py-2 text-xs font-medium text-rsm-700 bg-rsm-50 border border-rsm-200 rounded-md hover:bg-rsm-100 disabled:opacity-50 flex items-center gap-1.5"
                title="Save and clear form to enter next voucher immediately"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save & Add Another</span>
              </button>

              <button
                type="button"
                onClick={() => handleSaveVoucher(false)}
                disabled={saving || amount <= 0}
                className="px-5 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Voucher'}</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Quick Party Add Modal */}
      {quickPartyModalOpen && (
        <QuickPartyModal
          isOpen={quickPartyModalOpen}
          onClose={() => setQuickPartyModalOpen(false)}
          onCreated={(newAccount) => {
            setParties((prev) => [newAccount, ...prev]);
            setPartyAccountId(newAccount.id);
            setQuickPartyModalOpen(false);
          }}
          partyType={voucherType === 'RECEIPT' ? 'CUSTOMER' : 'SUPPLIER'}
        />
      )}
    </>
  );
};
