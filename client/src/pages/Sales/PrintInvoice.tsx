import React, { useMemo } from 'react';
import { Printer, ArrowLeft } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext';
import { buildDynamicFonePayQr } from '../../services/fonepayQr';

interface PrintInvoiceProps {
  invoice: any;
  items: any[];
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

export const PrintInvoice: React.FC<PrintInvoiceProps> = ({
  invoice,
  items,
  onBack
}) => {
  const { settings } = useAuth();
  const businessName = settings?.business_name || 'Commercial Enterprise';
  const businessType = settings?.business_type || 'Wholesale & Retail Trading';
  const address = settings?.address || 'Nepal';
  const panNumber = settings?.pan_number || 'N/A';

  const grossSubtotal = invoice?.subtotal || 0;
  const lineDiscountTotal = invoice?.line_discount_total || 0;
  const invDiscountAmount = invoice?.invoice_discount_amount || 0;
  const roundingAdjustment = invoice?.rounding_adjustment || 0;
  const totalAmount = invoice?.total_amount || 0;
  const paidAmount = invoice?.paid_amount || 0;
  const outstandingBalance = invoice?.outstanding_balance || 0;

  const dynamicFonePayQr = useMemo(() => {
    if (!settings?.fonepay_qr_string || !totalAmount || totalAmount <= 0) return null;
    try {
      return buildDynamicFonePayQr(settings.fonepay_qr_string, totalAmount, invoice?.invoice_number);
    } catch {
      return null;
    }
  }, [settings?.fonepay_qr_string, totalAmount, invoice?.invoice_number]);

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="flex items-center justify-between no-print bg-white p-3 rounded-md border border-slate-200">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Invoice Entry / List</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-xs"
        >
          <Printer className="w-4 h-4" />
          <span>Print Document (A4)</span>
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
            <span className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-xs uppercase tracking-wider rounded">
              INVOICE / BILL OF SUPPLY
            </span>
            <div className="mt-2 text-xs font-mono space-y-0.5">
              <div>Invoice No: <strong>{invoice.invoice_number}</strong></div>
              <div>Date (BS): <strong>{invoice.date_bs}</strong></div>
              <div>Date (AD): <strong>{invoice.date_ad}</strong></div>
              <div>Fiscal Year: <strong>{invoice.fiscal_year_name || '2082/83 BS'}</strong></div>
            </div>
          </div>
        </div>

        {/* Customer & Billing Details */}
        <div className="grid grid-cols-2 gap-4 text-xs border border-slate-300 p-3 rounded mb-4">
          <div>
            <div className="text-[10px] uppercase font-semibold text-slate-500">Billed To (Customer):</div>
            <div className="font-bold text-sm text-slate-900 mt-0.5">{invoice.customer_name}</div>
            <div className="text-slate-700">{invoice.customer_address || '—'}</div>
            <div className="text-slate-700 font-mono">Phone: {invoice.customer_phone || '—'}</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5">
              Customer PAN: {invoice.customer_pan || '—'}
            </div>
          </div>

          <div className="text-right space-y-1">
            <div>
              <span className="text-slate-500">Payment Mode:</span>{' '}
              <strong className="font-mono uppercase">{invoice.payment_mode}</strong>
            </div>
            {invoice.settlement_account_name && (
              <div>
                <span className="text-slate-500">Settled Via:</span>{' '}
                <span>{invoice.settlement_account_name}</span>
              </div>
            )}
            {invoice.cheque_number && (
              <div>
                <span className="text-slate-500">Cheque Ref:</span>{' '}
                <span className="font-mono">#{invoice.cheque_number} ({invoice.cheque_bank || 'Bank'})</span>
              </div>
            )}
            {invoice.narration && (
              <div className="italic text-slate-600 text-[11px] mt-1">
                Remarks: {invoice.narration}
              </div>
            )}
          </div>
        </div>

        {/* Invoice Line Items Table - PAN Wholesale Clean Layout */}
        <table className="w-full text-left text-xs border border-slate-300 mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
              <th className="p-2 border-r border-slate-300 w-8 text-center">S.N.</th>
              <th className="p-2 border-r border-slate-300">Particulars / Book Title / Stationery Description</th>
              <th className="p-2 border-r border-slate-300 text-center w-16">Unit</th>
              <th className="p-2 border-r border-slate-300 text-right w-16">Qty</th>
              <th className="p-2 border-r border-slate-300 text-right w-20">Rate</th>
              <th className="p-2 border-r border-slate-300 text-right w-20">Disc</th>
              <th className="p-2 text-right w-24">Total (NPR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 font-mono text-[11px]">
            {items.map((it, idx) => (
              <tr key={it.id || idx}>
                <td className="p-1.5 border-r border-slate-300 text-center text-slate-500">{idx + 1}</td>
                <td className="p-1.5 border-r border-slate-300 font-sans">
                  <div className="font-semibold text-slate-900">{it.item_name || it.name}</div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {it.item_code || it.code}
                    {it.author ? ` • Author: ${it.author}` : ''}
                    {it.publisher ? ` • Pub: ${it.publisher}` : ''}
                  </div>
                </td>
                <td className="p-1.5 border-r border-slate-300 text-center text-slate-600 font-sans">
                  {it.unit_symbol || it.unitSymbol || 'Pcs'}
                </td>
                <td className="p-1.5 border-r border-slate-300 text-right font-bold">{it.quantity}</td>
                <td className="p-1.5 border-r border-slate-300 text-right">
                  {(it.list_price || it.listPrice || 0).toFixed(2)}
                </td>
                <td className="p-1.5 border-r border-slate-300 text-right">
                  {it.discount_percent
                    ? `${it.discount_percent}%`
                    : it.discount_amount
                    ? `${it.discount_amount.toFixed(2)}`
                    : '0'}
                </td>
                <td className="p-1.5 text-right font-bold text-slate-900">
                  {(it.line_total || it.lineTotal || 0).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Financial Summary & Amount in Words */}
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="text-xs space-y-2">
            <div className="border border-slate-300 p-2.5 rounded bg-slate-50">
              <span className="text-[10px] font-semibold uppercase text-slate-500 block">Amount in Words:</span>
              <span className="font-semibold text-slate-900 italic">
                {numberToWords(totalAmount)}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              Terms: Goods once sold will only be accepted for return within 7 business days with this original bill.
            </div>

            {dynamicFonePayQr && (
              <div className="flex items-center gap-3 border border-slate-300 rounded p-2 bg-white">
                <QRCodeSVG value={dynamicFonePayQr} size={96} level="M" includeMargin />
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-rose-600">
                    FonePay
                  </p>
                  <p className="text-[10px] font-semibold text-slate-800">Scan to pay</p>
                  <p className="text-sm font-bold tabular-nums text-slate-900">
                    NPR {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </p>
                  {invoice?.invoice_number && (
                    <p className="text-[9px] font-semibold text-rose-700">
                      Paid to bill : {invoice.invoice_number}
                    </p>
                  )}
                  <p className="text-[9px] text-slate-500">Amount embedded in QR</p>
                </div>
              </div>
            )}
          </div>

          <div className="border border-slate-300 rounded p-3 text-xs font-mono space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Gross Subtotal:</span>
              <span>NPR {grossSubtotal.toFixed(2)}</span>
            </div>

            {lineDiscountTotal > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Line Discounts:</span>
                <span className="text-rose-600">- NPR {lineDiscountTotal.toFixed(2)}</span>
              </div>
            )}

            {invDiscountAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Special Bill Discount:</span>
                <span className="text-rose-600">- NPR {invDiscountAmount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-slate-500 text-[10px]">
              <span>Rounding Adjustment:</span>
              <span>NPR {roundingAdjustment.toFixed(2)}</span>
            </div>

            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t-2 border-slate-800">
              <span>Grand Total:</span>
              <span>NPR {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            </div>

            {paidAmount > 0 && (
              <div className="flex justify-between text-xs text-emerald-700 pt-1 border-t border-slate-200">
                <span>Amount Settled / Paid:</span>
                <span>NPR {paidAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            )}

            {outstandingBalance > 0 && (
              <div className="flex justify-between text-xs text-rose-700 font-bold">
                <span>Due Outstanding Balance:</span>
                <span>NPR {outstandingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
          </div>
        </div>

        {/* Signature Box */}
        <div className="grid grid-cols-3 gap-8 mt-16 pt-8 text-center text-xs">
          <div className="border-t border-slate-400 pt-1">
            <span>Customer's Signature</span>
          </div>
          <div className="border-t border-slate-400 pt-1">
            <span>Prepared & Checked By</span>
          </div>
          <div className="border-t border-slate-400 pt-1">
            <span className="font-semibold">For: New Rupandehi Books & Stationers</span>
          </div>
        </div>
      </div>
    </div>
  );
};
