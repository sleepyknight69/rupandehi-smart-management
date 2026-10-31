import React, { useState, useEffect } from 'react';
import {
  FileText,
  Printer,
  Edit,
  Ban,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  History,
  X
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { FinancialNote, FinancialNoteLine, FinancialNoteHistory } from '../../types';
import { showPopupAlert } from '../../services/alert';

interface FinancialNoteDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: number | null;
  onEdit: (note: FinancialNote) => void;
  onPrint: (note: FinancialNote, lines: FinancialNoteLine[]) => void;
  onNoteCancelled: () => void;
}

export const FinancialNoteDetailModal: React.FC<FinancialNoteDetailModalProps> = ({
  isOpen,
  onClose,
  noteId,
  onEdit,
  onPrint,
  onNoteCancelled
}) => {
  const [note, setNote] = useState<FinancialNote | null>(null);
  const [lines, setLines] = useState<FinancialNoteLine[]>([]);
  const [history, setHistory] = useState<FinancialNoteHistory[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Cancellation prompt state
  const [showCancelPrompt, setShowCancelPrompt] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelling, setCancelling] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !noteId) {
      setNote(null);
      setLines([]);
      setHistory([]);
      setShowCancelPrompt(false);
      setCancelReason('');
      return;
    }

    setLoading(true);
    api.get(`/financial-notes/${noteId}`)
      .then((res) => {
        if (res.success && res.note) {
          setNote(res.note);
          setLines(res.lines || []);
          setHistory(res.history || []);
        } else {
          showPopupAlert(res.message || 'Failed to load financial note details.', 'Error');
          onClose();
        }
      })
      .catch((err) => {
        showPopupAlert(err?.message || 'Error communicating with server.', 'Connection Error');
        onClose();
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isOpen, noteId]);

  const handleCancelSubmit = async () => {
    if (!noteId) return;
    if (!cancelReason.trim()) {
      showPopupAlert('Please enter a reason for cancelling this voucher.', 'Validation Required');
      return;
    }

    setCancelling(true);
    try {
      const res = await api.post(`/financial-notes/${noteId}/cancel`, {
        reason: cancelReason.trim()
      });

      if (res.success) {
        showPopupAlert(
          `Voucher ${note?.voucher_number} has been cancelled successfully. All ledger postings and bill balance adjustments have been reversed.`,
          'Voucher Cancelled'
        );
        setShowCancelPrompt(false);
        onNoteCancelled();
        onClose();
      } else {
        showPopupAlert(res.message || 'Failed to cancel voucher.', 'Cancellation Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error occurred during voucher cancellation.', 'Server Error');
    } finally {
      setCancelling(false);
    }
  };

  if (!isOpen) return null;

  const isCreditNote = note?.note_type === 'CREDIT_NOTE';
  const typeLabel = isCreditNote ? 'Credit Note' : 'Debit Note';
  const totalDebit = lines.reduce((acc, l) => acc + (l.debit_amount || l.debitAmount || 0), 0);
  const totalCredit = lines.reduce((acc, l) => acc + (l.credit_amount || l.creditAmount || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={note ? `${typeLabel} Details - ${note.voucher_number}` : 'Loading Note Details...'}
      subtitle={note ? `Series: ${note.series || 'Main'} • Date: ${note.date_bs} BS (${note.date_ad} AD)` : undefined}
      size="xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div>
            {note && note.status === 'POSTED' && (
              <button
                type="button"
                onClick={() => setShowCancelPrompt(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancel Voucher</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {note && (
              <button
                type="button"
                onClick={() => {
                  onPrint(note, lines);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip</span>
              </button>
            )}

            {note && note.status === 'POSTED' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(note);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-xs"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Voucher</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      {loading || !note ? (
        <div className="py-16 text-center text-slate-500 space-y-2">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-rsm-600"></div>
          <p className="text-xs">Fetching voucher information...</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Top Status & Voucher Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Voucher Card */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Voucher Info
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    note.status === 'POSTED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {note.status}
                </span>
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900 font-mono">
                {note.voucher_number}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Type:{' '}
                <span className={`font-semibold ${isCreditNote ? 'text-indigo-700' : 'text-amber-700'}`}>
                  {typeLabel}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Date: <span className="font-medium text-slate-800">{note.date_bs} BS</span>
                <span className="text-[11px] text-slate-400 ml-1">({note.date_ad} AD)</span>
              </div>
            </div>

            {/* Party Card */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                {isCreditNote ? 'Customer / Beneficiary' : 'Supplier / Debited Party'}
              </span>
              <div className="mt-2 text-sm font-bold text-slate-900 truncate">
                {note.party_name || 'General Financial Adjustment'}
              </div>
              {note.party_code && (
                <div className="text-xs text-slate-600 font-mono">Code: {note.party_code}</div>
              )}
              {note.party_pan && (
                <div className="text-xs text-slate-600 font-mono">PAN: {note.party_pan}</div>
              )}
              {note.party_phone && (
                <div className="text-xs text-slate-500 font-mono">Phone: {note.party_phone}</div>
              )}
            </div>

            {/* Amount & Settlement Card */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Total Adjustment
              </span>
              <div className="mt-1 text-lg font-bold text-slate-900 font-mono">
                NPR {Number(note.total_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              {note.related_document_number ? (
                <div className="mt-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                  Linked to:{' '}
                  <span className="font-bold font-mono">
                    {note.related_document_type === 'SALES_INVOICE' ? 'Inv #' : 'Bill #'}
                    {note.related_document_number}
                  </span>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-500 italic">
                  Non-bill specific adjustment
                </div>
              )}
            </div>
          </div>

          {/* Cancellation Notice Banner if Cancelled */}
          {note.status === 'CANCELLED' && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <span className="font-bold">This voucher has been cancelled:</span>{' '}
                {note.cancellation_reason || 'No cancellation reason specified.'}
              </div>
            </div>
          )}

          {/* Cancellation Prompt Modal Section (if user clicked cancel) */}
          {showCancelPrompt && (
            <div className="p-4 bg-rose-50/70 border-2 border-rose-300 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-800 font-bold text-xs uppercase tracking-wide">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  <span>Confirm Voucher Cancellation</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCancelPrompt(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-700">
                Cancelling this voucher will automatically reverse the posted double-entry journal, restore
                the original outstanding balance on any linked invoice or purchase bill, and preserve an audit log.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cancellation Reason <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g., Mistaken amount entry, duplicate settlement, party dispute resolved"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 focus:border-rose-500 bg-white"
                  autoFocus
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCancelPrompt(false)}
                  disabled={cancelling}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleCancelSubmit}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded shadow-xs transition-colors"
                >
                  {cancelling ? (
                    <span>Cancelling Voucher...</span>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span>Confirm Cancellation</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Double-Entry Ledger Details Table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Voucher Accounting Entries
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {lines.length} Line Entries
              </span>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2 px-3 w-10 text-center">S.N.</th>
                    <th className="py-2 px-3 w-14 text-center">D/C</th>
                    <th className="py-2 px-3">Account Particulars & Short Narration</th>
                    <th className="py-2 px-3 w-32 text-right">Debit (NPR)</th>
                    <th className="py-2 px-3 w-32 text-right">Credit (NPR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono text-xs bg-white">
                  {lines.map((l, idx) => {
                    const dc = l.dc_type || l.dcType;
                    const debit = l.debit_amount || l.debitAmount || 0;
                    const credit = l.credit_amount || l.creditAmount || 0;
                    const shortNarration = l.short_narration || l.shortNarration;

                    return (
                      <tr key={l.id || idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              dc === 'DR'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {dc === 'DR' ? 'Dr' : 'Cr'}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-sans">
                          <div className="font-semibold text-slate-900">
                            {l.account_name || `Account #${l.account_id || l.accountId}`}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {l.account_code && `Code: ${l.account_code}`}
                            {l.group_name && ` • Group: ${l.group_name}`}
                          </div>
                          {shortNarration && (
                            <div className="text-[11px] text-slate-600 italic font-sans mt-0.5">
                              ↳ {shortNarration}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {debit > 0 ? debit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {credit > 0 ? credit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold border-t border-slate-200 text-xs text-slate-900">
                    <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wider font-sans">
                      Total Ledger Amount:
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      NPR {totalDebit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      NPR {totalCredit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Overall Narration */}
          {note.narration && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Overall Voucher Narration
              </span>
              <p className="text-slate-800 italic">{note.narration}</p>
            </div>
          )}

          {/* Audit Trail & Edit History */}
          {history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Audit Trail & Voucher History</span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden bg-white text-xs">
                {history.map((h, i) => (
                  <div key={h.id || i} className="p-2.5 flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            h.action === 'CREATED'
                              ? 'bg-blue-100 text-blue-800'
                              : h.action === 'MODIFIED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {h.action}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {h.changed_by_name || 'System User'}
                        </span>
                      </div>
                      {h.changes_summary && (
                        <p className="text-slate-600 text-[11px]">{h.changes_summary}</p>
                      )}
                    </div>
                    <div className="text-slate-400 font-mono text-[10px] whitespace-nowrap">
                      {new Date(h.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
