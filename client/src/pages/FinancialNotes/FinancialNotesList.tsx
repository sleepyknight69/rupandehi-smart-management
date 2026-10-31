import React, { useState, useEffect } from 'react';
import {
  Scale,
  Plus,
  Search,
  Printer,
  Edit,
  Eye,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  FileText,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown
} from 'lucide-react';
import { FinancialNote, FinancialNoteType, FinancialNoteLine } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { FinancialNoteModal } from './FinancialNoteModal';
import { FinancialNoteDetailModal } from './FinancialNoteDetailModal';
import { PrintNote } from './PrintNote';
import { showPopupAlert } from '../../services/alert';

interface FinancialNotesListProps {
  onNavigate?: (nav: any, extraParams?: any) => void;
}

export const FinancialNotesList: React.FC<FinancialNotesListProps> = ({
  onNavigate
}) => {
  const { activeFiscalYear, datePreference } = useAuth();

  const [notes, setNotes] = useState<FinancialNote[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [activeTab, setActiveTab] = useState<'ALL' | 'CREDIT_NOTE' | 'DEBIT_NOTE'>('ALL');
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Modal states
  const [entryModalOpen, setEntryModalOpen] = useState<boolean>(false);
  const [entryModalType, setEntryModalType] = useState<FinancialNoteType>('CREDIT_NOTE');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);

  // Detail Modal state
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);

  // Print Mode state
  const [printMode, setPrintMode] = useState<boolean>(false);
  const [printData, setPrintData] = useState<{ note: FinancialNote; lines: FinancialNoteLine[] } | null>(null);

  const fetchNotes = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    try {
      let query = `/financial-notes?fiscalYearId=${activeFiscalYear.id}`;
      if (activeTab !== 'ALL') {
        query += `&noteType=${activeTab}`;
      }
      if (statusFilter) {
        query += `&status=${statusFilter}`;
      }
      if (search.trim()) {
        query += `&search=${encodeURIComponent(search.trim())}`;
      }

      const res = await api.get(query);
      if (res.success) {
        setNotes(res.notes || []);
      } else {
        showPopupAlert(res.message || 'Unable to load notes.', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error fetching notes from server.', 'Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, [activeFiscalYear, activeTab, statusFilter, search]);

  // Handler for New Note Creation
  const handleOpenNew = (type: FinancialNoteType) => {
    setEditingNoteId(null);
    setEntryModalType(type);
    setEntryModalOpen(true);
  };

  // Handler for Edit Note
  const handleOpenEdit = (note: FinancialNote) => {
    setEditingNoteId(note.id);
    setEntryModalType(note.note_type);
    setEntryModalOpen(true);
  };

  // Handler for View Note
  const handleOpenView = (note: FinancialNote) => {
    setSelectedNoteId(note.id);
    setDetailModalOpen(true);
  };

  // Handler for Print Note
  const handleOpenPrint = async (note: FinancialNote) => {
    try {
      const res = await api.get(`/financial-notes/${note.id}`);
      if (res.success && res.note) {
        setPrintData({
          note: res.note,
          lines: res.lines || []
        });
        setPrintMode(true);
      } else {
        showPopupAlert(res.message || 'Could not fetch voucher details for printing.', 'Print Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Failed to prepare print document.', 'Print Error');
    }
  };

  // If currently in print mode, render the printable sheet
  if (printMode && printData) {
    return (
      <PrintNote
        note={printData.note}
        lines={printData.lines}
        onBack={() => {
          setPrintMode(false);
          setPrintData(null);
        }}
      />
    );
  }

  // Calculate Summary Statistics
  const postedNotes = notes.filter((n) => n.status === 'POSTED');
  const creditNotes = postedNotes.filter((n) => n.note_type === 'CREDIT_NOTE');
  const debitNotes = postedNotes.filter((n) => n.note_type === 'DEBIT_NOTE');

  const totalCreditAmount = creditNotes.reduce((sum, n) => sum + Number(n.total_amount || 0), 0);
  const totalDebitAmount = debitNotes.reduce((sum, n) => sum + Number(n.total_amount || 0), 0);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
              <Scale className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Debit & Credit Notes</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Financial adjustments, customer discounts allowed, supplier discounts received, and bill balance settlements
          </p>
        </div>

        {/* Action Buttons: New Credit Note & New Debit Note */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenNew('CREDIT_NOTE')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ New Credit Note</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenNew('DEBIT_NOTE')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ New Debit Note</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Credit Notes Card */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-indigo-600" />
              <span>Total Credit Notes (Customer Adjustments)</span>
            </span>
            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full font-mono text-[11px] font-bold">
              {creditNotes.length} Notes
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 font-mono">
            NPR {totalCreditAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Reduces customer receivable / waives bill dues
          </p>
        </div>

        {/* Debit Notes Card */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              <span>Total Debit Notes (Supplier Adjustments)</span>
            </span>
            <span className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full font-mono text-[11px] font-bold">
              {debitNotes.length} Notes
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 font-mono">
            NPR {totalDebitAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Reduces supplier payable / records discount received
          </p>
        </div>

        {/* Net Financial Impact */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span className="flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-slate-700" />
              <span>Total Financial Notes Active</span>
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full font-mono text-[11px] font-bold">
              {postedNotes.length} Posted
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 font-mono">
            {notes.length} Total Vouchers
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Pure balance adjustments without inventory changes
          </p>
        </div>
      </div>

      {/* Tabs and Search / Filter Bar */}
      <div className="bg-white p-3 border border-slate-200 rounded-xl shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Notes ({notes.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CREDIT_NOTE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'CREDIT_NOTE'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Credit Notes (CN)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('DEBIT_NOTE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'DEBIT_NOTE'
                  ? 'bg-white text-amber-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Debit Notes (DN)
            </button>
          </div>

          {/* Search, Filter & Refresh */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search voucher #, party, narration..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="POSTED">Posted</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <button
              type="button"
              onClick={fetchNotes}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
              title="Refresh List"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3 w-10 text-center">S.N.</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Voucher No</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Party Account</th>
                <th className="py-2.5 px-3">Linked Bill</th>
                <th className="py-2.5 px-3 text-right">Amount (NPR)</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center w-28">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono text-xs bg-white">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 font-sans">
                    <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mb-2"></div>
                    <p className="text-xs">Loading financial vouchers...</p>
                  </td>
                </tr>
              ) : notes.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 font-sans">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">No Financial Notes Found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Create a Credit Note or Debit Note using the buttons above to adjust customer/supplier balances.
                    </p>
                  </td>
                </tr>
              ) : (
                notes.map((note, idx) => {
                  const isCredit = note.note_type === 'CREDIT_NOTE';
                  return (
                    <tr key={note.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold text-slate-900">{note.date_bs} BS</div>
                        <div className="text-[10px] text-slate-400 font-mono">{note.date_ad} AD</div>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {note.voucher_number}
                        <span className="text-[10px] text-slate-400 block font-normal">
                          Series: {note.series || 'Main'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${
                            isCredit
                              ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {isCredit ? 'Credit Note' : 'Debit Note'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold text-slate-900">
                          {note.party_name || 'General Financial Adjustment'}
                        </div>
                        {note.party_code && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            {note.party_code}
                            {note.party_pan ? ` • PAN: ${note.party_pan}` : ''}
                          </div>
                        )}
                        {note.narration && (
                          <div className="text-[10px] text-slate-500 italic truncate max-w-xs mt-0.5">
                            {note.narration}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {note.related_document_number ? (
                          <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-200 rounded text-[11px] font-bold">
                            {note.related_document_type === 'SALES_INVOICE' ? 'Inv #' : 'Bill #'}
                            {note.related_document_number}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        NPR {Number(note.total_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            note.status === 'POSTED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {note.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenView(note)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
                            title="View Voucher Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {note.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(note)}
                              className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                              title="Edit Voucher"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenPrint(note)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                            title="Print Voucher"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New / Edit Note Modal */}
      <FinancialNoteModal
        isOpen={entryModalOpen}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingNoteId(null);
        }}
        onSaved={() => {
          fetchNotes();
        }}
        initialType={entryModalType}
        editingNoteId={editingNoteId}
      />

      {/* Detail / View Note Modal */}
      <FinancialNoteDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedNoteId(null);
        }}
        noteId={selectedNoteId}
        onEdit={(note) => {
          handleOpenEdit(note);
        }}
        onPrint={(note, lines) => {
          setDetailModalOpen(false);
          setPrintData({ note, lines });
          setPrintMode(true);
        }}
        onNoteCancelled={() => {
          fetchNotes();
        }}
      />
    </div>
  );
};
