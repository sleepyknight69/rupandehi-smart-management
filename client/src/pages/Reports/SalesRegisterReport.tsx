import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DatePickerBS } from '../../components/DatePickerBS';
import { Download, Printer, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';

export const SalesRegisterReport: React.FC = () => {
  const { activeFiscalYear, datePreference } = useAuth();

  const [startDateAd, setStartDateAd] = useState('');
  const [startDateBs, setStartDateBs] = useState('');
  const [endDateAd, setEndDateAd] = useState('');
  const [endDateBs, setEndDateBs] = useState('');

  const [expandedInvoiceId, setExpandedInvoiceId] = useState<number | null>(null);

  const [data, setData] = useState<{
    summary: any;
    invoices: any[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchRegister = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/reports/sales-register?fiscalYearId=${activeFiscalYear.id}`;
      if (startDateAd) query += `&startDate=${startDateAd}`;
      if (endDateAd) query += `&endDate=${endDateAd}`;

      const res = await api.get(query);
      if (res.success) {
        setData(res);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegister();
  }, [activeFiscalYear, startDateAd, endDateAd]);

  const handleExportCsv = () => {
    if (!activeFiscalYear) return;
    let url = `/reports/sales-register?fiscalYearId=${activeFiscalYear.id}&format=csv`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Sales_Register_${activeFiscalYear.name.replace(/\//g, '-')}.csv`);
  };

  const handleExportXlsx = () => {
    if (!activeFiscalYear) return;
    let url = `/reports/sales-register?fiscalYearId=${activeFiscalYear.id}&format=xlsx`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Sales_Register_${activeFiscalYear.name.replace(/\//g, '-')}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-48">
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
          <div className="w-48">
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
          <button
            type="button"
            onClick={fetchRegister}
            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded mt-5 bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs text-white bg-rsm-600 hover:bg-rsm-700 rounded"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-sans">
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Invoices</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{data?.summary?.totalBills || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Quantity</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{data?.summary?.totalQuantity || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Taxable Subtotal</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            NPR {(data?.summary?.totalTaxable || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Sales Turnover</span>
          <div className="text-lg font-bold text-rsm-700 tabular-nums">
            NPR {(data?.summary?.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Sales Register Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
              <th className="px-3 py-2 w-8"></th>
              <th className="px-3 py-2">Invoice No</th>
              <th className="px-3 py-2">Date ({datePreference})</th>
              <th className="px-3 py-2">Customer Name</th>
              <th className="px-3 py-2">PAN / VAT</th>
              <th className="px-3 py-2 text-center">Payment</th>
              <th className="px-3 py-2 text-right">Taxable</th>
              <th className="px-3 py-2 text-right">VAT 13%</th>
              <th className="px-3 py-2 text-right font-semibold">Total Amount (NPR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-sans text-[11px]">
            {data?.invoices && data.invoices.length > 0 ? (
              data.invoices.map((inv) => (
                <React.Fragment key={inv.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedInvoiceId(expandedInvoiceId === inv.id ? null : inv.id)
                        }
                        className="p-0.5 text-slate-400 hover:text-slate-800"
                      >
                        {expandedInvoiceId === inv.id ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-900">{inv.invoice_number}</td>
                    <td className="px-3 py-2 font-medium">{datePreference === 'BS' ? inv.date_bs : inv.date_ad}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{inv.customer_name}</td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">{inv.customer_pan || '—'}</td>
                    <td className="px-3 py-2 text-center">
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700">
                        {inv.payment_mode}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700 tabular-nums">
                      {(inv.taxable_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right text-blue-700 tabular-nums">
                      {(inv.vat_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      {(inv.total_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>

                  {/* Expanded Items */}
                  {expandedInvoiceId === inv.id && (
                    <tr className="bg-slate-50/70">
                      <td></td>
                      <td colSpan={8} className="p-3 font-sans">
                        <div className="text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Invoiced Line Items:
                        </div>
                        <div className="border border-slate-200 rounded overflow-hidden bg-white">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-100 text-slate-600 font-semibold">
                              <tr>
                                <th className="p-1.5">Code</th>
                                <th className="p-1.5">Book / Item Title</th>
                                <th className="p-1.5 text-right">Qty</th>
                                <th className="p-1.5 text-center">Unit</th>
                                <th className="p-1.5 text-right">Rate</th>
                                <th className="p-1.5 text-right">Disc %</th>
                                <th className="p-1.5 text-right">Net Line Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono">
                              {inv.items.map((it: any) => (
                                <tr key={it.id}>
                                  <td className="p-1.5 text-slate-500">{it.item_code}</td>
                                  <td className="p-1.5 font-sans font-medium text-slate-900">{it.item_name}</td>
                                  <td className="p-1.5 text-right font-bold">{it.quantity}</td>
                                  <td className="p-1.5 text-center font-sans">{it.unit_symbol}</td>
                                  <td className="p-1.5 text-right">{it.list_price.toFixed(2)}</td>
                                  <td className="p-1.5 text-right">{it.discount_percent}%</td>
                                  <td className="p-1.5 text-right font-bold text-slate-900">{it.line_total.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            ) : (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400 italic font-sans">
                  {loading ? 'Loading sales register...' : 'No sales invoices recorded for this period.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
