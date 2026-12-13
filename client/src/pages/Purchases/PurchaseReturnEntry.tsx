import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Account, PurchaseInvoice, Unit } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { QuickPartyModal } from '../../components/QuickPartyModal';
import { QuickItemModal } from '../../components/QuickItemModal';
import { BillScanModal } from '../../components/BillScanModal';
import { BillScanItemOption, BillScanPartyOption, ScannedBill } from '../../services/billScan';
import { roundMoney } from '../../services/accounting';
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

interface PurchaseReturnRow {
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
  lineTotal: number;
}

interface PurchaseReturnEntryProps {
  onNavigate: (nav: any, params?: any) => void;
}

export const PurchaseReturnEntry: React.FC<PurchaseReturnEntryProps> = ({ onNavigate }) => {
  const { activeFiscalYear } = useAuth();

  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');

  // Supplier state
  const [suppliers, setSuppliers] = useState<Account[]>([]);
  const [supplierId, setSupplierId] = useState<number>(0);
  const [supplierBalance, setSupplierBalance] = useState<{ balance: number; type: string } | null>(null);
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);

  // Invoices for selected supplier
  const [supplierPurchases, setSupplierPurchases] = useState<PurchaseInvoice[]>([]);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<number>(0);

  // Settlement & Refund
  const [settlementMode, setSettlementMode] = useState<'DEBIT_NOTE' | 'REFUND'>('DEBIT_NOTE');
  const [refundAccountId, setRefundAccountId] = useState<number>(0);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [reason, setReason] = useState('');

  // Catalog items & units
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [quickItemOpen, setQuickItemOpen] = useState(false);
  const [targetItemRowIdx, setTargetItemRowIdx] = useState<number | null>(null);

  // Rows for return bill
  const [scanOpen, setScanOpen] = useState(false);
  const [rows, setRows] = useState<PurchaseReturnRow[]>([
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
          const supps = accs.filter(
            (a: Account) => a.group_nature === 'LIABILITY' || a.group_name?.toLowerCase().includes('creditor') || a.group_name?.toLowerCase().includes('supplier')
          );
          setSuppliers(supps.length > 0 ? supps : accs);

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

  // Load supplier balance and posted purchases when supplier changes
  useEffect(() => {
    if (!supplierId || !activeFiscalYear) {
      setSupplierBalance(null);
      setSupplierPurchases([]);
      setSelectedPurchaseId(0);
      return;
    }

    api.get(`/accounts/${supplierId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setSupplierBalance({
            balance: res.account.currentBalance,
            type: res.account.currentBalanceType
          });
        }
      })
      .catch(() => setSupplierBalance(null));

    api.get(`/purchases?fiscalYearId=${activeFiscalYear.id}&supplierId=${supplierId}&status=POSTED`)
      .then((res) => {
        if (res.success) {
          setSupplierPurchases(res.purchases || []);
        }
      })
      .catch(() => setSupplierPurchases([]));
  }, [supplierId, activeFiscalYear]);

  // When original purchase bill is selected, populate items into the return table
  useEffect(() => {
    if (!selectedPurchaseId) return;

    api.get(`/purchases/${selectedPurchaseId}`)
      .then((res) => {
        if (res.success && res.items && res.items.length > 0) {
          const mapped: PurchaseReturnRow[] = res.items.map((it: any, i: number) => {
            const maxRet = Math.max(0, it.quantity - (it.returned_quantity || 0));
            return {
              id: `pur-item-${it.id || i}`,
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
              lineTotal: 0
            };
          });
          setRows(mapped);
          setSuccessMsg(`Loaded ${mapped.length} item(s) from purchase bill #${res.purchase?.purchase_number}. Enter return quantity for the specific item(s) to return.`);
          setTimeout(() => setSuccessMsg(null), 5000);
        }
      })
      .catch(() => {});
  }, [selectedPurchaseId]);

  // Row update handlers
  const updateRow = (idx: number, patch: Partial<PurchaseReturnRow>) => {
    setRows((prev) => {
      const copy = [...prev];
      const cur = { ...copy[idx], ...patch };

      // Validate max returnable if linked to bill line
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
        lineTotal: 0
      }
    ]);
  };

  const handleSelectCatalogItem = (idx: number, itemRaw: any) => {
    const pcsUnit = units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
    updateRow(idx, {
      itemId: itemRaw.id,
      name: itemRaw.name,
      code: itemRaw.code,
      unitId: itemRaw.unit_id || pcsUnit?.id || 1,
      unitSymbol: itemRaw.unit_symbol || pcsUnit?.symbol || 'Pcs',
      unitPrice: itemRaw.purchase_rate || itemRaw.cost_price || 0,
      returnQty: 1,
      lineTotal: itemRaw.purchase_rate || itemRaw.cost_price || 0
    });
  };

  const scanItemOptions: BillScanItemOption[] = catalogItems.map((item: any) => ({
    id: item.id,
    name: item.name,
    code: item.code,
    unitId: item.unit_id || null,
    unitSymbol: item.unit_symbol || null,
    rate: item.purchase_rate || item.cost_price || item.purchase_price || 0,
  }));

  const scanPartyOptions: BillScanPartyOption[] = suppliers.map((supplier) => ({
    id: supplier.id,
    name: supplier.name,
    address: supplier.address,
    phone: supplier.phone,
    pan: supplier.pan_number,
  }));

  const handleApplyScannedBill = (bill: ScannedBill) => {
    if (bill.partyId) setSupplierId(bill.partyId);

    if (!reason.trim() && bill.billNo) {
      setReason(`Goods returned against bill ${bill.billNo}`);
    }

    const pcsUnit = units.find(
      (u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece')
    );

    const invoiceScale =
      bill.discountMode === 'INVOICE' && bill.grossSubtotal > 0
        ? Math.max(0, 1 - bill.tradeDiscount / bill.grossSubtotal)
        : 1;

    const mappedRows: PurchaseReturnRow[] = bill.items.map((line, index) => {
      const quantity = line.quantity > 0 ? line.quantity : 1;
      const lineNet =
        line.netAmount > 0
          ? roundMoney(line.netAmount * invoiceScale)
          : roundMoney(quantity * (line.rate > 0 ? line.rate : line.catalogPrice || 0) * (1 - line.discountPct / 100) * invoiceScale);
      const unitPrice = quantity > 0 ? roundMoney(lineNet / quantity) : line.rate;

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
        lineTotal: lineNet,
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
              lineTotal: 0,
            },
          ]
    );

    const originalBillNote = bill.matchedDocumentId
      ? ` Original bill #${bill.matchedDocumentNumber} found — select it above to enforce return limits.`
      : '';
    setSuccessMsg(
      `Filled ${mappedRows.length} line(s) from the scanned bill. Set the actual return quantity, then save.${originalBillNote}`
    );
    setTimeout(() => setSuccessMsg(null), 8000);
  };

  // Totals
  const activeReturnRows = rows.filter((r) => r.itemId > 0 && r.returnQty > 0);
  const totalReturnAmount = roundMoney(rows.reduce((sum, r) => sum + (r.returnQty > 0 ? r.lineTotal : 0), 0));

  // Save handler
  const handleSaveReturn = async (andAddAnother: boolean = false) => {
    setError(null);
    setSuccessMsg(null);

    if (!supplierId) {
      setError('Please select a Supplier / Publisher.');
      return;
    }

    if (activeReturnRows.length === 0) {
      setError('Please enter a return quantity greater than zero for at least 1 book/product.');
      return;
    }

    if (!reason.trim()) {
      setError('Return reason is mandatory (e.g. damaged transit books, misprint, consignment return).');
      return;
    }

    if (settlementMode === 'REFUND' && !refundAccountId) {
      setError('Please select a Cash or Bank account for refund receipt.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fiscalYearId: activeFiscalYear?.id,
        originalInvoiceId: selectedPurchaseId || null,
        isManualReference: !selectedPurchaseId,
        dateBs,
        supplierAccountId: Number(supplierId),
        settlementMode,
        refundAccountId: settlementMode === 'REFUND' ? Number(refundAccountId) : null,
        reason: reason.trim(),
        items: activeReturnRows.map((r) => ({
          originalItemId: r.originalItemId || null,
          itemId: r.itemId,
          quantity: r.returnQty,
          unitId: r.unitId,
          unitPrice: r.unitPrice,
          lineTotal: r.lineTotal
        }))
      };

      const res = await api.post('/purchases/returns', payload);
      if (res.success) {
        window.dispatchEvent(new CustomEvent('rsm-data-updated'));
        if (andAddAnother) {
          setSuccessMsg('Purchase return recorded successfully! Ready for next entry.');
          setReason('');
          setSelectedPurchaseId(0);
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
              lineTotal: 0
            }
          ]);
        } else {
          onNavigate('returns-purchases-list');
        }
      } else {
        setError(res.error || 'Failed to record purchase return.');
      }
    } catch (err: any) {
      setError(err.message || 'Error processing purchase return.');
    } finally {
      setSaving(false);
    }
  };

  const itemOptions: ComboboxOption[] = catalogItems.map((i) => ({
    id: i.id,
    label: i.name,
    subLabel: `SKU: ${i.code} • Cost: NPR ${i.purchase_rate || i.cost_price || 0}`,
    badge: i.item_type || 'BOOK',
    badgeColor: i.item_type === 'STATIONERY' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800',
    raw: i
  }));

  const supplierOptions: ComboboxOption[] = suppliers.map((s) => ({
    id: s.id,
    label: s.address?.trim() ? `${s.name} (${s.address.trim()})` : s.name,
    subLabel: `Group: ${s.group_name} • Phone: ${s.phone || 'N/A'} • Address: ${s.address || 'N/A'} • PAN: ${s.pan_number || 'N/A'}`,
    badge: s.code,
    raw: s
  }));

  const purchaseOptions: ComboboxOption[] = supplierPurchases.map((pur) => ({
    id: pur.id,
    label: `#${pur.purchase_number} (Bill: ${pur.supplier_bill_no || 'N/A'}) — NPR ${pur.total_amount.toLocaleString()}`,
    subLabel: `Date: ${pur.date_bs} • Bal: NPR ${pur.outstanding_balance.toLocaleString()}`,
    badge: pur.status
  }));

  return (
    <div className="space-y-4">
      {/* Header with Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-blue-600" />
              <span>Add Purchase Return (Debit Note)</span>
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
              Outward Return
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Return unsold or defective books/stationery to publishers and suppliers. Reduces inventory and adjusts publisher payable balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 shadow-2xs transition-colors hover:bg-indigo-100"
            title="Read the original supplier bill photo"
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
              onClick={() => onNavigate('returns-purchases-list')}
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
          {/* Supplier Combobox */}
          <div className="md:col-span-5">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Supplier / Publisher <span className="text-red-500">*</span>
              </label>
              {supplierBalance && (
                <span className="text-[11px] font-medium tabular-nums">
                  Khata Bal:{' '}
                  <strong className={supplierBalance.type === 'CR' ? 'text-rose-700' : 'text-blue-700'}>
                    NPR {supplierBalance.balance.toFixed(2)} {supplierBalance.type}
                  </strong>
                </span>
              )}
            </div>
            <SearchableCombobox
              options={supplierOptions}
              value={supplierId}
              onChange={(val) => setSupplierId(Number(val))}
              placeholder="Search supplier name or publisher..."
              onAddNew={() => setQuickSupplierOpen(true)}
              addNewText="Add Supplier"
            />
          </div>

          {/* Optional Original Purchase Picker */}
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Original Purchase Bill <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <SearchableCombobox
              options={purchaseOptions}
              value={selectedPurchaseId}
              onChange={(val) => setSelectedPurchaseId(Number(val))}
              placeholder={supplierId ? 'Select past bill to return from...' : 'Select supplier first...'}
              disabled={!supplierId || supplierPurchases.length === 0}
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
                  name="purReturnSettle"
                  checked={settlementMode === 'DEBIT_NOTE'}
                  onChange={() => setSettlementMode('DEBIT_NOTE')}
                  className="text-blue-600"
                />
                <span>Debit Note (Supplier Balance)</span>
              </label>

              <label className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded border border-slate-300 cursor-pointer text-xs font-medium hover:bg-slate-50">
                <input
                  type="radio"
                  name="purReturnSettle"
                  checked={settlementMode === 'REFUND'}
                  onChange={() => setSettlementMode('REFUND')}
                  className="text-blue-600"
                />
                <span>Cash/Bank Refund</span>
              </label>
            </div>
          </div>

          {settlementMode === 'REFUND' ? (
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Receive Refund Into Account <span className="text-red-500">*</span>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Publisher Account Adjusted</label>
              <div className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 font-medium truncate">
                {supplierId ? suppliers.find((s) => s.id === supplierId)?.name : 'Select supplier above'}
              </div>
            </div>
          )}

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Return Reason / Remarks <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged during shipping, unsold consignment, syllabus revision"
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
                {selectedPurchaseId > 0 && (
                  <>
                    <th className="px-3 py-2.5 text-right w-20">Purchased</th>
                    <th className="px-3 py-2.5 text-right w-20">Already Ret</th>
                    <th className="px-3 py-2.5 text-right w-24">Max Ret.</th>
                  </>
                )}
                <th className="px-3 py-2.5 text-right w-24">Return Qty</th>
                <th className="px-3 py-2.5 text-center w-20">Unit</th>
                <th className="px-3 py-2.5 text-right w-28">Cost Rate (NPR)</th>
                <th className="px-3 py-2.5 text-right w-32 font-bold text-slate-900">Debit Total (NPR)</th>
                <th className="px-3 py-2.5 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans">
              {rows.map((row, idx) => (
                <tr
                  key={row.id}
                  className={`transition-colors ${
                    row.returnQty > 0 ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-3 py-2 text-center text-slate-400 font-medium">{idx + 1}</td>

                  {/* Book Title */}
                  <td className="px-3 py-2">
                    {selectedPurchaseId > 0 ? (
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
                  {selectedPurchaseId > 0 && (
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
                      placeholder="0"
                      className={`w-20 px-2 py-1 text-right text-xs border rounded tabular-nums font-bold bg-white focus:ring-1 focus:ring-blue-500 ${
                        row.returnQty > 0
                          ? 'border-blue-400 text-blue-900 bg-blue-50/50'
                          : 'border-slate-300 text-slate-700'
                      }`}
                    />
                  </td>

                  {/* Unit */}
                  <td className="px-3 py-2 text-center text-slate-600 font-medium">
                    {row.unitSymbol || 'Pcs'}
                  </td>

                  {/* Cost Rate */}
                  <td className="px-3 py-2 text-right">
                    {selectedPurchaseId > 0 ? (
                      <span className="tabular-nums font-medium text-slate-900">{row.unitPrice.toFixed(2)}</span>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.unitPrice || ''}
                        onChange={(e) => updateRow(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                        className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded tabular-nums font-medium bg-white"
                      />
                    )}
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Book / Product Row</span>
          </button>
          <span className="text-[11px] text-slate-500 font-sans">
            Returning: <strong className="text-blue-800">{activeReturnRows.length}</strong> of {rows.length} items
          </span>
        </div>

        {/* Downside Summary & Save */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-600 space-y-1">
            <div>
              Treatment:{' '}
              <strong className="text-slate-900">
                {settlementMode === 'DEBIT_NOTE' ? 'Debit Note to Publisher Ledger' : 'Immediate Cash/Bank Refund'}
              </strong>
            </div>
            <div className="text-[11px] text-slate-400">
              Stock will be deducted from warehouse inventory upon posting.
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Total Return Debit
              </span>
              <span className="text-xl font-bold font-sans tabular-nums text-blue-800">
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
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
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
        kind="purchaseReturn"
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
          setSuppliers((previous) =>
            previous.some((entry) => entry.id === account.id) ? previous : [...previous, account]
          )
        }
      />

      {/* Quick Party Modal */}
      {quickSupplierOpen && (
        <QuickPartyModal
          isOpen={quickSupplierOpen}
          onClose={() => setQuickSupplierOpen(false)}
          partyType="SUPPLIER"
          onCreated={(newAcc) => {
            setSuppliers((prev) => [...prev, newAcc]);
            setSupplierId(newAcc.id);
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
