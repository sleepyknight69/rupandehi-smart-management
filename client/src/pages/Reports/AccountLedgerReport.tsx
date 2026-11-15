import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ExternalLink,
  SlidersHorizontal
} from 'lucide-react';
import { Account } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DatePickerBS } from '../../components/DatePickerBS';
import { SalesInvoiceModal } from '../Sales/SalesInvoiceModal';
import { PurchaseInvoiceModal } from '../Purchases/PurchaseInvoiceModal';
import { SearchableCombobox, ComboboxOption } from '../../components/SearchableCombobox';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface AccountLedgerReportProps {
  initialAccountId?: number | null;
}

export const AccountLedgerReport: React.FC<AccountLedgerReportProps> = ({
  initialAccountId
}) => {
  const { activeFiscalYear, datePreference, settings } = useAuth();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number>(initialAccountId || 0);

  const [startDateAd, setStartDateAd] = useState('');
  const [startDateBs, setStartDateBs] = useState('');
  const [endDateAd, setEndDateAd] = useState('');
  const [endDateBs, setEndDateBs] = useState('');

  // Toggles
  const [showNarration, setShowNarration] = useState(true);
  const [showItemDetails, setShowItemDetails] = useState(false);

  // Data
  const [ledgerData, setLedgerData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  // Doc inspection modal
  const [inspectSalesId, setInspectSalesId] = useState<number | null>(null);
  const [inspectPurId, setInspectPurId] = useState<number | null>(null);

  useEffect(() => {
    if (initialAccountId) {
      setSelectedAccountId(initialAccountId);
    }
  }, [initialAccountId]);

  // Load account list
  useEffect(() => {
    if (!activeFiscalYear) return;
    api.get(`/accounts?fiscalYearId=${activeFiscalYear.id}`)
      .then((res) => {
        if (res.success) {
          const accs = res.accounts || [];
          setAccounts(accs);
          if (!selectedAccountId && accs.length > 0) {
            setSelectedAccountId(initialAccountId || accs[0].id);
          }
        }
      })
      .catch(() => {});
  }, [activeFiscalYear, initialAccountId]);

  const fetchLedger = async () => {
    if (!selectedAccountId || !activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/reports/ledger?accountId=${selectedAccountId}&fiscalYearId=${activeFiscalYear.id}`;
      if (startDateAd) query += `&startDate=${startDateAd}`;
      if (endDateAd) query += `&endDate=${endDateAd}`;

      const res = await api.get(query);
      if (res.success) {
        setLedgerData(res);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAccountId) {
      fetchLedger();
    }
  }, [selectedAccountId, activeFiscalYear, startDateAd, endDateAd]);

  const handleExportCsv = () => {
    if (!selectedAccountId || !activeFiscalYear) return;
    let url = `/reports/ledger?accountId=${selectedAccountId}&fiscalYearId=${activeFiscalYear.id}&format=csv`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Ledger_${ledgerData?.account?.name || 'Account'}.csv`);
  };

  const handleExportXlsx = () => {
    if (!selectedAccountId || !activeFiscalYear) return;
    let url = `/reports/ledger?accountId=${selectedAccountId}&fiscalYearId=${activeFiscalYear.id}&format=xlsx`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Ledger_${ledgerData?.account?.name || 'Account'}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    if (!ledgerData || !account) return;
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const businessName = settings?.business_name || 'New Rupandehi Books and Stationers';
      const address = settings?.address || 'Butwal, Rupandehi, Nepal';
      const pan = settings?.pan_number ? `PAN: ${settings.pan_number}` : '';
      const phone = settings?.phone ? `Tel: ${settings.phone}` : '';

      // Header Banner
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(30, 58, 138); // Brand Navy
      doc.text(businessName.toUpperCase(), 14, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`${address}  ${phone ? `|  ${phone}` : ''}  ${pan ? `|  ${pan}` : ''}`, 14, 21);

      doc.setDrawColor(30, 58, 138);
      doc.setLineWidth(0.5);
      doc.line(14, 24, 196, 24);

      // Report Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text('STATEMENT OF ACCOUNT / LEDGER', 14, 31);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const periodText = `Fiscal Year: ${activeFiscalYear?.name || ''} | Period: ${startDateBs || 'Opening'} to ${endDateBs || 'Current'}`;
      doc.text(periodText, 14, 36);

      // Account Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 40, 182, 19, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(account.name, 18, 46);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Group: ${account.group_name || ''} (${account.code || ''}) | ${account.phone ? `Phone: ${account.phone} | ` : ''}${account.pan_number ? `PAN: ${account.pan_number}` : ''}`, 18, 51);
      doc.text(`Address: ${account.address || 'N/A'}`, 18, 55);

      // Financial Summary on top right of box
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 58, 138);
      const opText = `Opening: NPR ${(ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${ledgerData?.openingBalanceType || 'DR'}`;
      const clText = `Closing: NPR ${(ledgerData?.closingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${ledgerData?.closingBalanceType || 'DR'}`;
      doc.text(opText, 192, 47, { align: 'right' });
      doc.text(clText, 192, 53, { align: 'right' });

      // Table data
      const tableHead = [['Date (BS)', 'Date (AD)', 'Voucher/Doc', 'Particulars / Narration', 'Debit (NPR)', 'Credit (NPR)', 'Balance (NPR)']];
      const tableBody: any[] = [];

      // Opening Row
      tableBody.push([
        '-',
        '-',
        '-',
        'Brought Forward Balance (Opening)',
        ledgerData?.openingBalanceType === 'DR' ? (ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '-',
        ledgerData?.openingBalanceType === 'CR' ? (ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '-',
        `${(ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${ledgerData?.openingBalanceType || 'DR'}`
      ]);

      if (ledgerData?.entries) {
        for (const line of ledgerData.entries) {
          const bsD = line.date_bs || line.dateBs || '-';
          const adD = line.date_ad || line.dateAd || '-';
          const docNum = line.doc_number || line.voucherNumber || `#${line.reference_id || ''}`;
          const part = (line.narration || line.reference_type || '').slice(0, 50);
          const deb = Number(line.debit_amount || line.debit || 0);
          const cre = Number(line.credit_amount || line.credit || 0);
          const bal = Number(line.running_balance ?? line.runningBalance ?? 0);
          const balType = line.running_balance_type || line.runningBalanceType || '';

          tableBody.push([
            bsD,
            adD,
            docNum,
            part,
            deb > 0 ? deb.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '-',
            cre > 0 ? cre.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '-',
            `${bal.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${balType}`
          ]);
        }
      }

      // Totals Row
      tableBody.push([
        'Total',
        '',
        '',
        'Period Transaction Totals',
        (ledgerData?.periodDebit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }),
        (ledgerData?.periodCredit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }),
        `${(ledgerData?.closingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${ledgerData?.closingBalanceType || 'DR'}`
      ]);

      (autoTable as any)(doc, {
        startY: 62,
        head: tableHead,
        body: tableBody,
        theme: 'striped',
        styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 20 },
          1: { cellWidth: 20 },
          2: { cellWidth: 24 },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 24, halign: 'right' },
          5: { cellWidth: 24, halign: 'right' },
          6: { cellWidth: 28, halign: 'right' }
        },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' }
      });

      const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : 250;
      if (finalY < 270) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('This is a computer-generated ledger statement by Rupandehi Smart Management.', 14, finalY);
        doc.text('Authorized Signatory ___________________', 140, finalY);
      }

      const safeName = account.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`Ledger_${safeName}_${startDateBs || 'statement'}.pdf`);
    } catch (err: any) {
      console.error('PDF export failed:', err);
      window.print();
    }
  };

  const account = ledgerData?.account;

  const accountOptions: ComboboxOption[] = accounts.map((acc) => ({
    id: acc.id,
    label: acc.address?.trim() ? `${acc.name} (${acc.address.trim()})` : acc.name,
    subLabel: `${acc.code || ''} • ${acc.group_name || ''} • ${acc.address || ''} • ${acc.phone || ''}`,
    badge: acc.group_name
  }));

  return (
    <div className="space-y-4">
      {/* Controls Bar (hidden during print) */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-3 no-print">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Account</label>
            <SearchableCombobox
              options={accountOptions}
              value={selectedAccountId}
              onChange={(val) => setSelectedAccountId(Number(val))}
              placeholder="Search by account name, code or group..."
            />
          </div>

          <div>
            <DatePickerBS
              label="From Date"
              valueAd={startDateAd}
              valueBs={startDateBs}
              onChange={(ad, bs) => {
                setStartDateAd(ad);
                setStartDateBs(bs);
              }}
            />
          </div>

          <div>
            <DatePickerBS
              label="To Date"
              valueAd={endDateAd}
              valueBs={endDateBs}
              onChange={(ad, bs) => {
                setEndDateAd(ad);
                setEndDateBs(bs);
              }}
            />
          </div>
        </div>

        {/* View Options & Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={showNarration}
                onChange={(e) => setShowNarration(e.target.checked)}
                className="rounded text-rsm-600"
              />
              <span>Show Narrations</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={showItemDetails}
                onChange={(e) => setShowItemDetails(e.target.checked)}
                className="rounded text-rsm-600"
              />
              <span>Show Invoiced Book / Item Details</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportXlsx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print A4</span>
            </button>
          </div>
        </div>
      </div>

      {/* Printable Sheet View */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs p-6 print:border-none print:shadow-none print:p-0">
        {/* Printable Header */}
        <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="RSM Logo" className="w-12 h-12 object-contain" />
            <div>
              <h1 className="text-base font-bold text-slate-900 uppercase">
                {settings?.business_name || 'My Business'}
              </h1>
              <p className="text-xs text-slate-600">
                {settings?.address || 'Nepal'} {settings?.pan_number ? `• PAN: ${settings.pan_number}` : ''}
              </p>
              <h2 className="text-sm font-bold text-rsm-700 mt-1 uppercase">
                Statement of Account / General Ledger
              </h2>
            </div>
          </div>

          <div className="text-right text-xs font-mono">
            <div>Fiscal Year: <strong>{activeFiscalYear?.name}</strong></div>
            {startDateBs && <div>From: {startDateBs} ({startDateAd})</div>}
            {endDateBs && <div>To: {endDateBs} ({endDateAd})</div>}
          </div>
        </div>

        {/* Account Info Box */}
        {account && (
          <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 p-3 rounded mb-4">
            <div>
              <div className="font-bold text-sm text-slate-900">{account.name}</div>
              <div className="text-slate-600">{account.group_name} ({account.code})</div>
              <div className="text-slate-600">{account.address || '—'} {account.phone ? `• Tel: ${account.phone}` : ''}</div>
              {account.pan_number && <div className="font-mono text-slate-800">PAN: {account.pan_number}</div>}
            </div>

            <div className="text-right space-y-1 font-sans text-xs">
              <div>
                <span className="text-slate-500">Period Opening Balance:</span>{' '}
                <strong className={`tabular-nums ${ledgerData?.openingBalanceType === 'DR' ? 'text-blue-700' : 'text-emerald-700'}`}>
                  NPR {(ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {ledgerData?.openingBalanceType || 'DR'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Total Debit (Dr):</span>{' '}
                <strong className="text-slate-900 tabular-nums">
                  NPR {(ledgerData?.periodDebit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Total Credit (Cr):</span>{' '}
                <strong className="text-slate-900 tabular-nums">
                  NPR {(ledgerData?.periodCredit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </strong>
              </div>
              <div className="pt-1 border-t border-slate-300 font-bold">
                <span className="text-slate-700">Closing Balance:</span>{' '}
                <span className={`tabular-nums ${ledgerData?.closingBalanceType === 'DR' ? 'text-blue-800' : 'text-emerald-800'}`}>
                  NPR {(ledgerData?.closingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {ledgerData?.closingBalanceType || 'DR'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Ledger Entries Table */}
        <div className="overflow-x-auto border border-slate-200 rounded">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="p-2 w-24">Date ({datePreference})</th>
                <th className="p-2 w-28">Voucher / Doc</th>
                <th className="p-2 min-w-[200px]">Particulars</th>
                <th className="p-2 text-right w-28">Debit (Dr)</th>
                <th className="p-2 text-right w-28">Credit (Cr)</th>
                <th className="p-2 text-right w-36">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans text-[11px]">
              {/* Opening Row */}
              <tr className="bg-slate-50/70 font-semibold text-slate-700">
                <td className="p-2 italic">Opening</td>
                <td className="p-2">—</td>
                <td className="p-2 italic">Brought Forward Balance</td>
                <td className="p-2 text-right tabular-nums">
                  {ledgerData?.openingBalanceType === 'DR' && (ledgerData?.openingBalance || 0) > 0
                    ? (ledgerData.openingBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })
                    : '—'}
                </td>
                <td className="p-2 text-right tabular-nums">
                  {ledgerData?.openingBalanceType === 'CR' && (ledgerData?.openingBalance || 0) > 0
                    ? (ledgerData.openingBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })
                    : '—'}
                </td>
                <td className="p-2 text-right font-bold text-slate-900 tabular-nums">
                  {(ledgerData?.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {ledgerData?.openingBalanceType || 'DR'}
                </td>
              </tr>

              {ledgerData?.entries && ledgerData.entries.length > 0 ? (
                ledgerData.entries.map((line: any, idx: number) => {
                  const lineDate = datePreference === 'BS' ? (line.date_bs || line.dateBs || line.date_ad || line.dateAd) : (line.date_ad || line.dateAd || line.date_bs || line.dateBs);
                  const docNum = line.doc_number || line.voucherNumber || `#${line.reference_id || line.referenceId || ''}`;
                  const refType = line.reference_type || line.referenceType;
                  const refId = line.reference_id || line.referenceId;
                  const debitVal = Number(line.debit_amount || line.debit || 0);
                  const creditVal = Number(line.credit_amount || line.credit || 0);
                  const runBal = Number(line.running_balance ?? line.runningBalance ?? 0);
                  const runBalType = line.running_balance_type || line.runningBalanceType || '';

                  return (
                    <React.Fragment key={line.id || idx}>
                      <tr className="hover:bg-slate-50 transition-colors">
                        <td className="p-2 text-slate-600 font-medium">{lineDate}</td>
                        <td className="p-2">
                          {refType === 'SALES_INVOICE' ? (
                            <button
                              type="button"
                              onClick={() => setInspectSalesId(refId)}
                              className="font-bold text-rsm-600 hover:text-rsm-800 underline flex items-center gap-1 no-print"
                            >
                              <span>{docNum}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          ) : refType === 'PURCHASE_INVOICE' ? (
                            <button
                              type="button"
                              onClick={() => setInspectPurId(refId)}
                              className="font-bold text-rsm-600 hover:text-rsm-800 underline flex items-center gap-1 no-print"
                            >
                              <span>{docNum}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          ) : (
                            <span className="font-medium text-slate-800">{docNum}</span>
                          )}
                          <span className="print-only font-bold">{docNum}</span>
                        </td>
                        <td className="p-2">
                          <div className="font-semibold text-slate-900">{line.particulars}</div>
                          {showNarration && line.narration && (
                            <div className="text-[10px] text-slate-500 italic mt-0.5">{line.narration}</div>
                          )}
                        </td>
                        <td className="p-2 text-right font-semibold text-slate-900 tabular-nums">
                          {debitVal > 0 ? debitVal.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                        </td>
                        <td className="p-2 text-right font-semibold text-slate-900 tabular-nums">
                          {creditVal > 0 ? creditVal.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                        </td>
                        <td className="p-2 text-right font-bold text-slate-900 tabular-nums">
                          {runBal.toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                          <span className="text-[10px] text-slate-500 font-normal">{runBalType}</span>
                        </td>
                      </tr>

                    {/* Expandable item details if toggled and available */}
                    {showItemDetails && line.items && line.items.length > 0 && (
                      <tr className="bg-slate-50/50">
                        <td></td>
                        <td colSpan={5} className="p-2 font-sans">
                          <div className="text-[10px] font-semibold text-slate-500 uppercase mb-1">
                            Document Line Items:
                          </div>
                          <div className="space-y-0.5">
                            {line.items.map((it: any, iIdx: number) => (
                              <div key={iIdx} className="text-[11px] text-slate-700 flex justify-between max-w-lg">
                                <span>• {it.item_name} ({it.quantity} {it.unit_symbol})</span>
                                <span className="font-mono text-slate-600">@ NPR {it.unit_price} = NPR {it.line_total}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400 italic font-sans">
                    {loading ? 'Fetching ledger records...' : 'No ledger transactions found for this period.'}
                  </td>
                </tr>
              )}

              {/* Totals Summary Row */}
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                <td colSpan={3} className="p-2 font-sans text-right uppercase">Period Totals:</td>
                <td className="p-2 text-right">
                  NPR {(ledgerData?.periodDebit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </td>
                <td className="p-2 text-right">
                  NPR {(ledgerData?.periodCredit || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </td>
                <td className="p-2 text-right">
                  NPR {(ledgerData?.closingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {ledgerData?.closingBalanceType}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Sales Modal */}
      {inspectSalesId && (
        <SalesInvoiceModal
          isOpen={!!inspectSalesId}
          onClose={() => setInspectSalesId(null)}
          onSaved={() => {}}
          invoiceId={inspectSalesId}
        />
      )}

      {/* Inspect Purchase Modal */}
      {inspectPurId && (
        <PurchaseInvoiceModal
          isOpen={!!inspectPurId}
          onClose={() => setInspectPurId(null)}
          onSaved={() => {}}
          purchaseId={inspectPurId}
        />
      )}
    </div>
  );
};
