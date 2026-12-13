import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { roundMoney } from '../../services/accounting';
import { Account, Item, Unit, SalesInvoice } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { PaymentSettlementModal, PaymentSettlementData } from '../../components/PaymentSettlementModal';
import { PrintPromptModal } from '../../components/PrintPromptModal';
import { PaymentQRModal } from '../../components/PaymentQRModal';
import { PaymentProviderPickerModal } from '../../components/PaymentProviderPickerModal';
import { BillScanModal } from '../../components/BillScanModal';
import { BillScanItemOption, BillScanPartyOption, ScannedBill } from '../../services/billScan';
import { parsePaymentProviders, PaymentProviderConfig } from '../../services/fonepayQr';
import { PrintInvoice } from './PrintInvoice';
import { getTodayDatePair, adToBs } from '../../services/dateUtils';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { handleFormEnterKeyDown, focusNextFormField } from '../../utils/keyboardNavigation';
import {
  ShoppingBag,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Printer,
  Edit,
  List,
  Settings,
  HelpCircle,
  Search,
  QrCode,
  Wallet,
  ScanLine
} from 'lucide-react';

export interface SalesLineItem {
  id: string; // unique client key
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

interface SalesEntryProps {
  mode: 'add' | 'edit';
  editInvoiceId?: number | null;
  onNavigate: (nav: any, extraParams?: any) => void;
}

export const SalesEntry: React.FC<SalesEntryProps> = ({
  mode,
  editInvoiceId,
  onNavigate
}) => {
  const { activeFiscalYear, datePreference, settings, refreshMe } = useAuth();
  const { confirm } = useConfirm();

  // Invoice Header State
  const [currentEditingInvoiceId, setCurrentEditingInvoiceId] = useState<number | null>(editInvoiceId || null);
  const [lookupInvoiceNumber, setLookupInvoiceNumber] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [dateAd, setDateAd] = useState(new Date().toISOString().slice(0, 10));
  const [dateBs, setDateBs] = useState('');
  const [customerId, setCustomerId] = useState<number>(0);
  const [customerBalance, setCustomerBalance] = useState<{ balance: number; type: string } | null>(null);
  const [narration, setNarration] = useState('');

  // Invoice Discount
  const [totalDiscountType, setTotalDiscountType] = useState<'%' | 'NPR'>('%');
  const [totalDiscountValue, setTotalDiscountValue] = useState<number>(0);

  // Line items
  const [rows, setRows] = useState<SalesLineItem[]>([]);

  // Auxiliary data
  const [customers, setCustomers] = useState<Account[]>([]);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);

  // Modals & Popups
  const [targetItemRowIdx, setTargetItemRowIdx] = useState<number | null>(null);
  const isInitializedRef = useRef(false);

  // Draft Persistence across full page creation for Account & Item
  const saveSalesDraft = (targetRow?: number) => {
    const draft = {
      invoiceNumber,
      dateAd,
      dateBs,
      customerId,
      narration,
      totalDiscountType,
      totalDiscountValue,
      rows,
      mode,
      editInvoiceId: currentEditingInvoiceId,
      targetRow: targetRow !== undefined ? targetRow : targetItemRowIdx
    };
    sessionStorage.setItem('rsm_sales_draft', JSON.stringify(draft));
  };

  const handleAddNewCustomerRedirect = () => {
    saveSalesDraft();
    sessionStorage.setItem('rsm_return_nav', mode === 'edit' ? 'sales-edit' : 'sales-add');
    if (currentEditingInvoiceId) {
      sessionStorage.setItem('rsm_return_params', JSON.stringify({ invoiceId: currentEditingInvoiceId }));
    }
    onNavigate('account-add');
  };

  const handleAddNewItemRedirect = (targetIdx: number) => {
    saveSalesDraft(targetIdx);
    sessionStorage.setItem('rsm_return_nav', mode === 'edit' ? 'sales-edit' : 'sales-add');
    if (currentEditingInvoiceId) {
      sessionStorage.setItem('rsm_return_params', JSON.stringify({ invoiceId: currentEditingInvoiceId }));
    }
    onNavigate('item-add');
  };

  // Post-Save Settlement & Print Flow
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [printPromptOpen, setPrintPromptOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [otherPickerOpen, setOtherPickerOpen] = useState(false);
  const [selectedOtherProvider, setSelectedOtherProvider] = useState<PaymentProviderConfig | null>(null);
  const [otherQrOpen, setOtherQrOpen] = useState(false);
  const [savedInvoiceData, setSavedInvoiceData] = useState<any | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  // In-page Print Preview Mode
  const [printPreviewMode, setPrintPreviewMode] = useState(false);

  // Sequence Setting Popover
  const [showSeqSettings, setShowSeqSettings] = useState(false);
  const [seqStartInput, setSeqStartInput] = useState<number>(1);
  const [seqPrefixInput, setSeqPrefixInput] = useState<string>('INV-');

  // Loading & Feedback
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // 1. Load auxiliary data (Customers, Items, Units, Cash accounts)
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
        const custs = accs.filter(
          (a) => a.group_nature === 'ASSET' || a.group_name?.toLowerCase().includes('debtor') || a.group_name?.toLowerCase().includes('customer')
        );
        const resolved = custs.length > 0 ? custs : accs;
        setCustomers((prev) => {
          const fetchedIds = new Set(resolved.map((a) => a.id));
          const additions = prev.filter((a) => !fetchedIds.has(a.id));
          return [...additions, ...resolved];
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

  // 2. Fetch Automated Default Invoice Number (for Add mode)
  const fetchNextInvoiceNumber = async () => {
    if (!activeFiscalYear) return;
    try {
      const res = await api.get(`/sales/next-number?fiscalYearId=${activeFiscalYear.id}`);
      if (res.success && res.nextNumber) {
        setInvoiceNumber(res.nextNumber);
        setSeqStartInput(res.startNumber || 1);
        setSeqPrefixInput(res.prefix || 'INV-');
        // Default invoice date to the last invoice billing date if available, clamped to active fiscal year
        const t = getTodayDatePair();
        let targetAd = t.ad;
        let targetBs = t.bs;

        if (res.lastInvoiceDateBs && res.lastInvoiceDateAd) {
          targetBs = res.lastInvoiceDateBs;
          targetAd = res.lastInvoiceDateAd;
        }

        if (activeFiscalYear) {
          if (targetAd < activeFiscalYear.start_date_ad) {
            targetAd = activeFiscalYear.start_date_ad;
            targetBs = activeFiscalYear.start_date_bs;
          } else if (targetAd > activeFiscalYear.end_date_ad) {
            targetAd = activeFiscalYear.end_date_ad;
            targetBs = activeFiscalYear.end_date_bs;
          }
        }
        setDateBs(targetBs);
        setDateAd(targetAd);
      }
    } catch {
      setInvoiceNumber(`INV-${Date.now().toString().slice(-4)}`);
      const t = getTodayDatePair();
      let targetAd = t.ad;
      let targetBs = t.bs;
      if (activeFiscalYear) {
        if (targetAd < activeFiscalYear.start_date_ad) {
          targetAd = activeFiscalYear.start_date_ad;
          targetBs = activeFiscalYear.start_date_bs;
        } else if (targetAd > activeFiscalYear.end_date_ad) {
          targetAd = activeFiscalYear.end_date_ad;
          targetBs = activeFiscalYear.end_date_bs;
        }
      }
      setDateBs(targetBs);
      setDateAd(targetAd);
    }
  };

  // 3. Load existing invoice if in Edit mode
  const loadExistingInvoice = async (id: number) => {
    setLoading(true);
    setError(null);
    setCurrentEditingInvoiceId(id);
    try {
      const res = await api.get(`/sales/${id}`);
      if (res.success && res.invoice) {
        const inv = res.invoice;
        setInvoiceNumber(inv.invoice_number);
        setLookupInvoiceNumber(inv.invoice_number);
        setDateAd(inv.date_ad);
        setDateBs(inv.date_bs);
        setCustomerId(inv.customer_account_id);
        setNarration(inv.narration || '');

        if (inv.invoice_discount_amount > 0 && inv.invoice_discount_pct === 0) {
          setTotalDiscountType('NPR');
          setTotalDiscountValue(inv.invoice_discount_amount);
        } else {
          setTotalDiscountType('%');
          setTotalDiscountValue(inv.invoice_discount_pct || 0);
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
        setError(res.error || 'Failed to load invoice for editing.');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading invoice.');
    } finally {
      setLoading(false);
    }
  };

  // Lookup invoice by invoice number and load into form
  const handleLookupAndLoadInvoice = async (invNumToSearch?: string) => {
    const q = (invNumToSearch || lookupInvoiceNumber).trim();
    if (!q || !activeFiscalYear) return;
    setLookupLoading(true);
    setError(null);
    try {
      const res = await api.get(`/sales/find-by-number?invoiceNumber=${encodeURIComponent(q)}&fiscalYearId=${activeFiscalYear.id}`);
      if (res.success && res.invoice) {
        setCurrentEditingInvoiceId(res.invoice.id);
        const inv = res.invoice;
        setInvoiceNumber(inv.invoice_number);
        setLookupInvoiceNumber(inv.invoice_number);
        setDateAd(inv.date_ad);
        setDateBs(inv.date_bs);
        setCustomerId(inv.customer_account_id);
        setNarration(inv.narration || '');

        if (inv.invoice_discount_amount > 0 && inv.invoice_discount_pct === 0) {
          setTotalDiscountType('NPR');
          setTotalDiscountValue(inv.invoice_discount_amount);
        } else {
          setTotalDiscountType('%');
          setTotalDiscountValue(inv.invoice_discount_pct || 0);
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
        setSuccessToast(`Sales invoice #${inv.invoice_number} loaded! Ready to edit and post changes.`);
        setTimeout(() => setSuccessToast(null), 4000);
      } else {
        setError(res.error || `Invoice '${q}' not found.`);
      }
    } catch (err: any) {
      setError(err.message || `Failed to find invoice '${q}'.`);
    } finally {
      setLookupLoading(false);
    }
  };

  // Create an initial empty row
  function createNewEmptyRow(): SalesLineItem {
    return {
      id: `row-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      itemId: 0,
      code: '',
      name: '',
      unitId: units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'))?.id || 1,
      unitSymbol: units.find((u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'))?.symbol || 'Pcs',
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
    if (mode === 'edit') {
      if (editInvoiceId) {
        loadExistingInvoice(editInvoiceId);
      }
    } else if (mode === 'add') {
      // 1. Check if a preserved draft exists in sessionStorage
      const savedDraftRaw = sessionStorage.getItem('rsm_sales_draft');
      if (savedDraftRaw) {
        try {
          const draft = JSON.parse(savedDraftRaw);
          if (draft && draft.mode !== 'edit') {
            if (draft.invoiceNumber) setInvoiceNumber(draft.invoiceNumber);
            if (draft.dateAd) setDateAd(draft.dateAd);
            if (draft.dateBs) setDateBs(draft.dateBs);
            if (draft.narration) setNarration(draft.narration);
            if (draft.totalDiscountType) setTotalDiscountType(draft.totalDiscountType);
            if (draft.totalDiscountValue !== undefined) setTotalDiscountValue(draft.totalDiscountValue);

            let restoredRows: SalesLineItem[] = Array.isArray(draft.rows) && draft.rows.length > 0
              ? [...draft.rows]
              : [createNewEmptyRow()];

            // Check if an item was just created from ItemEntryPage
            const createdItemRaw = sessionStorage.getItem('rsm_last_created_item');
            if (createdItemRaw) {
              const newItem = JSON.parse(createdItemRaw);
              sessionStorage.removeItem('rsm_last_created_item');

              const tRow = draft.targetRow !== undefined && draft.targetRow !== null ? draft.targetRow : restoredRows.length - 1;
              const listPrice = newItem.mrp && newItem.mrp > 0 ? newItem.mrp : (newItem.selling_price || 0);
              const defaultDisc = newItem.default_sales_discount_percent ?? newItem.default_sales_discount_pct ?? 15;
              const qty = 1;
              const lineDiscountAmount = roundMoney(qty * listPrice * (defaultDisc / 100));
              const effectiveUnitPrice = roundMoney(listPrice * (1 - defaultDisc / 100));
              const lineTotal = roundMoney(qty * effectiveUnitPrice);

              const newRowData: SalesLineItem = {
                id: `row-${Date.now()}`,
                itemId: newItem.id,
                code: newItem.code,
                name: newItem.name,
                unitId: newItem.unit_id || 1,
                unitSymbol: newItem.unit_symbol || 'Pcs',
                stock: newItem.currentStock || 0,
                quantity: qty,
                listPrice,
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
              setCustomerId(newAccount.id);
              setCustomers((prev) => [newAccount, ...prev.filter((c) => c.id !== newAccount.id)]);
            } else if (draft.customerId) {
              setCustomerId(draft.customerId);
            }

            isInitializedRef.current = true;
            return; // Successfully restored! Do not reset or re-fetch sequence
          }
        } catch (e) {
          console.error('Failed to parse sales draft', e);
        }
      }

      // 2. Fresh new invoice initialization
      fetchNextInvoiceNumber();
      setCustomerId(0);
      setNarration('');
      setTotalDiscountType('%');
      setTotalDiscountValue(0);
      setRows([createNewEmptyRow()]);
      setError(null);
      isInitializedRef.current = true;
    }
  }, [mode, editInvoiceId, activeFiscalYear]);

  // Continuous auto-save draft in Add mode so navigating to other screens never loses data
  useEffect(() => {
    if (mode === 'add' && isInitializedRef.current) {
      const hasContent = Boolean(invoiceNumber || customerId || rows.some((r) => r.itemId > 0 || r.quantity > 1 || r.listPrice > 0 || r.name));
      if (hasContent) {
        const draft = {
          invoiceNumber,
          dateAd,
          dateBs,
          customerId,
          narration,
          totalDiscountType,
          totalDiscountValue,
          rows,
          mode: 'add',
          editInvoiceId: null,
          targetRow: targetItemRowIdx
        };
        sessionStorage.setItem('rsm_sales_draft', JSON.stringify(draft));
      }
    }
  }, [mode, invoiceNumber, dateAd, dateBs, customerId, narration, totalDiscountType, totalDiscountValue, rows, targetItemRowIdx]);

  // Fetch party live balance when customer changes
  useEffect(() => {
    if (!customerId || Number(customerId) <= 0 || !activeFiscalYear) {
      setCustomerBalance(null);
      return;
    }

    // If customers are loaded and this ID does not exist in the database, clear it
    if (customers.length > 0 && !customers.some((c) => c.id === Number(customerId))) {
      setCustomerId(0);
      setCustomerBalance(null);
      try {
        const rawDraft = sessionStorage.getItem('rsm_sales_draft');
        if (rawDraft) {
          const d = JSON.parse(rawDraft);
          delete d.customerId;
          sessionStorage.setItem('rsm_sales_draft', JSON.stringify(d));
        }
      } catch {}
      return;
    }

    api.get(`/accounts/${customerId}?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success && res.account) {
          setCustomerBalance({
            balance: res.account.currentBalance || 0,
            type: res.account.currentBalanceType || 'DR'
          });
        }
      })
      .catch(() => setCustomerBalance(null));
  }, [customerId, activeFiscalYear, customers]);

  // Row operations
  const handleSelectRowItem = (rowIndex: number, item: Item) => {
    const listPrice = item.mrp && item.mrp > 0 ? item.mrp : item.selling_price;
    const defaultDisc = item.default_sales_discount_percent ?? item.default_sales_discount_pct ?? 0;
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
      unitId: item.unit_id || pcsUnit?.id || 1,
      unitSymbol: item.unit_symbol || pcsUnit?.symbol || 'Pcs',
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

    // Focus the quantity input in the same row for fast keyboard entry
    setTimeout(() => {
      const container = document.querySelector('[data-form-container="true"]');
      if (container) {
        const qtyInputs = container.querySelectorAll<HTMLInputElement>('input[type="number"][min="1"]');
        if (qtyInputs[rowIndex]) {
          qtyInputs[rowIndex].focus();
          qtyInputs[rowIndex].select();
        }
      }
    }, 50);
  };

  const scanItemOptions: BillScanItemOption[] = useMemo(
    () =>
      allItems.map((item) => ({
        id: item.id,
        name: item.name,
        code: item.code,
        unitId: item.unit_id || null,
        unitSymbol: item.unit_symbol || null,
        rate: item.mrp && item.mrp > 0 ? item.mrp : item.selling_price,
      })),
    [allItems]
  );

  const scanPartyOptions: BillScanPartyOption[] = useMemo(
    () =>
      customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        address: customer.address,
        phone: customer.phone,
        pan: customer.pan_number,
      })),
    [customers]
  );

  const handleApplyScannedBill = (bill: ScannedBill) => {
    if (bill.partyId) setCustomerId(bill.partyId);

    if (bill.dateAd) {
      setDateAd(bill.dateAd);
      try {
        setDateBs(adToBs(bill.dateAd));
      } catch {
        // Keep the existing BS date if conversion fails.
      }
    }

    if (!narration.trim() && bill.billNo) {
      setNarration(`Scanned from bill ${bill.billNo}`);
    }

    const pcsUnit = units.find(
      (u) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece')
    );

    const mappedRows: SalesLineItem[] = bill.items.map((line, index) => {
      const master = allItems.find((item) => item.id === line.itemId);
      const quantity = line.quantity > 0 ? line.quantity : 1;
      const listPrice = line.rate > 0 ? line.rate : master?.mrp || master?.selling_price || 0;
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

  const updateRow = (index: number, partial: Partial<SalesLineItem>) => {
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
    if (rows.some((r) => r.itemId > 0) || customerId > 0) {
      const confirmed = await confirm({
        title: 'Reset this invoice?',
        message: 'All unsaved details and line items will be cleared.',
        confirmLabel: 'Reset form',
        cancelLabel: 'Keep editing',
        tone: 'warning',
      });
      if (!confirmed) return;
    }
    sessionStorage.removeItem('rsm_sales_draft');
    fetchNextInvoiceNumber();
    setCustomerId(0);
    setNarration('');
    setTotalDiscountType('%');
    setTotalDiscountValue(0);
    setRows([createNewEmptyRow()]);
    setError(null);
    setSuccessToast('New invoice initialized.');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const removeRow = (index: number) => {
    if (rows.length === 1) {
      setRows([createNewEmptyRow()]);
      return;
    }
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  // Calculations: Pure PAN Model (No VAT)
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
  const grandTotal = rawTotal; // Keep decimals (e.g., 10.96) instead of rounding to integer

  const otherPaymentProviders = useMemo(
    () => parsePaymentProviders(settings?.payment_qr_providers),
    [settings?.payment_qr_providers]
  );
  const roundingAdjustment = 0; // No rounding adjustment needed when keeping decimals

  // Validate and Initiate Save
  const handleInitiateSave = () => {
    setError(null);

    if (!customerId) {
      showPopupAlert('Please select or add a Customer / Retailer before saving.', 'Customer Required');
      setError('Please select or add a Customer / Retailer.');
      return;
    }

    const validRows = rows.filter((r) => r.itemId > 0 && r.quantity > 0);
    if (validRows.length === 0) {
      showPopupAlert('Please add at least one book/stationery item with a valid quantity.', 'Item Required');
      setError('Please add at least one item with valid quantity.');
      return;
    }

    // Open Payment Settlement Modal
    setPaymentModalOpen(true);
  };

  // Execute Save with chosen payment settlement
  const handleConfirmSettlementAndSave = async (settlementData: PaymentSettlementData) => {
    setSaving(true);
    setError(null);

    const validRows = rows.filter((r) => r.itemId > 0 && r.quantity > 0);

    const payload = {
      fiscalYearId: activeFiscalYear?.id,
      invoiceNumber: invoiceNumber.trim() || undefined,
      dateBs,
      dateAd,
      customerAccountId: Number(customerId),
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
      const targetEditId = currentEditingInvoiceId || editInvoiceId;
      if (mode === 'edit' && targetEditId) {
        res = await api.put(`/sales/${targetEditId}`, payload);
      } else {
        res = await api.post('/sales', payload);
      }

      if (res.success) {
        window.dispatchEvent(new CustomEvent('rsm-data-updated'));
        const inv = res.invoice;
        setSavedInvoiceData({
          invoice: {
            ...inv,
            customer_name: customers.find((c) => c.id === customerId)?.name,
            customer_phone: customers.find((c) => c.id === customerId)?.phone,
            customer_pan: customers.find((c) => c.id === customerId)?.pan_number
          },
          items: validRows
        });

        setPaymentModalOpen(false);

        // Check print preference
        const behavior = settings?.print_behavior || 'ASK';
        if (behavior === 'AUTO_PRINT') {
          // Trigger Print Preview immediately
          setPrintPreviewMode(true);
        } else if (behavior === 'DO_NOT_PRINT') {
          setSuccessToast(`Invoice #${invoiceNumber} saved successfully! Ready for next entry.`);
          setTimeout(() => setSuccessToast(null), 3000);
          resetFormForNextInvoice();
        } else {
          // Open Print Prompt Dialog
          setPrintPromptOpen(true);
        }
      } else {
        setError(res.error || 'Failed to save sales invoice.');
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving sales invoice.');
    } finally {
      setSaving(false);
    }
  };

  // Reset form to immediately enter the next invoice without going back
  const resetFormForNextInvoice = () => {
    sessionStorage.removeItem('rsm_sales_draft');
    fetchNextInvoiceNumber();
    const t = getTodayDatePair();
    let initAd = t.ad;
    let initBs = t.bs;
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
    setCustomerId(0);
    setNarration('');
    setTotalDiscountType('%');
    setTotalDiscountValue(0);
    setRows([createNewEmptyRow()]);
    setPrintPromptOpen(false);
    setPrintPreviewMode(false);
    setError(null);
  };

  // Update Automated Sequence Starting Number
  const handleSaveSeqSettings = async () => {
    try {
      await api.put('/settings', {
        sales_invoice_prefix: seqPrefixInput.trim() || 'INV-',
        sales_invoice_start_number: seqStartInput || 1
      });
      setShowSeqSettings(false);
      refreshMe();
      fetchNextInvoiceNumber();
      setSuccessToast('Invoice numbering sequence updated!');
      setTimeout(() => setSuccessToast(null), 2500);
    } catch {
      alert('Failed to update invoice numbering settings.');
    }
  };

  // Update Print Behavior
  const handleUpdatePrintBehavior = async (behavior: 'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT') => {
    try {
      await api.put('/settings', { print_behavior: behavior });
      refreshMe();
    } catch {}
  };

  // If currently in Print Preview mode
  if (printPreviewMode && savedInvoiceData) {
    return (
      <PrintInvoice
        invoice={savedInvoiceData.invoice}
        items={savedInvoiceData.items.map((it: any) => ({
          ...it,
          item_name: it.name,
          unit_symbol: it.unitSymbol,
          discount_percent: it.discountType === '%' ? it.discountValue : 0,
          unit_price: it.effectiveUnitPrice
        }))}
        onBack={() => {
          setPrintPreviewMode(false);
          resetFormForNextInvoice();
        }}
      />
    );
  }

  // Combobox options for Customers
  const customerOptions: ComboboxOption[] = customers.map((c) => ({
    id: c.id,
    label: c.address?.trim() ? `${c.name} (${c.address.trim()})` : c.name,
    subLabel: [c.phone, c.address].filter(Boolean).join(' • '),
    badge: c.pan_number ? `PAN: ${c.pan_number}` : undefined,
    badgeColor: 'bg-blue-50 text-blue-700 border border-blue-200',
    raw: c
  }));

  // Combobox options for Items
  const itemOptions: ComboboxOption[] = allItems.map((itm) => ({
    id: itm.id,
    label: `[${itm.code}] ${itm.name}`,
    subLabel: `Stock: ${itm.currentStock || 0} ${itm.unit_symbol || 'Pcs'} • Rate: NPR ${itm.mrp || itm.selling_price}`,
    badge: `NPR ${itm.mrp || itm.selling_price}`,
    badgeColor: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    raw: itm
  }));

  return (
    <div className="space-y-4">
      {/* Header & Sub-Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-rsm-600" />
              <span>{mode === 'add' ? 'TAX INVOICE ENTRY / बिक्री बिल प्रविष्टि' : `Modify Tax Invoice #${invoiceNumber}`}</span>
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-white tracking-wider uppercase">
              Wholesale ERP
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-sans">
            Fiscal Year: <strong className="text-slate-800">{activeFiscalYear?.name || 'Current'}</strong> | Series: MAIN | Model: PAN Wholesale Billing
          </p>
        </div>

        {/* 3 Dedicated Category Tabs */}
        <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('sales-add')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              mode === 'add' ? 'bg-white text-rsm-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sales</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sales-edit')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              mode === 'edit' ? 'bg-white text-rsm-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Edit className="w-3.5 h-3.5" />
            <span>Modify / Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sales-list')}
            className="px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 text-slate-600 hover:text-slate-900"
          >
            <List className="w-3.5 h-3.5" />
            <span>Sales List</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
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

      {/* If in edit mode and NO invoice loaded yet, ONLY show the voucher number entry box! */}
      {mode === 'edit' && !currentEditingInvoiceId ? (
        <div className="bg-white border border-slate-300 rounded-xl p-8 max-w-lg mx-auto shadow-sm space-y-4 my-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="p-2.5 rounded-lg bg-rsm-50 text-rsm-700 border border-rsm-200">
              <Edit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Modify Sales Voucher</h3>
              <p className="text-xs text-slate-500">Enter the sales invoice number to open for modification</p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                Invoice / Voucher Number <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  value={lookupInvoiceNumber}
                  onChange={(e) => setLookupInvoiceNumber(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupAndLoadInvoice();
                    }
                  }}
                  placeholder="e.g. INV-2082-0001 or 1"
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rsm-500 focus:bg-white focus:outline-hidden"
                />
              </div>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Type invoice number and press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono font-bold">Enter</kbd> to load
              </span>
            </div>

            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={() => onNavigate('sales-list')}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel / View Sales List
              </button>

              <button
                type="button"
                onClick={() => handleLookupAndLoadInvoice()}
                disabled={lookupLoading || !lookupInvoiceNumber.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 disabled:opacity-50 rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lookupLoading ? 'Loading...' : 'Load Invoice for Edit'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {mode === 'edit' && currentEditingInvoiceId && (
            <div className="p-3 bg-rsm-50 border border-rsm-200 rounded-lg flex items-center justify-between text-xs text-rsm-900 shadow-2xs mb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-rsm-600" />
                <span>Modifying Sales Invoice: <strong className="font-mono text-slate-900">#{invoiceNumber}</strong></span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentEditingInvoiceId(null);
                  setLookupInvoiceNumber('');
                }}
                className="px-3 py-1 bg-white hover:bg-rsm-100 border border-rsm-300 text-rsm-800 font-semibold rounded text-xs transition-colors cursor-pointer"
              >
                Load Different Voucher
              </button>
            </div>
          )}

          {/* Invoice Document Card with Noticeable Background */}
          <div data-form-container="true" className="bg-slate-100/90 border border-slate-300 rounded-lg shadow-sm overflow-hidden">
            {/* Document Header Controls - In a Straight Line */}
            <div className="p-4 bg-slate-200/70 border-b border-slate-300 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
              {/* 1. Automated & Editable Invoice Number */}
              <div className="md:col-span-3">
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
                    Invoice No. / बिल नं. <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSeqSettings(!showSeqSettings)}
                    className="text-[10px] text-rsm-600 hover:text-rsm-800 font-semibold flex items-center gap-0.5 cursor-pointer"
                    title="Configure sequence starting number"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Seq Config</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        focusNextFormField(e.currentTarget);
                      }
                    }}
                    placeholder="INV-2082-0001"
                    className="w-full h-9 px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono font-bold text-slate-900 focus:ring-1 focus:ring-rsm-500 focus:border-rsm-500 bg-white shadow-2xs"
                  />
                </div>

                {/* Sequence Setting Popover */}
                {showSeqSettings && (
                  <div className="mt-2 p-3 bg-white border border-slate-300 rounded-md shadow-md text-xs space-y-2">
                    <div className="font-semibold text-slate-800">Set Starting Invoice Number</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-500 block">Prefix</label>
                        <input
                          type="text"
                          value={seqPrefixInput}
                          onChange={(e) => setSeqPrefixInput(e.target.value)}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 block">Start Number</label>
                        <input
                          type="number"
                          min="1"
                          value={seqStartInput}
                          onChange={(e) => setSeqStartInput(parseInt(e.target.value, 10) || 1)}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowSeqSettings(false)}
                        className="px-2 py-1 text-[11px] text-slate-600 bg-slate-100 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveSeqSettings}
                        className="px-2 py-1 text-[11px] text-white bg-rsm-600 rounded"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Dual Nepali (BS) & English (AD) Date Picker */}
              <div className="md:col-span-4">
                <DatePickerBS
                  label="Billing Date / मिति"
                  valueAd={dateAd}
                  valueBs={dateBs}
                  onChange={(ad, bs) => {
                    setDateAd(ad);
                    setDateBs(bs);
                  }}
                  required
                />
              </div>

              {/* 3. Searchable Customer Combobox */}
              <div className="md:col-span-5">
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
                    Party Ledger (Customer) / ग्राहक खाता <span className="text-red-500">*</span>
                  </label>
                  {customerBalance && (
                    <span className="text-[10px] font-mono shrink-0 ml-1">
                      <strong className={customerBalance.type === 'DR' ? 'text-blue-700' : 'text-emerald-700'}>
                        NPR {customerBalance.balance.toLocaleString('en-US', { minimumFractionDigits: 0 })} {customerBalance.type}
                      </strong>
                    </span>
                  )}
                </div>

                <SearchableCombobox
                  options={customerOptions}
                  value={customerId}
                  onChange={(val) => setCustomerId(Number(val))}
              placeholder="Type customer name, phone or PAN to search..."
              onAddNew={handleAddNewCustomerRedirect}
              addNewText="Add Customer"
            />
          </div>
        </div>

        {/* Interactive Spreadsheet Items Table */}
        <div className="overflow-x-auto bg-white -mx-3 sm:mx-0">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead>
              <tr className="bg-slate-800 text-white font-bold text-[11px] uppercase tracking-wider border-b border-slate-700">
                <th className="px-3 py-2.5 w-10 text-center">#</th>
                <th className="px-3 py-2.5 min-w-[280px]">Particulars / Book Title (सामान विवरण)</th>
                <th className="px-3 py-2.5 text-center w-20">Stock</th>
                <th className="px-3 py-2.5 text-right w-24">Qty</th>
                <th className="px-3 py-2.5 text-center w-20">Unit</th>
                <th className="px-3 py-2.5 text-right w-28">Rate / MRP (रु)</th>
                <th className="px-3 py-2.5 text-right w-36">Discount (% / रु)</th>
                <th className="px-3 py-2.5 text-right w-32 font-bold text-white">Line Total (रु)</th>
                <th className="px-3 py-2.5 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans">
              {rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-3 py-2 text-center text-slate-500 font-bold font-mono">{idx + 1}</td>

                  {/* Interactive Searchable Item Input in Row */}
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
                      placeholder="Type book or stationery title..."
                      onAddNew={() => handleAddNewItemRedirect(idx)}
                      addNewText="Add Item"
                      inputProps={{ 'data-item-input': 'true' } as any}
                    />
                  </td>

                  {/* Live Stock Indicator */}
                  <td className="px-3 py-2 text-center text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium tabular-nums ${
                        row.stock <= 0
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : row.stock < row.quantity
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {row.stock}
                    </span>
                  </td>

                  {/* Editable Quantity */}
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
                      className="w-20 px-2 py-1 text-right text-xs border border-slate-300 rounded font-semibold tabular-nums bg-white focus:ring-1 focus:ring-rsm-500"
                    />
                  </td>

                  {/* Editable Unit */}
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

                  {/* Editable Rate / MRP */}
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
                      className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded font-medium tabular-nums bg-white focus:ring-1 focus:ring-rsm-500"
                    />
                  </td>

                  {/* Editable Line Discount with % / NPR Toggle */}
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
                        className="w-16 px-1.5 py-1 text-right text-xs border border-slate-300 rounded font-medium tabular-nums bg-white focus:ring-1 focus:ring-rsm-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(idx, { discountType: row.discountType === '%' ? 'NPR' : '%' })
                        }
                        className={`px-1.5 py-1 text-[10px] font-bold rounded border ${
                          row.discountType === '%'
                            ? 'bg-rsm-50 text-rsm-700 border-rsm-300'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                        }`}
                        title="Toggle percentage vs rupees discount"
                      >
                        {row.discountType}
                      </button>
                    </div>
                  </td>

                  {/* Line Total */}
                  <td className="px-3 py-2 text-right font-bold text-slate-900 text-sm tabular-nums">
                    {row.lineTotal.toFixed(2)}
                  </td>

                  {/* Trash Row */}
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Remove line item"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rsm-700 bg-rsm-50 hover:bg-rsm-100 border border-rsm-200 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row to Bill</span>
          </button>

          <span className="text-[11px] text-slate-400 font-sans">
            Total Line Items: <strong className="text-slate-700">{rows.filter((r) => r.itemId > 0).length}</strong>
          </span>
        </div>

        {/* Financial Summary & Downside Discount Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Narration / Remarks */}
          <div className="md:col-span-6 space-y-2">
            <label className="block text-xs font-medium text-slate-700">Remarks / Delivery Notes</label>
            <textarea
              rows={2}
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              placeholder="Optional notes, transport vehicle number, or special instructions..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md resize-none bg-white"
            />
            <div className="text-[11px] text-slate-400 italic font-sans">
              * Operates under PAN mode. No VAT columns or tax sections are charged.
            </div>
          </div>

          {/* Clean Financial Breakdown */}
          <div className="md:col-span-6 bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-600">
              <span>Gross Subtotal:</span>
              <span>NPR {grossSubtotal.toFixed(2)}</span>
            </div>

            {totalLineDiscount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Total Line Discounts:</span>
                <span className="text-rose-600">- NPR {totalLineDiscount.toFixed(2)}</span>
              </div>
            )}

            {/* Whole Bill / Downside Special Discount (% or NPR) */}
            <div className="flex items-center justify-between text-slate-800 pt-1 border-t border-slate-200">
              <div className="flex items-center gap-1 font-sans">
                <span className="font-semibold text-slate-700">Whole Bill Discount:</span>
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
                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                    totalDiscountType === '%'
                      ? 'bg-rsm-50 text-rsm-700 border-rsm-300'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  }`}
                  title="Toggle percentage vs amount"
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
              <span>Grand Total:</span>
              <span className="text-xl font-medium tabular-nums text-rsm-700 font-sans" style={{ fontFamily: "'Noto Sans', 'Segoe UI', system-ui, sans-serif" }}>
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
              title="Read a bill photo and fill this invoice"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>Scan Bill</span>
            </button>

            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              disabled={grandTotal <= 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-2xs transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Show dynamic FonePay QR for this invoice amount"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>FonePay</span>
            </button>

            <button
              type="button"
              onClick={() => setOtherPickerOpen(true)}
              disabled={grandTotal <= 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-semibold text-purple-800 shadow-2xs transition-colors hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Show eSewa, Khalti or bank QR for this invoice amount"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Other</span>
            </button>

            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
              title="Clear current inputs and start fresh invoice"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Reset / New Form</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('sales-list')}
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-rsm-600 px-6 py-3 text-sm font-bold text-white shadow-sm ring-2 ring-rsm-600 ring-offset-2 transition-all hover:bg-rsm-700 focus:scale-[1.01] focus:outline-hidden focus:ring-4 focus:ring-rsm-500/50 disabled:opacity-50 sm:w-auto sm:self-end sm:py-2.5 sm:text-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Post & Save Invoice [Ctrl+S]'}</span>
          </button>
        </div>
      </div>
      </>
      )}

      <BillScanModal
        isOpen={scanOpen}
        onClose={() => setScanOpen(false)}
        kind="sale"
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
          setCustomers((previous) =>
            previous.some((entry) => entry.id === account.id) ? previous : [...previous, account]
          )
        }
      />

      <PaymentQRModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        provider={{
          id: 'fonepay',
          label: 'FonePay',
          kind: 'emvco',
          template: settings?.fonepay_qr_string || '',
        }}
        amount={grandTotal}
        billNumber={invoiceNumber}
        merchantName={settings?.business_name}
      />

      <PaymentProviderPickerModal
        isOpen={otherPickerOpen}
        onClose={() => setOtherPickerOpen(false)}
        providers={otherPaymentProviders}
        onSelect={(provider) => {
          setSelectedOtherProvider(provider);
          setOtherPickerOpen(false);
          setOtherQrOpen(true);
        }}
      />

      <PaymentQRModal
        isOpen={otherQrOpen}
        onClose={() => setOtherQrOpen(false)}
        provider={selectedOtherProvider}
        amount={grandTotal}
        billNumber={invoiceNumber}
        merchantName={settings?.business_name}
      />

      {/* Payment Settlement Modal */}
      <PaymentSettlementModal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={handleConfirmSettlementAndSave}
        totalAmount={grandTotal}
        partyName={customers.find((c) => c.id === customerId)?.name || 'Customer'}
        cashBankAccounts={cashBankAccounts}
        saving={saving}
      />

      {/* Print Prompt Modal */}
      {savedInvoiceData && (
        <PrintPromptModal
          isOpen={printPromptOpen}
          invoiceNumber={savedInvoiceData.invoice.invoice_number}
          partyName={savedInvoiceData.invoice.customer_name}
          totalAmount={savedInvoiceData.invoice.total_amount}
          printBehavior={settings?.print_behavior || 'ASK'}
          onUpdatePrintBehavior={handleUpdatePrintBehavior}
          onPrint={() => {
            setPrintPromptOpen(false);
            setPrintPreviewMode(true);
          }}
          onNewInvoice={() => {
            setPrintPromptOpen(false);
            resetFormForNextInvoice();
          }}
          onViewList={() => {
            setPrintPromptOpen(false);
            onNavigate('sales-list');
          }}
        />
      )}
    </div>
  );
};
