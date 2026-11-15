import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  ShieldAlert,
  Archive,
  Trash2,
  RotateCcw,
  ExternalLink,
  LifeBuoy,
  HardDriveDownload,
  FileText,
  Clock,
  ArrowLeft,
  Mail,
  Edit,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { api } from '../../services/api';
import { Business, User } from '../../types';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';

interface MasterBusinessDetailProps {
  businessId: string;
  onBack: () => void;
  onNavigateToSupport?: (bizId: string) => void;
}

export const MasterBusinessDetail: React.FC<MasterBusinessDetailProps> = ({
  businessId,
  onBack,
  onNavigateToSupport
}) => {
  const { startSupportSession } = useAuth();

  const [business, setBusiness] = useState<Business | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [usage, setUsage] = useState<any>({});
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Support Session Modal
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportReason, setSupportReason] = useState('');
  const [startingSupport, setStartingSupport] = useState(false);

  // Suspension Modal
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspending, setSuspending] = useState(false);

  // Controlled Deletion Modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmNameOrId, setConfirmNameOrId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Edit Metadata Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPan, setEditPan] = useState('');

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/master/businesses/${businessId}`);
      if (res.success) {
        setBusiness(res.business);
        setUsers(res.users || res.members || []);
        setUsage(res.usage || {});
        setInternalNotes(res.business.internal_notes || '');
        setAuditLogs(res.auditLogs || []);
        setBackups(res.backups || []);
        setTickets(res.supportTickets || []);

        setEditName(res.business.name);
        setEditType(res.business.business_type);
        setEditAddress(res.business.address || '');
        setEditPhone(res.business.phone || '');
        setEditPan(res.business.pan_number || '');
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [businessId]);

  const handleSaveNotes = async () => {
    try {
      await api.put(`/master/businesses/${businessId}`, {
        internalNotes
      });
      alert('Internal platform notes updated successfully.');
    } catch (err: any) {
      alert(err.message || 'Error updating notes.');
    }
  };

  const handleUpdateMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put(`/master/businesses/${businessId}`, {
        name: editName,
        businessType: editType,
        address: editAddress,
        phone: editPhone,
        panNumber: editPan
      });
      setShowEditModal(false);
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Failed to update business metadata');
    }
  };

  const handleSuspend = async () => {
    if (!suspendReason.trim()) return;
    setSuspending(true);
    try {
      await api.post(`/master/businesses/${businessId}/suspend`, {
        reason: suspendReason.trim()
      });
      setShowSuspendModal(false);
      setSuspendReason('');
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Failed to suspend business');
    } finally {
      setSuspending(false);
    }
  };

  const handleReactivate = async () => {
    try {
      await api.post(`/master/businesses/${businessId}/reactivate`);
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Failed to reactivate business');
    }
  };

  const handleArchive = async () => {
    if (!confirm(`Are you sure you want to archive business '${business?.name}'? It will become read-only.`)) return;
    try {
      await api.post(`/master/businesses/${businessId}/archive`);
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Failed to archive business');
    }
  };

  const handleStartSupportSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportReason.trim()) return;

    setStartingSupport(true);
    try {
      const res = await api.post(`/master/businesses/${businessId}/support-session`, {
        reason: supportReason.trim()
      });

      if (res.success && res.session?.token) {
        setShowSupportModal(false);
        startSupportSession(
          res.session.token,
          businessId,
          business?.name || businessId,
          supportReason.trim(),
          res.session.expires_at
        );
        if (onNavigateToSupport) {
          onNavigateToSupport(businessId);
        } else {
          alert(`Support session active. Return to the Business Portal to access '${business?.name}'. An obvious support banner will remain displayed.`);
        }
      }
    } catch (err: any) {
      alert(err.message || 'Failed to start support session.');
    } finally {
      setStartingSupport(false);
    }
  };

  const handleControlledDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);

    if (confirmNameOrId !== businessId && confirmNameOrId !== business?.name) {
      setDeleteError(`Please type either the exact business ID (${businessId}) or business name (${business?.name}) to confirm.`);
      return;
    }

    setDeleting(true);
    try {
      const res = await api.delete(`/master/businesses/${businessId}`, {
        password: adminPassword,
        confirmationText: confirmNameOrId
      });

      if (res.success) {
        alert(res.message);
        onBack();
      } else {
        setDeleteError(res.error || 'Deletion failed.');
      }
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete business.');
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateBackup = async () => {
    try {
      const res = await api.post(`/master/backups/single/${businessId}`);
      if (res.success) {
        alert(`Portable export generated. Records: ${res.backup.recordsCount}, Checksum: ${res.backup.checksumSha256.slice(0, 12)}...`);
        await fetchDetail();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to trigger backup');
    }
  };

  if (loading || !business) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500 shadow-xs">
        Loading business details for {businessId}...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Businesses Directory
          </button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              {business.id}
            </span>
            <h2 className="text-lg font-bold text-slate-900">{business.name}</h2>
            <span className={`px-2 py-0.5 rounded text-xs font-bold ${
              business.status === 'ACTIVE'
                ? 'bg-emerald-100 text-emerald-800'
                : business.status === 'SUSPENDED'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {business.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {business.business_type} • Registered on {new Date(business.created_at).toLocaleDateString()}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors inline-flex items-center gap-1"
          >
            <Edit className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSupportReason('');
              setShowSupportModal(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded shadow-xs transition-colors inline-flex items-center gap-1"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Start Support Session</span>
          </button>

          {business.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => {
                setSuspendReason('');
                setShowSuspendModal(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded transition-colors inline-flex items-center gap-1"
            >
              <span>Suspend Access</span>
            </button>
          ) : business.status === 'SUSPENDED' ? (
            <button
              type="button"
              onClick={handleReactivate}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded transition-colors inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reactivate</span>
            </button>
          ) : null}

          {business.status !== 'ARCHIVED' && (
            <button
              type="button"
              onClick={handleArchive}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-700 hover:bg-slate-800 text-white rounded transition-colors inline-flex items-center gap-1"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setConfirmNameOrId('');
              setAdminPassword('');
              setDeleteError(null);
              setShowDeleteModal(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded transition-colors inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Controlled Deletion</span>
          </button>
        </div>
      </div>

      {/* Usage Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Chart of Accounts</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{usage.accountsCount ?? 0}</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Inventory Items</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{usage.itemsCount ?? 0}</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Sales Invoices</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{usage.salesInvoicesCount ?? 0}</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Purchase Bills</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{usage.purchaseInvoicesCount ?? 0}</span>
        </div>
      </div>

      {/* Profile & Authorized Users Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Business Profile Details */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2 flex items-center justify-between">
            <span>Business Profile & Configuration</span>
            <span className="text-[11px] font-mono text-slate-400">Slug: {business.slug}</span>
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">Owner Name:</span>
              <span className="font-semibold text-slate-800">{business.owner_name}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Owner Email:</span>
              <span className="font-semibold text-slate-800">{business.owner_email}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Phone:</span>
              <span className="text-slate-800">{business.phone || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">PAN / VAT:</span>
              <span className="font-mono text-slate-800">{business.pan_number || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Address:</span>
              <span className="text-slate-800">{business.address || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Calendar Preference:</span>
              <span className="font-semibold text-slate-800">{business.date_preference}</span>
            </div>
          </div>

          {business.suspension_reason && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-900">
              <strong>Suspension Notice:</strong> {business.suspension_reason}
            </div>
          )}

          {/* Internal Notes */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Platform Internal Notes (Private to Platform Operators)
            </label>
            <textarea
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Record operational notes, contract notes, or internal compliance verifications..."
              className="w-full text-xs border border-slate-300 rounded p-2.5 resize-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={handleSaveNotes}
              className="px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded hover:bg-slate-800"
            >
              Save Internal Notes
            </button>
          </div>
        </div>

        {/* Authorized Users & Memberships */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2 flex items-center justify-between">
            <span>Authorized Users & Roles ({users.length})</span>
          </h3>

          <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
            {users.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No authorized users assigned yet.</p>
            ) : (
              users.map((u) => (
                <div key={u.user_id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{u.username}</span>
                    <span className="text-[11px] text-slate-500 block">{u.email || 'No email registered'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 uppercase">
                      {u.role}
                    </span>
                    <span className={`w-2 h-2 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Backups & Support Tickets Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Backups */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Backup History & Portable Exports
            </h4>
            <button
              type="button"
              onClick={handleGenerateBackup}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              <span>Export Now</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-[250px] overflow-y-auto text-xs">
            {backups.length === 0 ? (
              <p className="text-slate-400 py-6 text-center text-xs">No backups recorded for this business yet.</p>
            ) : (
              backups.map((bk) => (
                <div key={bk.id} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-800">Job #{bk.id}</span>
                    <span className="text-[11px] text-slate-400 block font-mono">
                      SHA: {bk.checksum_sha256 ? bk.checksum_sha256.slice(0, 16) + '...' : 'N/A'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {bk.status}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {new Date(bk.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Support History */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Support Tickets History ({tickets.length})
            </h4>
          </div>

          <div className="divide-y divide-slate-100 max-h-[250px] overflow-y-auto text-xs">
            {tickets.length === 0 ? (
              <p className="text-slate-400 py-6 text-center text-xs">No support tickets opened by this business.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between">
                  <div className="min-w-0 pr-2">
                    <span className="font-mono font-bold text-slate-800">{t.ticket_number}</span>
                    <p className="font-medium text-slate-900 truncate">{t.subject}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                    {t.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Support Session Modal */}
      <Modal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        title={`Initiate Support Access Session: ${business.name}`}
      >
        <form onSubmit={handleStartSupportSession} className="p-5 space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-950">
            <strong>Platform Security Policy:</strong> Support sessions are strictly time-limited (1 hour) and require a valid operational reason. An obvious visual banner will remain displayed across the top of all pages, and every action performed is recorded in the platform audit log.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Operational Justification / Ticket Reference *
            </label>
            <textarea
              required
              rows={3}
              value={supportReason}
              onChange={(e) => setSupportReason(e.target.value)}
              placeholder="e.g. Investigating reported inventory discrepancy under Ticket #TCK-2026-0001"
              className="w-full text-xs border border-slate-300 rounded p-2.5 focus:ring-1 focus:ring-blue-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSupportModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={startingSupport || !supportReason.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs disabled:opacity-50"
            >
              {startingSupport ? 'Authorizing...' : 'Authorize Support Session'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Suspend Modal */}
      <Modal
        isOpen={showSuspendModal}
        onClose={() => setShowSuspendModal(false)}
        title={`Suspend Business Access: ${business.name}`}
      >
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Suspending access immediately blocks all business users from entering this business portal or accessing its APIs. Business records and files are completely preserved.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Suspension Reason *
            </label>
            <textarea
              required
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Explain why this account is being suspended..."
              className="w-full text-xs border border-slate-300 rounded p-2.5 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSuspendModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSuspend}
              disabled={suspending || !suspendReason.trim()}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded disabled:opacity-50"
            >
              {suspending ? 'Suspending...' : 'Confirm Suspension'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Controlled Deletion Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Controlled Deletion Workflow"
      >
        <form onSubmit={handleControlledDelete} className="p-5 space-y-4">
          <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-950 space-y-1">
            <h5 className="font-bold">CAUTION: Multi-Factor Controlled Deletion</h5>
            <p>
              This action initiates irreversible permanent deletion for business <strong>{business.name}</strong> ({businessId}).
            </p>
            <p className="text-[11px] text-rose-800">
              All database records, accounts, stock movements, and private files will be queued for deletion. A mandatory pre-deletion export is automatically archived.
            </p>
          </div>

          {deleteError && (
            <div className="p-3 bg-rose-100 border border-rose-300 text-rose-900 text-xs rounded">
              {deleteError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Type the Business ID (<span className="font-mono text-rose-700">{businessId}</span>) or exact Name to confirm:
            </label>
            <input
              type="text"
              required
              value={confirmNameOrId}
              onChange={(e) => setConfirmNameOrId(e.target.value)}
              placeholder={businessId}
              className="w-full text-xs border border-slate-300 rounded px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm Master Admin Password:
            </label>
            <input
              type="password"
              required
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full text-xs border border-slate-300 rounded px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || !confirmNameOrId || !adminPassword}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded disabled:opacity-50"
            >
              {deleting ? 'Executing Deletion...' : 'Permanently Delete Business'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Metadata Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit Business Profile & Metadata"
      >
        <form onSubmit={handleUpdateMetadata} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business Type</label>
            <input
              type="text"
              required
              value={editType}
              onChange={(e) => setEditType(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PAN / VAT</label>
              <input
                type="text"
                value={editPan}
                onChange={(e) => setEditPan(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowEditModal(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
