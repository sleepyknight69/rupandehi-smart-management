import React, { useState, useEffect } from 'react';
import { SalesInvoice, Account, Item, Unit } from '../../types';
import { Modal } from '../../components/Modal';
import { DatePickerBS } from '../../components/DatePickerBS';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { roundMoney } from '../../services/accounting';
import {
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
  AlertCircle,
  FileText,
  CreditCard,
  Banknote
} from 'lucide-react';

interface SalesInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  invoiceId?: number | null;
  onPrint?: (invoice: any) => void;
}

interface LineItemRow {
  item_id: number;
  code: string;
  name: string;
  unit_id: number;
  unit_symbol: string;
  available_stock: number;
  quantity: number;
  list_price: number;
  discount_percent: number;
  unit_price: number; // after discount
  line_total: number;
  tax_category: 'EXEMPT' | 'TAXABLE';
  tax_rate: number;
}

export const SalesInvoiceModal: React.FC<SalesInvoiceModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  invoiceId,
  onPrint
}) => {
  const { activeFiscalYear, datePreference, settings } = useAuth();

  // Header State
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');
  const [customerAccountId, setCustomerAccountId] = useState<number>(0);
  const [customerBalance, setCustomerBalance] = useState<{ balance: number; type: string } | null>(null);
  const [paymentMode, setPaymentMode] = useState<'CREDIT' | 'CASH'>('CREDIT');
  const [settlementAccountId, setSettlementAccountId] = useState<number>(0);
  const [narration, setNarration] = useState('');
  const [invoiceDiscountPct, setInvoiceDiscountPct] = useState<number>(0);

  // Line items
  const [rows, setRows] = useState<LineItemRow[]>([]);

  // Auxiliary data
  const [customers, setCustomers] = useState<Account[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [existingInvoice, setExistingInvoice] = useState<SalesInvoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load Customers, Cash/Bank, Items
  useEffect(() => {
    if (!isOpen) return;

    const loadAux = async () => {
      try {
        const [accRes, itmRes, uRes] = await Promise.all([
          api.get(`/accounts?fiscalYearId=${activeFiscalYear?.id}`),
          api.get(`/items?fiscalYearId=${activeFiscalYear?.id}`),
          api.get('/items/units')
        ]);

        if (accRes.success) {
          const accs: Account[] = accRes.accounts || [];
          // Sundry Debtors or customers
          const custs = accs.filter(a => a.group_nature === 'ASSET' || a.group_name?.toLowerCase().includes('debtor') || a.group_name?.toLowerCase().includes('customer'));
          setCustomers(custs.length > 0 ? custs : accs);

          // Cash or Bank accounts
          const cb = accs.filter(a => a.group_name?.toLowerCase().includes('cash') || a.group_name?.toLowerCase().includes('bank'));
          setCashBankAccounts(cb);
          if (cb.length > 0 && !settlementAccountId) {
            setSettlementAccountId(cb[0].id);
          }
        }

        if (itmRes.success) {
          setAllItems(itmRes.items || []);
        }

        if (uRes.success) {
          setUnits(uRes.units || []);
        }
      } catch {}
    };

    loadAux();
  }, [isOpen, activeFiscalYear]);

  // Load Existing Invoice if editing/viewing
  useEffect(() => {
    if (!isOpen) return;

    if (invoiceId) {
      setLoading(true);
      api.get(`/sales/${invoiceId}`)
        .then((res) => {
          if (res.success && res.invoice) {
            const inv = res.invoice;
            setExistingInvoice(inv);
            setInvoiceNumber(inv.invoice_number);
            setDateAd(inv.date_ad);
            setDateBs(inv.date_bs);
            setCustomerAccountId(inv.customer_account_id);
            setPaymentMode(inv.payment_mode);
            setSettlementAccountId(inv.settlement_account_id || 0);
            setNarration(inv.narration || '');
            setInvoiceDiscountPct(inv.invoice_discount_percent || 0);

            // Populate items
            if (res.items) {
              setRows(res.items.map((it: any) => ({
                item_id: it.item_id,
                code: it.item_code,
                name: it.item_name,
                unit_id: it.unit_id,
                unit_symbol: it.unit_symbol,
                available_stock: it.quantity, // reference
                quantity: it.quantity,
                list_price: it.list_price,
                discount_percent: it.discount_percent,
                unit_price: it.unit_price,
                line_total: it.line_total,
                tax_category: it.tax_category,
                tax_rate: it.tax_rate
              })));
            }
          }
        })
        .finally(() => setLoading(false));
    } else {
      // New Invoice defaults
      setExistingInvoice(null);
      setInvoiceNumber(`INV-${Date.now().toString().slice(-4)}`);
      setDateAd(new Date().toISOString().slice(0, 10));
      setDateBs('');
      setCustomerAccountId(0);
      setPaymentMode('CREDIT');
      setNarration('');
      setInvoiceDiscountPct(0);
      setRows([]);
      setError(null);
    }
  }, [isOpen, invoiceId]);

  // Fetch live customer party balance on selection
  useEffect(() => {
    if (!customerAccountId || !activeFiscalYear) {
      setCustomerBalance(null);
      return;
    }
    api.get(`/accounts/${customerAccountId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setCustomerBalance({
            balance: res.account.currentBalance || 0,
            type: res.account.currentBalanceType || 'DR'
          });
        }
      })
      .catch(() => setCustomerBalance(null));
  }, [customerAccountId, activeFiscalYear]);

  // Line item manipulation
  const handleAddItem = (itemId: number) => {
    const item = allItems.find(i => i.id === itemId);
    if (!item) return;

    const listPrice = item.mrp && item.mrp > 0 ? item.mrp : item.selling_price;
    const discPct = item.default_sales_discount_percent ?? item.default_sales_discount_pct ?? 0;
    const unitPrice = roundMoney(listPrice * (1 - discPct / 100));
    const lineTotal = roundMoney(unitPrice * 1);

    const newRow: LineItemRow = {
      item_id: item.id,
      code: item.code,
      name: item.name,
      unit_id: item.unit_id || 1,
      unit_symbol: item.unit_symbol || 'Pcs',
      available_stock: item.currentStock || 0,
      quantity: 1,
      list_price: listPrice,
      discount_percent: discPct,
      unit_price: unitPrice,
      line_total: lineTotal,
      tax_category: item.tax_category === 'VAT_13' ? 'TAXABLE' : (item.tax_category as any),
      tax_rate: item.tax_rate ?? (item.tax_category === 'VAT_13' ? 13 : 0)
    };

    setRows(prev => [...prev, newRow]);
  };

  const updateRow = (index: number, updates: Partial<LineItemRow>) => {
    setRows(prev => {
      const copy = [...prev];
      const cur = { ...copy[index], ...updates };

      // Recompute effective unit price and line total
      const list = Number(cur.list_price) || 0;
      const disc = Number(cur.discount_percent) || 0;
      const qty = Number(cur.quantity) || 0;

      cur.unit_price = roundMoney(list * (1 - disc / 100));
      cur.line_total = roundMoney(cur.unit_price * qty);

      copy[index] = cur;
      return copy;
    });
  };

  const removeRow = (index: number) => {
    setRows(prev => prev.filter((_, idx) => idx !== index));
  };

  // Calculations
  const grossSubtotal = rows.reduce((acc, r) => acc + (r.list_price * r.quantity), 0);
  const totalLineDiscount = rows.reduce((acc, r) => acc + ((r.list_price * r.quantity) - r.line_total), 0);
  const netBeforeInvoiceDiscount = rows.reduce((acc, r) => acc + r.line_total, 0);

  // Invoice Discount
  const invoiceDiscountAmount = roundMoney(netBeforeInvoiceDiscount * (invoiceDiscountPct / 100));
  const subtotalAfterDiscount = netBeforeInvoiceDiscount - invoiceDiscountAmount;

  // Taxable & Exempt calculations (discount applied proportionately)
  let exemptSubtotal = 0;
  let taxableSubtotal = 0;
  rows.forEach(r => {
    const propShare = netBeforeInvoiceDiscount > 0 ? (r.line_total / netBeforeInvoiceDiscount) : 0;
    const netShare = r.line_total - (invoiceDiscountAmount * propShare);
    if (r.tax_category === 'EXEMPT') {
      exemptSubtotal += netShare;
    } else {
      taxableSubtotal += netShare;
    }
  });

  const vatAmount = roundMoney(taxableSubtotal * 0.13);
  const unroundedTotal = subtotalAfterDiscount + vatAmount;
  const grandTotal = Math.round(unroundedTotal);
  const roundingAdjustment = roundMoney(grandTotal - unroundedTotal);

  // Handle Save (Draft or Post)
  const handleSave = async (targetStatus: 'DRAFT' | 'POSTED') => {
    setError(null);

    if (!customerAccountId) {
      setError('Please select a customer account.');
      return;
    }
    if (rows.length === 0) {
      setError('Invoice must contain at least one line item.');
      return;
    }
    for (const r of rows) {
      if (r.quantity <= 0) {
        setError(`Quantity for '${r.name}' must be greater than zero.`);
        return;
      }
    }

    if (paymentMode === 'CASH' && !settlementAccountId) {
      setError('Please select a Cash or Bank account for cash billing settlement.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fiscalYearId: activeFiscalYear?.id,
        invoiceNumber: invoiceNumber.trim() || undefined,
        dateBs,
        dateAd,
        customerAccountId: Number(customerAccountId),
        paymentMode,
        settlementAccountId: paymentMode === 'CASH' ? Number(settlementAccountId) : null,
        paidAmount: paymentMode === 'CASH' ? grandTotal : 0,
        narration: narration.trim() || null,
        invoiceDiscountPct,
        invoiceDiscountAmount,
        status: targetStatus,
        items: rows.map(r => ({
          itemId: r.item_id,
          unitId: r.unit_id,
          quantity: r.quantity,
          listPrice: r.list_price,
          discountPercent: r.discount_percent,
          taxCategory: r.tax_category,
          taxRate: r.tax_rate
        }))
      };

      if (existingInvoice) {
        await api.put(`/sales/${existingInvoice.id}`, payload);
      } else {
        await api.post('/sales', payload);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save invoice.');
    } finally {
      setSaving(false);
    }
  };

  const isReadOnly = existingInvoice?.status === 'POSTED' || existingInvoice?.status === 'CANCELLED';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={existingInvoice ? `Sales Invoice #${existingInvoice.invoice_number}` : 'New Wholesale Sales Invoice'}
      subtitle={`Fiscal Year: ${activeFiscalYear?.name} • ${settings?.business_name || 'Business Portal'}`}
      size="full"
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading invoice document...</div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Status Banner */}
          {existingInvoice && (
            <div
              className={`p-2.5 rounded-md text-xs font-semibold flex items-center justify-between ${
                existingInvoice.status === 'POSTED'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : existingInvoice.status === 'CANCELLED'
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <span>Document Status: {existingInvoice.status}</span>
              {existingInvoice.status === 'POSTED' && onPrint && (
                <button
                  type="button"
                  onClick={() => onPrint(existingInvoice)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white text-emerald-800 border border-emerald-300 rounded shadow-2xs hover:bg-emerald-100"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Wholesale Invoice</span>
                </button>
              )}
            </div>
          )}

          {/* Document Header Controls */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Customer Account Selector */}
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  Customer / Retailer <span className="text-red-500">*</span>
                </label>
                {customerBalance && (
                  <span className="text-[11px] font-mono">
                    Party Balance:{' '}
                    <strong className={customerBalance.type === 'DR' ? 'text-blue-700' : 'text-emerald-700'}>
                      NPR {customerBalance.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {customerBalance.type}
                    </strong>
                  </span>
                )}
              </div>
              <select
                value={customerAccountId}
                onChange={(e) => setCustomerAccountId(Number(e.target.value))}
                disabled={isReadOnly}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500 disabled:bg-slate-100"
              >
                <option value={0}>Select Customer / Party...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''} {c.pan_number ? `[PAN: ${c.pan_number}]` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Date with BS/AD Dual Pick */}
            <div className="md:col-span-2">
              <DatePickerBS
                label="Invoice Date"
                valueAd={dateAd}
                valueBs={dateBs}
                onChange={(ad, bs) => {
                  setDateAd(ad);
                  setDateBs(bs);
                }}
                disabled={isReadOnly}
                required
              />
            </div>
          </div>

          {/* Payment Terms & Settlement */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-white p-3 rounded-md border border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Treatment</label>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setPaymentMode('CREDIT')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md border text-center transition-colors ${
                    paymentMode === 'CREDIT'
                      ? 'bg-rsm-600 text-white border-rsm-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Credit Billing
                </button>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setPaymentMode('CASH')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md border text-center transition-colors ${
                    paymentMode === 'CASH'
                      ? 'bg-rsm-600 text-white border-rsm-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Immediate Cash
                </button>
              </div>
            </div>

            {paymentMode === 'CASH' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Settlement Account <span className="text-red-500">*</span>
                </label>
                <select
                  value={settlementAccountId}
                  onChange={(e) => setSettlementAccountId(Number(e.target.value))}
                  disabled={isReadOnly}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {cashBankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.group_name})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={paymentMode === 'CASH' ? 'md:col-span-2' : 'md:col-span-3'}>
              <label className="block text-xs font-medium text-slate-700 mb-1">Narration / Remarks</label>
              <input
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                disabled={isReadOnly}
                placeholder="Optional delivery details, vehicle number, or transport remark"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {/* Quick Item Search / Dropdown to Add Lines */}
          {!isReadOnly && (
            <div className="bg-slate-100 p-3 rounded-md flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700 shrink-0">Add Item to Bill:</span>
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddItem(Number(e.target.value));
                    e.target.value = '';
                  }
                }}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
              >
                <option value="">Select a Book or Stationery item from catalog...</option>
                {allItems.map((itm) => (
                  <option key={itm.id} value={itm.id}>
                    [{itm.code}] {itm.name} — Available: {itm.currentStock || 0} {itm.unit_symbol} (MRP: NPR {itm.mrp || itm.selling_price})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Line Items Table */}
          <div className="border border-slate-200 rounded-md overflow-hidden bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 w-10 text-center">#</th>
                  <th className="px-3 py-2 min-w-[200px]">Item Description</th>
                  <th className="px-3 py-2 text-center w-20">Stock</th>
                  <th className="px-3 py-2 text-right w-24">Qty</th>
                  <th className="px-3 py-2 text-center w-16">Unit</th>
                  <th className="px-3 py-2 text-right w-28">MRP / List</th>
                  <th className="px-3 py-2 text-right w-24">Disc %</th>
                  <th className="px-3 py-2 text-right w-28">Net Rate</th>
                  <th className="px-3 py-2 text-right w-32">Line Total</th>
                  <th className="px-3 py-2 text-center w-20">Tax</th>
                  {!isReadOnly && <th className="px-3 py-2 text-center w-12"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {rows.length > 0 ? (
                  rows.map((row, idx) => (
                    <tr key={`${row.item_id}-${idx}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-center text-slate-400 font-sans">{idx + 1}</td>
                      <td className="px-3 py-2 font-sans font-medium text-slate-900">
                        <div>{row.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{row.code}</div>
                      </td>
                      <td className="px-3 py-2 text-center text-[11px]">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            row.available_stock < row.quantity
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.available_stock}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          disabled={isReadOnly}
                          value={row.quantity}
                          onChange={(e) => updateRow(idx, { quantity: parseFloat(e.target.value) || 0 })}
                          className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-mono bg-white"
                        />
                      </td>
                      <td className="px-3 py-2 text-center text-slate-500 font-sans text-[11px]">
                        {row.unit_symbol}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={isReadOnly}
                          value={row.list_price}
                          onChange={(e) => updateRow(idx, { list_price: parseFloat(e.target.value) || 0 })}
                          className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded font-mono bg-white"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          disabled={isReadOnly}
                          value={row.discount_percent}
                          onChange={(e) => updateRow(idx, { discount_percent: parseFloat(e.target.value) || 0 })}
                          className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-mono bg-white"
                        />
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600 font-semibold">
                        {row.unit_price.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900">
                        {row.line_total.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-center font-sans text-[10px]">
                        {row.tax_category === 'EXEMPT' ? (
                          <span className="text-slate-400">0%</span>
                        ) : (
                          <span className="text-blue-600 font-semibold">13%</span>
                        )}
                      </td>
                      {!isReadOnly && (
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={isReadOnly ? 10 : 11} className="px-4 py-8 text-center text-slate-400 italic font-sans">
                      No items added to invoice. Select items from catalog above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Invoice Summary & Tax Totals */}
          <div className="flex flex-col md:flex-row justify-between items-start gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500 space-y-1">
              <div>Total Items: <strong className="text-slate-800">{rows.length}</strong></div>
              <div>Total Quantity: <strong className="text-slate-800">{rows.reduce((acc, r) => acc + r.quantity, 0)}</strong></div>
              <div className="pt-2 text-[11px] text-slate-400 italic">
                * Note: Books are non-taxable / exempt from VAT in Nepal. Stationery carries 13% VAT.
              </div>
            </div>

            <div className="w-full md:w-80 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-600">
                <span>Gross Amount:</span>
                <span>NPR {grossSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Line Discounts:</span>
                <span className="text-rose-600">- NPR {totalLineDiscount.toFixed(2)}</span>
              </div>

              {/* Special Invoice-Level Discount */}
              <div className="flex items-center justify-between text-slate-700 pt-1 border-t border-slate-200">
                <span className="flex items-center gap-1 font-sans">
                  <span>Special Discount:</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={isReadOnly}
                    value={invoiceDiscountPct}
                    onChange={(e) => setInvoiceDiscountPct(parseFloat(e.target.value) || 0)}
                    className="w-14 px-1 py-0.5 text-right border border-slate-300 rounded font-mono text-xs bg-white ml-1"
                  />
                  <span>%</span>
                </span>
                <span className="text-rose-600 font-semibold">- NPR {invoiceDiscountAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-slate-600 pt-1 border-t border-slate-200">
                <span>Non-Taxable (Exempt):</span>
                <span>NPR {exemptSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount:</span>
                <span>NPR {taxableSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>VAT 13%:</span>
                <span>NPR {vatAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Rounding Adj:</span>
                <span>{roundingAdjustment >= 0 ? `+${roundingAdjustment.toFixed(2)}` : roundingAdjustment.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t-2 border-slate-300">
                <span>Grand Total:</span>
                <span className="text-base text-rsm-700">NPR {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Close
            </button>

            {!isReadOnly && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('DRAFT')}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('POSTED')}
                  className="px-5 py-2 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Posting...' : 'Post & Finalize Invoice'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
