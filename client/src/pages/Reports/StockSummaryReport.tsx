import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Download, Printer, RefreshCw, Search, BookOpen, Layers } from 'lucide-react';

export const StockSummaryReport: React.FC = () => {
  const { activeFiscalYear } = useAuth();

  const [itemType, setItemType] = useState<'ALL' | 'BOOK' | 'STATIONERY'>('ALL');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<{
    summary: any;
    items: any[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchStock = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/reports/stock-summary?fiscalYearId=${activeFiscalYear.id}`;
      if (itemType !== 'ALL') query += `&itemType=${itemType}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;

      const res = await api.get(query);
      if (res.success) {
        setData(res);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
  }, [activeFiscalYear, itemType, search]);

  const handleExportCsv = () => {
    if (!activeFiscalYear) return;
    let url = `/reports/stock-summary?fiscalYearId=${activeFiscalYear.id}&format=csv`;
    if (itemType !== 'ALL') url += `&itemType=${itemType}`;
    api.download(url, `Stock_Summary_${activeFiscalYear.name.replace(/\//g, '-')}.csv`);
  };

  const handleExportXlsx = () => {
    if (!activeFiscalYear) return;
    let url = `/reports/stock-summary?fiscalYearId=${activeFiscalYear.id}&format=xlsx`;
    if (itemType !== 'ALL') url += `&itemType=${itemType}`;
    api.download(url, `Stock_Summary_${activeFiscalYear.name.replace(/\//g, '-')}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              onClick={() => setItemType('ALL')}
              className={`px-2.5 py-1 font-medium rounded transition-colors ${
                itemType === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              All Types
            </button>
            <button
              type="button"
              onClick={() => setItemType('BOOK')}
              className={`px-2.5 py-1 font-medium rounded transition-colors flex items-center gap-1 ${
                itemType === 'BOOK' ? 'bg-rsm-600 text-white shadow-2xs' : 'text-slate-600'
              }`}
            >
              <BookOpen className="w-3 h-3" />
              <span>Books</span>
            </button>
            <button
              type="button"
              onClick={() => setItemType('STATIONERY')}
              className={`px-2.5 py-1 font-medium rounded transition-colors flex items-center gap-1 ${
                itemType === 'STATIONERY' ? 'bg-slate-700 text-white shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Stationery</span>
            </button>
          </div>

          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item code or title..."
              className="w-full pl-9 pr-3 py-1 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <button
            type="button"
            onClick={fetchStock}
            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded bg-white"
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
          <span className="text-[10px] text-slate-500 uppercase font-sans">Active Catalog Items</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{data?.summary?.totalItems || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Inward Received</span>
          <div className="text-lg font-bold text-emerald-700 tabular-nums">+{data?.summary?.grandInwardQty || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Total Outward Dispatched</span>
          <div className="text-lg font-bold text-rose-700 tabular-nums">-{data?.summary?.grandOutwardQty || 0}</div>
        </div>
        <div className="bg-white p-3 rounded-md border border-slate-200">
          <span className="text-[10px] text-slate-500 uppercase font-sans">Closing Stock Valuation (WAC)</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            NPR {(data?.summary?.grandClosingVal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Stock Summary Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="px-3 py-2">Item Code</th>
                <th className="px-3 py-2 min-w-[200px]">Item Title / Name</th>
                <th className="px-3 py-2">Group</th>
                <th className="px-3 py-2 text-center">Unit</th>
                <th className="px-3 py-2 text-right">Opening Qty</th>
                <th className="px-3 py-2 text-right">Inward</th>
                <th className="px-3 py-2 text-right">Outward</th>
                <th className="px-3 py-2 text-right font-bold">Closing Qty</th>
                <th className="px-3 py-2 text-right">WAC Cost (NPR)</th>
                <th className="px-3 py-2 text-right font-bold text-slate-900">Stock Value (NPR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans text-[11px]">
              {data?.items && data.items.length > 0 ? (
                data.items.map((row) => (
                  <tr key={row.itemId} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-600 font-medium">{row.code}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{row.name}</td>
                    <td className="px-3 py-2 text-slate-500">{row.groupName}</td>
                    <td className="px-3 py-2 text-center font-medium">{row.unitSymbol}</td>
                    <td className="px-3 py-2 text-right text-slate-600 tabular-nums">{row.openingQty}</td>
                    <td className="px-3 py-2 text-right text-emerald-700 font-medium tabular-nums">{row.inwardQty > 0 ? `+${row.inwardQty}` : '—'}</td>
                    <td className="px-3 py-2 text-right text-rose-700 font-medium tabular-nums">{row.outwardQty > 0 ? `-${row.outwardQty}` : '—'}</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      <span className={row.closingQty <= 0 ? 'text-rose-600' : 'text-slate-900'}>
                        {row.closingQty}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                      {(row.avgCost || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      {(row.closingValue || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400 italic font-sans">
                    {loading ? 'Calculating perpetual stock valuation...' : 'No inventory records found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
