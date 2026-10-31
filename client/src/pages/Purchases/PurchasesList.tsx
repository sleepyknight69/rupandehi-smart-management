import React, { useState, useEffect } from 'react';
import {
  ShoppingCart,
  RotateCcw,
  Plus,
  Search,
  Edit,
  Eye,
  Ban,
  RefreshCw,
  AlertCircle,
  List
} from 'lucide-react';
import { PurchaseInvoice } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PurchaseReturnsList } from './PurchaseReturnsList';
import { Modal } from '../../components/Modal';
import { QuickJumpBar } from '../../components/QuickJumpBar';

interface PurchasesListProps {
  onNavigate?: (nav: any, extraParams?: any) => void;
  initialTab?: 'purchases' | 'returns';
  initialOpenReturn?: boolean;
}

export const PurchasesList: React.FC<PurchasesListProps> = ({
  onNavigate = () => {},
  initialTab = 'purchases',
  initialOpenReturn = false
}) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [activeTab, setActiveTab] = useState<'purchases' | 'returns'>(initialTab);

  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // View Details Modal
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewPurchase, setViewPurchase] = useState<any | null>(null);
  const [viewItems, setViewItems] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Cancellation State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancellingPurchase, setCancellingPurchase] = useState<PurchaseInvoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchPurchases = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/purchases?fiscalYearId=${activeFiscalYear.id}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;
      if (statusFilter) query += `&status=${statusFilter}`;

      const res = await api.get(query);
      if (res.success) {
        setPurchases(res.purchases || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPurchases();
  }, [activeFiscalYear, search, statusFilter]);

  const handleOpenView = async (pur: any) => {
    setLoadingDetail(true);
    setViewModalOpen(true);
    try {
      const res = await api.get(`/purchases/${pur.id}`);
      if (res.success) {
        setViewPurchase(res.purchase);
        setViewItems(res.items || []);
      }
    } catch {
      alert('Failed to load purchase invoice details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingPurchase) return;
    setCancelError(null);

    if (!cancelReason.trim()) {
      setCancelError('Please specify a mandatory cancellation reason for audit trail.');
      return;
    }

    setCancelling(true);
    try {
      const res = await api.post(`/purchases/${cancellingPurchase.id}/cancel`, {
        reason: cancelReason.trim()
      });
      if (res.success) {
        setCancelModalOpen(false);
        setCancellingPurchase(null);
        setCancelReason('');
        fetchPurchases();
      } else {
        setCancelError(res.error || 'Failed to cancel purchase invoice');
      }
    } catch (err: any) {
      setCancelError(err.message || 'Error cancelling purchase invoice');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Jump Bar */}
      <QuickJumpBar currentNav="purchases-list" onNavigate={onNavigate} />

      {/* Header & Sub-Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-blue-600" />
            <span>Wholesale Purchases</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Publisher inward bills, payable ledgers, and purchase return debit notes
          </p>
        </div>

        {/* 3 Dedicated View Tabs */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('purchases-add')}
              className="px-3 py-1.5 font-medium rounded text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Purchase</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('purchases-edit')}
              className="px-3 py-1.5 font-medium rounded text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Modify / Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('purchases')}
              className={`px-3 py-1.5 font-bold rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'purchases' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Purchases List</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('returns')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'returns' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Purchase Returns</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'returns' ? (
        <PurchaseReturnsList onNavigate={onNavigate} initialOpenAdd={initialOpenReturn} />
      ) : (
        <>
          {/* Filters Bar */}
          <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by purchase number, publisher or bill no..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="w-36">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">All Statuses</option>
                <option value="POSTED">Posted</option>
                <option value="DRAFT">Draft</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            <button
              type="button"
              onClick={fetchPurchases}
              className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-md bg-white"
              title="Refresh Purchases"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('purchases-add')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Purchase Bill</span>
            </button>
          </div>

          {/* Purchases Table */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2.5">Purchase No</th>
                    <th className="px-3.5 py-2.5">Date ({datePreference})</th>
                    <th className="px-3.5 py-2.5">Supplier / Publisher</th>
                    <th className="px-3.5 py-2.5">Publisher Bill No</th>
                    <th className="px-3.5 py-2.5 text-center">Items</th>
                    <th className="px-3.5 py-2.5 text-center">Payment</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Total (NPR)</th>
                    <th className="px-3.5 py-2.5 text-right">Settled</th>
                    <th className="px-3.5 py-2.5 text-right text-rose-700 font-semibold">Due (Payable)</th>
                    <th className="px-3.5 py-2.5 text-center">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {purchases.length > 0 ? (
                    purchases.map((pur) => (
                      <tr key={pur.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                          {pur.purchase_number}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">
                          {datePreference === 'BS' ? pur.date_bs : pur.date_ad}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          <div>{pur.supplier_name}</div>
                          {pur.supplier_phone && (
                            <div className="text-[10px] text-slate-400 font-normal">{pur.supplier_phone}</div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-600">
                          {pur.supplier_bill_no || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-center font-mono">
                          {pur.items_count || 1} ({pur.total_qty || 0})
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              pur.payment_mode === 'CASH'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : pur.payment_mode === 'CHEQUE'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {pur.payment_mode}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900">
                          {pur.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-emerald-700">
                          {pur.paid_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-rose-700">
                          {pur.outstanding_balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                              pur.status === 'POSTED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : pur.status === 'DRAFT'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {pur.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right space-x-1 whitespace-nowrap">
                          {/* View Detail Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenView(pur)}
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded"
                            title="View Purchase Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Modify / Edit Button */}
                          {pur.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() => onNavigate('purchases-edit', { purchaseId: pur.id })}
                              className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                              title="Modify / Edit this Purchase"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Cancel Button */}
                          {pur.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancellingPurchase(pur);
                                setCancelReason('');
                                setCancelError(null);
                                setCancelModalOpen(true);
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              title="Cancel & Reverse Purchase"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} className="px-4 py-8 text-center text-slate-400 italic">
                        {loading ? 'Loading purchases...' : 'No purchases found matching your filters.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Purchase Details View Modal */}
      <Modal
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title={viewPurchase ? `Purchase Invoice #${viewPurchase.purchase_number}` : 'Purchase Details'}
        subtitle={`Supplier: ${viewPurchase?.supplier_name || 'Publisher'} • Bill No: ${viewPurchase?.supplier_bill_no || '—'}`}
        size="lg"
      >
        {loadingDetail || !viewPurchase ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading purchase document...</div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Date (BS / AD)</span>
                <span className="font-mono font-medium">{viewPurchase.date_bs} / {viewPurchase.date_ad}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Payment Mode</span>
                <span className="font-semibold">{viewPurchase.payment_mode}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Paid Amount</span>
                <span className="font-mono text-emerald-700 font-bold">NPR {viewPurchase.paid_amount.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Due Payable</span>
                <span className="font-mono text-rose-700 font-bold">NPR {viewPurchase.outstanding_balance.toFixed(2)}</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 font-semibold text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 w-8 text-center">#</th>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-center w-16">Unit</th>
                    <th className="px-3 py-2 text-right w-16">Qty</th>
                    <th className="px-3 py-2 text-right w-20">Rate</th>
                    <th className="px-3 py-2 text-right w-20">Disc</th>
                    <th className="px-3 py-2 text-right w-24">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono">
                  {viewItems.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="px-3 py-1.5 text-center text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-1.5 font-sans font-medium text-slate-900">{it.item_name}</td>
                      <td className="px-3 py-1.5 text-center font-sans text-slate-500">{it.unit_symbol}</td>
                      <td className="px-3 py-1.5 text-right font-bold">{it.quantity}</td>
                      <td className="px-3 py-1.5 text-right">{it.list_price.toFixed(2)}</td>
                      <td className="px-3 py-1.5 text-right">{it.discount_pct}%</td>
                      <td className="px-3 py-1.5 text-right font-bold">{it.line_total.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setViewModalOpen(false);
                  onNavigate('purchases-edit', { purchaseId: viewPurchase.id });
                }}
                className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200"
              >
                Edit This Purchase
              </button>
              <button
                type="button"
                onClick={() => setViewModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel & Reverse Purchase Invoice"
        subtitle={cancellingPurchase ? `Purchase #${cancellingPurchase.purchase_number}` : ''}
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          {cancelError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cancelError}</span>
            </div>
          )}

          <div className="text-xs text-slate-600">
            Cancelling will mark this purchase invoice as <strong>CANCELLED</strong>, reverse the double-entry accounting journals, and deduct received quantities from inventory stock.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cancellation Reason <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Wrong supplier billing or duplicate entry"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={cancelling}
              className="px-4 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md transition-colors disabled:opacity-50"
            >
              {cancelling ? 'Reversing...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
