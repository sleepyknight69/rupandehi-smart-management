import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Account, SalesInvoice, Unit } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { QuickPartyModal } from '../../components/QuickPartyModal';
import { QuickItemModal } from '../../components/QuickItemModal';
import { BillScanModal } from '../../components/BillScanModal';
import { BillScanItemOption, BillScanPartyOption, ScannedBill } from '../../services/billScan';
import { roundMoney } from '../../services/accounting';
import { focusNextFormField } from '../../utils/keyboardNavigation';
import {
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Save,
  List,
  Building,
  CreditCard,
  FileText,
  ScanLine
} from 'lucide-react';

interface SalesReturnRow {
  id: string;
  originalItemId?: number;
  itemId: number;
  name: string;
  code: string;
  unitId: number;
  unitSymbol: string;
  invoicedQty?: number;
  alreadyReturnedQty?: number;
  maxReturnable?: number;
  returnQty: number;
  unitPrice: number;
  discountType: '%' | 'NPR';
  discountValue: number;
  lineDiscountAmount: number;
  lineTotal: number;
}

interface SalesReturnEntryProps {
  onNavigate: (nav: any, params?: any) => void;
}

export const SalesReturnEntry: React.FC<SalesReturnEntryProps> = ({ onNavigate }) => {
  const { activeFiscalYear } = useAuth();

  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');

  // Customer state
  const [customers, setCustomers] = useState<Account[]>([]);
  const [customerId, setCustomerId] = useState<number>(0);
  const [customerBalance, setCustomerBalance] = useState<{ balance: number; type: string } | null>(null);
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);

  // Invoices for selected customer
  const [customerInvoices, setCustomerInvoices] = useState<SalesInvoice[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number>(0);

  // Settlement & Refund
  const [settlementMode, setSettlementMode] = useState<'CREDIT_NOTE' | 'REFUND'>('CREDIT_NOTE');
  const [refundAccountId, setRefundAccountId] = useState<number>(0);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [reason, setReason] = useState('');

  // Bill-level Discount
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<'%' | 'NPR'>('%');
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState<number>(0);

  // Catalog items & units
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [quickItemOpen, setQuickItemOpen] = useState(false);
  const [targetItemRowIdx, setTargetItemRowIdx] = useState<number | null>(null);

  // Rows for return bill
  const [scanOpen, setScanOpen] = useState(false);
  const [rows, setRows] = useState<SalesReturnRow[]>([
    {
      id: 'row-1',
      itemId: 0,
      name: '',
      code: '',
      unitId: 1,
      unitSymbol: 'Pcs',
      returnQty: 1,
      unitPrice: 0,
      discountType: '%',
      discountValue: 0,
      lineDiscountAmount: 0,
      lineTotal: 0
    }
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Load auxiliary data
  useEffect(() => {
    if (!activeFiscalYear) return;

    api.get(`/accounts?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) {
          const accs = res.accounts || [];
          const custs = accs.filter(
            (a: Account) => a.group_nature === 'ASSET' || a.group_name?.toLowerCase().includes('debtor') || a.group_name?.toLowerCase().includes('customer')
          );
          setCustomers(custs.length > 0 ? custs : accs);

          const cb = accs.filter(
            (a: Account) => a.group_name?.toLowerCase().includes('cash') || a.group_name?.toLowerCase().includes('bank')
          );
          setCashBankAccounts(cb);
          if (cb.length > 0) setRefundAccountId(cb[0].id);
        }
      })
      .catch(() => {});

    api.get(`/items?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) setCatalogItems(res.items || []);
      })
      .catch(() => {});

    api.get('/items/units')
      .then((res) => {
        if (res.success) setUnits(res.units || []);
      })
      .catch(() => {});
  }, [activeFiscalYear]);

  // Load customer balance and posted invoices when customer changes
  useEffect(() => {
    if (!customerId || !activeFiscalYear) {
      setCustomerBalance(null);
      setCustomerInvoices([]);
      setSelectedInvoiceId(0);
      return;
    }

    api.get(`/accounts/${customerId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setCustomerBalance({
            balance: res.account.currentBalance,
            type: res.account.currentBalanceType
          });
        }
      })
      .catch(() => setCustomerBalance(null));

    api.get(`/sales?fiscalYearId=${activeFiscalYear.id}&customerId=${customerId}&status=POSTED`)
      .then((res) => {
        if (res.success) {
          setCustomerInvoices(res.invoices || []);
        }
      })
      .catch(() => setCustomerInvoices([]));
  }, [customerId, activeFiscalYear]);

  // When original invoice is selected, populate items into the return table
  useEffect(() => {
    if (!selectedInvoiceId) return;

    api.get(`/sales/${selectedInvoiceId}`)
      .then((res) => {
        if (res.success && res.items && res.items.length > 0) {
          const mapped: SalesReturnRow[] = res.items.map((it: any, i: number) => {
            const maxRet = Math.max(0, it.quantity - (it.returned_quantity || 0));
            return {
              id: `inv-item-${it.id || i}`,
              originalItemId: it.id,
              itemId: it.item_id,
              name: it.item_name,
              code: it.item_code || '',
              unitId: it.unit_id,
              unitSymbol: it.unit_symbol || 'Pcs',
              invoicedQty: it.quantity,
              alreadyReturnedQty: it.returned_quantity || 0,
              maxReturnable: maxRet,
              // Default returnQty to 0 so the user can selectively enter only the 2-3 items being returned
              returnQty: 0,
              unitPrice: it.unit_price,
              discountType: '%',
              discountValue: 0,
              lineDiscountAmount: 0,
              lineTotal: 0
            };
          });
          setRows(mapped);
          setSuccessMsg(`Loaded ${mapped.length} item(s) from invoice #${res.invoice?.invoice_number}. Enter return quantity for the specific item(s) to return.`);
          setTimeout(() => setSuccessMsg(null), 5000);
        }
      })
      .catch(() => {});
  }, [selectedInvoiceId]);

  // Row update handlers
  const updateRow = (idx: number, patch: Partial<SalesReturnRow>) => {
    setRows((prev) => {
      const copy = [...prev];
      const cur = { ...copy[idx], ...patch };

      // Validate max returnable if linked to invoice line
      if (cur.maxReturnable !== undefined && cur.returnQty > cur.maxReturnable) {
        cur.returnQty = cur.maxReturnable;
      }

      // Calculate line total
      const gross = roundMoney(cur.returnQty * cur.unitPrice);
      let disc = 0;
      if (cur.discountType === '%') {
        disc = roundMoney((gross * (cur.discountValue || 0)) / 100);
      } else {
        disc = roundMoney(cur.discountValue || 0);
      }
      cur.lineTotal = Math.max(0, roundMoney(gross - disc));

      copy[idx] = cur;
      return copy;
    });
  };

  const removeRow = (idx: number) => {
    if (rows.length === 1) {
      setRows([
        {
          id: `row-${Date.now()}`,
          itemId: 0,
          name: '',
          code: '',
          unitId: 1,
          unitSymbol: 'Pcs',
          returnQty: 1,
          unitPrice: 0,
          discountType: '%',
          discountValue: 0,
          lineDiscountAmount: 0,
          lineTotal: 0
        }
      ]);
      return;
    }
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const addRow = () => {
    const pcsUnit = units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}`,
        itemId: 0,
        name: '',
        code: '',
        unitId: pcsUnit?.id || units[0]?.id || 1,
        unitSymbol: pcsUnit?.symbol || units[0]?.symbol || 'Pcs',
        returnQty: 1,
        unitPrice: 0,
        discountType: '%',
        discountValue: 0,
        lineDiscountAmount: 0,
        lineTotal: 0
      }
    ]);
  };

  const handleSelectCatalogItem = (idx: number, itemRaw: any) => {
    const pcsUnit = units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
    // Apply default sales discount from item profile
    const defaultDisc = itemRaw.default_sales_discount_pct ?? itemRaw.default_sales_discount_percent ?? 0;
    const listPrice = itemRaw.selling_price || 0;
    const lineDiscountAmount = roundMoney(listPrice * (defaultDisc / 100));
    const effectiveUnitPrice = roundMoney(listPrice * (1 - defaultDisc / 100));
    const lineTotal = roundMoney(effectiveUnitPrice);
    
    updateRow(idx, {
      itemId: itemRaw.id,
      name: itemRaw.name,
      code: itemRaw.code,
      unitId: itemRaw.unit_id || pcsUnit?.id || 1,
      unitSymbol: itemRaw.unit_symbol || pcsUnit?.symbol || 'Pcs',
      unitPrice: listPrice,
      discountType: '%',
      discountValue: defaultDisc,
      lineDiscountAmount,
      lineTotal
    });

    // Focus the return quantity input in the same row for fast keyboard entry
    setTimeout(() => {
      const container = document.querySelector('[data-form-container="true"]');
      if (container) {
        const qtyInputs = container.querySelectorAll<HTMLInputElement>('input[type="number"][min="0"]');
        if (qtyInputs[idx]) {
          qtyInputs[idx].focus();
          qtyInputs[idx].select();
        }
      }
    }, 50);
  };

  const scanItemOptions: BillScanItemOption[] = catalogItems.map((item: any) => ({
    id: item.id,
    name: item.name,
    code: item.code,
    unitId: item.unit_id || null,
    unitSymbol: item.unit_symbol || null,
    rate: item.mrp && item.mrp > 0 ? item.mrp : item.selling_price || 0,
  }));

  const scanPartyOptions: BillScanPartyOption[] = customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    address: customer.address,
    phone: customer.phone,
    pan: customer.pan_number,
  }));

  const handleApplyScannedBill = (bill: ScannedBill) => {
    if (bill.partyId) setCustomerId(bill.partyId);

    if (!reason.trim() && bill.billNo) {
      setReason(`Goods returned against invoice ${bill.billNo}`);
    }

    const pcsUnit = units.find(
      (u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece')
    );

    const invoiceScale =
      bill.discountMode === 'INVOICE' && bill.grossSubtotal > 0
        ? Math.max(0, 1 - bill.tradeDiscount / bill.grossSubtotal)
        : 1;

    const mappedRows: SalesReturnRow[] = bill.items.map((line, index) => {
      const quantity = line.quantity > 0 ? line.quantity : 1;
      const total =
        line.netAmount > 0
          ? roundMoney(line.netAmount * invoiceScale)
          : roundMoney(quantity * (line.rate > 0 ? line.rate : line.catalogPrice || 0) * (1 - line.discountPct / 100) * invoiceScale);
      const unitPrice = quantity > 0 ? roundMoney(total / quantity) : line.rate;

      return {
        id: `scan-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: line.itemId || 0,
        name: line.name || line.rawName || '',
        code: line.code || '',
        unitId: line.unitId || pcsUnit?.id || units[0]?.id || 1,
        unitSymbol: line.unitSymbol || pcsUnit?.symbol || 'Pcs',
        returnQty: quantity,
        unitPrice,
        discountType: '%',
        discountValue: 0,
        lineDiscountAmount: 0,
        lineTotal: total,
      };
    });

    setRows(
      mappedRows.length > 0
        ? mappedRows
        : [
            {
              id: `row-${Date.now()}`,
              itemId: 0,
              name: '',
              code: '',
              unitId: pcsUnit?.id || units[0]?.id || 1,
              unitSymbol: pcsUnit?.symbol || units[0]?.symbol || 'Pcs',
              returnQty: 1,
              unitPrice: 0,
              discountType: '%',
              discountValue: 0,
              lineDiscountAmount: 0,
              lineTotal: 0,
            },
          ]
    );

    const originalBillNote = bill.matchedDocumentId
      ? ` Original invoice #${bill.matchedDocumentNumber} found — select it above to enforce return limits.`
      : '';
    setSuccessMsg(
      `Filled ${mappedRows.length} line(s) from the scanned bill. Set the actual return quantity, then save.${originalBillNote}`
    );
    setTimeout(() => setSuccessMsg(null), 8000);
  };

  // Totals
  const activeReturnRows = rows.filter((r) => r.itemId > 0 && r.returnQty > 0);
  const subtotal = roundMoney(rows.reduce((sum, r) => sum + (r.returnQty > 0 ? r.lineTotal : 0), 0));
  
  let calculatedInvoiceDiscountAmount = 0;
  if (invoiceDiscountType === '%') {
    calculatedInvoiceDiscountAmount = roundMoney(subtotal * (Math.min(100, Math.max(0, invoiceDiscountValue)) / 100));
  } else {
    calculatedInvoiceDiscountAmount = roundMoney(Math.min(subtotal, Math.max(0, invoiceDiscountValue)));
  }
  const totalReturnAmount = roundMoney(subtotal - calculatedInvoiceDiscountAmount);

  // Save handler
  const handleSaveReturn = async (andAddAnother: boolean = false) => {
    setError(null);
    setSuccessMsg(null);

    if (!customerId) {
      setError('Please select a Customer / Retailer.');
      return;
    }

    if (activeReturnRows.length === 0) {
      setError('Please enter a return quantity greater than zero for at least 1 book/product.');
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
        originalInvoiceId: selectedInvoiceId || null,
        isManualReference: !selectedInvoiceId,
        dateBs,
        customerAccountId: Number(customerId),
        settlementMode,
        refundAccountId: settlementMode === 'REFUND' ? Number(refundAccountId) : null,
        reason: reason.trim() || 'Sales Return',
        invoiceDiscountPct: invoiceDiscountType === '%' ? invoiceDiscountValue : 0,
        invoiceDiscountAmount: invoiceDiscountType === 'NPR' ? invoiceDiscountValue : 0,
        items: activeReturnRows.map((r) => ({
          originalItemId: r.originalItemId || null,
          itemId: r.itemId,
          quantity: r.returnQty,
          unitId: r.unitId,
          unitPrice: r.unitPrice,
          discountPct: r.discountType === '%' ? r.discountValue : 0,
          discountAmount: r.discountType === 'NPR' ? r.discountValue : 0,
          lineTotal: r.lineTotal
        }))
      };

      const res = await api.post('/sales/returns', payload);
      if (res.success) {
        window.dispatchEvent(new CustomEvent('rsm-data-updated'));
        if (andAddAnother) {
          setSuccessMsg('Sales return recorded successfully! Ready for next entry.');
          setReason('');
          setSelectedInvoiceId(0);
          setRows([
            {
              id: `row-${Date.now()}`,
              itemId: 0,
              name: '',
              code: '',
              unitId: 1,
              unitSymbol: 'Pcs',
              returnQty: 1,
              unitPrice: 0,
              discountType: '%',
              discountValue: 0,
              lineDiscountAmount: 0,
              lineTotal: 0
            }
          ]);
        } else {
          onNavigate('returns-sales-list');
        }
      } else {
        setError(res.error || 'Failed to record sales return.');
      }
    } catch (err: any) {
      setError(err.message || 'Error processing sales return.');
    } finally {
      setSaving(false);
    }
  };

  const itemOptions: ComboboxOption[] = catalogItems.map((i) => ({
    id: i.id,
    label: i.name,
    subLabel: `SKU: ${i.code} • Rate: NPR ${i.selling_price}`,
    badge: i.item_type || 'BOOK',
    badgeColor: i.item_type === 'STATIONERY' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800',
    raw: i
  }));

  const customerOptions: ComboboxOption[] = customers.map((c) => ({
    id: c.id,
    label: c.address?.trim() ? `${c.name} (${c.address.trim()})` : c.name,
    subLabel: `Group: ${c.group_name} • Phone: ${c.phone || 'N/A'} • Address: ${c.address || 'N/A'} • PAN: ${c.pan_number || 'N/A'}`,
    badge: c.code,
    raw: c
  }));

  const invoiceOptions: ComboboxOption[] = customerInvoices.map((inv) => ({
    id: inv.id,
    label: `#${inv.invoice_number} — NPR ${inv.total_amount.toLocaleString()}`,
    subLabel: `Date: ${inv.date_bs} • Bal: NPR ${inv.outstanding_balance.toLocaleString()}`,
    badge: inv.status
  }));

  return (
    <div className="space-y-4">
      {/* Header with Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-amber-600" />
              <span>Add Sales Return (Credit Note)</span>
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
              Inward Return
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Record books or stationery returned by retail customers. Restores inventory and adjusts customer balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 shadow-2xs transition-colors hover:bg-indigo-100"
            title="Read the original customer invoice photo"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>Scan Bill</span>
          </button>

          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              className="px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 bg-white text-slate-900 shadow-2xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Return</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('returns-sales-list')}
              className="px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 text-slate-600 hover:text-slate-900"
            >
              <List className="w-3.5 h-3.5" />
              <span>Returns List</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2 shadow-2xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main Form Box */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        {/* Top Info Bar */}
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3.5">
          {/* Customer Combobox */}
          <div className="md:col-span-5">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Customer / Retailer <span className="text-red-500">*</span>
              </label>
              {customerBalance && (
                <span className="text-[11px] font-medium tabular-nums">
                  Khata Bal:{' '}
                  <strong className={customerBalance.type === 'DR' ? 'text-blue-700' : 'text-emerald-700'}>
                    NPR {customerBalance.balance.toFixed(2)} {customerBalance.type}
                  </strong>
                </span>
              )}
            </div>
            <SearchableCombobox
              options={customerOptions}
              value={customerId}
              onChange={(val) => setCustomerId(Number(val))}
              placeholder="Search customer name or phone..."
              onAddNew={() => setQuickCustomerOpen(true)}
              addNewText="Add Customer"
            />
          </div>

          {/* Optional Original Invoice Picker */}
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Original Sales Invoice <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <SearchableCombobox
              options={invoiceOptions}
              value={selectedInvoiceId}
              onChange={(val) => setSelectedInvoiceId(Number(val))}
              placeholder={customerId ? 'Select past invoice to return from...' : 'Select customer first...'}
              disabled={!customerId || customerInvoices.length === 0}
            />
          </div>

          {/* Return Date */}
          <div className="md:col-span-3">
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

        {/* Settlement Mode & Reason */}
        <div className="p-4 bg-white border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Settlement Treatment</label>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded border border-slate-300 cursor-pointer text-xs font-medium hover:bg-slate-50">
                <input
                  type="radio"
                  name="salesReturnSettle"
                  checked={settlementMode === 'CREDIT_NOTE'}
                  onChange={() => setSettlementMode('CREDIT_NOTE')}
                  className="text-rsm-600"
                />
                <span>Credit Note (Khata Balance)</span>
              </label>

              <label className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded border border-slate-300 cursor-pointer text-xs font-medium hover:bg-slate-50">
                <input
                  type="radio"
                  name="salesReturnSettle"
                  checked={settlementMode === 'REFUND'}
                  onChange={() => setSettlementMode('REFUND')}
                  className="text-rsm-600"
                />
                <span>Cash/Bank Refund</span>
              </label>
            </div>
          </div>

          {settlementMode === 'REFUND' ? (
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Disburse Refund From Account <span className="text-red-500">*</span>
              </label>
              <select
                value={refundAccountId}
                onChange={(e) => setRefundAccountId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-medium"
              >
                {cashBankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.group_name})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Credit Destination</label>
              <div className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 font-medium truncate">
                {customerId ? customers.find((c) => c.id === customerId)?.name : 'Select customer above'}
              </div>
            </div>
          )}

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Return Reason / Remarks <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional remarks (e.g. Printing defect, excess stock)"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            />
          </div>
        </div>

        {/* Interactive Book Details / Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="px-3 py-2.5 w-10 text-center">#</th>
                <th className="px-3 py-2.5 min-w-[280px]">Book Title / Product Description</th>
                {selectedInvoiceId > 0 && (
                  <>
                    <th className="px-3 py-2.5 text-right w-20">Invoiced</th>
                    <th className="px-3 py-2.5 text-right w-20">Already Ret</th>
                    <th className="px-3 py-2.5 text-right w-24">Max Ret.</th>
                  </>
                )}
                <th className="px-3 py-2.5 text-right w-24">Return Qty</th>
                <th className="px-3 py-2.5 text-center w-20">Unit</th>
                <th className="px-3 py-2.5 text-right w-28">Rate (NPR)</th>
                <th className="px-3 py-2.5 text-right w-36">Discount (% / NPR)</th>
                <th className="px-3 py-2.5 text-right w-32 font-bold text-slate-900">Credit Total (NPR)</th>
                <th className="px-3 py-2.5 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans">
              {rows.map((row, idx) => (
                <tr
                  key={row.id}
                  className={`transition-colors ${
                    row.returnQty > 0 ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-3 py-2 text-center text-slate-400 font-medium">{idx + 1}</td>

                  {/* Book Title */}
                  <td className="px-3 py-2">
                    {selectedInvoiceId > 0 ? (
                      <div>
                        <div className="font-semibold text-slate-900">{row.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{row.code}</div>
                      </div>
                    ) : (
                      <>
                        {row.itemId === 0 && row.name && (
                          <p className="mb-1 truncate text-[10px] font-semibold text-amber-700">
                            From bill: {row.name} — select the catalog item
                          </p>
                        )}
                        <SearchableCombobox
                          options={itemOptions}
                          value={row.itemId}
                          onChange={(val, opt) => {
                            if (opt && opt.raw) {
                              handleSelectCatalogItem(idx, opt.raw);
                            } else {
                              updateRow(idx, { itemId: 0, name: '', unitPrice: 0, lineTotal: 0 });
                            }
                          }}
                          placeholder="Type book or stationery title..."
                          onAddNew={() => {
                            setTargetItemRowIdx(idx);
                            setQuickItemOpen(true);
                          }}
                          addNewText="Add Item"
                        />
                      </>
                    )}
                  </td>

                  {/* Invoice Context Columns */}
                  {selectedInvoiceId > 0 && (
                    <>
                      <td className="px-3 py-2 text-right text-slate-600 tabular-nums">{row.invoicedQty || 0}</td>
                      <td className="px-3 py-2 text-right text-slate-400 tabular-nums">{row.alreadyReturnedQty || 0}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-700 tabular-nums">
                        {row.maxReturnable || 0}
                      </td>
                    </>
                  )}

                  {/* Return Quantity (Editable) */}
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="0"
                      max={row.maxReturnable !== undefined ? row.maxReturnable : undefined}
                      step="1"
                      value={row.returnQty || ''}
                      onChange={(e) => updateRow(idx, { returnQty: parseFloat(e.target.value) || 0 })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextFormField(e.currentTarget);
                        }
                      }}
                      placeholder="0"
                      className={`w-20 px-2 py-1 text-right text-xs border rounded tabular-nums font-bold bg-white focus:ring-1 focus:ring-amber-500 ${
                        row.returnQty > 0
                          ? 'border-amber-400 text-amber-900 bg-amber-50/50'
                          : 'border-slate-300 text-slate-700'
                      }`}
                    />
                  </td>

                  {/* Unit */}
                  <td className="px-3 py-2 text-center text-slate-600 font-medium">
                    {row.unitSymbol || 'Pcs'}
                  </td>

                  {/* Rate */}
                  <td className="px-3 py-2 text-right">
                    {selectedInvoiceId > 0 ? (
                      <span className="tabular-nums font-medium text-slate-900">{row.unitPrice.toFixed(2)}</span>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.unitPrice || ''}
                        onChange={(e) => updateRow(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusNextFormField(e.currentTarget);
                          }
                        }}
                        className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded tabular-nums font-medium bg-white"
                      />
                    )}
                  </td>

                  {/* Discount % / NPR */}
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <select
                        value={row.discountType}
                        onChange={(e) => updateRow(idx, { discountType: e.target.value as '%' | 'NPR' })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusNextFormField(e.currentTarget);
                          }
                        }}
                        className="w-16 px-1.5 py-1 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="%">%</option>
                        <option value="NPR">NPR</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={row.discountValue || ''}
                        onChange={(e) => updateRow(idx, { discountValue: parseFloat(e.target.value) || 0 })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            // If this is the last row, add a new row and focus the item combobox
                            if (idx === rows.length - 1) {
                              addRow();
                              // Focus the new row's item combobox after render
                              setTimeout(() => {
                                const container = document.querySelector('[data-form-container="true"]');
                                if (container) {
                                  const itemInputs = container.querySelectorAll<HTMLInputElement>('input[data-item-input="true"]');
                                  const newRowIdx = rows.length; // new row will be at this index
                                  if (itemInputs[newRowIdx]) {
                                    itemInputs[newRowIdx].focus();
                                  }
                                }
                              }, 50);
                            } else {
                              focusNextFormField(e.currentTarget);
                            }
                          }
                        }}
                        className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-medium bg-white"
                      />
                    </div>
                  </td>

                  {/* Line Total */}
                  <td className="px-3 py-2 text-right font-bold text-slate-900 text-sm tabular-nums">
                    {row.lineTotal.toFixed(2)}
                  </td>

                  {/* Delete / Remove */}
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Remove line from return bill"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Row Button & Status */}
        <div className="p-3 bg-slate-50/50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Book / Product Row</span>
          </button>
          <span className="text-[11px] text-slate-500 font-sans">
            Returning: <strong className="text-amber-800">{activeReturnRows.length}</strong> of {rows.length} items
          </span>
        </div>

        {/* Downside Summary & Save */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-600 space-y-1">
            <div>
              Treatment:{' '}
              <strong className="text-slate-900">
                {settlementMode === 'CREDIT_NOTE' ? 'Credit Note to Party Ledger' : 'Immediate Cash/Bank Refund'}
              </strong>
            </div>
            <div className="text-[11px] text-slate-400">
              Stock will be incremented back into warehouse catalog upon posting.
            </div>
          </div>

          {/* Whole Bill Discount (at bottom like Sales Invoice) - Single Row */}
          <div className="w-full flex items-center justify-end gap-4 text-slate-800 pt-2 border-t border-slate-200">
            <div className="flex items-center gap-1 font-sans whitespace-nowrap">
              <span className="font-semibold text-slate-700">Whole Bill Discount:</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={invoiceDiscountValue || ''}
                onChange={(e) => setInvoiceDiscountValue(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className="w-16 px-1.5 py-0.5 text-right text-xs border border-slate-300 rounded font-mono bg-white ml-1"
              />
              <button
                type="button"
                onClick={() => setInvoiceDiscountType(invoiceDiscountType === '%' ? 'NPR' : '%')}
                className={`px-1.5 py-0.5 text-[10px] font-bold rounded border whitespace-nowrap ${
                  invoiceDiscountType === '%'
                    ? 'bg-rsm-50 text-rsm-700 border-rsm-300'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                }`}
                title="Toggle percentage vs amount"
              >
                {invoiceDiscountType}
              </button>
              <span className="text-rose-600 font-semibold font-mono ml-1">
                - NPR {calculatedInvoiceDiscountAmount.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right whitespace-nowrap">
              <span className="text-[10px] uppercase font-bold text-slate-400 inline-block tracking-wider">
                Total Return Credit
              </span>
              <span className="text-2xl font-medium tabular-nums text-amber-800 font-sans ml-1" style={{ fontFamily: "'Noto Sans', 'Segoe UI', system-ui, sans-serif" }}>
                NPR {totalReturnAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || activeReturnRows.length === 0}
                onClick={() => handleSaveReturn(true)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors disabled:opacity-50"
              >
                Save &amp; Enter Another
              </button>

              <button
                type="button"
                disabled={saving || activeReturnRows.length === 0}
                onClick={() => handleSaveReturn(false)}
                className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-md transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Processing...' : 'Save Return Voucher'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <BillScanModal
        isOpen={scanOpen}
        onClose={() => setScanOpen(false)}
        kind="saleReturn"
        items={scanItemOptions}
        parties={scanPartyOptions}
        hasExistingData={rows.some((row) => row.itemId > 0 || Boolean(row.name))}
        onApply={handleApplyScannedBill}
        onItemCreated={(item) =>
          setCatalogItems((previous: any[]) =>
            previous.some((entry) => entry.id === item.id) ? previous : [...previous, item]
          )
        }
        onPartyCreated={(account) =>
          setCustomers((previous) =>
            previous.some((entry) => entry.id === account.id) ? previous : [...previous, account]
          )
        }
      />

      {/* Quick Party Modal */}
      {quickCustomerOpen && (
        <QuickPartyModal
          isOpen={quickCustomerOpen}
          onClose={() => setQuickCustomerOpen(false)}
          partyType="CUSTOMER"
          onCreated={(newAcc) => {
            setCustomers((prev) => [...prev, newAcc]);
            setCustomerId(newAcc.id);
          }}
        />
      )}

      {/* Quick Item Modal */}
      {quickItemOpen && (
        <QuickItemModal
          isOpen={quickItemOpen}
          onClose={() => setQuickItemOpen(false)}
          onCreated={(newItm) => {
            setCatalogItems((prev) => [...prev, newItm]);
            if (targetItemRowIdx !== null) {
              handleSelectCatalogItem(targetItemRowIdx, newItm);
            }
          }}
        />
      )}
    </div>
  );
};
