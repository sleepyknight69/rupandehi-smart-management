import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Search,
  Printer,
  Edit,
  Eye,
  Trash2,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Calendar,
  AlertTriangle,
  Building,
  CheckCircle2,
  XCircle,
  FileText
} from 'lucide-react';
import { SalesConfirmation, FiscalYear } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';

interface SalesConfirmationHistoryProps {
  onReopen: (confirmation: SalesConfirmation) => void;
  onEdit: (confirmation: SalesConfirmation) => void;
  onNewConfirmation: () => void;
}

export const SalesConfirmationHistory: React.FC<SalesConfirmationHistoryProps> = ({
  onReopen,
  onEdit,
  onNewConfirmation
}) => {
  const { activeFiscalYear } = useAuth();
  const { confirm } = useConfirm();

  const [confirmations, setConfirmations] = useState<SalesConfirmation[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [fiscalYearId, setFiscalYearId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);

  // Load Fiscal Years
  useEffect(() => {
    api.get('/fiscal-years')
      .then((res) => {
        if (res.success && res.fiscalYears) {
          setFiscalYears(res.fiscalYears);
        }
      })
      .catch(() => {});
  }, []);

  const fetchConfirmations = async () => {
    setLoading(true);
    try {
      let query = '/sales-confirmations?';
      const params: string[] = [];
      if (fiscalYearId) params.push(`fiscalYearId=${fiscalYearId}`);
      if (statusFilter) params.push(`status=${statusFilter}`);
      if (search.trim()) params.push(`search=${encodeURIComponent(search.trim())}`);

      const res = await api.get(query + params.join('&'));
      if (res.success) {
        setConfirmations(res.confirmations || []);
      } else {
        showPopupAlert(res.error || 'Failed to fetch confirmation records.', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error communicating with server.', 'Server Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfirmations();
  }, [fiscalYearId, statusFilter, search]);

  const handleDelete = async (conf: SalesConfirmation) => {
    const confirmed = await confirm({
      title: `Delete confirmation #${conf.confirmation_number}?`,
      message: `The sales confirmation for ${conf.customer_name} will be permanently removed.`,
      confirmLabel: 'Delete confirmation',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await api.delete(`/sales-confirmations/${conf.id}`);
      if (res.success) {
        showPopupAlert('Sales Confirmation record deleted.', 'Deleted');
        fetchConfirmations();
      } else {
        showPopupAlert(res.error || 'Failed to delete confirmation.', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Server error occurred during deletion.', 'Error');
    }
  };

  // Format monetary figures
  const formatMoney = (val?: number) => {
    return Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Statistics
  const totalCount = confirmations.length;
  const manualOverridesCount = confirmations.filter((c) => Boolean(c.is_manual_override)).length;
  const totalClosingSum = confirmations.reduce((sum, c) => sum + (c.closing_balance || 0), 0);

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Confirmations Generated</span>
            <FileCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">
            {totalCount}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Archived party audit & balance letters
          </p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Closing Balance Stated</span>
            <Building className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 font-mono">
            NPR {formatMoney(totalClosingSum)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Sum of confirmed party receivables/payables
          </p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Manual Overrides / Custom</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono">
            {manualOverridesCount}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Confirmations with custom figures differing from ledger
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 border border-slate-200 rounded-xl shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            {/* Search */}
            <div className="relative flex-1 sm:w-64 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, conf #, PAN..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 bg-white"
              />
            </div>

            {/* Fiscal Year Filter */}
            <select
              value={fiscalYearId}
              onChange={(e) => setFiscalYearId(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Fiscal Years</option>
              {fiscalYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.name}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Statuses</option>
              <option value="SAVED">Saved</option>
              <option value="SENT">Sent</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="DISPUTED">Disputed</option>
            </select>

            <button
              type="button"
              onClick={fetchConfirmations}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <button
            type="button"
            onClick={onNewConfirmation}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-lg shadow-xs transition-colors shrink-0"
          >
            <span>+ Create New Confirmation</span>
          </button>
        </div>

        {/* Confirmation Records Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3 w-10 text-center">S.N.</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Conf No.</th>
                <th className="py-2.5 px-3">Customer / Party Name</th>
                <th className="py-2.5 px-3">F/Y</th>
                <th className="py-2.5 px-3 text-right">Opening Bal</th>
                <th className="py-2.5 px-3 text-right">Net Sales</th>
                <th className="py-2.5 px-3 text-right">Closing Bal</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center w-28">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono text-xs bg-white">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500 font-sans">
                    <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mb-2"></div>
                    <p className="text-xs">Loading sales confirmation history...</p>
                  </td>
                </tr>
              ) : confirmations.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500 font-sans">
                    <FileCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">No Sales Confirmations Found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Generate a new transaction & balance confirmation letter using the button above.
                    </p>
                  </td>
                </tr>
              ) : (
                confirmations.map((conf, idx) => (
                  <tr key={conf.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-semibold text-slate-900">{conf.date_bs} BS</div>
                      <div className="text-[10px] text-slate-400 font-mono">{conf.date_ad} AD</div>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {conf.confirmation_number}
                      {conf.is_manual_override ? (
                        <span className="block text-[9px] font-bold text-amber-700 bg-amber-50 px-1 py-0.2 rounded w-fit mt-0.5 border border-amber-200">
                          Manual Override
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-semibold text-slate-900">{conf.customer_name}</div>
                      {conf.customer_pan && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          PAN: {conf.customer_pan}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-semibold text-[11px]">
                        {conf.fiscal_year_name}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatMoney(conf.opening_balance)} {conf.opening_balance_type}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                      {formatMoney(conf.net_sales)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-950">
                      {formatMoney(conf.closing_balance)} {conf.closing_balance_type}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          conf.status === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : conf.status === 'SENT'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : conf.status === 'DISPUTED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {conf.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onReopen(conf)}
                          className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded transition-colors"
                          title="View A4 Confirmation Letter Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(conf)}
                          className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                          title="Edit Confirmation Values"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(conf)}
                          className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors"
                          title="Delete Record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
