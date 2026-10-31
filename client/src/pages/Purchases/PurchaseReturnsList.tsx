import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { RotateCcw, Plus, RefreshCw } from 'lucide-react';
import { PurchaseReturnModal } from './PurchaseReturnModal';

interface PurchaseReturnsListProps {
  onNavigate?: (nav: any) => void;
  initialOpenAdd?: boolean;
}

export const PurchaseReturnsList: React.FC<PurchaseReturnsListProps> = ({
  onNavigate,
  initialOpenAdd = false
}) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(initialOpenAdd);

  const fetchReturns = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      const res = await api.get(`/purchases/returns/list?fiscalYearId=${activeFiscalYear.id}`);
      if (res.success) {
        setReturns(res.returns || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturns();
  }, [activeFiscalYear]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Purchase Returns & Debit Notes</h3>
          <p className="text-xs text-slate-500">Outward returns to publishers and suppliers</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReturns}
            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => (onNavigate ? onNavigate('returns-purchases-add') : setModalOpen(true))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Purchase Return</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <th className="px-3.5 py-2.5">Return No</th>
              <th className="px-3.5 py-2.5">Date ({datePreference})</th>
              <th className="px-3.5 py-2.5">Supplier / Publisher</th>
              <th className="px-3.5 py-2.5">Original Purchase</th>
              <th className="px-3.5 py-2.5">Return Reason</th>
              <th className="px-3.5 py-2.5 text-right">Items Ret.</th>
              <th className="px-3.5 py-2.5 text-right font-semibold">Debit Value (NPR)</th>
              <th className="px-3.5 py-2.5 text-center">Settlement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {returns.length > 0 ? (
              returns.map((ret) => (
                <tr key={ret.id} className="hover:bg-slate-50">
                  <td className="px-3.5 py-2.5 font-mono font-medium text-slate-900">{ret.return_number}</td>
                  <td className="px-3.5 py-2.5 font-mono">{ret.date_bs}</td>
                  <td className="px-3.5 py-2.5 font-medium">{ret.supplier_name}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                    {ret.original_purchase_number ? `#${ret.original_purchase_number}` : 'Opening Period Return'}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-500 truncate max-w-xs">{ret.reason}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono">{ret.return_qty || 0}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900">
                    {ret.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-3.5 py-2.5 text-center">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        ret.settlement_mode === 'REFUND'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-blue-50 text-blue-800 border border-blue-200'
                      }`}
                    >
                      {ret.settlement_mode === 'REFUND' ? 'Refund Received' : 'Debit Note'}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">
                  {loading ? 'Loading purchase returns...' : 'No purchase returns recorded for this fiscal year.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PurchaseReturnModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={fetchReturns}
      />
    </div>
  );
};
