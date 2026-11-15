import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  Plus,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
  RotateCcw,
  ChevronRight,
  ArrowLeft,
  FileText
} from 'lucide-react';
import { api } from '../../services/api';
import { SupportTicket, SupportTicketMessage } from '../../types';
import { Modal } from '../../components/Modal';

export const BusinessSupportHub: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  // New ticket modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'LOGIN_ACCESS' | 'BILLING_PAYMENTS' | 'ORDERS_OPERATIONS' | 'INVENTORY_ACCOUNTING' | 'TECHNICAL_ISSUE' | 'FEATURE_REQUEST' | 'OTHER'>('TECHNICAL_ISSUE');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const res = await api.get('/business/support');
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
      const res = await api.get(`/business/support/${id}`);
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
  }, []);

  useEffect(() => {
    if (selectedTicketId) {
      fetchTicketDetail(selectedTicketId);
    }
  }, [selectedTicketId]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setErrorMsg('Subject and description are required.');
      return;
    }

    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await api.post('/business/support', {
        subject: subject.trim(),
        category,
        priority,
        description: description.trim()
      });

      if (res.success) {
        setShowCreateModal(false);
        setSubject('');
        setDescription('');
        await fetchTickets();
        if (res.ticket?.id) {
          setSelectedTicketId(res.ticket.id);
        }
      } else {
        setErrorMsg(res.error || 'Failed to create support ticket.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error submitting ticket.');
    } finally {
      setCreating(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicketId) return;

    setSubmittingReply(true);
    try {
      const res = await api.post(`/business/support/${selectedTicketId}/reply`, {
        message: replyText.trim()
      });
      if (res.success) {
        setReplyText('');
        await fetchTicketDetail(selectedTicketId);
        await fetchTickets();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to send reply');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleReopenTicket = async () => {
    if (!selectedTicketId) return;
    try {
      await api.post(`/business/support/${selectedTicketId}/reopen`);
      await fetchTicketDetail(selectedTicketId);
      await fetchTickets();
    } catch (err: any) {
      alert(err.message || 'Failed to reopen ticket');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">Open</span>;
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">In Progress</span>;
      case 'WAITING_FOR_BUSINESS':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">Waiting for You</span>;
      case 'RESOLVED':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">Resolved</span>;
      case 'CLOSED':
      default:
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">Closed</span>;
    }
  };

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'URGENT':
        return <span className="text-[11px] font-bold text-rose-700">Urgent</span>;
      case 'HIGH':
        return <span className="text-[11px] font-semibold text-amber-700">High</span>;
      case 'LOW':
        return <span className="text-[11px] text-slate-500">Low</span>;
      case 'NORMAL':
      default:
        return <span className="text-[11px] text-slate-700">Normal</span>;
    }
  };

  const formatCategory = (cat: string) => {
    switch (cat) {
      case 'LOGIN_ACCESS': return 'Login or Access';
      case 'BILLING_PAYMENTS': return 'Billing or Payments';
      case 'ORDERS_OPERATIONS': return 'Orders & Operations';
      case 'INVENTORY_ACCOUNTING': return 'Inventory or Accounting';
      case 'TECHNICAL_ISSUE': return 'Technical Issue';
      case 'FEATURE_REQUEST': return 'Feature Request';
      default: return 'Other Inquiry';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-blue-600 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900">Business Support Desk</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Submit questions, report system issues, and communicate directly with the platform technical team.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Support Ticket</span>
        </button>
      </div>

      {/* Main Layout: Tickets List vs Active Conversation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tickets List */}
        <div className={`lg:col-span-5 space-y-3 ${selectedTicketId ? 'hidden lg:block' : 'block'}`}>
          <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Your Tickets ({tickets.length})
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Loading support tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <HelpCircle className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-medium text-slate-700">No support tickets found</p>
                <p className="text-[11px] text-slate-500">Have a question or encountering an issue? Open your first ticket above.</p>
              </div>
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
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {t.ticket_number}
                        </span>
                        {getStatusBadge(t.status)}
                      </div>

                      <h4 className="text-xs font-semibold text-slate-900 line-clamp-1">
                        {t.subject}
                      </h4>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span>{formatCategory(t.category)}</span>
                        <span>{new Date(t.updated_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Ticket Conversation Detail */}
        <div className={`lg:col-span-7 ${!selectedTicketId ? 'hidden lg:block' : 'block'}`}>
          {!selectedTicket ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-400 space-y-2 shadow-xs">
              <LifeBuoy className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-xs font-medium text-slate-600">Select a ticket from the left to view conversation</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg shadow-xs flex flex-col h-[650px]">
              {/* Ticket Detail Header */}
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
                    {getStatusBadge(selectedTicket.status)}
                    <span className="text-xs text-slate-400">•</span>
                    {getPriorityBadge(selectedTicket.priority)}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">
                    {selectedTicket.subject}
                  </h3>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Category: {formatCategory(selectedTicket.category)} • Opened on {new Date(selectedTicket.created_at).toLocaleString()}
                  </div>
                </div>

                {(selectedTicket.status === 'RESOLVED' || selectedTicket.status === 'CLOSED') && (
                  <button
                    type="button"
                    onClick={handleReopenTicket}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 rounded transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reopen Issue</span>
                  </button>
                )}
              </div>

              {/* Messages Thread (Client view: internal notes are completely absent) */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/50">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No messages in this ticket yet.</p>
                ) : (
                  messages.map((m) => {
                    const isStaff = m.sender_type === 'MASTER_ADMIN';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[85%] ${
                          isStaff ? 'self-start items-start' : 'self-end items-end ml-auto'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-500">
                          <span className={`font-semibold ${isStaff ? 'text-blue-700 font-bold' : 'text-slate-700'}`}>
                            {isStaff ? 'Platform Support Team' : m.sender_name}
                          </span>
                          <span>•</span>
                          <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        <div
                          className={`p-3 rounded-lg text-xs leading-relaxed ${
                            isStaff
                              ? 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                              : 'bg-blue-600 text-white shadow-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{m.message}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Box */}
              {selectedTicket.status !== 'CLOSED' ? (
                <form onSubmit={handleSendReply} className="p-3 border-t border-slate-200 bg-white shrink-0">
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Type your reply to platform support..."
                      className="flex-1 text-xs border border-slate-300 rounded-md p-2.5 focus:outline-hidden focus:ring-1 focus:ring-blue-500 resize-none"
                    />
                    <button
                      type="submit"
                      disabled={submittingReply || !replyText.trim()}
                      className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Reply</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3 border-t border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
                  This support ticket is closed. Click &quot;Reopen Issue&quot; above if you require further assistance.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* New Ticket Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Open New Support Ticket"
      >
        <form onSubmit={handleCreateTicket} className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subject *
            </label>
            <input
              type="text"
              required
              placeholder="Brief summary of the issue or question"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded px-3 py-2 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e: any) => setCategory(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 bg-white"
              >
                <option value="LOGIN_ACCESS">Login or Access</option>
                <option value="BILLING_PAYMENTS">Billing or Payments</option>
                <option value="ORDERS_OPERATIONS">Orders & Operations</option>
                <option value="INVENTORY_ACCOUNTING">Inventory or Accounting</option>
                <option value="TECHNICAL_ISSUE">Technical Issue</option>
                <option value="FEATURE_REQUEST">Feature Request</option>
                <option value="OTHER">Other Inquiry</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e: any) => setPriority(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 bg-white"
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Description *
            </label>
            <textarea
              required
              rows={4}
              placeholder="Describe what occurred, what you expected, or steps to reproduce..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded px-3 py-2 focus:ring-1 focus:ring-blue-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs disabled:opacity-50"
            >
              {creating ? 'Submitting...' : 'Submit Support Ticket'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
