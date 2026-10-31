import React, { useState, useEffect } from 'react';
import { Item, ItemGroup, Unit } from '../../types';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle, BookOpen, Layers } from 'lucide-react';

interface ItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  item: Item | null;
  groups: ItemGroup[];
  units: Unit[];
}

export const ItemModal: React.FC<ItemModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  item,
  groups,
  units
}) => {
  const { activeFiscalYear } = useAuth();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [alias, setAlias] = useState('');
  const [printName, setPrintName] = useState('');
  const [itemType, setItemType] = useState<'BOOK' | 'STATIONERY'>('BOOK');
  const [itemGroupId, setItemGroupId] = useState<number>(0);
  const [unitId, setUnitId] = useState<number>(1);

  // Book specific fields
  const [isbn, setIsbn] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [edition, setEdition] = useState('');
  const [language, setLanguage] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeClass, setGradeClass] = useState('');

  const [description, setDescription] = useState('');

  // Stock for active FY
  const [openingQty, setOpeningQty] = useState<number>(0);
  const [openingValue, setOpeningValue] = useState<number>(0);

  // Pricing
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [mrp, setMrp] = useState<number>(0);
  const [minSellingPrice, setMinSellingPrice] = useState<number>(0);
  const [defaultSalesDiscount, setDefaultSalesDiscount] = useState<number>(0);
  const [defaultPurchaseDiscount, setDefaultPurchaseDiscount] = useState<number>(0);

  // Tax
  const [taxCategory, setTaxCategory] = useState<'EXEMPT' | 'TAXABLE'>('EXEMPT');
  const [taxRate, setTaxRate] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) {
      setName(item.name);
      setCode(item.code);
      setAlias(item.alias || '');
      setPrintName(item.print_name || '');
      setItemType(item.item_type?.toUpperCase() === 'STATIONERY' ? 'STATIONERY' : 'BOOK');
      setItemGroupId(item.item_group_id);
      setUnitId(item.unit_id);
      setIsbn(item.isbn || '');
      setAuthor(item.author || '');
      setPublisher(item.publisher || '');
      setEdition(item.edition || '');
      setLanguage(item.language || '');
      setSubject(item.subject || '');
      setGradeClass(item.class_grade || item.grade_class || '');
      setDescription(item.description || '');
      setOpeningQty(item.opening_qty || 0);
      setOpeningValue(item.opening_value || 0);
      setPurchasePrice(item.purchase_price);
      setSellingPrice(item.selling_price);
      setMrp(item.mrp || 0);
      setMinSellingPrice(item.min_selling_price || 0);
      setDefaultSalesDiscount(item.default_sales_discount_percent ?? item.default_sales_discount_pct ?? 0);
      setDefaultPurchaseDiscount(item.default_purchase_discount_percent ?? item.default_purchase_discount_pct ?? 0);
      setTaxCategory(item.tax_category === 'VAT_13' ? 'TAXABLE' : item.tax_category as any);
      setTaxRate(item.tax_rate ?? (item.tax_category === 'VAT_13' ? 13 : 0));
      setIsActive(item.is_active === 1);
    } else {
      setName('');
      setCode(`ITM-${Date.now().toString().slice(-5)}`);
      setAlias('');
      setPrintName('');
      setItemType('BOOK');
      setItemGroupId(groups[0]?.id || 1);
      const pcsUnit = units.find(u => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
      setUnitId(pcsUnit?.id || 1);
      setIsbn('');
      setAuthor('');
      setPublisher('');
      setEdition('');
      setLanguage('Nepali / English');
      setSubject('');
      setGradeClass('');
      setDescription('');
      setOpeningQty(0);
      setOpeningValue(0);
      setPurchasePrice(0);
      setSellingPrice(0);
      setMrp(0);
      setMinSellingPrice(0);
      setDefaultSalesDiscount(15);
      setDefaultPurchaseDiscount(25);
      setTaxCategory('EXEMPT');
      setTaxRate(0);
      setIsActive(true);
    }
    setError(null);
  }, [item, groups, units, isOpen]);

  // Adjust tax category defaults based on item type
  const handleItemTypeChange = (type: 'BOOK' | 'STATIONERY') => {
    setItemType(type);
    if (type === 'BOOK') {
      setTaxCategory('EXEMPT');
      setTaxRate(0);
    } else {
      setTaxCategory('TAXABLE');
      setTaxRate(13);
    }
  };

  const handleTaxCategoryChange = (cat: 'EXEMPT' | 'TAXABLE') => {
    setTaxCategory(cat);
    setTaxRate(cat === 'TAXABLE' ? 13 : 0);
  };

  const calculatedOpeningCost = openingQty > 0 ? (openingValue / openingQty) : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Item name or book title is required.');
      return;
    }
    if (!itemGroupId) {
      setError('Item group is required.');
      return;
    }
    if (!unitId) {
      setError('Unit is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        alias: alias.trim() || null,
        print_name: printName.trim() || null,
        item_type: itemType.toLowerCase() === 'stationery' ? 'stationery' : 'book',
        item_group_id: Number(itemGroupId),
        unit_id: Number(unitId),
        isbn: isbn.trim() || null,
        author: author.trim() || null,
        publisher: publisher.trim() || null,
        edition: edition.trim() || null,
        language: language.trim() || null,
        subject: subject.trim() || null,
        class_grade: gradeClass.trim() || null,
        grade_class: gradeClass.trim() || null,
        description: description.trim() || null,
        purchase_price: Number(purchasePrice) || 0,
        selling_price: Number(sellingPrice) || 0,
        mrp: Number(mrp) || 0,
        min_selling_price: Number(minSellingPrice) || null,
        default_sales_discount_percent: Number(defaultSalesDiscount) || 0,
        default_purchase_discount_percent: Number(defaultPurchaseDiscount) || 0,
        tax_category: taxCategory === 'TAXABLE' ? 'VAT_13' : 'EXEMPT',
        tax_rate: Number(taxRate) || 0,
        is_active: isActive ? 1 : 0,
        fiscalYearId: activeFiscalYear?.id,
        opening_qty: Number(openingQty) || 0,
        opening_value: Number(openingValue) || 0
      };

      if (item) {
        await api.put(`/items/${item.id}`, payload);
      } else {
        await api.post('/items', payload);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={item ? `Edit Item: ${item.name}` : 'Create Catalog Item'}
      subtitle={`Fiscal Year: ${activeFiscalYear?.name || ''} • Wholesale Inventory`}
      size="xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Item Type Switcher */}
        <div className="flex items-center gap-4 p-2 bg-slate-100 rounded-lg">
          <span className="text-xs font-semibold text-slate-700 ml-2">Item Category:</span>
          <button
            type="button"
            onClick={() => handleItemTypeChange('BOOK')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              itemType === 'BOOK' ? 'bg-rsm-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Book (Main Item Type)</span>
          </button>
          <button
            type="button"
            onClick={() => handleItemTypeChange('STATIONERY')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              itemType === 'STATIONERY' ? 'bg-rsm-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Stationery & Supplies</span>
          </button>
        </div>

        {/* Primary Identification */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {itemType === 'BOOK' ? 'Book Title / Name' : 'Item Name'} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!printName) setPrintName(e.target.value);
              }}
              placeholder={itemType === 'BOOK' ? 'e.g. Asmita Principles of Accounting Class 12' : 'e.g. Classmate 120 Pages Spiral Notebook'}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Internal Item Code <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Item Group <span className="text-red-500">*</span>
            </label>
            <select
              value={itemGroupId}
              onChange={(e) => setItemGroupId(Number(e.target.value))}
              required
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Unit of Measure <span className="text-red-500">*</span>
            </label>
            <select
              value={unitId}
              onChange={(e) => setUnitId(Number(e.target.value))}
              required
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Print / Bill Name</label>
            <input
              type="text"
              value={printName}
              onChange={(e) => setPrintName(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        {/* Book Specific Metadata */}
        {itemType === 'BOOK' && (
          <div className="p-3 bg-blue-50/40 border border-blue-200 rounded-md space-y-3">
            <div className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Book Publishing Metadata</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ISBN (10 or 13 digits)
                </label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="e.g. 9789937123456"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Author / Writer</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Dr. K. N. Sharma"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Publisher</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="e.g. Asmita Publication"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Edition / Year</label>
                <input
                  type="text"
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  placeholder="e.g. 2083 Rev."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Accountancy"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Class / Grade</label>
                <input
                  type="text"
                  value={gradeClass}
                  onChange={(e) => setGradeClass(e.target.value)}
                  placeholder="e.g. Class 12 / BBS"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>
        )}

        {/* Pricing & Discounts */}
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            Wholesale Pricing & Trade Discounts
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                MRP / List Price (NPR)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={mrp}
                onChange={(e) => setMrp(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Selling Price (NPR) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Purchase Price (NPR) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Min. Selling Price
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={minSellingPrice}
                onChange={(e) => setMinSellingPrice(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Sales Discount (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={defaultSalesDiscount}
                onChange={(e) => setDefaultSalesDiscount(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Purchase Discount (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={defaultPurchaseDiscount}
                onChange={(e) => setDefaultPurchaseDiscount(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tax Treatment
              </label>
              <select
                value={taxCategory}
                onChange={(e) => handleTaxCategoryChange(e.target.value as any)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="EXEMPT">Exempt (0% VAT - Books)</option>
                <option value="TAXABLE">Taxable (13% VAT)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                VAT Rate (%)
              </label>
              <input
                type="number"
                disabled={taxCategory === 'EXEMPT'}
                value={taxRate}
                onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Fiscal Year Opening Stock */}
        <div className="p-3 bg-amber-50/40 border border-amber-200 rounded-md">
          <div className="text-xs font-semibold text-amber-900 mb-2">
            Fiscal Year Opening Stock ({activeFiscalYear?.name})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Quantity</label>
              <input
                type="number"
                min="0"
                step="1"
                value={openingQty}
                onChange={(e) => setOpeningQty(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock Valuation (NPR)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={openingValue}
                onChange={(e) => setOpeningValue(parseFloat(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Calculated Unit Cost (NPR)</label>
              <div className="px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-700">
                {calculatedOpeningCost.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {/* Description & Status */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Description / Notes</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded text-rsm-600 focus:ring-rsm-500"
            />
            <span>Item is Active</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-rsm-600 rounded-md hover:bg-rsm-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
