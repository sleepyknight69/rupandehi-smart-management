import React, { useState, useEffect } from 'react';
import { FiscalYear } from '../../types';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/Modal';
import { useConfirm } from '../../components/ConfirmDialog';
import {
  Calendar,
  Plus,
  Lock,
  Unlock,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

export const FiscalYearsSettings: React.FC = () => {
  const { fiscalYears, refreshMe } = useAuth();
  const { confirm } = useConfirm();

  const [loading, setLoading] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // New FY Form
  const [name, setName] = useState('');
  const [startDateBs, setStartDateBs] = useState('');
  const [endDateBs, setEndDateBs] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Reopen Modal
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [targetFy, setTargetFy] = useState<FiscalYear | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);

  // Carry-Forward Preview & Execution
  const [carryModalOpen, setCarryModalOpen] = useState(false);
  const [fromFyId, setFromFyId] = useState<number>(0);
  const [toFyId, setToFyId] = useState<number>(0);
  const [carryPreview, setCarryPreview] = useState<any | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [carryExecuting, setCarryExecuting] = useState(false);
  const [carryError, setCarryError] = useState<string | null>(null);
  const [carrySuccess, setCarrySuccess] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);

    try {
      const res = await api.post('/fiscal-years', {
        name: name.trim(),
        startDateBs: startDateBs.trim(),
        endDateBs: endDateBs.trim()
      });
      if (res.success) {
        setCreateModalOpen(false);
        setName('');
        setStartDateBs('');
        setEndDateBs('');
        await refreshMe();
      } else {
        setCreateError(res.error || 'Failed to create fiscal year.');
      }
    } catch (err: any) {
      setCreateError(err.message || 'Error creating fiscal year.');
    } finally {
      setCreating(false);
    }
  };

  const handleCloseYear = async (fy: FiscalYear) => {
    const confirmed = await confirm({
      title: `Close Fiscal Year ${fy.name}?`,
      message: 'Once closed, further edits in this fiscal year will be locked.',
      confirmLabel: 'Close fiscal year',
      tone: 'warning',
    });
    if (!confirmed) return;

    try {
      await api.put(`/fiscal-years/${fy.id}`, { isClosed: true });
      await refreshMe();
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to close fiscal year.', 'Close Failed', 'error');
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetFy) return;
    setReopenError(null);

    if (!reopenReason.trim() || reopenReason.trim().length < 5) {
      setReopenError('Reopening requires an explicit audit reason of at least 5 characters.');
      return;
    }

    setReopening(true);
    try {
      const res = await api.put(`/fiscal-years/${targetFy.id}`, {
        isClosed: false,
        reopenReason: reopenReason.trim()
      });
      if (res.success) {
        setReopenModalOpen(false);
        setTargetFy(null);
        setReopenReason('');
        await refreshMe();
      } else {
        setReopenError(res.error || 'Failed to reopen fiscal year.');
      }
    } catch (err: any) {
      setReopenError(err.message || 'Error reopening fiscal year.');
    } finally {
      setReopening(false);
    }
  };

  const handleOpenCarryModal = (sourceFy: FiscalYear) => {
    setFromFyId(sourceFy.id);
    // Find next year
    const target = fiscalYears.find(f => f.id !== sourceFy.id && f.start_date_bs > sourceFy.start_date_bs) || fiscalYears[0];
    setToFyId(target ? target.id : 0);
    setCarryPreview(null);
    setCarryError(null);
    setCarrySuccess(null);
    setCarryModalOpen(true);
  };

  // Fetch preview when fromFyId and toFyId change
  useEffect(() => {
    if (!carryModalOpen || !fromFyId || !toFyId || fromFyId === toFyId) {
      setCarryPreview(null);
      return;
    }

    setPreviewLoading(true);
    setCarryError(null);

    api.get(`/fiscal-years/carry-forward/preview?fromFyId=${fromFyId}&toFyId=${toFyId}`)
      .then((res) => {
        if (res.success) {
          setCarryPreview(res);
        } else {
          setCarryError(res.error || 'Cannot generate carry-forward preview');
        }
      })
      .catch((err) => {
        setCarryError(err.message || 'Error previewing carry-forward values');
      })
      .finally(() => setPreviewLoading(false));
  }, [carryModalOpen, fromFyId, toFyId]);

  const handleExecuteCarryForward = async (forceReconcile = false) => {
    setCarryError(null);
    setCarrySuccess(null);
    setCarryExecuting(true);

    try {
      const res = await api.post('/fiscal-years/carry-forward/execute', {
        fromFyId,
        toFyId,
        forceReconcile
      });
      if (res.success) {
        setCarrySuccess(res.message);
        await refreshMe();
        setTimeout(() => {
          setCarryModalOpen(false);
          setCarrySuccess(null);
        }, 1800);
      } else {
        setCarryError(res.error || 'Failed to execute carry-forward');
      }
    } catch (err: any) {
      setCarryError(err.message || 'Error executing carry-forward');
    } finally {
      setCarryExecuting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Fiscal-Year Profiles & Closing Control</h3>
          <p className="text-xs text-slate-500">
            Separate financial profiles (e.g. 2082/83 BS) with reviewed closing balance carry-forwards
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Fiscal Year Profile</span>
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <th className="px-4 py-2.5">Fiscal Year Label</th>
              <th className="px-4 py-2.5">BS Date Range</th>
              <th className="px-4 py-2.5">AD Equivalent Range</th>
              <th className="px-4 py-2.5 text-center">Status</th>
              <th className="px-4 py-2.5 text-center">Activity Records</th>
              <th className="px-4 py-2.5 text-center">Carry-Forward</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {fiscalYears.map((fy) => (
              <tr key={fy.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-2.5 font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-rsm-600" />
                  <span>{fy.name}</span>
                </td>
                <td className="px-4 py-2.5 font-mono text-slate-600">
                  {fy.start_date_bs} to {fy.end_date_bs}
                </td>
                <td className="px-4 py-2.5 font-mono text-slate-500 text-[11px]">
                  {fy.start_date_ad} to {fy.end_date_ad}
                </td>
                <td className="px-4 py-2.5 text-center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                      fy.is_closed
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}
                  >
                    {fy.is_closed ? 'Closed (Locked)' : 'Open (Active)'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-center font-mono text-slate-500 text-[11px]">
                  {(fy.sales_count || 0) + (fy.purchase_count || 0) + (fy.voucher_count || 0)} records
                </td>
                <td className="px-4 py-2.5 text-center">
                  {fy.carry_forward_stale ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                      <AlertTriangle className="w-3 h-3" />
                      Stale
                    </span>
                  ) : fy.carry_forward_status ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Completed
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400">Not Transferred</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => handleOpenCarryModal(fy)}
                    className="text-xs text-rsm-600 hover:text-rsm-800 font-medium"
                    title="Transfer closing account balances and inventory into next year"
                  >
                    Carry-Forward
                  </button>

                  {fy.is_closed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetFy(fy);
                        setReopenReason('');
                        setReopenError(null);
                        setReopenModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-amber-700 hover:text-amber-900 font-medium bg-amber-50 px-2 py-1 rounded border border-amber-200"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Reopen</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCloseYear(fy)}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 font-medium bg-slate-100 px-2 py-1 rounded border border-slate-300"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Close Year</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Fiscal Year Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Add New Fiscal-Year Profile"
        subtitle="Configure a separate accounting period with independent voucher numbering."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {createError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{createError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fiscal Year Label <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 2084/85 BS"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Start Date (BS) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={startDateBs}
                onChange={(e) => setStartDateBs(e.target.value)}
                placeholder="YYYY-MM-DD (e.g. 2084-04-01)"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                End Date (BS) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={endDateBs}
                onChange={(e) => setEndDateBs(e.target.value)}
                placeholder="YYYY-MM-DD (e.g. 2085-03-31)"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Profile'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reopen Audit Modal */}
      <Modal
        isOpen={reopenModalOpen}
        onClose={() => setReopenModalOpen(false)}
        title={`Reopen Fiscal Year: ${targetFy?.name || ''}`}
        subtitle="Mandatory audit documentation required under accounting compliance rules."
      >
        <form onSubmit={handleReopenSubmit} className="space-y-4">
          {reopenError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{reopenError}</span>
            </div>
          )}

          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Audit Notice on Reopening</span>
            </div>
            <p>
              Reopening will flag any subsequent years' carried-forward balances as <strong>STALE</strong> until explicitly re-reconciled.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Documented Explanation / Audit Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Audit reconciliation required for publisher royalty mismatch; authorized by management."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-amber-500 focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReopenModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reopening}
              className="px-4 py-2 text-xs font-medium text-white bg-amber-600 rounded-md hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>{reopening ? 'Reopening...' : 'Confirm Reopen'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Carry-Forward Preview & Execution Modal */}
      <Modal
        isOpen={carryModalOpen}
        onClose={() => setCarryModalOpen(false)}
        title="Carry-Forward Closing Balances & Stock"
        subtitle="Transfer closing ledger balances and ending inventory as opening figures for the next fiscal year."
        size="lg"
      >
        <div className="space-y-4">
          {carryError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{carryError}</span>
            </div>
          )}

          {carrySuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{carrySuccess}</span>
            </div>
          )}

          {/* Source and Target Year Selector */}
          <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Source Fiscal Year (From)</label>
              <select
                value={fromFyId}
                onChange={(e) => setFromFyId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded bg-white"
              >
                {fiscalYears.map((fy) => (
                  <option key={fy.id} value={fy.id}>
                    {fy.name} ({fy.is_closed ? 'Closed' : 'Open'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Target Fiscal Year (To)</label>
              <select
                value={toFyId}
                onChange={(e) => setToFyId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded bg-white"
              >
                {fiscalYears
                  .filter((fy) => fy.id !== fromFyId)
                  .map((fy) => (
                    <option key={fy.id} value={fy.id}>
                      {fy.name} ({fy.is_closed ? 'Closed' : 'Open'})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {previewLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">Calculating closing positions & valuations...</div>
          ) : carryPreview ? (
            <div className="space-y-4">
              {/* Warnings / Stale Banner */}
              {carryPreview.alreadyCarriedForward && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Transferred Previously</span>
                  </div>
                  <p className="mt-0.5">
                    Balances were already carried forward into {carryPreview.toFiscalYear?.name}. Running carry-forward again will reconcile and update opening values.
                  </p>
                </div>
              )}

              {/* Review Statistics */}
              <div className="grid grid-cols-2 gap-4">
                {/* Account Balances Preview */}
                <div className="bg-slate-50 p-3 rounded border border-slate-200 space-y-2">
                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wide block">
                    Account Ledgers to Transfer
                  </span>
                  <div className="text-xs space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Total Accounts:</span>
                      <strong className="text-slate-900">{carryPreview.accountsCount}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Debit Balances (Assets):</span>
                      <strong className="text-blue-700">
                        NPR {carryPreview.totalDebits.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Credit Balances (Liabilities):</span>
                      <strong className="text-emerald-700">
                        NPR {carryPreview.totalCredits.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Inventory Stock Preview */}
                <div className="bg-slate-50 p-3 rounded border border-slate-200 space-y-2">
                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wide block">
                    Catalog Stock to Transfer
                  </span>
                  <div className="text-xs space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Active Items:</span>
                      <strong className="text-slate-900">{carryPreview.itemsCount}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Total Ending Units:</span>
                      <strong className="text-slate-900">{carryPreview.totalEndingStockQty}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Closing Valuation (WAC):</span>
                      <strong className="text-slate-900">
                        NPR {carryPreview.totalEndingStockValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCarryModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={carryExecuting}
                  onClick={() => handleExecuteCarryForward(carryPreview.alreadyCarriedForward)}
                  className="px-5 py-2 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>
                    {carryExecuting
                      ? 'Executing Transfer...'
                      : carryPreview.alreadyCarriedForward
                      ? 'Reconcile & Update Opening Values'
                      : 'Confirm Carry-Forward'}
                  </span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
};
