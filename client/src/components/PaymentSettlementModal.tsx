import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { DatePickerBS } from './DatePickerBS';
import { Account } from '../types';
import { Banknote, CreditCard, Calendar, CheckCircle2, AlertCircle, FileText, PieChart } from 'lucide-react';
import { getTodayDatePair } from '../services/dateUtils';

export type PaymentMethodSelection = 'CASH' | 'CREDIT' | 'CHEQUE' | 'PARTIAL';

export interface PaymentSettlementData {
  paymentMode: PaymentMethodSelection;
  settlementAccountId: number;
  paidAmount: number;
  outstandingBalance: number;
  chequeNumber?: string;
  chequeBank?: string;
  chequeDateBs?: string;
  chequeDateAd?: string;
  partialPaymentMethod?: 'CASH' | 'CHEQUE';
}

interface PaymentSettlementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (data: PaymentSettlementData) => void;
  totalAmount: number;
  partyName: string;
  cashBankAccounts: Account[];
  saving: boolean;
}

export const PaymentSettlementModal: React.FC<PaymentSettlementModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  totalAmount,
  partyName,
  cashBankAccounts,
  saving
}) => {
  const today = getTodayDatePair();
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodSelection>('CREDIT');
  const [settlementAccountId, setSettlementAccountId] = useState<number>(0);

  // Partial Payment State
  const [partialPaidAmount, setPartialPaidAmount] = useState<number>(0);
  const [partialMethod, setPartialMethod] = useState<'CASH' | 'CHEQUE'>('CASH');

  // Cheque Fields
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeBank, setChequeBank] = useState('');
  const [chequeDateAd, setChequeDateAd] = useState(today.ad);
  const [chequeDateBs, setChequeDateBs] = useState(today.bs);
  const [chequeAmount, setChequeAmount] = useState<number>(totalAmount);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cashBankAccounts.length > 0 && !settlementAccountId) {
      setSettlementAccountId(cashBankAccounts[0].id);
    }
    setChequeAmount(totalAmount);
    setPartialPaidAmount(Math.round(totalAmount / 2));
    const now = getTodayDatePair();
    if (!chequeDateBs) {
      setChequeDateBs(now.bs);
      setChequeDateAd(now.ad);
    }
  }, [isOpen, totalAmount, cashBankAccounts]);

  const calculatedRemainingCredit = Math.max(0, totalAmount - (partialPaidAmount || 0));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedMethod === 'CASH') {
      if (!settlementAccountId) {
        setError('Please select a Cash or Bank account for cash settlement.');
        return;
      }
      onConfirm({
        paymentMode: 'CASH',
        settlementAccountId,
        paidAmount: totalAmount,
        outstandingBalance: 0
      });
    } else if (selectedMethod === 'CREDIT') {
      onConfirm({
        paymentMode: 'CREDIT',
        settlementAccountId: 0,
        paidAmount: 0,
        outstandingBalance: totalAmount
      });
    } else if (selectedMethod === 'CHEQUE') {
      if (!chequeNumber.trim()) {
        setError('Please enter the Cheque Number.');
        return;
      }
      onConfirm({
        paymentMode: 'CHEQUE',
        settlementAccountId: settlementAccountId || (cashBankAccounts[0]?.id || 0),
        paidAmount: chequeAmount || totalAmount,
        outstandingBalance: Math.max(0, totalAmount - (chequeAmount || totalAmount)),
        chequeNumber: chequeNumber.trim(),
        chequeBank: chequeBank.trim(),
        chequeDateBs,
        chequeDateAd
      });
    } else if (selectedMethod === 'PARTIAL') {
      if (partialPaidAmount <= 0) {
        setError('Partial paid amount must be greater than zero.');
        return;
      }
      if (partialPaidAmount > totalAmount) {
        setError('Paid amount cannot exceed total bill amount.');
        return;
      }
      if (partialMethod === 'CHEQUE' && !chequeNumber.trim()) {
        setError('Please enter the Cheque Number for partial settlement.');
        return;
      }

      onConfirm({
        paymentMode: 'PARTIAL',
        settlementAccountId: settlementAccountId || (cashBankAccounts[0]?.id || 0),
        paidAmount: partialPaidAmount,
        outstandingBalance: calculatedRemainingCredit,
        chequeNumber: partialMethod === 'CHEQUE' ? chequeNumber.trim() : undefined,
        chequeBank: partialMethod === 'CHEQUE' ? chequeBank.trim() : undefined,
        chequeDateBs: partialMethod === 'CHEQUE' ? chequeDateBs : undefined,
        chequeDateAd: partialMethod === 'CHEQUE' ? chequeDateAd : undefined,
        partialPaymentMethod: partialMethod
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Choose Payment Settlement Method"
      subtitle={`Total Bill: NPR ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} • ${partyName}`}
      size="md"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 4 Method Selection Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* 1. Cash */}
          <button
            type="button"
            onClick={() => setSelectedMethod('CASH')}
            className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all ${
              selectedMethod === 'CASH'
                ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/30'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-slate-900">Cash / Immediate</span>
              <Banknote className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">100% full immediate settlement into Cash or Bank</p>
          </button>

          {/* 2. Credit */}
          <button
            type="button"
            onClick={() => setSelectedMethod('CREDIT')}
            className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all ${
              selectedMethod === 'CREDIT'
                ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/30'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-slate-900">Credit (Khata)</span>
              <CreditCard className="w-4 h-4 text-blue-600" />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">100% recorded as unpaid balance on customer ledger</p>
          </button>

          {/* 3. Cheque */}
          <button
            type="button"
            onClick={() => setSelectedMethod('CHEQUE')}
            className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all ${
              selectedMethod === 'CHEQUE'
                ? 'border-amber-600 bg-amber-50/50 ring-2 ring-amber-500/30'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-slate-900">Bank Cheque</span>
              <Calendar className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Post-dated or current cheque with Calendar reminder</p>
          </button>

          {/* 4. Partial Payment */}
          <button
            type="button"
            onClick={() => setSelectedMethod('PARTIAL')}
            className={`p-3 rounded-lg border text-left flex flex-col justify-between transition-all ${
              selectedMethod === 'PARTIAL'
                ? 'border-purple-600 bg-purple-50/50 ring-2 ring-purple-500/30'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-slate-900">Partial Payment</span>
              <PieChart className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Pay part now, remainder auto-kept as credit</p>
          </button>
        </div>

        {/* Dynamic Detail Input Panel */}
        <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
          {/* CASH Settlement Account */}
          {(selectedMethod === 'CASH' || (selectedMethod === 'PARTIAL' && partialMethod === 'CASH')) && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deposit to Account <span className="text-red-500">*</span>
              </label>
              <select
                value={settlementAccountId}
                onChange={(e) => setSettlementAccountId(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
              >
                {cashBankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.group_name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* CREDIT details */}
          {selectedMethod === 'CREDIT' && (
            <div className="text-xs text-slate-600 bg-blue-50/50 p-2.5 rounded border border-blue-200">
              The entire amount of <strong>NPR {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong> will be added as outstanding debit to <strong>{partyName}</strong>.
            </div>
          )}

          {/* CHEQUE details */}
          {selectedMethod === 'CHEQUE' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cheque Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="e.g., 0041289"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={chequeBank}
                    onChange={(e) => setChequeBank(e.target.value)}
                    placeholder="e.g., Global IME Bank, Main Branch"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <DatePickerBS
                  label="Cheque Clearance / Maturity Date"
                  valueAd={chequeDateAd}
                  valueBs={chequeDateBs}
                  onChange={(ad, bs) => {
                    setChequeDateAd(ad);
                    setChequeDateBs(bs);
                  }}
                  required
                />
              </div>

              <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  This date will be automatically marked on your Calendar with an active clearance alert reminder on that day!
                </span>
              </div>
            </div>
          )}

          {/* PARTIAL details */}
          {selectedMethod === 'PARTIAL' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount Paid Now (NPR) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={totalAmount}
                    step="0.01"
                    value={partialPaidAmount || ''}
                    onChange={(e) => setPartialPaidAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono font-bold text-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Balance to Credit (Auto)</label>
                  <div className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-100 font-mono font-bold text-rose-700">
                    NPR {calculatedRemainingCredit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-700 shrink-0">Paid via:</span>
                <button
                  type="button"
                  onClick={() => setPartialMethod('CASH')}
                  className={`px-3 py-1 text-xs font-semibold rounded border ${
                    partialMethod === 'CASH'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Cash / Bank
                </button>
                <button
                  type="button"
                  onClick={() => setPartialMethod('CHEQUE')}
                  className={`px-3 py-1 text-xs font-semibold rounded border ${
                    partialMethod === 'CHEQUE'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Cheque
                </button>
              </div>

              {partialMethod === 'CHEQUE' && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Cheque Number</label>
                      <input
                        type="text"
                        value={chequeNumber}
                        onChange={(e) => setChequeNumber(e.target.value)}
                        placeholder="0041289"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
                      <input
                        type="text"
                        value={chequeBank}
                        onChange={(e) => setChequeBank(e.target.value)}
                        placeholder="e.g., Global IME Bank"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <DatePickerBS
                    label="Cheque Clearance Date"
                    valueAd={chequeDateAd}
                    valueBs={chequeDateBs}
                    onChange={(ad, bs) => {
                      setChequeDateAd(ad);
                      setChequeDateBs(bs);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Buttons */}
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
            className="px-5 py-2 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Confirm & Save Bill'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
