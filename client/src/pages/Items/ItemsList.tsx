import React, { useState, useEffect } from 'react';
import {
  Package,
  BookOpen,
  Layers,
  Scale,
  FolderTree,
  Plus,
  Search,
  Eye,
  Edit2,
  Power,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { Item, ItemGroup, Unit } from '../../types';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { ItemModal } from './ItemModal';
import { ItemDetailModal } from './ItemDetailModal';
import { ItemGroupsList } from './ItemGroupsList';
import { UnitsList } from './UnitsList';

interface ItemsListProps {
  onNavigate?: (nav: any, params?: any) => void;
}

export const ItemsList: React.FC<ItemsListProps> = ({ onNavigate }) => {
  const { activeFiscalYear } = useAuth();
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<'items' | 'groups' | 'units'>('items');
  const [itemTypeFilter, setItemTypeFilter] = useState<'ALL' | 'BOOK' | 'STATIONERY'>('ALL');

  const [items, setItems] = useState<Item[]>([]);
  const [groups, setGroups] = useState<ItemGroup[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);

  const fetchItems = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    setFetchError(null);
    try {
      let query = `/items?fiscalYearId=${activeFiscalYear.id}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;
      if (itemTypeFilter !== 'ALL') query += `&itemType=${itemTypeFilter}`;
      if (selectedGroup) query += `&groupId=${selectedGroup}`;

      const res = await api.get(query);
      if (res.success) {
        setItems(res.items || []);
      } else {
        setFetchError(res.error || 'Server error loading items');
      }
    } catch (err: any) {
      console.error('[RSM Items Fetch Error]', err);
      setFetchError(err.message || 'Failed to load items');
    } finally {
      setLoading(false);
    }
  };

  const fetchAux = async () => {
    try {
      const [gRes, uRes] = await Promise.all([
        api.get('/items/groups'),
        api.get('/items/units')
      ]);
      if (gRes.success) setGroups(gRes.groups || []);
      if (uRes.success) setUnits(uRes.units || []);
    } catch {}
  };

  useEffect(() => {
    fetchAux();
  }, []);

  useEffect(() => {
    fetchItems();
  }, [activeFiscalYear, search, itemTypeFilter, selectedGroup]);

  const handleToggleActive = async (item: Item) => {
    try {
      await api.put(`/items/${item.id}`, {
        is_active: item.is_active ? 0 : 1,
        fiscalYearId: activeFiscalYear?.id
      });
      fetchItems();
    } catch (err: any) {
      alert(err.message || 'Failed to toggle item status.');
    }
  };

  const handleDeleteItem = async (item: Item) => {
    const confirmed = await confirm({
      title: `Delete "${item.name}"?`,
      message:
        'If this item has any sales, purchases, or stock movements, it will be deactivated instead of deleted.\n\nThis action cannot be undone.',
      confirmLabel: 'Delete item',
      tone: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await api.delete(`/items/${item.id}`);
      if (res.success) {
        if (res.deactivated) {
          showPopupAlert(
            `Item "${item.name}" has transaction history and was deactivated instead of deleted.`,
            'Item Deactivated',
            'success'
          );
        } else {
          showPopupAlert(`Item "${item.name}" was permanently deleted.`, 'Item Deleted', 'success');
        }
        fetchItems();
      } else {
        showPopupAlert(res.error || 'Failed to delete item', 'Delete Failed', 'error');
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Error deleting item', 'Delete Failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Module Header & View Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Wholesale Inventory</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Book catalog, stationery lines, units of measure, and stock valuation
          </p>
        </div>

        {/* View Tabs */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('items')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'items' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Items Catalog</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'groups' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Item Groups</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('units')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'units' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Units</span>
            </button>
          </div>

          {activeTab === 'items' && (
            <button
              type="button"
              onClick={() => {
                if (onNavigate) {
                  onNavigate('item-add');
                } else {
                  setEditingItem(null);
                  setModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'groups' ? (
        <ItemGroupsList />
      ) : activeTab === 'units' ? (
        <UnitsList />
      ) : (
        <>
          {/* Subcategory Pills + Filter Controls */}
          <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1">Type:</span>
              <button
                type="button"
                onClick={() => setItemTypeFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  itemTypeFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setItemTypeFilter('BOOK')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${
                  itemTypeFilter === 'BOOK'
                    ? 'bg-rsm-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <BookOpen className="w-3 h-3" />
                <span>Books</span>
              </button>
              <button
                type="button"
                onClick={() => setItemTypeFilter('STATIONERY')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${
                  itemTypeFilter === 'STATIONERY'
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Stationery</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, code, ISBN, author, publisher..."
                  className="w-full pl-9 pr-3 py-1 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
                />
              </div>

              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white w-36"
              >
                <option value="">All Groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={fetchItems}
                className="p-1 text-slate-600 hover:text-slate-900 rounded border border-slate-300"
                title="Refresh Items"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Items Catalog Table */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2.5">Code</th>
                    <th className="px-3.5 py-2.5">Item Title / Name</th>
                    <th className="px-3.5 py-2.5">Group</th>
                    <th className="px-3.5 py-2.5">Unit</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Available Stock</th>
                    <th className="px-3.5 py-2.5 text-right">MRP</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Sell Price</th>
                    <th className="px-3.5 py-2.5 text-right">Cost Price</th>
                    <th className="px-3.5 py-2.5 text-center">VAT</th>
                    <th className="px-3.5 py-2.5 text-center">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {items.length > 0 ? (
                    items.map((itm) => (
                      <tr key={itm.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3.5 py-2.5 font-mono text-slate-500">{itm.code}</td>
                        <td className="px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemId(itm.id);
                              setDetailModalOpen(true);
                            }}
                            className="text-left font-semibold text-slate-900 hover:text-rsm-600 transition-colors block"
                          >
                            {itm.name}
                          </button>
                          <div className="text-[10px] text-slate-400 font-normal">
                            {(itm.item_type?.toUpperCase() === 'BOOK') ? (
                              <span>
                                {itm.author ? `By ${itm.author}` : ''}
                                {itm.publisher ? ` • ${itm.publisher}` : ''}
                                {itm.isbn ? ` • ISBN: ${itm.isbn}` : ''}
                              </span>
                            ) : (
                              <span>Stationery</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{itm.group_name}</td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px]">{itm.unit_symbol}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold">
                          <span
                            className={
                              (itm.currentStock || 0) <= 0
                                ? 'text-rose-600'
                                : (itm.currentStock || 0) < 10
                                ? 'text-amber-600'
                                : 'text-slate-900'
                            }
                          >
                            {(itm.currentStock || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-slate-500">
                          {itm.mrp ? Number(itm.mrp).toFixed(2) : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-rsm-700">
                          {Number(itm.selling_price || 0).toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-slate-700">
                          {Number(itm.purchase_price || 0).toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5 text-center font-mono text-[10px]">
                          {itm.tax_category === 'EXEMPT' ? (
                            <span className="text-slate-400">0% (Exempt)</span>
                          ) : (
                            <span className="text-blue-600 font-semibold">13%</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              itm.is_active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {itm.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemId(itm.id);
                              setDetailModalOpen(true);
                            }}
                            className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                            title="View Stock Movements & Card"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (onNavigate) {
                                onNavigate('item-add', { itemId: itm.id });
                              } else {
                                setEditingItem(itm);
                                setModalOpen(true);
                              }
                            }}
                            className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                            title="Edit Item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(itm)}
                            className={`p-1 rounded ${
                              itm.is_active
                                ? 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={itm.is_active ? 'Deactivate Item' : 'Reactivate Item'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(itm)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} className="px-4 py-8 text-center text-slate-400 italic">
                        {loading ? 'Loading catalog...' : fetchError ? (
                          <span className="text-rose-500 font-medium not-italic">{fetchError}</span>
                        ) : 'No items found matching the selected filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Item Modal */}
      <ItemModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={fetchItems}
        item={editingItem}
        groups={groups}
        units={units}
      />

      {/* Item Detail & Stock Movements Modal */}
      <ItemDetailModal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        itemId={selectedItemId}
      />
    </div>
  );
};
