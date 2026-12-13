import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { roundMoney } from '../../services/accounting';
import { Account, Item, Unit, PurchaseInvoice } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { getTodayDatePair, adToBs } from '../../services/dateUtils';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { PaymentSettlementModal, PaymentSettlementData } from '../../components/PaymentSettlementModal';
import { BillScanModal } from '../../components/BillScanModal';
import { BillScanItemOption, BillScanPartyOption, ScannedBill } from '../../services/billScan';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { focusNextFormField } from '../../utils/keyboardNavigation';
import {
  ShoppingCart,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Printer,
  Edit,
  List,
  Search,
  Settings,
  ScanLine
} from 'lucide-react';

export interface PurchaseLineItem {
  id: string;
  itemId: number;
  code: string;
  name: string;
  unitId: number;
  unitSymbol: string;
  stock: number;
  quantity: number;
  listPrice: number;
  discountType: '%' | 'NPR';
  discountValue: number;
  lineDiscountAmount: number;
  effectiveUnitPrice: number;
  lineTotal: number;
}

interface PurchaseEntryProps {
  mode: 'add' | 'edit';
  editPurchaseId?: number | null;
  onNavigate: (nav: any, extraParams?: any) => void;
}

export const PurchaseEntry: React.FC<PurchaseEntryProps> = ({
  mode,
  editPurchaseId,
  onNavigate
}) => {
  const { activeFiscalYear, datePreference, settings } = useAuth();
  const { confirm } = useConfirm();

  // Header State
  const [purchaseNumber, setPurchaseNumber] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [supplierBillDate, setSupplierBillDate] = useState('');
  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');
  const [supplierId, setSupplierId] = useState<number>(0);
  const [supplierBalance, setSupplierBalance] = useState<{ balance: number; type: string } | null>(null);
  const [narration, setNarration] = useState('');

  // Lookup & Edit state
  const [currentEditingPurchaseId, setCurrentEditingPurchaseId] = useState<number | null>(editPurchaseId || null);
  const [lookupPurchaseNumber, setLookupPurchaseNumber] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  // Discount State
  const [totalDiscountType, setTotalDiscountType] = useState<'%' | 'NPR'>('%');
  const [totalDiscountValue, setTotalDiscountValue] = useState<number>(0);

  // Line items
  const [rows, setRows] = useState<PurchaseLineItem[]>([]);
  const [scanOpen, setScanOpen] = useState(false);

  // Auxiliary data
  const [suppliers, setSuppliers] = useState<Account[]>([]);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);

  // Modals & Popups
  const [targetItemRowIdx, setTargetItemRowIdx] = useState<number | null>(null);
  const isInitializedRef = useRef(false);

  // Draft Persistence across full page creation for Supplier & Item
  const savePurchaseDraft = (targetRow?: number) => {
    const draft = {
      purchaseNumber,
      supplierBillNo,
      supplierBillDate,
      dateAd,
      dateBs,
      supplierId,
      narration,
      totalDiscountType,
      totalDiscountValue,
      rows,
      mode,
      editPurchaseId,
      targetRow: targetRow !== undefined ? targetRow : targetItemRowIdx
    };
    sessionStorage.setItem('rsm_purchase_draft', JSON.stringify(draft));
  };

  const handleAddNewSupplierRedirect = () => {
    savePurchaseDraft();
    sessionStorage.setItem('rsm_return_nav', mode === 'edit' ? 'purchases-edit' : 'purchases-add');
    if (editPurchaseId) {
      sessionStorage.setItem('rsm_return_params', JSON.stringify({ purchaseId: editPurchaseId }));
    }
    onNavigate('account-add');
  };

  const handleAddNewItemRedirect = (targetIdx: number) => {
    savePurchaseDraft(targetIdx);
    sessionStorage.setItem('rsm_return_nav', mode === 'edit' ? 'purchases-edit' : 'purchases-add');
    if (editPurchaseId) {
      sessionStorage.setItem('rsm_return_params', JSON.stringify({ purchaseId: editPurchaseId }));
    }
    onNavigate('item-add');
  };

  // Post-Save Settlement Modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  // Loading & Feedback
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // 1. Load Auxiliary Data
  const loadAuxData = async () => {
    if (!activeFiscalYear) return;
    try {
      const [accRes, itmRes, uRes] = await Promise.all([
        api.get(`/accounts?fiscalYearId=${activeFiscalYear.id}`),
        api.get(`/items?fiscalYearId=${activeFiscalYear.id}`),
        api.get('/items/units')
      ]);

      if (accRes.success) {
        const accs: Account[] = accRes.accounts || [];
        const supps = accs.filter(
          (a) => a.group_nature === 'LIABILITY' || a.group_name?.toLowerCase().includes('creditor') || a.group_name?.toLowerCase().includes('supplier')
        );
        const resolvedSupps = supps.length > 0 ? supps : accs;
        setSuppliers((prev) => {
          const fetchedIds = new Set(resolvedSupps.map((s) => s.id));
          const additions = prev.filter((s) => !fetchedIds.has(s.id));
          return [...additions, ...resolvedSupps];
        });

        const cb = accs.filter(
          (a) => a.group_name?.toLowerCase().includes('cash') || a.group_name?.toLowerCase().includes('bank')
        );
        setCashBankAccounts(cb);
      }

      if (itmRes.success) {
        const itms: Item[] = itmRes.items || [];
        setAllItems((prev) => {
          const fetchedIds = new Set(itms.map((i) => i.id));
          const additions = prev.filter((i) => !fetchedIds.has(i.id));
          return [...additions, ...itms];
        });
      }

      if (uRes.success) {
        setUnits(uRes.units || []);
      }
    } catch {}
  };

  useEffect(() => {
    loadAuxData();
  }, [activeFiscalYear]);

  // 2. Fetch Automated Default Purchase Number (for Add mode)
  const fetchNextPurchaseNumber = async () => {
    if (!activeFiscalYear) return;
    try {
      const res = await api.get(`/purchases/next-number?fiscalYearId=${activeFiscalYear.id}`);
      if (res.success && res.nextNumber) {
        setPurchaseNumber(res.nextNumber);
      }
    } catch {
      setPurchaseNumber(`PUR-${Date.now().toString().slice(-4)}`);
    }
  };

  // 3. Load Existing Purchase if in Edit mode
  const loadExistingPurchase = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/purchases/${id}`);
      if (res.success && res.purchase) {
        const pur = res.purchase;
        setPurchaseNumber(pur.purchase_number);
        setSupplierBillNo(pur.supplier_bill_no || '');
        setSupplierBillDate(pur.supplier_bill_date || '');
        setDateAd(pur.date_ad);
        setDateBs(pur.date_bs);
        setSupplierId(pur.supplier_account_id);
        setNarration(pur.narration || '');

        if (pur.invoice_discount_amount > 0 && pur.invoice_discount_pct === 0) {
          setTotalDiscountType('NPR');
          setTotalDiscountValue(pur.invoice_discount_amount);
        } else {
          setTotalDiscountType('%');
          setTotalDiscountValue(pur.invoice_discount_pct || 0);
        }

        if (res.items && Array.isArray(res.items)) {
          setRows(
            res.items.map((it: any, idx: number) => {
              const listP = it.list_price || 0;
              const dPct = it.discount_pct || 0;
              const dAmt = it.discount_amount || 0;
              const discType = dAmt > 0 && dPct === 0 ? 'NPR' : '%';
              const discVal = discType === 'NPR' ? dAmt : dPct;
              const lineDisc = dAmt > 0 ? dAmt : roundMoney(it.quantity * listP * (dPct / 100));
              const effectiveP = it.quantity > 0 ? roundMoney((it.quantity * listP - lineDisc) / it.quantity) : listP;

              return {
                id: `row-${idx}-${Date.now()}`,
                itemId: it.item_id,
                code: it.item_code || '',
                name: it.item_name || '',
                unitId: it.unit_id,
                unitSymbol: it.unit_symbol || 'Pcs',
                stock: it.quantity,
                quantity: it.quantity,
                listPrice: listP,
                discountType: discType,
                discountValue: discVal,
                lineDiscountAmount: lineDisc,
                effectiveUnitPrice: effectiveP,
                lineTotal: it.line_total
              };
            })
          );
        }
      } else {
        setError(res.error || 'Failed to load purchase invoice.');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading purchase invoice.');
    } finally {
      setLoading(false);
    }
  };

  const handleLookupAndLoadPurchase = async (numToSearch?: string) => {
    const q = (numToSearch || lookupPurchaseNumber).trim();
    if (!q || !activeFiscalYear) return;
    setLookupLoading(true);
    setError(null);
    try {
      const res = await api.get(`/purchases/find-by-number?purchaseNumber=${encodeURIComponent(q)}&fiscalYearId=${activeFiscalYear.id}`);
      if (res.success && res.purchase) {
        setCurrentEditingPurchaseId(res.purchase.id);
        const pur = res.purchase;
        setPurchaseNumber(pur.purchase_number);
        setLookupPurchaseNumber(pur.purchase_number);
        setSupplierBillNo(pur.supplier_bill_no || '');
        setSupplierBillDate(pur.supplier_bill_date || '');
        setDateAd(pur.date_ad);
        setDateBs(pur.date_bs);
        setSupplierId(pur.supplier_account_id);
        setNarration(pur.narration || '');

        if (pur.invoice_discount_amount > 0 && pur.invoice_discount_pct === 0) {
          setTotalDiscountType('NPR');
          setTotalDiscountValue(pur.invoice_discount_amount);
        } else {
          setTotalDiscountType('%');
          setTotalDiscountValue(pur.invoice_discount_pct || 0);
        }

        if (res.items && Array.isArray(res.items)) {
          setRows(
            res.items.map((it: any, idx: number) => {
              const listP = it.list_price || 0;
              const dPct = it.discount_pct || 0;
              const dAmt = it.discount_amount || 0;
              const discType = dAmt > 0 && dPct === 0 ? 'NPR' : '%';
              const discVal = discType === 'NPR' ? dAmt : dPct;
              const lineDisc = dAmt > 0 ? dAmt : roundMoney(it.quantity * listP * (dPct / 100));
              const effectiveP = it.quantity > 0 ? roundMoney((it.quantity * listP - lineDisc) / it.quantity) : listP;

              return {
                id: `row-${idx}-${Date.now()}`,
                itemId: it.item_id,
                code: it.item_code || '',
                name: it.item_name || '',
                unitId: it.unit_id,
                unitSymbol: it.unit_symbol || 'Pcs',
                stock: it.quantity,
                quantity: it.quantity,
                listPrice: listP,
                discountType: discType,
                discountValue: discVal,
                lineDiscountAmount: lineDisc,
                effectiveUnitPrice: effectiveP,
                lineTotal: it.line_total
              };
            })
          );
        }
        setSuccessToast(`Purchase #${pur.purchase_number} loaded! Ready to edit.`);
        setTimeout(() => setSuccessToast(null), 4000);
      } else {
        setError(res.error || `Purchase '${q}' not found.`);
      }
    } catch (err: any) {
      setError(err.message || `Failed to find purchase '${q}'.`);
    } finally {
      setLookupLoading(false);
    }
  };

  function createNewEmptyRow(): PurchaseLineItem {
    const pcsUnit = units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
    return {
      id: `row-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      itemId: 0,
      code: '',
      name: '',
      unitId: pcsUnit?.id || units[0]?.id || 1,
      unitSymbol: pcsUnit?.symbol || units[0]?.symbol || 'Pcs',
      stock: 0,
      quantity: 1,
      listPrice: 0,
      discountType: '%',
      discountValue: 0,
      lineDiscountAmount: 0,
      effectiveUnitPrice: 0,
      lineTotal: 0
    };
  }

  // Unified mode and fiscal year lifecycle initialization
  useEffect(() => {
    if (mode === 'edit' && editPurchaseId) {
      loadExistingPurchase(editPurchaseId);
    } else if (mode === 'add') {
      // 1. Check if a preserved draft exists in sessionStorage
      const savedDraftRaw = sessionStorage.getItem('rsm_purchase_draft');
      if (savedDraftRaw) {
        try {
          const draft = JSON.parse(savedDraftRaw);
          if (draft && draft.mode !== 'edit') {
            if (draft.purchaseNumber) setPurchaseNumber(draft.purchaseNumber);
            if (draft.supplierBillNo) setSupplierBillNo(draft.supplierBillNo);
            if (draft.supplierBillDate) setSupplierBillDate(draft.supplierBillDate);
            if (draft.dateAd) setDateAd(draft.dateAd);
            if (draft.dateBs) setDateBs(draft.dateBs);
            if (draft.narration) setNarration(draft.narration);
            if (draft.totalDiscountType) setTotalDiscountType(draft.totalDiscountType);
            if (draft.totalDiscountValue !== undefined) setTotalDiscountValue(draft.totalDiscountValue);

            let restoredRows: PurchaseLineItem[] = Array.isArray(draft.rows) && draft.rows.length > 0
              ? [...draft.rows]
              : [createNewEmptyRow()];

            // Check if an item was just created from ItemEntryPage
            const createdItemRaw = sessionStorage.getItem('rsm_last_created_item');
            if (createdItemRaw) {
              const newItem = JSON.parse(createdItemRaw);
              sessionStorage.removeItem('rsm_last_created_item');

              const tRow = draft.targetRow !== undefined && draft.targetRow !== null ? draft.targetRow : restoredRows.length - 1;
              const buyPrice = newItem.purchase_price || newItem.mrp || 0;
              const defaultDisc = newItem.default_purchase_discount_percent ?? newItem.default_purchase_discount_pct ?? 25;
              const qty = 1;
              const lineDiscountAmount = roundMoney(qty * buyPrice * (defaultDisc / 100));
              const effectiveUnitPrice = roundMoney(buyPrice * (1 - defaultDisc / 100));
              const lineTotal = roundMoney(qty * effectiveUnitPrice);

              const newRowData: PurchaseLineItem = {
                id: `row-${Date.now()}`,
                itemId: newItem.id,
                code: newItem.code,
                name: newItem.name,
                unitId: newItem.unit_id || 1,
                unitSymbol: newItem.unit_symbol || 'Pcs',
                stock: newItem.currentStock || 0,
                quantity: qty,
                listPrice: buyPrice,
                discountType: '%',
                discountValue: defaultDisc,
                lineDiscountAmount,
                effectiveUnitPrice,
                lineTotal
              };

              if (tRow >= 0 && tRow < restoredRows.length) {
                restoredRows[tRow] = newRowData;
              } else {
                restoredRows.push(newRowData);
              }

              // Also ensure newItem is in allItems state list so Combobox can display it immediately
              setAllItems((prev) => [newItem, ...prev.filter((i) => i.id !== newItem.id)]);
            }

            setRows(restoredRows);

            // Check if an account was just created from AccountEntryPage
            const createdAccountRaw = sessionStorage.getItem('rsm_last_created_account');
            if (createdAccountRaw) {
              const newAccount = JSON.parse(createdAccountRaw);
              sessionStorage.removeItem('rsm_last_created_account');
              setSupplierId(newAccount.id);
              setSuppliers((prev) => [newAccount, ...prev.filter((s) => s.id !== newAccount.id)]);
            } else if (draft.supplierId) {
              setSupplierId(draft.supplierId);
            }

            isInitializedRef.current = true;
            return; // Successfully restored! Do not reset or re-fetch sequence
          }
        } catch (e) {
          console.error('Failed to parse purchase draft', e);
        }
      }

      // 2. Fresh new purchase voucher initialization
      fetchNextPurchaseNumber();
      setSupplierBillNo('');
      setSupplierBillDate('');

      const tPair = getTodayDatePair();
      let initAd = tPair.ad;
      let initBs = tPair.bs;
      if (activeFiscalYear) {
        if (initAd < activeFiscalYear.start_date_ad) {
          initAd = activeFiscalYear.start_date_ad;
          initBs = activeFiscalYear.start_date_bs;
        } else if (initAd > activeFiscalYear.end_date_ad) {
          initAd = activeFiscalYear.end_date_ad;
          initBs = activeFiscalYear.end_date_bs;
        }
      }
      setDateAd(initAd);
      setDateBs(initBs);

      setSupplierId(0);
      setNarration('');
      setTotalDiscountType('%');
      setTotalDiscountValue(0);
      setRows([createNewEmptyRow()]);
      setError(null);
      isInitializedRef.current = true;
    }
  }, [mode, editPurchaseId, activeFiscalYear]);

  // Continuous auto-save draft in Add mode
  useEffect(() => {
    if (mode === 'add' && isInitializedRef.current) {
      const hasContent = Boolean(purchaseNumber || supplierBillNo || supplierId || rows.some((r) => r.itemId > 0 || r.quantity > 1 || r.listPrice > 0 || r.name));
      if (hasContent) {
        const draft = {
          purchaseNumber,
          supplierBillNo,
          supplierBillDate,
          dateAd,
          dateBs,
          supplierId,
          narration,
          totalDiscountType,
          totalDiscountValue,
          rows,
          mode: 'add',
          editPurchaseId: null,
          targetRow: targetItemRowIdx
        };
        sessionStorage.setItem('rsm_purchase_draft', JSON.stringify(draft));
      }
    }
  }, [mode, purchaseNumber, supplierBillNo, supplierBillDate, dateAd, dateBs, supplierId, narration, totalDiscountType, totalDiscountValue, rows, targetItemRowIdx]);

  // Load supplier balance
  useEffect(() => {
    if (!supplierId || Number(supplierId) <= 0 || !activeFiscalYear) {
      setSupplierBalance(null);
      return;
    }

    // If suppliers are loaded and this ID does not exist in the database, clear it
    if (suppliers.length > 0 && !suppliers.some((s) => s.id === Number(supplierId))) {
      setSupplierId(0);
      setSupplierBalance(null);
      try {
        const rawDraft = sessionStorage.getItem('rsm_purchase_draft');
        if (rawDraft) {
          const d = JSON.parse(rawDraft);
          delete d.supplierId;
          sessionStorage.setItem('rsm_purchase_draft', JSON.stringify(d));
        }
      } catch {}
      return;
    }

    api.get(`/accounts/${supplierId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setSupplierBalance({
            balance: res.account.currentBalance || 0,
            type: res.account.currentBalanceType || 'CR'
          });
        }
      })
      .catch(() => setSupplierBalance(null));
  }, [supplierId, activeFiscalYear, suppliers]);

  const handleSelectRowItem = (rowIndex: number, item: Item) => {
    const listPrice = item.purchase_price && item.purchase_price > 0 ? item.purchase_price : item.mrp;
    const defaultDisc = item.default_purchase_discount_percent ?? item.default_purchase_discount_pct ?? 0;
    const qty = rows[rowIndex].quantity > 0 ? rows[rowIndex].quantity : 1;
    const lineDiscountAmount = roundMoney(qty * listPrice * (defaultDisc / 100));
    const effectiveUnitPrice = roundMoney(listPrice * (1 - defaultDisc / 100));
    const lineTotal = roundMoney(qty * effectiveUnitPrice);

    const pcsUnit = units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
    const updated = [...rows];
    updated[rowIndex] = {
      ...updated[rowIndex],
      itemId: item.id,
      code: item.code,
      name: item.name,
      unitId: item.unit_id || pcsUnit?.id || units[0]?.id || 1,
      unitSymbol: item.unit_symbol || pcsUnit?.symbol || units[0]?.symbol || 'Pcs',
      stock: item.currentStock || 0,
      quantity: qty,
      listPrice,
      discountType: '%',
      discountValue: defaultDisc,
      lineDiscountAmount,
      effectiveUnitPrice,
      lineTotal
    };

    setRows(updated);
  };

  const scanItemOptions: BillScanItemOption[] = useMemo(
    () =>
      allItems.map((item) => ({
        id: item.id,
        name: item.name,
        code: item.code,
        unitId: item.unit_id || null,
        unitSymbol: item.unit_symbol || null,
        rate: item.purchase_price && item.purchase_price > 0 ? item.purchase_price : item.mrp,
      })),
    [allItems]
  );

  const scanPartyOptions: BillScanPartyOption[] = useMemo(
    () =>
      suppliers.map((supplier) => ({
        id: supplier.id,
        name: supplier.name,
        address: supplier.address,
        phone: supplier.phone,
        pan: supplier.pan_number,
      })),
    [suppliers]
  );

  const handleApplyScannedBill = (bill: ScannedBill) => {
    if (bill.partyId) setSupplierId(bill.partyId);
    if (bill.billNo) setSupplierBillNo(bill.billNo);

    if (bill.dateAd) {
      setDateAd(bill.dateAd);
      setSupplierBillDate(bill.dateAd);
      try {
        setDateBs(adToBs(bill.dateAd));
      } catch {
        // Keep the existing BS date if conversion fails.
      }
    }

    const pcsUnit = units.find(
      (u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece')
    );

    const mappedRows: PurchaseLineItem[] = bill.items.map((line, index) => {
      const master = allItems.find((item) => item.id === line.itemId);
      const quantity = line.quantity > 0 ? line.quantity : 1;
      const listPrice =
        line.rate > 0 ? line.rate : master?.purchase_price || master?.mrp || 0;
      const discountPct =
        line.discountPct > 0
          ? line.discountPct
          : line.grossAmount > 0
          ? roundMoney((line.discountAmount / line.grossAmount) * 100)
          : 0;
      const gross = roundMoney(quantity * listPrice);
      const lineDiscountAmount = roundMoney(gross * (discountPct / 100));
      const lineTotal =
        line.netAmount > 0 ? roundMoney(line.netAmount) : roundMoney(gross - lineDiscountAmount);
      const effectiveUnitPrice = quantity > 0 ? roundMoney(lineTotal / quantity) : listPrice;

      return {
        id: `scan-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: line.itemId || 0,
        code: line.code || master?.code || '',
        name: line.name || master?.name || line.rawName || '',
        unitId: line.unitId || master?.unit_id || pcsUnit?.id || units[0]?.id || 1,
        unitSymbol: line.unitSymbol || master?.unit_symbol || pcsUnit?.symbol || 'Pcs',
        stock: master?.currentStock || 0,
        quantity,
        listPrice,
        discountType: '%',
        discountValue: discountPct,
        lineDiscountAmount,
        effectiveUnitPrice,
        lineTotal,
      };
    });

    // Only apply a bill-level discount when the bill did NOT print line discounts.
    // Otherwise the trade discount is already inside the line net amounts.
    if (bill.discountMode === 'INVOICE' && bill.tradeDiscount > 0) {
      setTotalDiscountType('NPR');
      setTotalDiscountValue(roundMoney(bill.tradeDiscount));
    } else {
      setTotalDiscountType('%');
      setTotalDiscountValue(0);
    }

    setRows(mappedRows.length > 0 ? mappedRows : [createNewEmptyRow()]);

    const unmatched = bill.items.filter((line) => !line.itemId).length;
    if (unmatched > 0) {
      showPopupAlert(
        `${unmatched} scanned item(s) are not matched to a catalog item yet. Pick the item before saving.`,
        'Review scanned items',
        'warning'
      );
    } else {
      showPopupAlert(
        `Filled ${mappedRows.length} item(s) from the bill. Check the amounts and save.`,
        'Bill scanned',
        'success'
      );
    }
  };

  const updateRow = (index: number, partial: Partial<PurchaseLineItem>) => {
    setRows((prev) => {
      const updated = [...prev];
      const cur = { ...updated[index], ...partial };

      const qty = parseFloat(String(cur.quantity)) || 0;
      const price = parseFloat(String(cur.listPrice)) || 0;
      const discVal = parseFloat(String(cur.discountValue)) || 0;

      const gross = roundMoney(qty * price);
      let discAmt = 0;
      if (cur.discountType === '%') {
        discAmt = roundMoney(gross * (Math.min(100, Math.max(0, discVal)) / 100));
      } else {
        discAmt = roundMoney(Math.min(gross, Math.max(0, discVal)));
      }

      cur.lineDiscountAmount = discAmt;
      cur.lineTotal = roundMoney(gross - discAmt);
      cur.effectiveUnitPrice = qty > 0 ? roundMoney(cur.lineTotal / qty) : price;

      updated[index] = cur;
      return updated;
    });
  };

  const addRow = () => {
    setRows((prev) => {
      const nextIdx = prev.length;
      setTimeout(() => {
        const container = document.querySelector('[data-form-container="true"]');
        if (container) {
          const itemInputs = container.querySelectorAll<HTMLInputElement>('input[data-item-input="true"]');
          if (itemInputs[nextIdx]) {
            itemInputs[nextIdx].focus();
          }
        }
      }, 50);
      return [...prev, createNewEmptyRow()];
    });
  };

  const handleResetForm = async () => {
    if (rows.some((r) => r.itemId > 0) || supplierId > 0) {
      const confirmed = await confirm({
        title: 'Reset this purchase voucher?',
        message: 'All unsaved details and line items will be cleared.',
        confirmLabel: 'Reset form',
        cancelLabel: 'Keep editing',
        tone: 'warning',
      });
      if (!confirmed) return;
    }
    sessionStorage.removeItem('rsm_purchase_draft');
    fetchNextPurchaseNumber();
    setSupplierBillNo('');
    setSupplierBillDate('');

    const tPair = getTodayDatePair();
    let initAd = tPair.ad;
    let initBs = tPair.bs;
    if (activeFiscalYear) {
      if (initAd < activeFiscalYear.start_date_ad) {
        initAd = activeFiscalYear.start_date_ad;
        initBs = activeFiscalYear.start_date_bs;
      } else if (initAd > activeFiscalYear.end_date_ad) {
        initAd = activeFiscalYear.end_date_ad;
        initBs = activeFiscalYear.end_date_bs;
      }
    }
    setDateAd(initAd);
    setDateBs(initBs);

    setSupplierId(0);
    setNarration('');
    setTotalDiscountType('%');
    setTotalDiscountValue(0);
    setRows([createNewEmptyRow()]);
    setError(null);
    setSuccessToast('New purchase voucher initialized.');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const removeRow = (index: number) => {
    if (rows.length === 1) {
      setRows([createNewEmptyRow()]);
      return;
    }
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const grossSubtotal = roundMoney(rows.reduce((sum, r) => sum + roundMoney(r.quantity * r.listPrice), 0));
  const totalLineDiscount = roundMoney(rows.reduce((sum, r) => sum + r.lineDiscountAmount, 0));
  const netBeforeTotalDiscount = roundMoney(grossSubtotal - totalLineDiscount);

  let calculatedInvoiceDiscountAmount = 0;
  if (totalDiscountType === '%') {
    calculatedInvoiceDiscountAmount = roundMoney(netBeforeTotalDiscount * (Math.min(100, Math.max(0, totalDiscountValue)) / 100));
  } else {
    calculatedInvoiceDiscountAmount = roundMoney(Math.min(netBeforeTotalDiscount, Math.max(0, totalDiscountValue)));
  }

  const rawTotal = roundMoney(netBeforeTotalDiscount - calculatedInvoiceDiscountAmount);
  const grandTotal = Math.round(rawTotal);
  const roundingAdjustment = roundMoney(grandTotal - rawTotal);

  const handleInitiateSave = () => {
    setError(null);

    if (!supplierId) {
      showPopupAlert('Please select or add a Supplier / Publisher before saving.', 'Supplier Required');
      setError('Please select or add a Supplier / Publisher.');
      return;
    }

    const validRows = rows.filter((r) => r.itemId > 0 && r.quantity > 0);
    if (validRows.length === 0) {
      showPopupAlert('Please add at least one line item with a valid quantity.', 'Item Required');
      setError('Please add at least one line item with valid quantity.');
      return;
    }

    setPaymentModalOpen(true);
  };

  const handleConfirmSettlementAndSave = async (settlementData: PaymentSettlementData) => {
    setSaving(true);
    setError(null);

    const validRows = rows.filter((r) => r.itemId > 0 && r.quantity > 0);

    const payload = {
      fiscalYearId: activeFiscalYear?.id,
      purchaseNumber: purchaseNumber.trim() || undefined,
      supplierBillNo: supplierBillNo.trim() || null,
      supplierBillDate: supplierBillDate.trim() || null,
      dateBs,
      dateAd,
      supplierAccountId: Number(supplierId),
      paymentMode: settlementData.paymentMode,
      settlementAccountId: settlementData.settlementAccountId || null,
      paidAmount: settlementData.paidAmount,
      narration: narration.trim() || null,
      invoiceDiscountPct: totalDiscountType === '%' ? totalDiscountValue : 0,
      invoiceDiscountAmount: calculatedInvoiceDiscountAmount,
      chequeNumber: settlementData.chequeNumber,
      chequeBank: settlementData.chequeBank,
      chequeDateBs: settlementData.chequeDateBs,
      chequeDateAd: settlementData.chequeDateAd,
      status: 'POSTED',
      items: validRows.map((r) => ({
        itemId: r.itemId,
        unitId: r.unitId,
        quantity: r.quantity,
        listPrice: r.listPrice,
        discountPct: r.discountType === '%' ? r.discountValue : 0,
        discountAmount: r.lineDiscountAmount,
        taxCategory: 'EXEMPT',
        vatAmount: 0
      }))
    };

    try {
      let res: any;
      const targetEditId = currentEditingPurchaseId || editPurchaseId;
      if (mode === 'edit' && targetEditId) {
        res = await api.put(`/purchases/${targetEditId}`, payload);
      } else {
        res = await api.post('/purchases', payload);
      }

      if (res.success) {
        sessionStorage.removeItem('rsm_purchase_draft');
        setPaymentModalOpen(false);
        setSuccessToast(`Purchase bill #${purchaseNumber} saved successfully! Ready for next entry.`);
        setTimeout(() => setSuccessToast(null), 3000);
        window.dispatchEvent(new CustomEvent('rsm-data-updated'));
        resetFormForNextPurchase();
      } else {
        setError(res.error || 'Failed to save purchase invoice.');
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving purchase bill.');
    } finally {
      setSaving(false);
    }
  };

  const resetFormForNextPurchase = () => {
    sessionStorage.removeItem('rsm_purchase_draft');
    fetchNextPurchaseNumber();
    setSupplierBillNo('');
    setSupplierBillDate('');

    const tPair = getTodayDatePair();
    let initAd = tPair.ad;
    let initBs = tPair.bs;
    if (activeFiscalYear) {
      if (initAd < activeFiscalYear.start_date_ad) {
        initAd = activeFiscalYear.start_date_ad;
        initBs = activeFiscalYear.start_date_bs;
      } else if (initAd > activeFiscalYear.end_date_ad) {
        initAd = activeFiscalYear.end_date_ad;
        initBs = activeFiscalYear.end_date_bs;
      }
    }
    setDateAd(initAd);
    setDateBs(initBs);

    setSupplierId(0);
    setNarration('');
    setTotalDiscountType('%');
    setTotalDiscountValue(0);
    setRows([createNewEmptyRow()]);
    setError(null);
  };

  const supplierOptions: ComboboxOption[] = suppliers.map((s) => ({
    id: s.id,
    label: s.address?.trim() ? `${s.name} (${s.address.trim()})` : s.name,
    subLabel: [s.phone, s.address].filter(Boolean).join(' • '),
    badge: s.pan_number ? `PAN: ${s.pan_number}` : undefined,
    badgeColor: 'bg-amber-50 text-amber-800 border border-amber-200',
    raw: s
  }));

  const itemOptions: ComboboxOption[] = allItems.map((itm) => ({
    id: itm.id,
    label: `[${itm.code}] ${itm.name}`,
    subLabel: `Stock: ${itm.currentStock || 0} ${itm.unit_symbol || 'Pcs'} • Buy: NPR ${itm.purchase_price || 0}`,
    badge: `NPR ${itm.purchase_price || itm.mrp}`,
    badgeColor: 'bg-blue-50 text-blue-800 border border-blue-200',
    raw: itm
  }));

  return (
    <div className="space-y-4">
      {/* Module Header & View Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-blue-600" />
              <span>{mode === 'add' ? 'PURCHASE VOUCHER ENTRY / खरिद भौचर प्रविष्टि' : `Modify Purchase #${purchaseNumber}`}</span>
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-white tracking-wider uppercase">
              Inward Stock & Payable
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-sans">
            Fiscal Year: <strong className="text-slate-800">{activeFiscalYear?.name || 'Current'}</strong> | Series: MAIN | Perpetual Stock Valuation
          </p>
        </div>

        {/* 3 Dedicated View Tabs: Add, Modify, List */}
        <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('purchases-add')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              mode === 'add' ? 'bg-white text-blue-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Purchase</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('purchases-edit')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              mode === 'edit' ? 'bg-white text-blue-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Edit className="w-3.5 h-3.5" />
            <span>Modify / Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('purchases-list')}
            className="px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 text-slate-600 hover:text-slate-900"
          >
            <List className="w-3.5 h-3.5" />
            <span>Purchases List</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2 shadow-2xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* If in edit mode and NO purchase voucher loaded yet, ONLY show the voucher number entry box! */}
      {mode === 'edit' && !currentEditingPurchaseId ? (
        <div className="bg-white border border-slate-300 rounded-xl p-8 max-w-lg mx-auto shadow-sm space-y-4 my-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
              <Edit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Modify Purchase Voucher</h3>
              <p className="text-xs text-slate-500">Enter the purchase voucher or supplier bill number to edit</p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                Purchase Voucher Number <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  value={lookupPurchaseNumber}
                  onChange={(e) => setLookupPurchaseNumber(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupAndLoadPurchase();
                    }
                  }}
                  placeholder="e.g. PUR-2082-0001 or 1"
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-hidden"
                />
              </div>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Type voucher number and press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono font-bold">Enter</kbd> to load
              </span>
            </div>

            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={() => onNavigate('purchases-list')}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel / View Purchases List
              </button>

              <button
                type="button"
                onClick={() => handleLookupAndLoadPurchase()}
                disabled={lookupLoading || !lookupPurchaseNumber.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lookupLoading ? 'Loading...' : 'Load Voucher for Edit'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {mode === 'edit' && currentEditingPurchaseId && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between text-xs text-blue-900 shadow-2xs mb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>Modifying Purchase Voucher: <strong className="font-mono text-slate-900">#{purchaseNumber}</strong></span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentEditingPurchaseId(null);
                  setLookupPurchaseNumber('');
                }}
                className="px-3 py-1 bg-white hover:bg-blue-100 border border-blue-300 text-blue-800 font-semibold rounded text-xs transition-colors cursor-pointer"
              >
                Load Different Voucher
              </button>
            </div>
          )}

          {/* Purchase Document Card with Noticeable Background */}
          <div data-form-container="true" className="bg-slate-100/90 border border-slate-300 rounded-lg shadow-sm overflow-hidden">
            {/* Header Particulars - All in a Straight Line */}
            <div className="p-4 bg-slate-200/70 border-b border-slate-300 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
              {/* 1. Purchase Document Number */}
              <div>
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
                    Purchase Ref No / खरिद नं. <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-mono">Auto</span>
                </div>
                <input
                  type="text"
                  required
                  value={purchaseNumber}
                  onChange={(e) => setPurchaseNumber(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusNextFormField(e.currentTarget);
                    }
                  }}
                  placeholder="PUR-2082-0001"
                  className="w-full h-9 px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono font-bold text-slate-900 bg-white shadow-2xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* 2. Supplier Bill / Chalani Number */}
              <div>
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
                    Publisher Bill No / बिल नं.
                  </label>
                </div>
                <input
                  type="text"
                  value={supplierBillNo}
                  onChange={(e) => setSupplierBillNo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusNextFormField(e.currentTarget);
                    }
                  }}
                  placeholder="e.g. EKTA-10492"
                  className="w-full h-9 px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono text-slate-900 bg-white shadow-2xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* 3. Date Picker */}
              <div>
                <DatePickerBS
                  label="Purchase Date / मिति"
                  valueAd={dateAd}
                  valueBs={dateBs}
                  onChange={(ad, bs) => {
                    setDateAd(ad);
                    setDateBs(bs);
                  }}
                  required
                />
              </div>

              {/* 4. Searchable Supplier Combobox */}
              <div>
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
                    Supplier Name / आपूर्तिकर्ता <span className="text-red-500">*</span>
                  </label>
                  {supplierBalance && (
                    <span className="text-[10px] font-mono shrink-0 ml-1">
                      <strong className={supplierBalance.type === 'CR' ? 'text-rose-700' : 'text-blue-700'}>
                        NPR {supplierBalance.balance.toLocaleString('en-US', { minimumFractionDigits: 0 })} {supplierBalance.type}
                      </strong>
                    </span>
                  )}
                </div>
                <SearchableCombobox
                  options={supplierOptions}
                  value={supplierId}
                  onChange={(val) => setSupplierId(Number(val))}
                  placeholder="Type supplier or publisher name..."
                  onAddNew={handleAddNewSupplierRedirect}
                  addNewText="Add Supplier"
                />
              </div>
            </div>

        {/* Interactive Item Table */}
        <div className="overflow-x-auto bg-white -mx-3 sm:mx-0">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead>
              <tr className="bg-slate-800 text-white font-bold text-[11px] uppercase tracking-wider border-b border-slate-700">
                <th className="px-3 py-2.5 w-10 text-center">#</th>
                <th className="px-3 py-2.5 min-w-[280px]">Particulars / Book Title (सामान विवरण)</th>
                <th className="px-3 py-2.5 text-center w-20">Stock</th>
                <th className="px-3 py-2.5 text-right w-24">Qty</th>
                <th className="px-3 py-2.5 text-center w-20">Unit</th>
                <th className="px-3 py-2.5 text-right w-28">Purchase Rate (रु)</th>
                <th className="px-3 py-2.5 text-right w-36">Disc (% / रु)</th>
                <th className="px-3 py-2.5 text-right w-32 font-bold text-white">Line Total (रु)</th>
                <th className="px-3 py-2.5 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans">
              {rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-3 py-2 text-center text-slate-500 font-bold font-mono">{idx + 1}</td>

                  {/* Autocomplete Searchable Item */}
                  <td className="px-3 py-2">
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
                          handleSelectRowItem(idx, opt.raw);
                        } else {
                          updateRow(idx, { itemId: 0, name: '', listPrice: 0, lineTotal: 0 });
                        }
                      }}
                      placeholder="Type book title or stationery SKU..."
                      onAddNew={() => handleAddNewItemRedirect(idx)}
                      addNewText="Add Item"
                      inputProps={{ 'data-item-input': 'true' } as any}
                    />
                  </td>

                  {/* Current Stock */}
                  <td className="px-3 py-2 text-center text-[11px]">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium tabular-nums bg-slate-100 text-slate-700">
                      {row.stock}
                    </span>
                  </td>

                  {/* Quantity */}
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={row.quantity || ''}
                      onChange={(e) => updateRow(idx, { quantity: parseFloat(e.target.value) || 0 })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextFormField(e.currentTarget);
                        }
                      }}
                      className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-semibold tabular-nums bg-white focus:ring-1 focus:ring-blue-500"
                    />
                  </td>

                  {/* Unit */}
                  <td className="px-3 py-2 text-center">
                    <select
                      value={row.unitId}
                      onChange={(e) => {
                        const u = units.find((un) => un.id === Number(e.target.value));
                        updateRow(idx, { unitId: Number(e.target.value), unitSymbol: u?.symbol || 'Pcs' });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextFormField(e.currentTarget);
                        }
                      }}
                      className="w-16 px-1.5 py-1 text-xs border border-slate-200 rounded bg-white text-slate-700"
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.symbol}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Purchase Rate */}
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.listPrice || ''}
                      onChange={(e) => updateRow(idx, { listPrice: parseFloat(e.target.value) || 0 })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          focusNextFormField(e.currentTarget);
                        }
                      }}
                      className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded tabular-nums font-medium bg-white focus:ring-1 focus:ring-blue-500"
                    />
                  </td>

                  {/* Discount */}
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={row.discountValue || ''}
                        onChange={(e) => updateRow(idx, { discountValue: parseFloat(e.target.value) || 0 })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (idx === rows.length - 1 && row.itemId > 0) {
                              addRow();
                            } else {
                              focusNextFormField(e.currentTarget);
                            }
                          }
                        }}
                        placeholder="0"
                        className="w-16 px-1.5 py-1 text-right text-xs border border-slate-300 rounded tabular-nums font-medium bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(idx, { discountType: row.discountType === '%' ? 'NPR' : '%' })
                        }
                        className="px-1.5 py-1 text-[10px] font-bold rounded border bg-blue-50 text-blue-700 border-blue-300"
                      >
                        {row.discountType}
                      </button>
                    </div>
                  </td>

                  {/* Line Total */}
                  <td className="px-3 py-2 text-right font-bold text-slate-900 text-sm tabular-nums">
                    {row.lineTotal.toFixed(2)}
                  </td>

                  {/* Delete */}
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Row Button */}
        <div className="p-3 bg-slate-50/50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row to Bill</span>
          </button>
          <span className="text-[11px] text-slate-400 font-sans">
            Total Line Items: <strong className="text-slate-700">{rows.filter((r) => r.itemId > 0).length}</strong>
          </span>
        </div>

        {/* Downside Summary */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-6 space-y-2">
            <label className="block text-xs font-medium text-slate-700">Remarks / Supplier Notes</label>
            <textarea
              rows={2}
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              placeholder="Publisher terms, parcel consignment number, or delivery receipt notes..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md resize-none bg-white"
            />
          </div>

          <div className="md:col-span-6 bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-600">
              <span>Gross Subtotal:</span>
              <span>NPR {grossSubtotal.toFixed(2)}</span>
            </div>

            {totalLineDiscount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Line Discounts:</span>
                <span className="text-rose-600">- NPR {totalLineDiscount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-slate-800 pt-1 border-t border-slate-200">
              <div className="flex items-center gap-1 font-sans">
                <span className="font-semibold text-slate-700">Special Supplier Discount:</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={totalDiscountValue || ''}
                  onChange={(e) => setTotalDiscountValue(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-16 px-1.5 py-0.5 text-right text-xs border border-slate-300 rounded font-mono bg-white ml-1"
                />
                <button
                  type="button"
                  onClick={() => setTotalDiscountType(totalDiscountType === '%' ? 'NPR' : '%')}
                  className="px-1.5 py-0.5 text-[10px] font-bold rounded border bg-blue-50 text-blue-700 border-blue-300"
                >
                  {totalDiscountType}
                </button>
              </div>
              <span className="text-rose-600 font-semibold font-mono">
                - NPR {calculatedInvoiceDiscountAmount.toFixed(2)}
              </span>
            </div>

            <div className="flex justify-between text-slate-500 text-[11px] pt-1 border-t border-slate-100">
              <span>Round Off:</span>
              <span>{roundingAdjustment >= 0 ? `+${roundingAdjustment.toFixed(2)}` : roundingAdjustment.toFixed(2)}</span>
            </div>

            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t-2 border-slate-800">
              <span>Total Payable:</span>
              <span className="text-lg text-blue-700">
                NPR {grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="p-3 sm:p-4 bg-slate-100 border-t border-slate-300 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 shadow-2xs transition-colors hover:bg-indigo-100"
              title="Read a supplier bill photo and fill this form"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>Scan Bill</span>
            </button>

            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
              title="Clear current inputs and start fresh purchase voucher"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Reset / New Form</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('purchases-list')}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            >
              Cancel / Back to List
            </button>
          </div>

          <button
            type="button"
            data-save-button="true"
            disabled={saving}
            onClick={handleInitiateSave}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-sm ring-2 ring-blue-600 ring-offset-2 transition-all hover:bg-blue-700 focus:scale-[1.01] focus:outline-hidden focus:ring-4 focus:ring-blue-500/50 disabled:opacity-50 sm:w-auto sm:self-end"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Post & Save Purchase [Ctrl+S]'}</span>
          </button>
        </div>
      </div>
      </>
      )}

      <BillScanModal
        isOpen={scanOpen}
        onClose={() => setScanOpen(false)}
        kind="purchase"
        items={scanItemOptions}
        parties={scanPartyOptions}
        hasExistingData={rows.some((row) => row.itemId > 0 || Boolean(row.name))}
        onApply={handleApplyScannedBill}
        onItemCreated={(item) =>
          setAllItems((previous) =>
            previous.some((entry) => entry.id === item.id) ? previous : [...previous, item]
          )
        }
        onPartyCreated={(account) =>
          setSuppliers((previous) =>
            previous.some((entry) => entry.id === account.id) ? previous : [...previous, account]
          )
        }
      />

      <PaymentSettlementModal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={handleConfirmSettlementAndSave}
        totalAmount={grandTotal}
        partyName={suppliers.find((s) => s.id === supplierId)?.name || 'Supplier'}
        cashBankAccounts={cashBankAccounts}
        saving={saving}
      />
    </div>
  );
};
