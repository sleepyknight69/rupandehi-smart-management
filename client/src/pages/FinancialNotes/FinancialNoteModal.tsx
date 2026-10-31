import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { roundMoney } from '../../services/accounting';
import { Account, FinancialNote, FinancialNoteType } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { getTodayDatePair } from '../../services/dateUtils';
import { showPopupAlert } from '../../services/alert';
import {
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Scale,
  Printer,
  Save,
  X,
  HelpCircle
} from 'lucide-react';

interface FinancialNoteLineState {
  id?: number;
  lineNumber: number;
  dcType: 'DR' | 'CR';
  accountId: number;
  debitAmount: number;
  creditAmount: number;
  shortNarration: string;
}

interface FinancialNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialType?: FinancialNoteType;
  editingNoteId?: number | null;
}

export const FinancialNoteModal: React.FC<FinancialNoteModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialType = 'CREDIT_NOTE',
  editingNoteId = null
}) => {
  const { activeFiscalYear, datePreference } = useAuth();

  const [noteType, setNoteType] = useState<FinancialNoteType>(initialType);
  const [series, setSeries] = useState<string>('Main');
  const [voucherNumber, setVoucherNumber] = useState<string>('');
  
  const today = getTodayDatePair();
  const [dateAd, setDateAd] = useState<string>(today.ad);
  const [dateBs, setDateBs] = useState<string>(today.bs);

  const [partyAccountId, setPartyAccountId] = useState<number | null>(null);
  const [relatedDocType, setRelatedDocType] = useState<'SALES_INVOICE' | 'PURCHASE_INVOICE' | 'NONE'>('NONE');
  const [relatedDocId, setRelatedDocId] = useState<number | null>(null);
  const [outstandingDocs, setOutstandingDocs] = useState<any[]>([]);

  const [narration, setNarration] = useState<string>('');
  const [lines, setLines] = useState<FinancialNoteLineState[]>([]);

  // Auxiliary Accounts
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Load Accounts list
  useEffect(() => {
    if (!isOpen) return;

    api.get('/accounts')
      .then((res) => {
        if (res.success) {
          setAccounts(res.accounts || []);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Reset or Load Existing Note for Editing
  useEffect(() => {
    if (!isOpen) return;

    if (editingNoteId) {
      setLoading(true);
      api.get(`/financial-notes/${editingNoteId}`)
        .then((res) => {
          if (res.success && res.note) {
            const n: FinancialNote = res.note;
            setNoteType(n.note_type);
            setSeries(n.series || 'Main');
            setVoucherNumber(n.voucher_number);
            setDateAd(n.date_ad);
            setDateBs(n.date_bs);
            setPartyAccountId(n.party_account_id || null);
            setRelatedDocType(n.related_document_type || 'NONE');
            setRelatedDocId(n.related_document_id || null);
            setNarration(n.narration || '');

            if (res.lines && res.lines.length > 0) {
              setLines(
                res.lines.map((l: any, idx: number) => ({
                  id: l.id,
                  lineNumber: idx + 1,
                  dcType: l.dc_type,
                  accountId: l.account_id,
                  debitAmount: l.debit_amount || 0,
                  creditAmount: l.credit_amount || 0,
                  shortNarration: l.short_narration || ''
                }))
              );
            }
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      // New note: setup default rows
      setNoteType(initialType);
      setSeries('Main');
      const t = getTodayDatePair();
      setDateAd(t.ad);
      setDateBs(t.bs);
      setPartyAccountId(null);
      setRelatedDocType(initialType === 'CREDIT_NOTE' ? 'SALES_INVOICE' : 'PURCHASE_INVOICE');
      setRelatedDocId(null);
      setNarration('');

      // Fetch automated next sequence
      if (activeFiscalYear) {
        api.get(`/financial-notes/next-number?noteType=${initialType}&fiscalYearId=${activeFiscalYear.id}&series=Main`)
          .then((res) => {
            if (res.success && res.nextNumber) {
              setVoucherNumber(res.nextNumber);
            }
          })
          .catch(() => {});
      }

      // Default 2 lines
      setLines([
        {
          lineNumber: 1,
          dcType: initialType === 'CREDIT_NOTE' ? 'DR' : 'DR',
          accountId: 0,
          debitAmount: 0,
          creditAmount: 0,
          shortNarration: ''
        },
        {
          lineNumber: 2,
          dcType: initialType === 'CREDIT_NOTE' ? 'CR' : 'CR',
          accountId: 0,
          debitAmount: 0,
          creditAmount: 0,
          shortNarration: ''
        }
      ]);
    }
  }, [isOpen, editingNoteId, initialType, activeFiscalYear]);

  // When Note Type changes on new entry, re-fetch voucher number
  const handleTypeChange = (newType: FinancialNoteType) => {
    if (editingNoteId) return; // Cannot change type during edit
    setNoteType(newType);
    setRelatedDocType(newType === 'CREDIT_NOTE' ? 'SALES_INVOICE' : 'PURCHASE_INVOICE');
    setRelatedDocId(null);
    setPartyAccountId(null);

    if (activeFiscalYear) {
      api.get(`/financial-notes/next-number?noteType=${newType}&fiscalYearId=${activeFiscalYear.id}&series=${encodeURIComponent(series)}`)
        .then((res) => {
          if (res.success && res.nextNumber) {
            setVoucherNumber(res.nextNumber);
          }
        })
        .catch(() => {});
    }
  };

  // When party changes, fetch outstanding invoices
  useEffect(() => {
    if (!partyAccountId || !activeFiscalYear) {
      setOutstandingDocs([]);
      return;
    }

    api.get(`/financial-notes/outstanding-documents?partyAccountId=${partyAccountId}&fiscalYearId=${activeFiscalYear.id}&noteType=${noteType}`)
      .then((res) => {
        if (res.success) {
          setOutstandingDocs(res.documents || []);
        }
      })
      .catch(() => {});
  }, [partyAccountId, noteType, activeFiscalYear]);

  // Account options for SearchableCombobox
  const accountOptions: ComboboxOption[] = accounts.map((acc) => {
    const groupName = acc.group_name || '';
    return {
      id: acc.id,
      label: acc.address?.trim() ? `[${acc.code}] ${acc.name} (${acc.address.trim()})` : `[${acc.code}] ${acc.name}`,
      subLabel: `${groupName} • ${acc.group_nature || ''} • ${acc.address || ''}`,
      badge: groupName,
      badgeColor: groupName.includes('Debtor')
        ? 'bg-blue-50 text-blue-700'
        : groupName.includes('Creditor')
        ? 'bg-amber-50 text-amber-800'
        : 'bg-slate-100 text-slate-700',
      raw: acc
    };
  });

  // Party options
  const partyOptions: ComboboxOption[] = accounts
    .filter((acc) => {
      const g = (acc.group_name || '').toLowerCase();
      return noteType === 'CREDIT_NOTE'
        ? g.includes('debtor') || g.includes('customer')
        : g.includes('creditor') || g.includes('supplier');
    })
    .map((acc) => ({
      id: acc.id,
      label: acc.address?.trim() ? `[${acc.code}] ${acc.name} (${acc.address.trim()})` : `[${acc.code}] ${acc.name}`,
      subLabel: [acc.phone, acc.address].filter(Boolean).join(' • '),
      raw: acc
    }));

  // Grid calculations
  const totalDebit = roundMoney(
    lines.reduce((sum, l) => sum + (l.dcType === 'DR' ? Number(l.debitAmount || 0) : 0), 0)
  );
  const totalCredit = roundMoney(
    lines.reduce((sum, l) => sum + (l.dcType === 'CR' ? Number(l.creditAmount || 0) : 0), 0)
  );
  const diff = roundMoney(totalDebit - totalCredit);
  const isBalanced = Math.abs(diff) < 0.001 && totalDebit > 0;

  // Row update handlers
  const updateRow = (index: number, patch: Partial<FinancialNoteLineState>) => {
    setLines((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  };

  const addRow = () => {
    const nextLineNum = lines.length + 1;
    // Auto-predict next DC type based on current balance
    const predictedDc: 'DR' | 'CR' = totalDebit > totalCredit ? 'CR' : 'DR';
    const suggestedAmount = Math.abs(diff);

    setLines((prev) => [
      ...prev,
      {
        lineNumber: nextLineNum,
        dcType: predictedDc,
        accountId: 0,
        debitAmount: predictedDc === 'DR' ? suggestedAmount : 0,
        creditAmount: predictedDc === 'CR' ? suggestedAmount : 0,
        shortNarration: ''
      }
    ]);
  };

  const removeRow = (index: number) => {
    if (lines.length <= 2) {
      showPopupAlert('At least two debit/credit rows are required for double-entry bookkeeping.', 'Minimum Rows Required');
      return;
    }
    setLines((prev) => prev.filter((_, idx) => idx !== index).map((l, i) => ({ ...l, lineNumber: i + 1 })));
  };

  // Quick Auto-Balance action
  const handleAutoBalance = () => {
    if (diff === 0) return;
    if (diff > 0) {
      // Need credit
      setLines((prev) => [
        ...prev,
        {
          lineNumber: prev.length + 1,
          dcType: 'CR',
          accountId: 0,
          debitAmount: 0,
          creditAmount: Math.abs(diff),
          shortNarration: 'Balancing adjustment'
        }
      ]);
    } else {
      // Need debit
      setLines((prev) => [
        ...prev,
        {
          lineNumber: prev.length + 1,
          dcType: 'DR',
          accountId: 0,
          debitAmount: Math.abs(diff),
          creditAmount: 0,
          shortNarration: 'Balancing adjustment'
        }
      ]);
    }
  };

  // Preset Template Helper
  const handleApplyPresetDiscountTemplate = () => {
    if (!partyAccountId) {
      showPopupAlert(
        `Please select a ${noteType === 'CREDIT_NOTE' ? 'Customer' : 'Supplier'} in the Party field first.`,
        'Party Required'
      );
      return;
    }

    if (noteType === 'CREDIT_NOTE') {
      // Find Discount Allowed account
      const discAllowedAcc = accounts.find(
        (a) => a.code === 'ACC-DISC-ALW' || a.name.toLowerCase().includes('discount allowed')
      );
      const discId = discAllowedAcc ? discAllowedAcc.id : 0;

      setLines([
        {
          lineNumber: 1,
          dcType: 'DR',
          accountId: discId,
          debitAmount: totalDebit || 0,
          creditAmount: 0,
          shortNarration: 'Discount allowed on settlement'
        },
        {
          lineNumber: 2,
          dcType: 'CR',
          accountId: partyAccountId,
          debitAmount: 0,
          creditAmount: totalDebit || 0,
          shortNarration: 'Customer balance waiver'
        }
      ]);
    } else {
      // Find Discount Received account
      const discRecAcc = accounts.find(
        (a) => a.code === 'ACC-DISC-REC' || a.name.toLowerCase().includes('discount received')
      );
      const discId = discRecAcc ? discRecAcc.id : 0;

      setLines([
        {
          lineNumber: 1,
          dcType: 'DR',
          accountId: partyAccountId,
          debitAmount: totalCredit || 0,
          creditAmount: 0,
          shortNarration: 'Supplier discount rebate'
        },
        {
          lineNumber: 2,
          dcType: 'CR',
          accountId: discId,
          debitAmount: 0,
          creditAmount: totalCredit || 0,
          shortNarration: 'Discount received on bill'
        }
      ]);
    }
  };

  // Submit Handler
  const handleSave = async (andPrint: boolean = false) => {
    if (!activeFiscalYear) {
      showPopupAlert('No active fiscal year selected.', 'Notice');
      return;
    }

    if (!voucherNumber.trim()) {
      showPopupAlert('Voucher number is required.', 'Notice');
      return;
    }

    if (lines.length < 2) {
      showPopupAlert('At least 2 rows (Debit and Credit) are required.', 'Notice');
      return;
    }

    // Check each line has account
    for (const l of lines) {
      if (!l.accountId || l.accountId <= 0) {
        showPopupAlert(`Please select an Account on Row #${l.lineNumber}.`, 'Missing Account');
        return;
      }
      const amt = l.dcType === 'DR' ? l.debitAmount : l.creditAmount;
      if (amt <= 0) {
        showPopupAlert(`Please enter a valid amount greater than 0 on Row #${l.lineNumber}.`, 'Invalid Amount');
        return;
      }
    }

    if (!isBalanced) {
      showPopupAlert(
        `Total Debits (NPR ${totalDebit}) must equal Total Credits (NPR ${totalCredit}). Difference: NPR ${Math.abs(diff)}`,
        'Double-Entry Not Balanced'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fiscalYearId: activeFiscalYear.id,
        noteType,
        series: series.trim() || 'Main',
        voucherNumber: voucherNumber.trim(),
        dateBs,
        dateAd,
        partyAccountId: partyAccountId || null,
        relatedDocumentType: relatedDocId ? relatedDocType : 'NONE',
        relatedDocumentId: relatedDocId || null,
        narration: narration.trim() || null,
        lines: lines.map((l) => ({
          dcType: l.dcType,
          accountId: l.accountId,
          debitAmount: l.dcType === 'DR' ? Number(l.debitAmount) : 0,
          creditAmount: l.dcType === 'CR' ? Number(l.creditAmount) : 0,
          shortNarration: l.shortNarration.trim() || null
        }))
      };

      let res;
      if (editingNoteId) {
        res = await api.put(`/financial-notes/${editingNoteId}`, payload);
      } else {
        res = await api.post('/financial-notes', payload);
      }

      if (res.success) {
        window.dispatchEvent(new Event('rsm-data-updated'));
        onSaved();
        onClose();
        if (andPrint) {
          // Open print view directly
          window.dispatchEvent(
            new CustomEvent('rsm-open-print-note', {
              detail: { noteId: editingNoteId || res.noteId }
            })
          );
        }
      }
    } catch {
      // Handled globally via api.ts and showPopupAlert
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto no-print">
      <div className="relative w-full max-w-5xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-base font-bold tracking-tight">
                {editingNoteId ? 'Modify Note' : 'New Financial Note'} — {noteType === 'CREDIT_NOTE' ? 'Credit Note (क्रेडिट नोट)' : 'Debit Note (डेबिट नोट)'}
              </h3>
              <p className="text-[11px] text-slate-300">
                Financial party adjustments, settlement waivers, and discount notes without stock movement
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Note Type Selector (only on create) */}
            {!editingNoteId && (
              <div className="inline-flex rounded-lg p-0.5 bg-slate-800 border border-slate-700 text-xs">
                <button
                  type="button"
                  onClick={() => handleTypeChange('CREDIT_NOTE')}
                  className={`px-3 py-1 rounded-md font-semibold transition-all ${
                    noteType === 'CREDIT_NOTE'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Credit Note (Customer)
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('DEBIT_NOTE')}
                  className={`px-3 py-1 rounded-md font-semibold transition-all ${
                    noteType === 'DEBIT_NOTE'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Debit Note (Supplier)
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Top Control Bar: Series, Date, Voucher Number, Party & Bill Linking */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {/* Voucher Series */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Voucher Series
                </label>
                <input
                  type="text"
                  value={series}
                  onChange={(e) => setSeries(e.target.value)}
                  placeholder="Main"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-900"
                />
              </div>

              {/* Date */}
              <div className="sm:col-span-2">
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

              {/* Automatic Voucher Number */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Voucher Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={voucherNumber}
                  onChange={(e) => setVoucherNumber(e.target.value)}
                  placeholder="e.g. CN-2083-0001"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono font-bold text-slate-900 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              {/* Primary Party Account */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Party Account ({noteType === 'CREDIT_NOTE' ? 'Customer / Retailer' : 'Supplier / Publisher'})
                </label>
                <SearchableCombobox
                  options={partyOptions}
                  value={partyAccountId || 0}
                  onChange={(val) => {
                    setPartyAccountId(val || null);
                    setRelatedDocId(null);
                  }}
                  placeholder={`Select ${noteType === 'CREDIT_NOTE' ? 'Customer' : 'Supplier'}...`}
                />
              </div>

              {/* Link to Outstanding Invoice */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Link Bill Adjustment (Optional)
                  </label>
                  {partyAccountId && (
                    <button
                      type="button"
                      onClick={handleApplyPresetDiscountTemplate}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold underline"
                      title="Auto-fill discount and party rows"
                    >
                      Pre-fill Discount Template
                    </button>
                  )}
                </div>
                <select
                  disabled={!partyAccountId || outstandingDocs.length === 0}
                  value={relatedDocId || ''}
                  onChange={(e) => setRelatedDocId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {partyAccountId
                      ? outstandingDocs.length > 0
                        ? '-- Select Unpaid Bill to Settle --'
                        : 'No outstanding bills found for party'
                      : '-- Select Party First --'}
                  </option>
                  {outstandingDocs.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.doc_number} • Date: {doc.date_bs} • Total: NPR {doc.total_amount} • Due: NPR {doc.outstanding_balance}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Table Grid (BUSY / Tally Multi-Row Style) */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
                Debit / Credit Accounting Entries
              </span>
              <div className="flex items-center gap-2">
                {Math.abs(diff) > 0 && totalDebit > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoBalance}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 transition-colors"
                  >
                    <Scale className="w-3 h-3" />
                    <span>Auto-Balance Difference (NPR {Math.abs(diff)})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={addRow}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded shadow-2xs transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Line (पंक्ति थप्नुहोस्)</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 px-2.5 text-center w-10">S.No.</th>
                    <th className="py-2 px-2.5 text-center w-20">D / C</th>
                    <th className="py-2 px-2.5 min-w-[240px]">Account Name</th>
                    <th className="py-2 px-2.5 text-right w-32">Debit (NPR)</th>
                    <th className="py-2 px-2.5 text-right w-32">Credit (NPR)</th>
                    <th className="py-2 px-2.5 min-w-[180px]">Short Narration</th>
                    <th className="py-2 px-2 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      {/* S.No */}
                      <td className="py-2 px-2.5 text-center text-slate-400 font-medium font-mono">
                        {idx + 1}
                      </td>

                      {/* D/C Switcher */}
                      <td className="py-2 px-2.5 text-center">
                        <select
                          value={row.dcType}
                          onChange={(e) => {
                            const newDc = e.target.value as 'DR' | 'CR';
                            const currentVal = row.dcType === 'DR' ? row.debitAmount : row.creditAmount;
                            updateRow(idx, {
                              dcType: newDc,
                              debitAmount: newDc === 'DR' ? currentVal : 0,
                              creditAmount: newDc === 'CR' ? currentVal : 0
                            });
                          }}
                          className={`w-full py-1 px-1.5 rounded text-xs font-bold text-center border cursor-pointer ${
                            row.dcType === 'DR'
                              ? 'bg-blue-50 text-blue-700 border-blue-300'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          <option value="DR">Dr</option>
                          <option value="CR">Cr</option>
                        </select>
                      </td>

                      {/* Account Combobox */}
                      <td className="py-2 px-2.5">
                        <SearchableCombobox
                          options={accountOptions}
                          value={row.accountId}
                          onChange={(val) => updateRow(idx, { accountId: val })}
                          placeholder="Select Account..."
                        />
                      </td>

                      {/* Debit Input */}
                      <td className="py-2 px-2.5 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={row.dcType === 'CR'}
                          value={row.dcType === 'DR' ? (row.debitAmount || '') : ''}
                          onChange={(e) => updateRow(idx, { debitAmount: parseFloat(e.target.value) || 0, creditAmount: 0 })}
                          placeholder="0.00"
                          className="w-full px-2 py-1 text-right text-xs bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>

                      {/* Credit Input */}
                      <td className="py-2 px-2.5 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={row.dcType === 'DR'}
                          value={row.dcType === 'CR' ? (row.creditAmount || '') : ''}
                          onChange={(e) => updateRow(idx, { creditAmount: parseFloat(e.target.value) || 0, debitAmount: 0 })}
                          placeholder="0.00"
                          className="w-full px-2 py-1 text-right text-xs bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>

                      {/* Line Narration */}
                      <td className="py-2 px-2.5">
                        <input
                          type="text"
                          value={row.shortNarration}
                          onChange={(e) => updateRow(idx, { shortNarration: e.target.value })}
                          placeholder="e.g. Discount allowed on bill"
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded text-slate-800 placeholder:text-slate-400"
                        />
                      </td>

                      {/* Delete Action */}
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Remove Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>

                {/* Footer Totals */}
                <tfoot>
                  <tr className="bg-slate-50 border-t border-slate-300 font-bold font-mono">
                    <td colSpan={3} className="py-2.5 px-3 text-right text-slate-700 font-sans">
                      Total (जम्मा):
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-900 text-sm">
                      NPR {totalDebit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-900 text-sm">
                      NPR {totalCredit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td colSpan={2} className="py-2.5 px-2.5 text-center font-sans">
                      {isBalanced ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800 font-bold bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Balanced (बराबर)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-rose-800 font-bold bg-rose-100 border border-rose-300 px-2.5 py-0.5 rounded-full">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          Diff: NPR {Math.abs(diff).toFixed(2)}
                        </span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Overall Long Narration */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Overall Narration / Remarks (कैफियत)
            </label>
            <textarea
              rows={2}
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              placeholder="e.g. Being credit note issued to waive balance on full & final payment of Inv #INV-2083-0001."
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 resize-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 font-medium">
              Fiscal Year: <span className="font-semibold text-slate-800">{activeFiscalYear?.name}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel (रद्द)
            </button>

            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saving || !isBalanced}
              className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Save & Print</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={saving || !isBalanced}
              className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : editingNoteId ? 'Update Note' : 'Post Note (सेभ गर्नुहोस्)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
