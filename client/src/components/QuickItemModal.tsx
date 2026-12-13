import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle2, Package, Tag, Layers } from 'lucide-react';
import { Item, Unit, ItemGroup } from '../types';

interface QuickItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (item: Item) => void;
  defaultType?: 'BOOK' | 'STATIONERY';
  initialValues?: {
    name?: string;
    code?: string;
    itemType?: 'BOOK' | 'STATIONERY';
    unitId?: number;
    unitSymbol?: string;
    purchasePrice?: number;
    mrp?: number;
    sellingPrice?: number;
    defaultPurchaseDiscountPct?: number;
    defaultSalesDiscountPct?: number;
  };
}

export const QuickItemModal: React.FC<QuickItemModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  defaultType = 'BOOK',
  initialValues
}) => {
  const { activeFiscalYear } = useAuth();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [itemType, setItemType] = useState<'BOOK' | 'STATIONERY'>(defaultType);
  const [unitId, setUnitId] = useState<number>(1);
  const [groupId, setGroupId] = useState<number>(1);
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [mrp, setMrp] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [defaultDiscount, setDefaultDiscount] = useState<number>(0);
  const [purchaseDiscount, setPurchaseDiscount] = useState<number>(0);
  const [openingStock, setOpeningStock] = useState<number>(0);

  const [units, setUnits] = useState<Unit[]>([]);
  const [groups, setGroups] = useState<ItemGroup[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setName(initialValues?.name || '');
    setItemType(initialValues?.itemType || defaultType);
    setPurchasePrice(initialValues?.purchasePrice || 0);
    setMrp(initialValues?.mrp || 0);
    setSellingPrice(initialValues?.sellingPrice || 0);
    setPurchaseDiscount(initialValues?.defaultPurchaseDiscountPct || 0);
    setDefaultDiscount(initialValues?.defaultSalesDiscountPct || 0);
    setOpeningStock(0);
    setError(null);
    setCode(initialValues?.code || `ITM-${Date.now().toString().slice(-4)}`);

    api.get('/items/units')
      .then((res) => {
        if (res.success && res.units?.length > 0) {
          setUnits(res.units);
          const pcsUnit = res.units.find((u: any) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
          const scannedUnit = initialValues?.unitSymbol
            ? res.units.find(
                (u: any) =>
                  String(u.symbol || '').toLowerCase() === initialValues.unitSymbol!.toLowerCase() ||
                  String(u.name || '').toLowerCase() === initialValues.unitSymbol!.toLowerCase()
              )
            : null;
          setUnitId(initialValues?.unitId || scannedUnit?.id || pcsUnit?.id || 1);
        }
      })
      .catch(() => {});

    api.get('/items/groups')
      .then((res) => {
        if (res.success && res.groups?.length > 0) {
          setGroups(res.groups);
          setGroupId(res.groups[0].id);
        }
      })
      .catch(() => {});
    // Only reset when the modal opens. initialValues are applied from the latest render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Item name / description is required.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/items', {
        code: code.trim(),
        name: name.trim(),
        item_type: itemType,
        item_group_id: groupId,
        unit_id: unitId,
        purchase_price: parseFloat(String(purchasePrice)) || 0,
        mrp: parseFloat(String(mrp)) || parseFloat(String(sellingPrice)) || 0,
        selling_price: parseFloat(String(sellingPrice)) || parseFloat(String(mrp)) || 0,
        default_purchase_discount_pct: parseFloat(String(purchaseDiscount)) || 0,
        default_sales_discount_pct: parseFloat(String(defaultDiscount)) || 0,
        tax_category: 'EXEMPT', // Clean PAN wholesale
        opening_qty: parseFloat(String(openingStock)) || 0,
        opening_value: (parseFloat(String(openingStock)) || 0) * (parseFloat(String(purchasePrice)) || 0),
        fiscalYearId: activeFiscalYear?.id
      });

      if (res.success && res.item) {
        onCreated(res.item);
        setName('');
        setPurchasePrice(0);
        setMrp(0);
        setSellingPrice(0);
        setDefaultDiscount(0);
        setPurchaseDiscount(0);
        setOpeningStock(0);
        onClose();
      } else {
        setError(res.error || 'Failed to create item.');
      }
    } catch (err: any) {
      setError(err.message || 'Error creating item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Add Product / Book / Stationery"
      subtitle="Instantly register a catalog item and place it into your bill"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setItemType('BOOK')}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-md border text-center transition-colors ${
              itemType === 'BOOK'
                ? 'bg-rsm-600 text-white border-rsm-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            School / College Book
          </button>
          <button
            type="button"
            onClick={() => setItemType('STATIONERY')}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-md border text-center transition-colors ${
              itemType === 'STATIONERY'
                ? 'bg-rsm-600 text-white border-rsm-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Stationery / Supply
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Item Name / Title <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Package className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Mathematics Class 10 or Doms Sketch Pen 12pc"
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Item Code / SKU</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Unit of Measure</label>
            <select
              value={unitId}
              onChange={(e) => setUnitId(Number(e.target.value))}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Rate (Cost)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={purchasePrice || ''}
              onChange={(e) => setPurchasePrice(parseFloat(e.target.value) || 0)}
              placeholder="0.00"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
            <p className="mt-0.5 text-[9.5px] text-slate-400">Used for inventory valuation and purchase entry.</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Discount %</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={purchaseDiscount || ''}
              onChange={(e) => setPurchaseDiscount(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
            <p className="mt-0.5 text-[9.5px] text-slate-400">Default trade discount from this supplier.</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">MRP / List Rate</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={mrp || ''}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                setMrp(val);
                if (!sellingPrice) setSellingPrice(val);
              }}
              placeholder="0.00"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Selling Rate</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellingPrice || ''}
              onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
              placeholder="0.00"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Stock Qty</label>
            <input
              type="number"
              min="0"
              value={openingStock || ''}
              onChange={(e) => setOpeningStock(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Creating...' : 'Save & Insert to Bill'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
