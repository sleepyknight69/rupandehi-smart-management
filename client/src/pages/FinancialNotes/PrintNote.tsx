import React from 'react';
import { Printer, ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { FinancialNote, FinancialNoteLine } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface PrintNoteProps {
  note: FinancialNote;
  lines: FinancialNoteLine[];
  onBack: () => void;
}

// Convert numbers to English words
function numberToWords(num: number): string {
  if (!num || isNaN(num) || num === 0) return 'Zero Rupees Only';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function inWords(n: number): string {
    let str = '';
    if (n >= 10000000) {
      str += inWords(Math.floor(n / 10000000)) + ' Crore ';
      n %= 10000000;
    }
    if (n >= 100000) {
      str += inWords(Math.floor(n / 100000)) + ' Lakh ';
      n %= 100000;
    }
    if (n >= 1000) {
      str += inWords(Math.floor(n / 1000)) + ' Thousand ';
      n %= 1000;
    }
    if (n >= 100) {
      str += inWords(Math.floor(n / 100)) + ' Hundred ';
      n %= 100;
    }
    if (n > 0) {
      if (str !== '') str += 'and ';
      if (n < 20) str += a[n] + ' ';
      else str += b[Math.floor(n / 10)] + ' ' + a[n % 10] + ' ';
    }
    return str.trim();
  }

  const intPart = Math.floor(num);
  const words = inWords(intPart);
  return `Rupees ${words} Only`;
}

export const PrintNote: React.FC<PrintNoteProps> = ({
  note,
  lines,
  onBack
}) => {
  const { settings } = useAuth();
  const businessName = settings?.business_name || 'Commercial Enterprise';
  const businessType = settings?.business_type || 'Wholesale & Retail Trading';
  const address = settings?.address || 'Nepal';
  const panNumber = settings?.pan_number || 'N/A';

  const isCreditNote = note.note_type === 'CREDIT_NOTE';
  const title = isCreditNote ? 'CREDIT NOTE' : 'DEBIT NOTE';
  const badgeColor = isCreditNote ? 'bg-indigo-900' : 'bg-amber-900';

  const totalDebit = lines.reduce((acc, l) => acc + (l.debit_amount || l.debitAmount || 0), 0);
  const totalCredit = lines.reduce((acc, l) => acc + (l.credit_amount || l.creditAmount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="flex items-center justify-between no-print bg-white p-3 rounded-md border border-slate-200">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Note Details</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-xs transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span>Print Voucher (A4)</span>
        </button>
      </div>

      {/* Printable Sheet */}
      <div className="bg-white p-8 max-w-4xl mx-auto rounded-lg shadow-sm border border-slate-200 print:border-none print:shadow-none print:p-0">
        {/* Header with RSM Logo & Business Metadata */}
        <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <img
              src="/logo.png"
              alt="RSM Logo"
              className="w-16 h-16 object-contain"
            />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                {businessName}
              </h1>
              <p className="text-xs text-slate-600 font-medium">
                {businessType}
              </p>
              <p className="text-xs text-slate-600">
                {address}
              </p>
              <div className="text-xs font-mono font-bold text-slate-900 mt-1">
                PAN / VAT Regd. No: {panNumber}
              </div>
            </div>
          </div>

          <div className="text-right">
            <span className={`inline-block px-3 py-1 ${badgeColor} text-white font-bold text-xs uppercase tracking-wider rounded`}>
              {title}
            </span>
            <div className="text-[10px] text-slate-500 font-semibold tracking-wide mt-1 uppercase">
              Financial Adjustment Voucher
            </div>
            <div className="mt-2 text-xs font-mono space-y-0.5">
              <div>Series: <strong>{note.series || 'Main'}</strong></div>
              <div>Voucher No: <strong>{note.voucher_number}</strong></div>
              <div>Date (BS): <strong>{note.date_bs}</strong></div>
              <div>Date (AD): <strong>{note.date_ad}</strong></div>
              <div className="pt-1">
                Status:{' '}
                {note.status === 'POSTED' ? (
                  <span className="text-emerald-700 font-bold">POSTED</span>
                ) : (
                  <span className="text-rose-700 font-bold">CANCELLED</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Party & Linked Document Information */}
        <div className="grid grid-cols-2 gap-4 text-xs border border-slate-300 p-3 rounded mb-4">
          <div>
            <div className="text-[10px] uppercase font-semibold text-slate-500">
              {isCreditNote ? 'Customer / Beneficiary Party:' : 'Supplier / Debited Party:'}
            </div>
            <div className="font-bold text-sm text-slate-900 mt-0.5">
              {note.party_name || 'General Financial Adjustment'}
            </div>
            {note.party_code && (
              <div className="text-slate-600 font-mono text-[11px]">Party Code: {note.party_code}</div>
            )}
            {note.party_address && (
              <div className="text-slate-700">{note.party_address}</div>
            )}
            {note.party_phone && (
              <div className="text-slate-700 font-mono">Phone: {note.party_phone}</div>
            )}
            {note.party_pan && (
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                PAN: {note.party_pan}
              </div>
            )}
          </div>

          <div className="text-right space-y-1">
            <div className="text-[10px] uppercase font-semibold text-slate-500">Linked Document Reference</div>
            {note.related_document_number ? (
              <div className="bg-slate-50 border border-slate-200 rounded p-2 text-right">
                <div className="font-bold text-slate-800">
                  {note.related_document_type === 'SALES_INVOICE' ? 'Sales Invoice:' : 'Purchase Bill:'}{' '}
                  <span className="font-mono text-rsm-700">{note.related_document_number}</span>
                </div>
                {note.related_document_total !== undefined && note.related_document_total !== null && (
                  <div className="text-slate-600 font-mono text-[11px]">
                    Invoice Total: NPR {Number(note.related_document_total).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                )}
                <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                  Applied to Bill Outstanding Balance
                </div>
              </div>
            ) : (
              <div className="text-slate-500 italic text-[11px] pt-1">
                Direct Account Adjustment (Not linked to specific bill)
              </div>
            )}

            {note.created_by_name && (
              <div className="text-[11px] text-slate-500 pt-1">
                Recorded By: <span className="font-medium text-slate-700">{note.created_by_name}</span>
              </div>
            )}
          </div>
        </div>

        {/* Double-Entry Ledger Lines Table */}
        <table className="w-full text-left text-xs border border-slate-300 mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
              <th className="p-2 border-r border-slate-300 w-10 text-center">S.N.</th>
              <th className="p-2 border-r border-slate-300 w-14 text-center">D/C</th>
              <th className="p-2 border-r border-slate-300">Account Particulars & Short Narration</th>
              <th className="p-2 border-r border-slate-300 text-right w-32">Debit (NPR)</th>
              <th className="p-2 text-right w-32">Credit (NPR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 font-mono text-xs">
            {lines.map((line, idx) => {
              const dc = line.dc_type || line.dcType;
              const debit = line.debit_amount || line.debitAmount || 0;
              const credit = line.credit_amount || line.creditAmount || 0;
              const shortNarration = line.short_narration || line.shortNarration;

              return (
                <tr key={line.id || idx}>
                  <td className="p-2 border-r border-slate-300 text-center text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-center font-bold">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] ${
                        dc === 'DR'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {dc === 'DR' ? 'Dr' : 'Cr'}
                    </span>
                  </td>
                  <td className="p-2 border-r border-slate-300 font-sans">
                    <div className="font-semibold text-slate-900">
                      {line.account_name || `Account #${line.account_id || line.accountId}`}
                    </div>
                    {line.account_code && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        Code: {line.account_code}
                      </div>
                    )}
                    {shortNarration && (
                      <div className="text-[11px] text-slate-600 italic font-sans mt-0.5">
                        ↳ {shortNarration}
                      </div>
                    )}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-mono font-medium text-slate-900">
                    {debit > 0 ? debit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                  </td>
                  <td className="p-2 text-right font-mono font-medium text-slate-900">
                    {credit > 0 ? credit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-800 text-xs">
              <td colSpan={3} className="p-2 border-r border-slate-300 text-right uppercase tracking-wider font-sans">
                Voucher Total:
              </td>
              <td className="p-2 border-r border-slate-300 text-right font-mono text-slate-900">
                NPR {totalDebit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </td>
              <td className="p-2 text-right font-mono text-slate-900">
                NPR {totalCredit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Narration, Words and Notes */}
        <div className="grid grid-cols-2 gap-4 pt-1 mb-8">
          <div className="space-y-2 text-xs">
            <div className="border border-slate-300 p-2.5 rounded bg-slate-50">
              <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                Amount in Words:
              </span>
              <span className="font-semibold text-slate-900 italic">
                {numberToWords(note.total_amount || totalDebit)}
              </span>
            </div>

            {note.cancellation_reason && (
              <div className="border border-rose-200 bg-rose-50 text-rose-800 p-2 rounded text-xs">
                <strong>Cancellation Reason:</strong> {note.cancellation_reason}
              </div>
            )}
          </div>

          <div className="border border-slate-300 p-2.5 rounded text-xs space-y-1">
            <span className="text-[10px] font-semibold uppercase text-slate-500 block">
              Overall Narration / Remarks:
            </span>
            <div className="text-slate-800 italic">
              {note.narration || 'No general narration provided.'}
            </div>
            <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-200 mt-2">
              Note: This is a financial adjustment voucher without inventory movement. Tax amounts on original invoices remain unchanged.
            </div>
          </div>
        </div>

        {/* Signature Box */}
        <div className="grid grid-cols-3 gap-8 mt-16 pt-8 text-center text-xs">
          <div className="border-t border-slate-400 pt-1">
            <span>Prepared By</span>
          </div>
          <div className="border-t border-slate-400 pt-1">
            <span>Checked / Verified By</span>
          </div>
          <div className="border-t border-slate-400 pt-1">
            <span className="font-semibold">Authorized Signatory</span>
          </div>
        </div>
      </div>
    </div>
  );
};
