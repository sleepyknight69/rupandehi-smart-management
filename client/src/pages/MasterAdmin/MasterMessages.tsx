import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Search,
  Filter,
  Send,
  Lock,
  RotateCcw,
  CheckCircle2,
  Clock,
  User,
  ShieldCheck,
  Building2,
  ArrowLeft
} from 'lucide-react';
import { api } from '../../services/api';
import { SupportTicket, SupportTicketMessage } from '../../types';

export const MasterMessages: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);

  // Reply Composer
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [submittingReply, setSubmittingReply] = useState(false);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ status: statusFilter });
      const res = await api.get(`/master/support/tickets?${query.toString()}`);
      if (res.success) {
        setTickets(res.tickets || []);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTicketDetail = async (id: number) => {
    try {
      const res = await api.get(`/master/support/tickets/${id}`);
      if (res.success) {
        setSelectedTicket(res.ticket);
        setMessages(res.messages || []);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [statusFilter]);

  useEffect(() => {
    if (selectedTicketId) {
      fetchTicketDetail(selectedTicketId);
    }
  }, [selectedTicketId]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicketId) return;

    setSubmittingReply(true);
    try {
      const res = await api.post(`/master/support/tickets/${selectedTicketId}/reply`, {
        message: replyText.trim(),
        isInternalNote
      });

      if (res.success) {
        setReplyText('');
        setIsInternalNote(false);
        await fetchTicketDetail(selectedTicketId);
        await fetchTickets();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to send message');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedTicketId) return;
    try {
      await api.put(`/master/support/tickets/${selectedTicketId}/status`, {
        status: newStatus
      });
      await fetchTicketDetail(selectedTicketId);
      await fetchTickets();
    } catch (err: any) {
      alert(err.message || 'Failed to update ticket status');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">Open</span>;
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">In Progress</span>;
      case 'WAITING_FOR_BUSINESS':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">Waiting for Client</span>;
      case 'RESOLVED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">Resolved</span>;
      case 'CLOSED':
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">Closed</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">Platform Support Tickets & Messages</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Resolve incoming tenant inquiries, reply to client tickets, and maintain private internal operator logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Filter:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="WAITING_FOR_BUSINESS">Waiting for Business</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {/* Two Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Ticket List */}
        <div className={`lg:col-span-5 space-y-3 ${selectedTicketId ? 'hidden lg:block' : 'block'}`}>
          <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Tickets ({tickets.length})
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading tickets...</div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No support tickets found for this filter.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {tickets.map((t) => {
                  const isSelected = t.id === selectedTicketId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`w-full text-left p-3.5 transition-colors hover:bg-slate-50 flex flex-col gap-1.5 ${
                        isSelected ? 'bg-blue-50/60 border-l-4 border-blue-600' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">{t.ticket_number}</span>
                        {getStatusBadge(t.status)}
                      </div>

                      <div className="text-xs font-bold text-slate-800 line-clamp-1">{t.subject}</div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span className="truncate max-w-[180px] font-medium text-slate-600">
                          {t.business_name || t.business_id}
                        </span>
                        <span>{new Date(t.updated_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Conversation Thread & Reply */}
        <div className={`lg:col-span-7 ${!selectedTicketId ? 'hidden lg:block' : 'block'}`}>
          {!selectedTicket ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-400 space-y-2 shadow-xs">
              <MessageSquare className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-xs font-medium text-slate-600">Select a ticket from the left to view thread</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg shadow-xs flex flex-col h-[650px]">
              {/* Ticket Header & Status Switcher */}
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 shrink-0">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedTicketId(null)}
                    className="lg:hidden text-xs text-blue-600 font-semibold mb-1 flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to list
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-700">{selectedTicket.ticket_number}</span>
                    <span className="text-xs font-semibold text-slate-600">
                      {selectedTicket.business_name} (<strong className="font-mono">{selectedTicket.business_id}</strong>)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5 truncate">{selectedTicket.subject}</h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-xs font-semibold text-slate-600">Status:</label>
                  <select
                    value={selectedTicket.status}
                    onChange={(e) => handleUpdateStatus(e.target.value)}
                    className="text-xs border border-slate-300 rounded px-2 py-1.5 bg-white font-medium"
                  >
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="WAITING_FOR_BUSINESS">Waiting for Business</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
              </div>

              {/* Messages Thread (Operator view: internal notes clearly tagged in amber/slate) */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/50">
                {messages.map((m) => {
                  const isInternal = Boolean(m.is_internal_note);
                  const isMaster = m.sender_type === 'MASTER_ADMIN';

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col max-w-[90%] ${
                        isInternal
                          ? 'mx-auto w-full'
                          : isMaster
                          ? 'self-end items-end ml-auto'
                          : 'self-start items-start'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-500">
                        {isInternal ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-800 bg-amber-100 px-2 py-0.2 rounded border border-amber-300">
                            <Lock className="w-3 h-3" /> Internal Operator Note (Hidden from Client)
                          </span>
                        ) : (
                          <span className={`font-semibold ${isMaster ? 'text-blue-700' : 'text-slate-800'}`}>
                            {isMaster ? `Platform Operator (${m.sender_name})` : `Client (${m.sender_name})`}
                          </span>
                        )}
                        <span>•</span>
                        <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>

                      <div
                        className={`p-3 rounded-lg text-xs leading-relaxed ${
                          isInternal
                            ? 'bg-amber-50/90 border border-amber-300 text-amber-950 font-medium'
                            : isMaster
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.message}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply / Internal Note Form */}
              <form onSubmit={handleSendReply} className="p-3 border-t border-slate-200 bg-white shrink-0 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="chkInternalNote"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <label htmlFor="chkInternalNote" className="text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer">
                      <Lock className="w-3 h-3 text-amber-600" />
                      <span>Post as Internal Operator Note (Private to Platform Operators)</span>
                    </label>
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      isInternalNote
                        ? 'Record private operator notes (strictly hidden from business client)...'
                        : 'Compose official response to client...'
                    }
                    className={`flex-1 text-xs border rounded-md p-2.5 resize-none focus:outline-hidden ${
                      isInternalNote
                        ? 'border-amber-400 bg-amber-50/30 focus:ring-1 focus:ring-amber-500'
                        : 'border-slate-300 focus:ring-1 focus:ring-blue-500'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={submittingReply || !replyText.trim()}
                    className={`px-4 py-2.5 text-xs font-semibold rounded-md shadow-xs transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50 ${
                      isInternalNote
                        ? 'bg-amber-700 hover:bg-amber-800 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isInternalNote ? 'Log Note' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
