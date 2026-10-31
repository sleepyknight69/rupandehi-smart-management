import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api';
import { ArrowLeft, Save, Layers, AlertCircle } from 'lucide-react';
import { handleFormEnterKeyDown } from '../../utils/keyboardNavigation';
import { showPopupAlert } from '../../services/alert';

interface ItemGroupEntryPageProps {
  onNavigate: (nav: any, params?: any) => void;
}

export const ItemGroupEntryPage: React.FC<ItemGroupEntryPageProps> = ({ onNavigate }) => {
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleReturn = () => {
    const returnNav = sessionStorage.getItem('rsm_group_return_nav') || 'item-add';
    sessionStorage.removeItem('rsm_group_return_nav');
    onNavigate(returnNav);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleReturn();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      showPopupAlert('Item Group Name is required.', 'Missing Name');
      setError('Item Group Name is required.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/items/groups', {
        name: name.trim(),
        description: description.trim() || null
      });

      if (res.success && res.group) {
        sessionStorage.setItem('rsm_last_created_item_group', JSON.stringify(res.group));
        handleReturn();
      } else {
        const msg = res.error || 'Failed to create item group.';
        showPopupAlert(msg, 'Save Error');
        setError(msg);
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Error creating item group.';
      showPopupAlert(msg, 'Save Failed');
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-12">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleReturn}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200"
            title="Step Back [Esc]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Add New Item Group</h1>
            <p className="text-xs text-slate-500">
              Create product categorization group for stock and reports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReturn}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            Cancel [Esc]
          </button>
          <button
            type="button"
            data-save-button="true"
            onClick={(e) => {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md shadow-xs transition-all disabled:opacity-50 focus:ring-4 focus:ring-rsm-500/50 focus:outline-hidden ring-offset-2 ring-2 ring-rsm-600 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Group'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        ref={formRef}
        onSubmit={handleSave}
        onKeyDown={(e) => handleFormEnterKeyDown(e, { onSave: () => formRef.current?.requestSubmit() })}
        className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Group Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Higher Secondary Textbooks / Office Registers"
            autoFocus
            required
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs focus:ring-1 focus:ring-rsm-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Notes</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Description of items falling under this group..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
          />
        </div>

        <div className="pt-2 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleReturn}
            className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-save-button="true"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md shadow-md transition-all disabled:opacity-50 focus:ring-4 focus:ring-rsm-500/50 focus:outline-hidden ring-offset-2 ring-2 ring-rsm-600 focus:scale-[1.02] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save & Select Group'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
