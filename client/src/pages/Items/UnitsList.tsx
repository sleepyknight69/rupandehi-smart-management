import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Scale, AlertCircle } from 'lucide-react';
import { Unit } from '../../types';
import { api } from '../../services/api';
import { Modal } from '../../components/Modal';

export const UnitsList: React.FC = () => {
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);

  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchUnits = async () => {
    setLoading(true);
    try {
      const res = await api.get('/items/units');
      if (res.success) {
        setUnits(res.units || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnits();
  }, []);

  const openAddModal = () => {
    setEditingUnit(null);
    setName('');
    setSymbol('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (unit: Unit) => {
    setEditingUnit(unit);
    setName(unit.name);
    setSymbol(unit.symbol);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !symbol.trim()) {
      setError('Unit name and symbol are required.');
      return;
    }

    setSaving(true);
    try {
      if (editingUnit) {
        await api.put(`/items/units/${editingUnit.id}`, { name: name.trim(), symbol: symbol.trim() });
      } else {
        await api.post('/items/units', { name: name.trim(), symbol: symbol.trim() });
      }
      setModalOpen(false);
      fetchUnits();
    } catch (err: any) {
      setError(err.message || 'Failed to save unit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Units of Measurement</h3>
          <p className="text-xs text-slate-500">Standard units for books and wholesale stationery packaging</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Unit</span>
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs max-w-2xl">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <th className="px-4 py-2.5">Unit Name</th>
              <th className="px-4 py-2.5">Symbol / Abbreviation</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {units.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-900 flex items-center gap-2">
                  <Scale className="w-3.5 h-3.5 text-slate-400" />
                  <span>{u.name}</span>
                </td>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">{u.symbol}</td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                    title="Edit Unit"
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
        title={editingUnit ? `Edit Unit: ${editingUnit.name}` : 'Add Unit'}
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
              Unit Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Piece, Set, Packet, Box, Dozen"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Symbol / Short Code <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. Pcs, Set, Pkt, Box, Dzn"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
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
              {saving ? 'Saving...' : 'Save Unit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
