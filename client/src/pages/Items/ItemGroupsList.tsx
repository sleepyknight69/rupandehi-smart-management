import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Folder, AlertCircle } from 'lucide-react';
import { ItemGroup } from '../../types';
import { api } from '../../services/api';
import { Modal } from '../../components/Modal';

export const ItemGroupsList: React.FC = () => {
  const [groups, setGroups] = useState<ItemGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchGroups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/items/groups');
      if (res.success) {
        setGroups(res.groups || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const openAddModal = () => {
    setEditingGroup(null);
    setName('');
    setDescription('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (group: ItemGroup) => {
    setEditingGroup(group);
    setName(group.name);
    setDescription(group.description || '');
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
      if (editingGroup) {
        await api.put(`/items/groups/${editingGroup.id}`, { name: name.trim(), description: description.trim() || null });
      } else {
        await api.post('/items/groups', { name: name.trim(), description: description.trim() || null });
      }
      setModalOpen(false);
      fetchGroups();
    } catch (err: any) {
      setError(err.message || 'Failed to save item group.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Item Groups</h3>
          <p className="text-xs text-slate-500">Categories for inventory catalog (e.g. Textbooks, Reference Books, Notebooks, Office Stationery)</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Item Group</span>
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <th className="px-4 py-2.5">Group Name</th>
              <th className="px-4 py-2.5">Description</th>
              <th className="px-4 py-2.5 text-center">Items Count</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {groups.map((grp) => (
              <tr key={grp.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-900 flex items-center gap-2">
                  <Folder className="w-3.5 h-3.5 text-slate-400" />
                  <span>{grp.name}</span>
                </td>
                <td className="px-4 py-2.5 text-slate-500">{grp.description || '—'}</td>
                <td className="px-4 py-2.5 text-center font-mono font-medium">{grp.items_count || 0}</td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => openEditModal(grp)}
                    className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                    title="Edit Item Group"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGroup ? `Edit Group: ${editingGroup.name}` : 'Add Item Group'}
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
              placeholder="e.g. Higher Secondary Textbooks"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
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
