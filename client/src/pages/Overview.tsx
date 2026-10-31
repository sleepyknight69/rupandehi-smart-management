import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Users,
  Building,
  Package,
  PlusCircle,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar as CalendarIcon,
  RefreshCw,
  Banknote,
  AlertTriangle,
  CheckCircle2,
  PieChart as PieIcon,
  BarChart3,
  ArrowRight,
  ShieldCheck,
  Zap
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { QuickJumpBar } from '../components/QuickJumpBar';

interface OverviewProps {
  onNavigate: (nav: any, extraParams?: any) => void;
}

export const Overview: React.FC<OverviewProps> = ({ onNavigate }) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOverview = async (showLoading = true) => {
    if (!activeFiscalYear) return;
    if (showLoading) setLoading(true);
    try {
      const res = await api.get(`/reports/overview?fiscalYearId=${activeFiscalYear.id}`);
      if (res.success) {
        setData(res);
      }
    } catch {
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview(true);

    const handleFocus = () => {
      fetchOverview(false);
    };
    const handleDataUpdated = () => {
      fetchOverview(false);
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('rsm-data-updated', handleDataUpdated);

    // Live background polling every 5 seconds so sales, purchases, and receivables update in real time
    const pollTimer = setInterval(() => {
      fetchOverview(false);
    }, 5000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('rsm-data-updated', handleDataUpdated);
      clearInterval(pollTimer);
    };
  }, [activeFiscalYear]);

  // Handle Mark Cheque Cleared directly from dashboard
  const handleMarkChequeCleared = async (chequeId: number) => {
    try {
      await api.put(`/calendar/events/${chequeId}`, { status: 'CLEARED' });
      fetchOverview(false);
    } catch {
      alert('Failed to mark cheque as cleared');
    }
  };

  const metrics = data?.metrics || {
    salesTotal: data?.sales?.total || 0,
    salesCount: data?.sales?.count || 0,
    purchasesTotal: data?.purchases?.total || 0,
    purchasesCount: data?.purchases?.count || 0,
    customerReceivables: data?.receivables?.total || 0,
    supplierPayables: data?.payables?.total || 0,
    totalStockQty: data?.inventory?.totalStockQty || 0,
    totalStockValue: data?.inventory?.totalStockValue || 0,
    cashBankLiquidity: data?.cashBankLiquidity || 0
  };

  // Monthly trends for Bar Chart
  const monthlyTrends: { month: string; sales: number; purchases: number }[] = data?.monthlyTrends || [];
  const maxTrendVal = Math.max(
    ...monthlyTrends.map((t) => Math.max(t.sales, t.purchases)),
    1000
  );

  // Top selling items
  const topSellingItems = data?.topSellingItems || [];
  const maxItemVal = Math.max(...topSellingItems.map((i: any) => i.total_amount), 100);

  // Payment mode breakdown
  const paymentBreakdown = data?.paymentModeBreakdown || [];
  const totalSalesFromModes = paymentBreakdown.reduce((sum: number, b: any) => sum + (b.total || 0), 0) || 1;

  // Upcoming Cheques
  const upcomingCheques = data?.upcomingCheques || [];

  // Low stock items
  const lowStockItems = data?.lowStockItems || [];

  return (
    <div className="space-y-6">
      {/* Quick Jump Bar */}
      <QuickJumpBar currentNav="overview" onNavigate={onNavigate} />

      {/* Header with Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Wholesale Dashboard</span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rsm-50 text-rsm-700 border border-rsm-200">
              <span className="w-1.5 h-1.5 rounded-full bg-rsm-600 animate-pulse"></span>
              Live Real-Time
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Active Fiscal Year: <span className="font-semibold text-slate-700">{activeFiscalYear?.name}</span> ({activeFiscalYear?.start_date_bs} to {activeFiscalYear?.end_date_bs} BS)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchOverview(true)}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md border border-slate-300 bg-white shadow-2xs"
            title="Refresh overview metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sales-add')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-2xs"
          >
            <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>New Sale</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('purchases-add')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors shadow-2xs"
          >
            <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
            <span>New Purchase</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors shadow-2xs"
          >
            <CalendarIcon className="w-4 h-4 text-slate-500" />
            <span>Cheques & Reminders</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards - 6 Key Financial Metrics (Interactive & Clickable to Navigate to Details) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
        {/* 1. Sales */}
        <div
          onClick={() => onNavigate('sales-list')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-rsm-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view full Sales List & Invoices"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-rsm-700 transition-colors">Total Sales</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-rsm-700 border border-slate-200 group-hover:bg-rsm-50 group-hover:border-rsm-300 transition-colors">
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 group-hover:text-rsm-700 transition-colors truncate">
            NPR {metrics.salesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span className="tabular-nums">{metrics.salesCount} bills</span>
            <span className="text-rsm-600 group-hover:text-rsm-800 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>

        {/* 2. Purchases */}
        <div
          onClick={() => onNavigate('purchases-list')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-blue-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view Purchases List & Bills"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-blue-700 transition-colors">Purchases</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 group-hover:bg-blue-50 group-hover:border-blue-300 group-hover:text-blue-700 transition-colors">
              <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 group-hover:text-blue-700 transition-colors truncate">
            NPR {metrics.purchasesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span className="tabular-nums">{metrics.purchasesCount} bills</span>
            <span className="text-blue-600 group-hover:text-blue-800 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>

        {/* 3. Customer Receivables */}
        <div
          onClick={() => onNavigate('accounts')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view Customer Accounts & Khatas"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-emerald-700 transition-colors">Receivables</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-rsm-700 border border-slate-200 group-hover:bg-emerald-50 group-hover:border-emerald-300 group-hover:text-emerald-700 transition-colors">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
            NPR {metrics.customerReceivables.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span>Customer khatas</span>
            <span className="text-emerald-600 group-hover:text-emerald-800 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>

        {/* 4. Supplier Payables */}
        <div
          onClick={() => onNavigate('accounts')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-amber-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view Supplier Payables & Khatas"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-amber-700 transition-colors">Payables</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 group-hover:bg-amber-50 group-hover:border-amber-300 group-hover:text-amber-700 transition-colors">
              <Building className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 group-hover:text-amber-700 transition-colors truncate">
            NPR {metrics.supplierPayables.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span>Due publishers</span>
            <span className="text-amber-600 group-hover:text-amber-800 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>

        {/* 5. Inventory Valuation */}
        <div
          onClick={() => onNavigate('items')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-indigo-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view Items & Stock Inventory"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-indigo-700 transition-colors">Stock Value</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-rsm-700 border border-slate-200 group-hover:bg-indigo-50 group-hover:border-indigo-300 group-hover:text-indigo-700 transition-colors">
              <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
            NPR {metrics.totalStockValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span className="truncate tabular-nums">{metrics.totalStockQty.toLocaleString()} units</span>
            <span className="text-indigo-600 group-hover:text-indigo-800 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>

        {/* 6. Cash & Bank Liquidity */}
        <div
          onClick={() => onNavigate('accounts')}
          className="bg-white p-3 sm:p-4 rounded-lg border border-slate-200 shadow-2xs hover:shadow-md hover:border-slate-400 transition-all cursor-pointer group hover:scale-[1.01] select-none"
          title="Click to view Cash & Bank Ledger Accounts"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-slate-800 transition-colors">Cash & Bank</span>
            <span className="p-1 sm:p-1.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 group-hover:bg-slate-200 transition-colors">
              <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2 text-sm sm:text-lg lg:text-xl font-bold font-sans tabular-nums text-slate-900 truncate">
            NPR {metrics.cashBankLiquidity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between font-sans">
            <span>Liquid balance</span>
            <span className="text-slate-600 group-hover:text-slate-900 font-semibold flex items-center gap-0.5">
              <span>View</span>
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </span>
          </div>
        </div>
      </div>

      {/* Charts Section: Monthly Sales vs Purchases + Payment Modes & Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Sales vs Purchases Comparative Bar Chart (8 cols) */}
        <div className="lg:col-span-8 bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-rsm-600" />
                <span>Monthly Revenue & Inward Stock Comparison</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Sales Invoices vs Publisher Purchases across months</p>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 text-xs font-semibold">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-rsm-600 inline-block" />
                <span className="text-slate-700">Sales</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
                <span className="text-slate-700">Purchases</span>
              </div>
            </div>
          </div>

          {/* Clean SVG Responsive Bar Chart */}
          <div className="h-60 w-full relative flex items-end gap-3 pt-6 pb-6 px-2 border-b border-slate-200">
            {monthlyTrends.map((trend, i) => {
              const salesHeight = Math.max(6, Math.round((trend.sales / maxTrendVal) * 180));
              const purchaseHeight = Math.max(6, Math.round((trend.purchases / maxTrendVal) * 180));

              return (
                <div key={trend.month || i} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                  {/* Tooltip hover */}
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-12 z-20 bg-slate-900 text-white text-xs rounded px-2.5 py-1.5 pointer-events-none whitespace-nowrap shadow-md">
                    <div className="font-semibold">{trend.month}</div>
                    <div className="text-rsm-200">Sales: NPR {trend.sales.toLocaleString()}</div>
                    <div className="text-slate-300">Purchases: NPR {trend.purchases.toLocaleString()}</div>
                  </div>

                  {/* Bars Container */}
                  <div className="w-full flex items-end justify-center gap-1.5">
                    {/* Sales Bar */}
                    <div
                      style={{ height: `${salesHeight}px` }}
                      className="w-1/2 max-w-[20px] bg-rsm-600 hover:bg-rsm-700 rounded-t transition-all shadow-2xs"
                    />
                    {/* Purchase Bar */}
                    <div
                      style={{ height: `${purchaseHeight}px` }}
                      className="w-1/2 max-w-[20px] bg-slate-400 hover:bg-slate-500 rounded-t transition-all shadow-2xs"
                    />
                  </div>

                  {/* Month Label */}
                  <span className="text-xs text-slate-500 mt-2 truncate max-w-[50px] font-mono">
                    {trend.month}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-3 text-xs text-slate-500 font-sans">
            <span>Fiscal Year Activity Summary</span>
            <span className="font-semibold text-slate-900">
              Net Surplus: NPR {(metrics.salesTotal - metrics.purchasesTotal).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Right Column: Top Products & Cash vs Credit Breakdown (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Top Selling Books / Items */}
          <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
              <span>Top 5 Best-Selling Titles</span>
              <Package className="w-4 h-4 text-slate-400" />
            </h3>

            {topSellingItems.length > 0 ? (
              <div className="space-y-3.5">
                {topSellingItems.map((item: any, idx: number) => {
                  const pct = Math.round((item.total_amount / maxItemVal) * 100);
                  return (
                    <div key={item.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 truncate max-w-[170px]" title={item.name}>
                          {idx + 1}. {item.name}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          NPR {item.total_amount.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="bg-rsm-600 h-2 rounded-full"
                        />
                      </div>
                      <div className="text-xs text-slate-400 flex justify-between">
                        <span>{item.total_qty} units sold</span>
                        <span>{pct}% share</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 italic">
                No posted sales for item rankings yet.
              </div>
            )}
          </div>

          {/* Billing Settlement Split */}
          <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
              <span>Billing Settlement Split</span>
              <PieIcon className="w-4 h-4 text-slate-400" />
            </h3>

            {paymentBreakdown.length > 0 ? (
              <div className="space-y-2.5 text-xs">
                {paymentBreakdown.map((pm: any) => {
                  const share = Math.round((pm.total / totalSalesFromModes) * 100);
                  return (
                    <div key={pm.payment_mode} className="flex items-center justify-between p-2.5 rounded bg-slate-50 border border-slate-200">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-rsm-600" />
                        <span className="font-semibold text-slate-800">{pm.payment_mode}</span>
                        <span className="text-xs text-slate-400">({pm.count} bills)</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-bold text-slate-900">NPR {pm.total.toLocaleString()}</span>
                        <span className="text-xs text-slate-500 ml-1.5 font-sans font-medium">{share}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-400 italic">
                No settlement data yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cheque Clearance Reminders & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cheques Clearance Reminder Widget (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 bg-slate-200/80 text-slate-700 rounded-md">
                <CalendarIcon className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Upcoming Cheque Clearance Alerts
                </h3>
                <p className="text-xs text-slate-500">Maturity dates & scheduled bank clearances</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs text-rsm-600 hover:text-rsm-800 font-semibold flex items-center gap-1"
            >
              <span>View Calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 divide-y divide-slate-100 text-xs">
            {upcomingCheques.length > 0 ? (
              upcomingCheques.map((chq: any) => (
                <div key={chq.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                      <span>{chq.title}</span>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-xs font-mono">
                        #{chq.cheque_number || 'N/A'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 font-mono">
                      <span>Date: {chq.date_bs || chq.date_ad}</span>
                      {chq.bank_name && <span>• Bank: {chq.bank_name}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-bold text-sm text-slate-900">
                      NPR {(chq.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMarkChequeCleared(chq.id)}
                      className="px-2.5 py-1 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-2xs"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 italic">
                No pending cheques due for clearance at this time.
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Alerts (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 bg-slate-200/80 text-slate-700 rounded-md">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                  Low Stock & Depleted Alerts
                </h3>
                <p className="text-xs text-slate-500">Books & stationery needing re-order</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('items')}
              className="text-xs text-rsm-600 hover:text-rsm-800 font-semibold"
            >
              Catalog &rarr;
            </button>
          </div>

          <div className="p-4 divide-y divide-slate-100 text-xs">
            {lowStockItems.length > 0 ? (
              lowStockItems.map((itm: any) => (
                <div key={itm.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="truncate">
                    <div className="font-semibold text-slate-900 text-sm truncate">{itm.name}</div>
                    <div className="text-xs text-slate-400 font-mono">SKU: {itm.code}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300 shrink-0">
                    {itm.currentQty} Left
                  </span>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 italic">
                All inventory items currently above minimum re-order thresholds.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Recent Transactions</h3>
            <p className="text-xs text-slate-500">Latest posted sales invoices, purchases and vouchers</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs text-rsm-600 hover:text-rsm-800 font-semibold"
          >
            Full Registers &rarr;
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200 text-xs uppercase tracking-wider">
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Document No</th>
                <th className="px-4 py-3">Date ({datePreference})</th>
                <th className="px-4 py-3">Party / Customer / Supplier</th>
                <th className="px-4 py-3 text-right">Amount (NPR)</th>
                <th className="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans text-slate-700">
              {data && data.recentTransactions && data.recentTransactions.length > 0 ? (
                data.recentTransactions.map((tx: any) => (
                  <tr key={`${tx.type}-${tx.id}`} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300">
                        {tx.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{tx.doc_number}</td>
                    <td className="px-4 py-3 text-slate-600">{tx.date_bs}</td>
                    <td className="px-4 py-3 font-medium">{tx.party_name}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                      {tx.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded text-xs font-semibold bg-rsm-50 text-rsm-700 border border-rsm-200">
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 italic">
                    {loading ? 'Loading overview metrics...' : 'No invoices or purchases posted for this fiscal year yet.'}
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
