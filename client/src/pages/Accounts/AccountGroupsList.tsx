import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Shield, FolderTree, AlertCircle } from 'lucide-react';
import { AccountGroup } from '../../types';
import { api } from '../../services/api';
import { Modal } from '../../components/Modal';

export const AccountGroupsList: React.FC = () => {
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<AccountGroup | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<number | ''>('');
  const [nature, setNature] = useState<'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'>('ASSET');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchGroups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/accounts/groups');
      if (res.success) {
        setGroups(res.groups || []);
      }
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const openAddModal = () => {
    setEditingGroup(null);
    setName('');
    setParentId('');
    setNature('ASSET');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (group: AccountGroup) => {
    setEditingGroup(group);
    setName(group.name);
    setParentId(group.parent_id || '');
    setNature(group.nature);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Group name is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        parent_id: parentId === '' ? null : Number(parentId),
        nature
      };

      if (editingGroup) {
        await api.put(`/accounts/groups/${editingGroup.id}`, payload);
      } else {
        await api.post('/accounts/groups', payload);
      }

      setModalOpen(false);
      fetchGroups();
    } catch (err: any) {
      setError(err.message || 'Failed to save account group.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Account Groups</h3>
          <p className="text-xs text-slate-500">Categories classifying accounts by financial nature (Asset, Liability, Revenue, Expense)</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Group</span>
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <th className="px-4 py-2.5">Group Name</th>
              <th className="px-4 py-2.5">Parent Group</th>
              <th className="px-4 py-2.5">Nature</th>
              <th className="px-4 py-2.5 text-center">Accounts</th>
              <th className="px-4 py-2.5 text-center">System Protected</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {groups.map((grp) => (
              <tr key={grp.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-900 flex items-center gap-2">
                  <FolderTree className="w-3.5 h-3.5 text-slate-400" />
                  <span>{grp.name}</span>
                </td>
                <td className="px-4 py-2.5 text-slate-500 font-mono text-[11px]">
                  {grp.parent_name || '—'}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                      grp.nature === 'ASSET'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : grp.nature === 'LIABILITY'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : grp.nature === 'REVENUE'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : grp.nature === 'EXPENSE'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-purple-50 text-purple-700 border border-purple-200'
                    }`}
                  >
                    {grp.nature}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-center font-mono font-medium">
                  {grp.accounts_count || 0}
                </td>
                <td className="px-4 py-2.5 text-center">
                  {grp.is_system ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      <Shield className="w-3 h-3 text-slate-500" />
                      System
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400">Custom</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => openEditModal(grp)}
                    className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded transition-colors"
                    title="Edit Group"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Group Create/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGroup ? `Edit Group: ${editingGroup.name}` : 'Add Account Group'}
        subtitle="Account groups aggregate balances into balance sheets and trial balances."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Group Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Wholesale Book Retailers"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Parent Group (Optional)
            </label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 bg-white"
            >
              <option value="">(No Parent Group - Primary Group)</option>
              {groups
                .filter((g) => !editingGroup || g.id !== editingGroup.id)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.nature})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Financial Nature <span className="text-red-500">*</span>
            </label>
            <select
              value={nature}
              onChange={(e) => setNature(e.target.value as any)}
              disabled={!!editingGroup && !!editingGroup.is_system}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500 bg-white disabled:bg-slate-100"
            >
              <option value="ASSET">ASSET (Receivables, Bank, Cash, Inventory)</option>
              <option value="LIABILITY">LIABILITY (Payables, Loans, Taxes)</option>
              <option value="EQUITY">EQUITY (Capital, Reserves)</option>
              <option value="REVENUE">REVENUE (Sales, Incomes)</option>
              <option value="EXPENSE">EXPENSE (Purchases, Operating costs)</option>
            </select>
            {editingGroup?.is_system ? (
              <p className="text-[10px] text-slate-500 mt-1">Nature of system core groups cannot be altered.</p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Group'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
