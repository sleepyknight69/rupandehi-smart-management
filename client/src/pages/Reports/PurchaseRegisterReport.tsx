import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DatePickerBS } from '../../components/DatePickerBS';
import { Download, Printer, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';

export const PurchaseRegisterReport: React.FC = () => {
  const { activeFiscalYear, datePreference } = useAuth();

  const [startDateAd, setStartDateAd] = useState('');
  const [startDateBs, setStartDateBs] = useState('');
  const [endDateAd, setEndDateAd] = useState('');
  const [endDateBs, setEndDateBs] = useState('');

  const [expandedPurId, setExpandedPurId] = useState<number | null>(null);

  const [data, setData] = useState<{
    summary: any;
    purchases: any[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchRegister = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/reports/purchase-register?fiscalYearId=${activeFiscalYear.id}`;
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
    let url = `/reports/purchase-register?fiscalYearId=${activeFiscalYear.id}&format=csv`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Purchase_Register_${activeFiscalYear.name.replace(/\//g, '-')}.csv`);
  };

  const handleExportXlsx = () => {
    if (!activeFiscalYear) return;
    let url = `/reports/purchase-register?fiscalYearId=${activeFiscalYear.id}&format=xlsx`;
    if (startDateAd) url += `&startDate=${startDateAd}`;
    if (endDateAd) url += `&endDate=${endDateAd}`;
    api.download(url, `Purchase_Register_${activeFiscalYear.name.replace(/\//g, '-')}.xlsx`);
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
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Bills</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{data?.summary?.totalBills || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Received Units</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{data?.summary?.totalQuantity || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Input VAT Claimable</span>
          <div className="text-lg font-bold text-blue-700 tabular-nums">
            NPR {(data?.summary?.totalVat || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Consignment Purchases</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            NPR {(data?.summary?.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Purchase Register Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
              <th className="px-3 py-2 w-8"></th>
              <th className="px-3 py-2">Purchase No</th>
              <th className="px-3 py-2">Supplier Bill No</th>
              <th className="px-3 py-2">Date ({datePreference})</th>
              <th className="px-3 py-2">Supplier / Publisher</th>
              <th className="px-3 py-2">PAN / VAT</th>
              <th className="px-3 py-2 text-right">Taxable</th>
              <th className="px-3 py-2 text-right">Input VAT</th>
              <th className="px-3 py-2 text-right font-semibold">Total Amount (NPR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-sans text-[11px]">
            {data?.purchases && data.purchases.length > 0 ? (
              data.purchases.map((pur) => (
                <React.Fragment key={pur.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPurId(expandedPurId === pur.id ? null : pur.id)
                        }
                        className="p-0.5 text-slate-400 hover:text-slate-800"
                      >
                        {expandedPurId === pur.id ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-900">{pur.purchase_number}</td>
                    <td className="px-3 py-2 text-slate-600">{pur.supplier_bill_no || '—'}</td>
                    <td className="px-3 py-2 font-medium">{datePreference === 'BS' ? pur.date_bs : pur.date_ad}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{pur.supplier_name}</td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">{pur.supplier_pan || '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-700 tabular-nums">
                      {(pur.taxable_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right text-blue-700 tabular-nums">
                      {(pur.vat_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      {(pur.total_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>

                  {/* Expanded Items */}
                  {expandedPurId === pur.id && (
                    <tr className="bg-slate-50/70">
                      <td></td>
                      <td colSpan={8} className="p-3 font-sans">
                        <div className="text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Inward Received Items:
                        </div>
                        <div className="border border-slate-200 rounded overflow-hidden bg-white">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-100 text-slate-600 font-semibold">
                              <tr>
                                <th className="p-1.5">Code</th>
                                <th className="p-1.5">Book / Item Title</th>
                                <th className="p-1.5 text-right">Inward Qty</th>
                                <th className="p-1.5 text-center">Unit</th>
                                <th className="p-1.5 text-right">Cost Rate</th>
                                <th className="p-1.5 text-right">Disc %</th>
                                <th className="p-1.5 text-right">Net Line Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono">
                              {pur.items.map((it: any) => (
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
                  {loading ? 'Loading purchase register...' : 'No purchase bills recorded for this period.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
