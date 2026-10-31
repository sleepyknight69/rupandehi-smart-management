import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Building2,
  Plus,
  RefreshCw,
  FileCheck,
  RotateCcw,
  SlidersHorizontal,
  ArrowRight,
  AlertTriangle,
  User,
  Hash,
  MapPin,
  Phone,
  FileText,
  HelpCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Account, AccountGroup, FiscalYear, SalesConfirmationTemplate, SalesConfirmation } from '../../types';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import { DatePickerBS } from '../../components/DatePickerBS';
import { AccountModal } from '../Accounts/AccountModal';
import { getTodayDatePair } from '../../services/dateUtils';
import { showPopupAlert } from '../../services/alert';
import { FACTORY_DEFAULT_TEMPLATE } from './DocumentSettingsModal';

interface SalesConfirmationFormProps {
  onPreview: (formData: any) => void;
  onOpenSettings: () => void;
  currentTemplate: SalesConfirmationTemplate;
  editingRecord?: SalesConfirmation | null;
}

export const SalesConfirmationForm: React.FC<SalesConfirmationFormProps> = ({
  onPreview,
  onOpenSettings,
  currentTemplate,
  editingRecord
}) => {
  const { activeFiscalYear, datePreference } = useAuth();

  // Fiscal Years List
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState<number>(0);

  // Accounts List
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountGroups, setAccountGroups] = useState<AccountGroup[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);

  // Account Modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  // Form Fields (Editable for this document only)
  const today = getTodayDatePair();
  const [dateAd, setDateAd] = useState<string>(today.ad);
  const [dateBs, setDateBs] = useState<string>(today.bs);

  const [customerName, setCustomerName] = useState<string>('');
  const [customerAddress, setCustomerAddress] = useState<string>('');
  const [customerPan, setCustomerPan] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');

  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [openingBalanceType, setOpeningBalanceType] = useState<'DR' | 'CR'>('DR');
  const [netSales, setNetSales] = useState<number>(0);
  const [closingBalance, setClosingBalance] = useState<number>(0);
  const [closingBalanceType, setClosingBalanceType] = useState<'DR' | 'CR'>('DR');

  const [notes, setNotes] = useState<string>('');

  // Stored Ledger Values for Reset and Manual Edit Detection
  const [ledgerValues, setLedgerValues] = useState<{
    openingBalance: number;
    openingBalanceType: 'DR' | 'CR';
    netSales: number;
    closingBalance: number;
    closingBalanceType: 'DR' | 'CR';
    grossSales: number;
    salesReturns: number;
    salesAdjustments: number;
    customerName: string;
    customerAddress: string;
    customerPan: string;
    customerPhone: string;
    fy_name: string;
    fy_start_bs: string;
    fy_end_bs: string;
  } | null>(null);

  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Pending change confirmation modal state
  const [pendingChange, setPendingChange] = useState<{
    type: 'ACCOUNT' | 'FISCAL_YEAR';
    value: number;
  } | null>(null);

  // Load Fiscal Years & Defaults
  useEffect(() => {
    // 1. Fetch Fiscal Years
    api.get('/fiscal-years')
      .then((res) => {
        if (res.success && res.fiscalYears) {
          setFiscalYears(res.fiscalYears);
        }
      })
      .catch(() => {});

    // 2. Fetch Accounts
    api.get('/accounts')
      .then((res) => {
        if (res.success) {
          setAccounts(res.accounts || []);
        }
      })
      .catch(() => {});

    // 3. Fetch Account Groups
    api.get('/accounts/groups')
      .then((res) => {
        if (res.success) {
          setAccountGroups(res.groups || []);
        }
      })
      .catch(() => {});

    // 4. If editing an existing record, populate it directly
    if (editingRecord) {
      setSelectedFiscalYearId(editingRecord.fiscal_year_id);
      setSelectedAccountId(editingRecord.account_id);
      setDateAd(editingRecord.date_ad);
      setDateBs(editingRecord.date_bs);
      setCustomerName(editingRecord.customer_name);
      setCustomerAddress(editingRecord.customer_address || '');
      setCustomerPan(editingRecord.customer_pan || '');
      setCustomerPhone(editingRecord.customer_phone || '');
      setOpeningBalance(editingRecord.opening_balance);
      setOpeningBalanceType(editingRecord.opening_balance_type);
      setNetSales(editingRecord.net_sales);
      setClosingBalance(editingRecord.closing_balance);
      setClosingBalanceType(editingRecord.closing_balance_type);
      setNotes(editingRecord.notes || '');
      setHasManualEdits(Boolean(editingRecord.is_manual_override));
    } else {
      // 5. Default to last saved confirmation fiscal year or active fiscal year
      api.get('/sales-confirmations/defaults')
        .then((res) => {
          if (res.success && res.defaultFiscalYearId) {
            setSelectedFiscalYearId(res.defaultFiscalYearId);
          } else if (activeFiscalYear) {
            setSelectedFiscalYearId(activeFiscalYear.id);
          }
        })
        .catch(() => {
          if (activeFiscalYear) {
            setSelectedFiscalYearId(activeFiscalYear.id);
          }
        });
    }
  }, [editingRecord, activeFiscalYear]);

  // Fetch live ledger summary whenever accountId or fiscalYearId changes
  const fetchLedgerValues = async (accId: number, fyId: number) => {
    if (!accId || !fyId) return;
    setLoadingSummary(true);

    try {
      const res = await api.get(`/sales-confirmations/account-summary?accountId=${accId}&fiscalYearId=${fyId}`);
      if (res.success && res.summary) {
        const s = res.summary;
        const stored = {
          openingBalance: s.openingBalance,
          openingBalanceType: s.openingBalanceType,
          netSales: s.netSales,
          closingBalance: s.closingBalance,
          closingBalanceType: s.closingBalanceType,
          grossSales: s.grossSales,
          salesReturns: s.salesReturns,
          salesAdjustments: s.salesAdjustments,
          customerName: s.account.name,
          customerAddress: s.account.address,
          customerPan: s.account.pan,
          customerPhone: s.account.phone,
          fy_name: s.fiscalYear.name,
          fy_start_bs: s.fiscalYear.startDateBs,
          fy_end_bs: s.fiscalYear.endDateBs
        };

        setLedgerValues(stored);

        // Populate form fields
        setCustomerName(stored.customerName);
        setCustomerAddress(stored.customerAddress);
        setCustomerPan(stored.customerPan);
        setCustomerPhone(stored.customerPhone);
        setOpeningBalance(stored.openingBalance);
        setOpeningBalanceType(stored.openingBalanceType);
        setNetSales(stored.netSales);
        setClosingBalance(stored.closingBalance);
        setClosingBalanceType(stored.closingBalanceType);
        setHasManualEdits(false);
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Failed to fetch ledger calculations for this account.', 'Error');
    } finally {
      setLoadingSummary(false);
    }
  };

  // Safe handler when user chooses a new Fiscal Year
  const handleFiscalYearChange = (newFyId: number) => {
    if (newFyId === selectedFiscalYearId) return;

    if (hasManualEdits && selectedAccountId) {
      setPendingChange({ type: 'FISCAL_YEAR', value: newFyId });
    } else {
      setSelectedFiscalYearId(newFyId);
      if (selectedAccountId) {
        fetchLedgerValues(selectedAccountId, newFyId);
      }
    }
  };

  // Safe handler when user chooses a new Account
  const handleAccountChange = (newAccId: number) => {
    if (newAccId === selectedAccountId) return;

    if (hasManualEdits) {
      setPendingChange({ type: 'ACCOUNT', value: newAccId });
    } else {
      setSelectedAccountId(newAccId);
      if (selectedFiscalYearId) {
        fetchLedgerValues(newAccId, selectedFiscalYearId);
      }
    }
  };

  // Confirmation modal approval
  const handleConfirmPendingChange = () => {
    if (!pendingChange) return;

    if (pendingChange.type === 'FISCAL_YEAR') {
      setSelectedFiscalYearId(pendingChange.value);
      if (selectedAccountId) {
        fetchLedgerValues(selectedAccountId, pendingChange.value);
      }
    } else if (pendingChange.type === 'ACCOUNT') {
      setSelectedAccountId(pendingChange.value);
      if (selectedFiscalYearId) {
        fetchLedgerValues(pendingChange.value, selectedFiscalYearId);
      }
    }

    setPendingChange(null);
  };

  // Reset to Ledger Values Handler
  const handleResetToLedger = () => {
    if (!ledgerValues) return;
    setCustomerName(ledgerValues.customerName);
    setCustomerAddress(ledgerValues.customerAddress);
    setCustomerPan(ledgerValues.customerPan);
    setCustomerPhone(ledgerValues.customerPhone);
    setOpeningBalance(ledgerValues.openingBalance);
    setOpeningBalanceType(ledgerValues.openingBalanceType);
    setNetSales(ledgerValues.netSales);
    setClosingBalance(ledgerValues.closingBalance);
    setClosingBalanceType(ledgerValues.closingBalanceType);
    setHasManualEdits(false);
  };

  // Check if form values differ from ledger values
  const checkIfManualEdit = (
    op: number,
    opType: 'DR' | 'CR',
    sales: number,
    cl: number,
    clType: 'DR' | 'CR',
    cName: string,
    cAddr: string,
    cPan: string
  ) => {
    if (!ledgerValues) return;
    const isDiff =
      Math.abs(op - ledgerValues.openingBalance) > 0.001 ||
      opType !== ledgerValues.openingBalanceType ||
      Math.abs(sales - ledgerValues.netSales) > 0.001 ||
      Math.abs(cl - ledgerValues.closingBalance) > 0.001 ||
      clType !== ledgerValues.closingBalanceType ||
      cName !== ledgerValues.customerName ||
      cAddr !== ledgerValues.customerAddress ||
      cPan !== ledgerValues.customerPan;

    setHasManualEdits(isDiff);
  };

  // Account options for combobox
  const accountOptions: ComboboxOption[] = accounts.map((acc) => ({
    id: acc.id,
    label: acc.address?.trim() ? `[${acc.code}] ${acc.name} (${acc.address.trim()})` : `[${acc.code}] ${acc.name}`,
    subLabel: [acc.phone, acc.address, acc.pan_number ? `PAN: ${acc.pan_number}` : ''].filter(Boolean).join(' • '),
    badge: acc.group_name || 'Account',
    badgeColor: (acc.group_name || '').toLowerCase().includes('debtor')
      ? 'bg-blue-50 text-blue-700'
      : 'bg-slate-100 text-slate-700',
    raw: acc
  }));

  // Selected FY Name
  const currentFy = fiscalYears.find((fy) => fy.id === selectedFiscalYearId) || activeFiscalYear;

  // Submit & Generate Preview
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFiscalYearId) {
      showPopupAlert('Please select a valid fiscal year.', 'Fiscal Year Required');
      return;
    }

    if (!selectedAccountId && !customerName.trim()) {
      showPopupAlert('Please select or specify a customer account.', 'Customer Required');
      return;
    }

    if (!dateBs) {
      showPopupAlert('Please provide a valid letter date (BS).', 'Date Required');
      return;
    }

    // Pass data to preview generator
    onPreview({
      confirmation_number: editingRecord?.confirmation_number,
      fiscal_year_id: selectedFiscalYearId,
      fiscal_year_name: currentFy?.name || '2082/83 BS',
      fy_start_bs: currentFy?.start_date_bs || '',
      fy_end_bs: currentFy?.end_date_bs || '',
      account_id: selectedAccountId || 0,
      customer_name: customerName.trim(),
      customer_address: customerAddress.trim(),
      customer_pan: customerPan.trim(),
      customer_phone: customerPhone.trim(),
      opening_balance: Number(openingBalance) || 0,
      opening_balance_type: openingBalanceType,
      net_sales: Number(netSales) || 0,
      closing_balance: Number(closingBalance) || 0,
      closing_balance_type: closingBalanceType,
      date_ad: dateAd,
      date_bs: dateBs,
      template: currentTemplate,
      notes: notes.trim(),
      is_manual_override: hasManualEdits
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
              <FileCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingRecord ? `Edit Sales Confirmation #${editingRecord.confirmation_number}` : 'Generate Sales Confirmation'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Party balance and transaction audit confirmation letter with automated ledger calculations
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-2xs transition-colors self-start sm:self-auto"
        >
          <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
          <span>Document Settings / Wording</span>
        </button>
      </div>

      <form onSubmit={handleSubmitForm} className="space-y-5">
        {/* Main Card: Selection & Form */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-5">
          {/* 1. FISCAL YEAR SELECTOR - Placed ABOVE the Customer/Account field per requirement #1 */}
          <div className="p-4 bg-indigo-50/40 border border-indigo-100 rounded-lg space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-indigo-950 uppercase tracking-wide">
                1. Select Fiscal Year <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-indigo-700 font-medium">
                (Defaulted to last saved confirmation FY or current active FY)
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <select
                value={selectedFiscalYearId}
                onChange={(e) => handleFiscalYearChange(parseInt(e.target.value, 10))}
                className="w-full sm:w-72 px-3 py-2 text-xs font-semibold border border-indigo-200 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              >
                {fiscalYears.map((fy) => (
                  <option key={fy.id} value={fy.id}>
                    {fy.name} {fy.is_closed ? '(Closed)' : '(Active)'} • {fy.start_date_bs} to {fy.end_date_bs}
                  </option>
                ))}
              </select>

              {currentFy && (
                <div className="text-xs text-slate-600 font-mono hidden md:block">
                  Period: <span className="font-semibold text-slate-800">{currentFy.start_date_bs}</span> to{' '}
                  <span className="font-semibold text-slate-800">{currentFy.end_date_bs}</span>
                </div>
              )}
            </div>
          </div>

          {/* 2. CUSTOMER / ACCOUNT SEARCHABLE DROPDOWN with + ADD NEW ACCOUNT beside it */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                2. Customer / Account Khata <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Selecting auto-populates opening balance, net sales, and closing balance from posted ledger
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1">
                <SearchableCombobox
                  options={accountOptions}
                  value={selectedAccountId}
                  onChange={(val) => handleAccountChange(Number(val))}
                  placeholder="Type customer name, account code, or PAN number..."
                />
              </div>

              {/* + Add New Account Button beside it */}
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-lg shadow-xs transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add New Account</span>
              </button>
            </div>
          </div>

          {/* 3. LETTER CONFIRMATION DATE (Dual BS & AD) */}
          <div className="pt-1">
            <DatePickerBS
              label="Letter Confirmation Date"
              valueAd={dateAd}
              valueBs={dateBs}
              onChange={(ad, bs) => {
                setDateAd(ad);
                setDateBs(bs);
              }}
              required
            />
          </div>

          {/* 4. CUSTOMER DETAILS (Editable for this document only) */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Customer Details (Document Override Only)
              </span>
              <span className="text-[11px] text-slate-400">
                Edits here do not alter the account master
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Customer Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    checkIfManualEdit(
                      openingBalance,
                      openingBalanceType,
                      netSales,
                      closingBalance,
                      closingBalanceType,
                      e.target.value,
                      customerAddress,
                      customerPan
                    );
                  }}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Address / Location</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => {
                    setCustomerAddress(e.target.value);
                    checkIfManualEdit(
                      openingBalance,
                      openingBalanceType,
                      netSales,
                      closingBalance,
                      closingBalanceType,
                      customerName,
                      e.target.value,
                      customerPan
                    );
                  }}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Customer PAN No.</label>
                <input
                  type="text"
                  value={customerPan}
                  onChange={(e) => {
                    setCustomerPan(e.target.value);
                    checkIfManualEdit(
                      openingBalance,
                      openingBalanceType,
                      netSales,
                      closingBalance,
                      closingBalanceType,
                      customerName,
                      customerAddress,
                      e.target.value
                    );
                  }}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
            </div>
          </div>

          {/* 5. THREE-ROW FINANCIAL AMOUNTS (Editable with Reset to Ledger Values) */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Financial Confirmation Figures (Editable for this document only)
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Calculated from posted ledger movements, invoices, returns, and debit/credit adjustments
                </p>
              </div>

              <div className="flex items-center gap-2">
                {hasManualEdits && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    <span>Manual Overrides Active</span>
                  </span>
                )}

                {/* Reset to Ledger Values Button */}
                <button
                  type="button"
                  onClick={handleResetToLedger}
                  disabled={!ledgerValues}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors shadow-2xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Ledger Values</span>
                </button>
              </div>
            </div>

            {loadingSummary && (
              <div className="py-4 text-center text-xs text-indigo-700 bg-indigo-50/50 rounded-lg">
                <RefreshCw className="w-4 h-4 inline animate-spin mr-2" />
                Calculating ledger metrics for selected account and fiscal year...
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Row 1: Opening Balance */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">1. Opening Balance</span>
                  {ledgerValues && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      Ledger: Rs. {ledgerValues.openingBalance.toFixed(2)} {ledgerValues.openingBalanceType}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setOpeningBalance(val);
                      checkIfManualEdit(
                        val,
                        openingBalanceType,
                        netSales,
                        closingBalance,
                        closingBalanceType,
                        customerName,
                        customerAddress,
                        customerPan
                      );
                    }}
                    className="flex-1 px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-white"
                  />
                  <select
                    value={openingBalanceType}
                    onChange={(e) => {
                      const t = e.target.value as 'DR' | 'CR';
                      setOpeningBalanceType(t);
                      checkIfManualEdit(
                        openingBalance,
                        t,
                        netSales,
                        closingBalance,
                        closingBalanceType,
                        customerName,
                        customerAddress,
                        customerPan
                      );
                    }}
                    className="px-2 py-1.5 text-xs font-bold border border-slate-300 rounded bg-white"
                  >
                    <option value="DR">Dr</option>
                    <option value="CR">Cr</option>
                  </select>
                </div>
                <p className="text-[10px] text-slate-500">
                  Balance at start of fiscal year {currentFy?.name || ''}
                </p>
              </div>

              {/* Row 2: Net Sales */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">2. Net Sales</span>
                  {ledgerValues && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      Ledger: Rs. {ledgerValues.netSales.toFixed(2)}
                    </span>
                  )}
                </div>
                <div>
                  <input
                    type="number"
                    step="0.01"
                    value={netSales}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setNetSales(val);
                      checkIfManualEdit(
                        openingBalance,
                        openingBalanceType,
                        val,
                        closingBalance,
                        closingBalanceType,
                        customerName,
                        customerAddress,
                        customerPan
                      );
                    }}
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-white"
                  />
                </div>
                <p className="text-[10px] text-slate-500">
                  Gross sales less sales returns and sales adjustments (Receipts do not reduce this)
                </p>
              </div>

              {/* Row 3: Closing Balance */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">3. Closing Balance</span>
                  {ledgerValues && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      Ledger: Rs. {ledgerValues.closingBalance.toFixed(2)} {ledgerValues.closingBalanceType}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={closingBalance}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setClosingBalance(val);
                      checkIfManualEdit(
                        openingBalance,
                        openingBalanceType,
                        netSales,
                        val,
                        closingBalanceType,
                        customerName,
                        customerAddress,
                        customerPan
                      );
                    }}
                    className="flex-1 px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-white text-slate-900"
                  />
                  <select
                    value={closingBalanceType}
                    onChange={(e) => {
                      const t = e.target.value as 'DR' | 'CR';
                      setClosingBalanceType(t);
                      checkIfManualEdit(
                        openingBalance,
                        openingBalanceType,
                        netSales,
                        closingBalance,
                        t,
                        customerName,
                        customerAddress,
                        customerPan
                      );
                    }}
                    className="px-2 py-1.5 text-xs font-bold border border-slate-300 rounded bg-white"
                  >
                    <option value="DR">Dr</option>
                    <option value="CR">Cr</option>
                  </select>
                </div>
                <p className="text-[10px] text-slate-500">
                  Final closing balance reflecting all payments, receipts, returns and notes
                </p>
              </div>
            </div>
          </div>

          {/* Internal Notes / Remarks */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Internal Document Notes / Audit References (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Audit round 1, handed over to representative Mr. Sharma, verified by phone"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-lg shadow-xs transition-colors"
            >
              <span>Generate A4 Confirmation Letter Preview</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>

      {/* Confirmation modal before replacing unsaved manual edits */}
      {pendingChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4 border border-slate-200">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-2 bg-amber-50 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Replace Unsaved Manual Edits?
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You have made custom manual edits to the amounts or customer details for this document.
              Changing the {pendingChange.type === 'FISCAL_YEAR' ? 'fiscal year' : 'account'} will recalculate
              all figures from the posted ledger and discard your manual changes.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingChange(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Keep Edits & Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingChange}
                className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs"
              >
                Yes, Recalculate from Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Account Modal */}
      <AccountModal
        isOpen={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        onSaved={(createdAccount) => {
          // Refresh accounts list and select the newly created account automatically!
          api.get('/accounts')
            .then((res) => {
              if (res.success && res.accounts) {
                setAccounts(res.accounts);
                if (createdAccount?.id) {
                  setSelectedAccountId(createdAccount.id);
                  if (selectedFiscalYearId) {
                    fetchLedgerValues(createdAccount.id, selectedFiscalYearId);
                  }
                }
              }
            })
            .catch(() => {});
        }}
        account={null}
        groups={accountGroups}
      />
    </div>
  );
};
