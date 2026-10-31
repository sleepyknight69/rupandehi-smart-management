import React, { useState, useEffect } from 'react';
import { SalesInvoice, Account } from '../../types';
import { Modal } from '../../components/Modal';
import { DatePickerBS } from '../../components/DatePickerBS';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { roundMoney } from '../../services/accounting';
import { AlertCircle, RotateCcw, Save } from 'lucide-react';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';

interface SalesReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

interface ReturnItemRow {
  originalItemId: number;
  itemId: number;
  name: string;
  code: string;
  unitId: number;
  unitSymbol: string;
  originalQty: number;
  returnedQty: number;
  maxReturnable: number;
  returnQty: number;
  unitPrice: number;
  lineTotal: number;
}

export const SalesReturnModal: React.FC<SalesReturnModalProps> = ({
  isOpen,
  onClose,
  onSaved
}) => {
  const { activeFiscalYear } = useAuth();

  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number>(0);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);

  const [settlementMode, setSettlementMode] = useState<'CREDIT_NOTE' | 'REFUND'>('CREDIT_NOTE');
  const [refundAccountId, setRefundAccountId] = useState<number>(0);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [reason, setReason] = useState('');

  const [rows, setRows] = useState<ReturnItemRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load posted sales invoices for the active fiscal year
  useEffect(() => {
    if (!isOpen || !activeFiscalYear) return;

    api.get(`/sales?fiscalYearId=${activeFiscalYear.id}&status=POSTED`)
      .then((res) => {
        if (res.success) {
          setInvoices(res.invoices || []);
        }
      })
      .catch(() => {});

    api.get(`/accounts?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) {
          const cb = (res.accounts || []).filter(
            (a: Account) => a.group_name?.toLowerCase().includes('cash') || a.group_name?.toLowerCase().includes('bank')
          );
          setCashBankAccounts(cb);
          if (cb.length > 0 && !refundAccountId) {
            setRefundAccountId(cb[0].id);
          }
        }
      })
      .catch(() => {});
  }, [isOpen, activeFiscalYear]);

  // When an invoice is selected, load its details and items
  useEffect(() => {
    if (!selectedInvoiceId) {
      setSelectedInvoice(null);
      setRows([]);
      return;
    }

    api.get(`/sales/${selectedInvoiceId}`)
      .then((res) => {
        if (res.success && res.invoice) {
          setSelectedInvoice(res.invoice);

          // Build returnable rows
          if (res.items) {
            const mapped: ReturnItemRow[] = res.items.map((it: any) => {
              const maxRet = Math.max(0, it.quantity - (it.returned_quantity || 0));
              return {
                originalItemId: it.id,
                itemId: it.item_id,
                name: it.item_name,
                code: it.item_code,
                unitId: it.unit_id,
                unitSymbol: it.unit_symbol,
                originalQty: it.quantity,
                returnedQty: it.returned_quantity || 0,
                maxReturnable: maxRet,
                returnQty: 0,
                unitPrice: it.unit_price,
                lineTotal: 0
              };
            });
            setRows(mapped);
          }
        }
      })
      .catch(() => {});
  }, [selectedInvoiceId]);

  const updateReturnQty = (idx: number, qty: number) => {
    setRows(prev => {
      const copy = [...prev];
      const cur = { ...copy[idx] };
      const safeQty = Math.min(Math.max(0, qty), cur.maxReturnable);
      cur.returnQty = safeQty;
      cur.lineTotal = roundMoney(safeQty * cur.unitPrice);
      copy[idx] = cur;
      return copy;
    });
  };

  const totalReturnAmount = rows.reduce((acc, r) => acc + r.lineTotal, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedInvoice) {
      setError('Please select an original sales invoice.');
      return;
    }

    const itemsToReturn = rows.filter(r => r.returnQty > 0);
    if (itemsToReturn.length === 0) {
      setError('Please enter a return quantity for at least one item.');
      return;
    }

    if (settlementMode === 'REFUND' && !refundAccountId) {
      setError('Please select a Cash or Bank account for refund disbursement.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fiscalYearId: activeFiscalYear?.id,
        originalInvoiceId: selectedInvoice.id,
        dateBs,
        customerAccountId: selectedInvoice.customer_account_id,
        settlementMode,
        refundAccountId: settlementMode === 'REFUND' ? Number(refundAccountId) : null,
        reason: reason.trim() || 'Sales Return',
        items: itemsToReturn.map(r => ({
          originalItemId: r.originalItemId,
          itemId: r.itemId,
          quantity: r.returnQty,
          unitId: r.unitId,
          unitPrice: r.unitPrice,
          lineTotal: r.lineTotal
        }))
      };

      await api.post('/sales/returns', payload);
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to process sales return.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Sales Return (Credit Note)"
      subtitle={`Fiscal Year: ${activeFiscalYear?.name} • Inward Return Workflow`}
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Original Sales Invoice <span className="text-red-500">*</span>
            </label>
            <SearchableCombobox
              options={invoices.map((inv) => ({
                id: inv.id,
                label: `#${inv.invoice_number} — ${inv.customer_name}`,
                subLabel: `Date: ${inv.date_bs} • Total: NPR ${inv.total_amount.toLocaleString()}`,
                badge: inv.status
              }))}
              value={selectedInvoiceId}
              onChange={(val) => setSelectedInvoiceId(Number(val))}
              placeholder="Search by invoice number or customer..."
            />
          </div>

          <div>
            <DatePickerBS
              label="Return Date"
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

        {/* Return settlement & Reason */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Settlement Treatment</label>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded border border-slate-300 cursor-pointer text-xs font-medium hover:bg-slate-50">
                <input
                  type="radio"
                  name="settleMode"
                  value="CREDIT_NOTE"
                  checked={settlementMode === 'CREDIT_NOTE'}
                  onChange={() => setSettlementMode('CREDIT_NOTE')}
                  className="text-rsm-600"
                />
                <span>Credit Note (Party Balance)</span>
              </label>

              <label className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded border border-slate-300 cursor-pointer text-xs font-medium hover:bg-slate-50">
                <input
                  type="radio"
                  name="settleMode"
                  value="REFUND"
                  checked={settlementMode === 'REFUND'}
                  onChange={() => setSettlementMode('REFUND')}
                  className="text-rsm-600"
                />
                <span>Immediate Cash Refund</span>
              </label>
            </div>
          </div>

          {settlementMode === 'REFUND' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Disburse Refund From Account <span className="text-red-500">*</span>
              </label>
              <select
                value={refundAccountId}
                onChange={(e) => setRefundAccountId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                {cashBankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Account</label>
              <div className="px-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded font-medium text-slate-800">
                {selectedInvoice ? selectedInvoice.customer_name : 'Select invoice first'}
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Return Reason <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Printing misprint, excess consignment returned by retailer, syllabus change"
            className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
          />
        </div>

        {/* Invoice Items Return Grid */}
        {rows.length > 0 && (
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Item Description</th>
                  <th className="px-3 py-2 text-right">Invoiced Qty</th>
                  <th className="px-3 py-2 text-right">Already Ret.</th>
                  <th className="px-3 py-2 text-right">Max Returnable</th>
                  <th className="px-3 py-2 text-right w-24">Return Qty</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Credit (NPR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {rows.map((row, idx) => (
                  <tr key={row.originalItemId} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-sans font-medium text-slate-900">
                      <div>{row.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{row.code}</div>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">{row.originalQty}</td>
                    <td className="px-3 py-2 text-right text-slate-400">{row.returnedQty}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-800">{row.maxReturnable}</td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min="0"
                        max={row.maxReturnable}
                        value={row.returnQty}
                        onChange={(e) => updateReturnQty(idx, parseFloat(e.target.value) || 0)}
                        className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-mono bg-white"
                      />
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">{row.unitPrice.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900">{row.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-3 bg-slate-50 border border-slate-200 rounded flex items-center justify-between font-mono">
          <span className="text-xs font-semibold text-slate-700">Total Return Credit Value:</span>
          <span className="text-base font-bold text-rsm-700">
            NPR {totalReturnAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || totalReturnAmount <= 0}
            className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Return & Restock'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
