import React, { useState, useEffect } from 'react';
import {
  ArrowDownLeft,
  Plus,
  Search,
  RefreshCw,
  Ban,
  AlertCircle,
  Eye,
  List,
  Layers
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { VoucherModal } from '../../components/VoucherModal';
import { Modal } from '../../components/Modal';
import { QuickJumpBar } from '../../components/QuickJumpBar';

interface ReceiptsListProps {
  onNavigate?: (nav: any, extraParams?: any) => void;
  initialOpenAdd?: boolean;
}

export const ReceiptsList: React.FC<ReceiptsListProps> = ({
  onNavigate = () => {},
  initialOpenAdd = false
}) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(initialOpenAdd);
  const [search, setSearch] = useState('');

  // View Details State
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewVoucher, setViewVoucher] = useState<any | null>(null);
  const [viewAllocations, setViewAllocations] = useState<any[]>([]);
  const [viewJournalLines, setViewJournalLines] = useState<any[]>([]);
  const [loadingView, setLoadingView] = useState(false);

  // Cancellation State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancellingVoucher, setCancellingVoucher] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchReceipts = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/vouchers?voucherType=RECEIPT&fiscalYearId=${activeFiscalYear.id}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;

      const res = await api.get(query);
      if (res.success) {
        setReceipts(res.vouchers || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReceipts();
  }, [activeFiscalYear, search]);

  useEffect(() => {
    if (initialOpenAdd) {
      setModalOpen(true);
    }
  }, [initialOpenAdd]);

  const handleOpenView = async (v: any) => {
    setLoadingView(true);
    setViewModalOpen(true);
    try {
      const res = await api.get(`/vouchers/${v.id}`);
      if (res.success) {
        setViewVoucher(res.voucher);
        setViewAllocations(res.allocations || []);
        setViewJournalLines(res.journalLines || []);
      }
    } catch {
      alert('Failed to load voucher details.');
    } finally {
      setLoadingView(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingVoucher) return;
    setCancelError(null);

    if (!cancelReason.trim()) {
      setCancelError('Please specify a mandatory cancellation reason for the audit trail.');
      return;
    }

    setCancelling(true);
    try {
      const res = await api.post(`/vouchers/${cancellingVoucher.id}/cancel`, {
        reason: cancelReason.trim()
      });
      if (res.success) {
        setCancelModalOpen(false);
        setCancellingVoucher(null);
        setCancelReason('');
        fetchReceipts();
      } else {
        setCancelError(res.error || 'Failed to cancel receipt');
      }
    } catch (err: any) {
      setCancelError(err.message || 'Error cancelling receipt voucher');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Jump Bar */}
      <QuickJumpBar currentNav="receipts-list" onNavigate={onNavigate} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
            <span>Customer Receipts (Money In)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Cash, bank transfer, and cheque collections received from customers and retailers
          </p>
        </div>

        {/* Sub-tabs: Add Receipt & Receipts List */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-3 py-1.5 font-medium rounded text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600" />
              <span>Add Receipt</span>
            </button>
            <button
              type="button"
              className="px-3 py-1.5 font-bold rounded transition-colors flex items-center gap-1.5 bg-white text-emerald-700 shadow-2xs"
            >
              <List className="w-3.5 h-3.5" />
              <span>Receipts List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by receipt number, customer name, or instrument number..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-emerald-500 focus:border-emerald-500"
          />
        </div>

        <button
          type="button"
          onClick={fetchReceipts}
          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-md bg-white"
          title="Refresh Receipts"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record Receipt</span>
        </button>
      </div>

      {/* Receipts Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="px-3.5 py-2.5">Voucher No</th>
                <th className="px-3.5 py-2.5">Date ({datePreference})</th>
                <th className="px-3.5 py-2.5">Received From (Customer)</th>
                <th className="px-3.5 py-2.5">Deposited Into</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Reference No</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">Amount (NPR)</th>
                <th className="px-3.5 py-2.5 text-right">Allocated Invoices</th>
                <th className="px-3.5 py-2.5 text-center">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              {receipts.length > 0 ? (
                receipts.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">{v.voucher_number}</td>
                    <td className="px-3.5 py-2.5 font-mono">{v.date_bs}</td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{v.party_name}</td>
                    <td className="px-3.5 py-2.5 text-slate-600">{v.cash_bank_name}</td>
                    <td className="px-3.5 py-2.5">
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-mono font-medium">
                        {v.payment_method}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                      {v.instrument_number || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-emerald-700">
                      {v.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-slate-600">
                      {v.allocated_total ? v.allocated_total.toLocaleString('en-US', { minimumFractionDigits: 2 }) : 'Advance'}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          v.status === 'POSTED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right space-x-1 whitespace-nowrap">
                      {/* View Details Button */}
                      <button
                        type="button"
                        onClick={() => handleOpenView(v)}
                        className="p-1 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                        title="View Voucher Details & Journal"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {/* Cancel Button */}
                      {v.status === 'POSTED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingVoucher(v);
                            setCancelReason('');
                            setCancelError(null);
                            setCancelModalOpen(true);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Cancel & Reverse Voucher"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400 italic">
                    {loading ? 'Loading receipt vouchers...' : 'No receipt vouchers recorded for this fiscal year.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Voucher Entry Modal */}
      <VoucherModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={fetchReceipts}
        voucherType="RECEIPT"
      />

      {/* View Voucher Details Modal */}
      <Modal
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title={viewVoucher ? `Receipt Voucher #${viewVoucher.voucher_number}` : 'Voucher Details'}
        subtitle={`Customer: ${viewVoucher?.party_name || 'Party'} • Status: ${viewVoucher?.status || ''}`}
        size="lg"
      >
        {loadingView || !viewVoucher ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading voucher details...</div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Date (BS / AD)</span>
                <span className="font-mono font-medium">{viewVoucher.date_bs} / {viewVoucher.date_ad}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Payment Method</span>
                <span className="font-semibold">{viewVoucher.payment_method}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Through Account</span>
                <span className="font-medium">{viewVoucher.cash_bank_name}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Total Amount</span>
                <span className="font-mono text-emerald-700 font-bold">
                  NPR {viewVoucher.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {viewVoucher.instrument_number && (
              <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <span className="text-slate-500 font-medium">Reference / Cheque Number: </span>
                <span className="font-mono font-bold text-slate-800">{viewVoucher.instrument_number}</span>
              </div>
            )}

            {viewVoucher.short_narration && (
              <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <span className="text-slate-500 font-medium">Narration: </span>
                <span className="text-slate-800">{viewVoucher.short_narration}</span>
              </div>
            )}

            {/* Invoices Allocated */}
            {viewAllocations.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                  Allocated Sales Invoices
                </h4>
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-1.5">Invoice #</th>
                        <th className="px-3 py-1.5 text-right">Allocated Amount (NPR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewAllocations.map((alloc) => (
                        <tr key={alloc.id}>
                          <td className="px-3 py-1.5 font-bold text-slate-900">
                            #{alloc.invoice_number || alloc.document_id}
                          </td>
                          <td className="px-3 py-1.5 text-right text-emerald-700 font-bold">
                            NPR {alloc.allocated_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Double Entry Accounting Breakdown */}
            {viewJournalLines.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>General Ledger Postings (Double-Entry)</span>
                </h4>
                <div className="border border-slate-200 rounded-md overflow-hidden font-mono">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-1.5">Account Code & Title</th>
                        <th className="px-3 py-1.5 text-right">Debit (Dr)</th>
                        <th className="px-3 py-1.5 text-right">Credit (Cr)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewJournalLines.map((jl) => (
                        <tr key={jl.id}>
                          <td className="px-3 py-1.5 font-sans">
                            <span className="font-mono text-slate-400 mr-1.5">[{jl.account_code}]</span>
                            <span className="font-medium text-slate-900">{jl.account_name}</span>
                          </td>
                          <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                            {jl.debit > 0 ? `NPR ${jl.debit.toFixed(2)}` : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                            {jl.credit > 0 ? `NPR ${jl.credit.toFixed(2)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Modal */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Receipt Voucher"
        subtitle={cancellingVoucher ? `Voucher #${cancellingVoucher.voucher_number}` : ''}
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          {cancelError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cancelError}</span>
            </div>
          )}

          <div className="text-xs text-slate-600">
            Cancelling will mark this voucher as <strong>CANCELLED</strong>, reverse the double-entry accounting journals, and restore outstanding balances on any allocated sales invoices.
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
              placeholder="e.g. Deposit bounce, entered for incorrect debtor"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-red-500 focus:border-red-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Nevermind
            </button>
            <button
              type="submit"
              disabled={cancelling}
              className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{cancelling ? 'Cancelling...' : 'Confirm Voucher Cancellation'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
