import React, { useState, useEffect } from 'react';
import { PurchaseInvoice, Account, Item, Unit } from '../../types';
import { Modal } from '../../components/Modal';
import { DatePickerBS } from '../../components/DatePickerBS';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { roundMoney } from '../../services/accounting';
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  FileText
} from 'lucide-react';

interface PurchaseInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  purchaseId?: number | null;
}

interface LineItemRow {
  item_id: number;
  code: string;
  name: string;
  unit_id: number;
  unit_symbol: string;
  current_stock: number;
  quantity: number;
  list_price: number;
  discount_percent: number;
  unit_price: number;
  line_total: number;
  tax_category: 'EXEMPT' | 'TAXABLE';
  tax_rate: number;
}

export const PurchaseInvoiceModal: React.FC<PurchaseInvoiceModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  purchaseId
}) => {
  const { activeFiscalYear, datePreference } = useAuth();

  // Header State
  const [purchaseNumber, setPurchaseNumber] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [supplierBillDate, setSupplierBillDate] = useState('');
  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');
  const [supplierAccountId, setSupplierAccountId] = useState<number>(0);
  const [supplierBalance, setSupplierBalance] = useState<{ balance: number; type: string } | null>(null);
  const [paymentMode, setPaymentMode] = useState<'CREDIT' | 'CASH'>('CREDIT');
  const [settlementAccountId, setSettlementAccountId] = useState<number>(0);
  const [narration, setNarration] = useState('');
  const [invoiceDiscountPct, setInvoiceDiscountPct] = useState<number>(0);

  // Line items
  const [rows, setRows] = useState<LineItemRow[]>([]);

  // Auxiliary lists
  const [suppliers, setSuppliers] = useState<Account[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [existingPurchase, setExistingPurchase] = useState<PurchaseInvoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load Suppliers, Cash/Bank, Items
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
          // Sundry Creditors / Suppliers / Publishers
          const supps = accs.filter(a => a.group_nature === 'LIABILITY' || a.group_name?.toLowerCase().includes('creditor') || a.group_name?.toLowerCase().includes('supplier'));
          setSuppliers(supps.length > 0 ? supps : accs);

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

  // Load Existing Purchase Bill
  useEffect(() => {
    if (!isOpen) return;

    if (purchaseId) {
      setLoading(true);
      api.get(`/purchases/${purchaseId}`)
        .then((res) => {
          if (res.success && res.purchase) {
            const p = res.purchase;
            setExistingPurchase(p);
            setPurchaseNumber(p.purchase_number);
            setSupplierBillNo(p.supplier_bill_no || '');
            setSupplierBillDate(p.supplier_bill_date || '');
            setDateAd(p.date_ad);
            setDateBs(p.date_bs);
            setSupplierAccountId(p.supplier_account_id);
            setPaymentMode(p.payment_mode);
            setSettlementAccountId(p.settlement_account_id || 0);
            setNarration(p.narration || '');
            setInvoiceDiscountPct(p.purchase_discount_percent || 0);

            if (res.items) {
              setRows(res.items.map((it: any) => ({
                item_id: it.item_id,
                code: it.item_code,
                name: it.item_name,
                unit_id: it.unit_id,
                unit_symbol: it.unit_symbol,
                current_stock: it.quantity,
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
      setExistingPurchase(null);
      setPurchaseNumber(`PUR-${Date.now().toString().slice(-4)}`);
      setSupplierBillNo('');
      setSupplierBillDate('');
      setDateAd(new Date().toISOString().slice(0, 10));
      setDateBs('');
      setSupplierAccountId(0);
      setPaymentMode('CREDIT');
      setNarration('');
      setInvoiceDiscountPct(0);
      setRows([]);
      setError(null);
    }
  }, [isOpen, purchaseId]);

  // Fetch live supplier balance on selection
  useEffect(() => {
    if (!supplierAccountId || !activeFiscalYear) {
      setSupplierBalance(null);
      return;
    }
    api.get(`/accounts/${supplierAccountId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setSupplierBalance({
            balance: res.account.currentBalance || 0,
            type: res.account.currentBalanceType || 'CR'
          });
        }
      })
      .catch(() => setSupplierBalance(null));
  }, [supplierAccountId, activeFiscalYear]);

  const handleAddItem = (itemId: number) => {
    const item = allItems.find(i => i.id === itemId);
    if (!item) return;

    const listPrice = item.purchase_price > 0 ? item.purchase_price : item.selling_price;
    const discPct = item.default_purchase_discount_percent ?? item.default_purchase_discount_pct ?? 0;
    const unitPrice = roundMoney(listPrice * (1 - discPct / 100));
    const lineTotal = roundMoney(unitPrice * 1);

    const newRow: LineItemRow = {
      item_id: item.id,
      code: item.code,
      name: item.name,
      unit_id: item.unit_id || 1,
      unit_symbol: item.unit_symbol || 'Pcs',
      current_stock: item.currentStock || 0,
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

  const invoiceDiscountAmount = roundMoney(netBeforeInvoiceDiscount * (invoiceDiscountPct / 100));
  const subtotalAfterDiscount = netBeforeInvoiceDiscount - invoiceDiscountAmount;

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

  const handleSave = async (targetStatus: 'DRAFT' | 'POSTED') => {
    setError(null);

    if (!supplierAccountId) {
      setError('Please select a supplier / publisher account.');
      return;
    }
    if (rows.length === 0) {
      setError('Purchase bill must contain at least one line item.');
      return;
    }
    for (const r of rows) {
      if (r.quantity <= 0) {
        setError(`Quantity for '${r.name}' must be greater than zero.`);
        return;
      }
    }

    if (paymentMode === 'CASH' && !settlementAccountId) {
      setError('Please select a Cash or Bank account for cash purchase payment.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fiscalYearId: activeFiscalYear?.id,
        purchaseNumber: purchaseNumber.trim() || undefined,
        supplierBillNo: supplierBillNo.trim() || null,
        supplierBillDate: supplierBillDate.trim() || null,
        dateBs,
        dateAd,
        supplierAccountId: Number(supplierAccountId),
        paymentMode,
        settlementAccountId: paymentMode === 'CASH' ? Number(settlementAccountId) : null,
        paidAmount: paymentMode === 'CASH' ? grandTotal : 0,
        narration: narration.trim() || null,
        purchaseDiscountPct: invoiceDiscountPct,
        purchaseDiscountAmount: invoiceDiscountAmount,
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

      if (existingPurchase) {
        await api.put(`/purchases/${existingPurchase.id}`, payload);
      } else {
        await api.post('/purchases', payload);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save purchase bill.');
    } finally {
      setSaving(false);
    }
  };

  const isReadOnly = existingPurchase?.status === 'POSTED' || existingPurchase?.status === 'CANCELLED';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={existingPurchase ? `Purchase Bill #${existingPurchase.purchase_number}` : 'New Supplier Purchase Bill'}
      subtitle={`Fiscal Year: ${activeFiscalYear?.name} • Inward Consignments`}
      size="full"
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading purchase bill...</div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Status Banner */}
          {existingPurchase && (
            <div
              className={`p-2.5 rounded-md text-xs font-semibold flex items-center justify-between ${
                existingPurchase.status === 'POSTED'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : existingPurchase.status === 'CANCELLED'
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <span>Document Status: {existingPurchase.status}</span>
            </div>
          )}

          {/* Header Controls */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Supplier Account Selector */}
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  Supplier / Publisher <span className="text-red-500">*</span>
                </label>
                {supplierBalance && (
                  <span className="text-[11px] font-mono">
                    Party Balance:{' '}
                    <strong className={supplierBalance.type === 'CR' ? 'text-rose-700' : 'text-blue-700'}>
                      NPR {supplierBalance.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {supplierBalance.type}
                    </strong>
                  </span>
                )}
              </div>
              <select
                value={supplierAccountId}
                onChange={(e) => setSupplierAccountId(Number(e.target.value))}
                disabled={isReadOnly}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500 disabled:bg-slate-100"
              >
                <option value={0}>Select Supplier / Publisher...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.phone ? `(${s.phone})` : ''} {s.pan_number ? `[PAN: ${s.pan_number}]` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Supplier Bill Reference */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Bill No</label>
              <input
                type="text"
                value={supplierBillNo}
                onChange={(e) => setSupplierBillNo(e.target.value)}
                disabled={isReadOnly}
                placeholder="e.g. ASM-9874"
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            {/* Inward Date */}
            <div>
              <DatePickerBS
                label="Receiving Date"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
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
                  Credit Consignment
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
                  Cash Inward
                </button>
              </div>
            </div>

            {paymentMode === 'CASH' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Paid From Account <span className="text-red-500">*</span>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Narration / Bill Remarks</label>
              <input
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                disabled={isReadOnly}
                placeholder="Optional supplier consignment or freight remark"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {/* Quick Add from Catalog */}
          {!isReadOnly && (
            <div className="bg-slate-100 p-3 rounded-md flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700 shrink-0">Add Item to Inward Bill:</span>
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
                    [{itm.code}] {itm.name} — Current Stock: {itm.currentStock || 0} {itm.unit_symbol} (Cost: NPR {itm.purchase_price})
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
                  <th className="px-3 py-2 text-right w-24">Inward Qty</th>
                  <th className="px-3 py-2 text-center w-16">Unit</th>
                  <th className="px-3 py-2 text-right w-28">Cost Rate</th>
                  <th className="px-3 py-2 text-right w-24">Disc %</th>
                  <th className="px-3 py-2 text-right w-28">Net Cost</th>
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
                      <td className="px-3 py-2 text-center text-slate-500 text-[11px]">
                        {row.current_stock}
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
                      No items added to purchase bill. Select items from catalog above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bill Summary & Input VAT */}
          <div className="flex flex-col md:flex-row justify-between items-start gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500 space-y-1">
              <div>Total Received Items: <strong className="text-slate-800">{rows.length}</strong></div>
              <div>Total Received Units: <strong className="text-slate-800">{rows.reduce((acc, r) => acc + r.quantity, 0)}</strong></div>
              <div className="pt-2 text-[11px] text-slate-400 italic">
                * Note: Stock is automatically revalued using Perpetual Weighted Average Cost (WAC) upon posting.
              </div>
            </div>

            <div className="w-full md:w-80 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-600">
                <span>Gross Purchase:</span>
                <span>NPR {grossSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Line Discounts:</span>
                <span className="text-rose-600">- NPR {totalLineDiscount.toFixed(2)}</span>
              </div>

              {/* Bill Level Discount */}
              <div className="flex items-center justify-between text-slate-700 pt-1 border-t border-slate-200">
                <span className="flex items-center gap-1 font-sans">
                  <span>Trade Discount:</span>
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
                <span>Non-Taxable (Books):</span>
                <span>NPR {exemptSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount:</span>
                <span>NPR {taxableSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Input VAT 13%:</span>
                <span>NPR {vatAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Rounding Adj:</span>
                <span>{roundingAdjustment >= 0 ? `+${roundingAdjustment.toFixed(2)}` : roundingAdjustment.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t-2 border-slate-300">
                <span>Total Payable:</span>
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
                  type="submit"
                  disabled={saving}
                  onClick={() => handleSave('POSTED')}
                  className="px-5 py-2 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Posting...' : 'Post Bill & Receive Stock'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
