import React, { useState, useEffect, useRef } from 'react';
import { Item, ItemGroup, Unit } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowLeft,
  Save,
  BookOpen,
  Layers,
  Package,
  Plus,
  AlertCircle,
  CheckCircle2,
  Percent,
  Banknote,
  Barcode
} from 'lucide-react';
import { handleFormEnterKeyDown } from '../../utils/keyboardNavigation';
import { showPopupAlert } from '../../services/alert';

interface ItemEntryPageProps {
  itemId?: number | null;
  onNavigate: (nav: any, params?: any) => void;
}

export const ItemEntryPage: React.FC<ItemEntryPageProps> = ({
  itemId = null,
  onNavigate
}) => {
  const { activeFiscalYear } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);

  // Groups and Units
  const [groups, setGroups] = useState<ItemGroup[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Form Fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [alias, setAlias] = useState('');
  const [printName, setPrintName] = useState('');
  const [printNameManuallyEdited, setPrintNameManuallyEdited] = useState(false);
  const [itemType, setItemType] = useState<'book' | 'stationery'>('book');
  const [itemGroupId, setItemGroupId] = useState<number>(0);
  const [unitId, setUnitId] = useState<number>(1);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!printNameManuallyEdited) {
      setPrintName(val);
    }
  };

  // Book specific fields
  const [isbn, setIsbn] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [edition, setEdition] = useState('');
  const [language, setLanguage] = useState('Nepali / English');
  const [subject, setSubject] = useState('');
  const [gradeClass, setGradeClass] = useState('');
  const [description, setDescription] = useState('');

  // Stock for active FY
  const [openingQty, setOpeningQty] = useState<number | ''>('');
  const [openingValue, setOpeningValue] = useState<number | ''>('');

  // Pricing
  const [purchasePrice, setPurchasePrice] = useState<number | ''>('');
  const [sellingPrice, setSellingPrice] = useState<number | ''>('');
  const [mrp, setMrp] = useState<number | ''>('');
  const [minSellingPrice, setMinSellingPrice] = useState<number | ''>('');
  const [defaultSalesDiscount, setDefaultSalesDiscount] = useState<number | ''>(15);
  const [defaultPurchaseDiscount, setDefaultPurchaseDiscount] = useState<number | ''>(25);

  // Tax
  const [taxCategory, setTaxCategory] = useState<'EXEMPT' | 'VAT_13'>('EXEMPT');
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Load auxiliary groups and units
  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [gRes, uRes] = await Promise.all([
          api.get('/items/groups'),
          api.get('/items/units')
        ]);
        if (gRes.success) setGroups(gRes.groups || []);
        if (uRes.success) setUnits(uRes.units || []);

        // If editing an existing item, fetch it
        if (itemId) {
          const itemRes = await api.get(`/items/${itemId}?fiscalYearId=${activeFiscalYear?.id || 1}`);
          if (itemRes.success && itemRes.item) {
            populateItem(itemRes.item);
          }
        } else {
          // Check for draft saved before navigating to add item-group
          const pcsUnit = (uRes.units || []).find((u: any) => u.symbol?.toLowerCase().includes('pc') || u.name?.toLowerCase().includes('piece'));
          const defaultUnitId = pcsUnit?.id || (uRes.units?.[0]?.id || 1);

          const savedDraft = sessionStorage.getItem('rsm_item_entry_draft');
          if (savedDraft) {
            try {
              const parsed = JSON.parse(savedDraft);
              setName(parsed.name || '');
              setCode(parsed.code || '');
              setAlias(parsed.alias || '');
              setPrintName(parsed.printName || '');
              setPrintNameManuallyEdited(Boolean(parsed.printNameManuallyEdited || (parsed.name && parsed.printName !== parsed.name)));
              setItemType(parsed.itemType || 'book');
              setItemGroupId(parsed.itemGroupId || (gRes.groups?.[0]?.id || 1));
              setUnitId(parsed.unitId || defaultUnitId);
              setIsbn(parsed.isbn || '');
              setAuthor(parsed.author || '');
              setPublisher(parsed.publisher || '');
              setEdition(parsed.edition || '');
              setLanguage(parsed.language || 'Nepali / English');
              setSubject(parsed.subject || '');
              setGradeClass(parsed.gradeClass || '');
              setDescription(parsed.description || '');
              setOpeningQty(parsed.openingQty ?? '');
              setOpeningValue(parsed.openingValue ?? '');
              setPurchasePrice(parsed.purchasePrice ?? '');
              setSellingPrice(parsed.sellingPrice ?? '');
              setMrp(parsed.mrp ?? '');
              setMinSellingPrice(parsed.minSellingPrice ?? '');
              setDefaultSalesDiscount(parsed.defaultSalesDiscount ?? 15);
              setDefaultPurchaseDiscount(parsed.defaultPurchaseDiscount ?? 25);
              setTaxCategory(parsed.taxCategory || 'EXEMPT');
            } catch {}
            sessionStorage.removeItem('rsm_item_entry_draft');
          } else {
            setCode(`ITM-${Date.now().toString().slice(-5)}`);
            setItemGroupId(gRes.groups?.[0]?.id || 1);
            setUnitId(defaultUnitId);
          }

          // Check if an item group was just created
          const justCreatedGroup = sessionStorage.getItem('rsm_last_created_item_group');
          if (justCreatedGroup) {
            try {
              const grp = JSON.parse(justCreatedGroup);
              setItemGroupId(grp.id);
            } catch {}
            sessionStorage.removeItem('rsm_last_created_item_group');
          }
        }
      } catch (err: any) {
        setError('Failed to load item dependencies.');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadMasters();
  }, [itemId, activeFiscalYear]);

  const populateItem = (item: Item) => {
    setName(item.name);
    setCode(item.code);
    setAlias(item.alias || '');
    setPrintName(item.print_name || item.name || '');
    setPrintNameManuallyEdited(Boolean(item.print_name && item.print_name !== item.name));
    setItemType(item.item_type?.toLowerCase() === 'stationery' ? 'stationery' : 'book');
    setItemGroupId(item.item_group_id);
    setUnitId(item.unit_id);
    setIsbn(item.isbn || '');
    setAuthor(item.author || '');
    setPublisher(item.publisher || '');
    setEdition(item.edition || '');
    setLanguage(item.language || 'Nepali / English');
    setSubject(item.subject || '');
    setGradeClass(item.class_grade || item.grade_class || '');
    setDescription(item.description || '');
    setOpeningQty(item.opening_qty ?? '');
    setOpeningValue(item.opening_value ?? '');
    setPurchasePrice(item.purchase_price ?? '');
    setSellingPrice(item.selling_price ?? '');
    setMrp(item.mrp ?? '');
    setMinSellingPrice(item.min_selling_price ?? '');
    setDefaultSalesDiscount(item.default_sales_discount_percent ?? item.default_sales_discount_pct ?? 15);
    setDefaultPurchaseDiscount(item.default_purchase_discount_percent ?? item.default_purchase_discount_pct ?? 25);
    setTaxCategory(item.tax_category === 'VAT_13' ? 'VAT_13' : 'EXEMPT');
    setIsActive(item.is_active === 1);
  };

  const handleReturn = () => {
    const returnNav = sessionStorage.getItem('rsm_return_nav');
    const returnParamsRaw = sessionStorage.getItem('rsm_return_params');
    let returnParams = undefined;
    if (returnParamsRaw) {
      try {
        returnParams = JSON.parse(returnParamsRaw);
      } catch {}
    }

    if (returnNav) {
      sessionStorage.removeItem('rsm_return_nav');
      sessionStorage.removeItem('rsm_return_params');
      onNavigate(returnNav, returnParams);
    } else {
      onNavigate('items');
    }
  };

  // Keyboard Esc handler to step back
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleReturn();
      } else if (e.key === 's' && (e.ctrlKey || e.altKey)) {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleAddItemGroupRedirect = () => {
    // Save current form state so user returns with nothing lost
    const draft = {
      name,
      code,
      alias,
      printName,
      printNameManuallyEdited,
      itemType,
      itemGroupId,
      unitId,
      isbn,
      author,
      publisher,
      edition,
      language,
      subject,
      gradeClass,
      description,
      openingQty,
      openingValue,
      purchasePrice,
      sellingPrice,
      mrp,
      minSellingPrice,
      defaultSalesDiscount,
      defaultPurchaseDiscount,
      taxCategory
    };
    sessionStorage.setItem('rsm_item_entry_draft', JSON.stringify(draft));
    sessionStorage.setItem('rsm_group_return_nav', 'item-add');
    onNavigate('item-group-add');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      showPopupAlert('Item / Book Name is required.', 'Missing Name');
      setError('Item / Book Name is required.');
      return;
    }
    if (!itemGroupId) {
      showPopupAlert('Please select or create an Item Group.', 'Missing Group');
      setError('Item Group is required.');
      return;
    }
    if (!unitId) {
      showPopupAlert('Please select a Unit of Measure.', 'Missing Unit');
      setError('Unit of Measure is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        alias: alias.trim() || null,
        print_name: (printName && printName.trim()) ? printName.trim() : name.trim(),
        item_type: itemType,
        item_group_id: Number(itemGroupId),
        unit_id: Number(unitId),
        isbn: isbn.trim() || null,
        author: author.trim() || null,
        publisher: publisher.trim() || null,
        edition: edition.trim() || null,
        language: language.trim() || null,
        subject: subject.trim() || null,
        grade_class: gradeClass.trim() || null,
        class_grade: gradeClass.trim() || null,
        description: description.trim() || null,
        purchase_price: purchasePrice !== '' ? Number(purchasePrice) : 0,
        selling_price: sellingPrice !== '' ? Number(sellingPrice) : 0,
        mrp: mrp !== '' ? Number(mrp) : 0,
        min_selling_price: minSellingPrice !== '' ? Number(minSellingPrice) : null,
        default_sales_discount_percent: defaultSalesDiscount !== '' ? Number(defaultSalesDiscount) : 0,
        default_purchase_discount_percent: defaultPurchaseDiscount !== '' ? Number(defaultPurchaseDiscount) : 0,
        tax_category: taxCategory,
        tax_rate: taxCategory === 'VAT_13' ? 13 : 0,
        is_active: isActive ? 1 : 0,
        fiscalYearId: activeFiscalYear?.id || 1,
        opening_qty: openingQty !== '' ? Number(openingQty) : 0,
        opening_value: openingValue !== '' ? Number(openingValue) : 0
      };

      let res;
      if (itemId) {
        res = await api.put(`/items/${itemId}`, payload);
      } else {
        res = await api.post('/items', payload);
      }

      if (res.success && res.item) {
        // Save created item in sessionStorage for voucher auto-selection
        sessionStorage.setItem('rsm_last_created_item', JSON.stringify(res.item));
        handleReturn();
      } else {
        const msg = res.error || 'Failed to save item.';
        showPopupAlert(msg, 'Save Error');
        setError(msg);
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Error saving item.';
      showPopupAlert(msg, 'Save Failed');
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="p-8 text-center text-slate-500">
        <Package className="w-8 h-8 mx-auto mb-2 text-slate-400 animate-pulse" />
        <p className="text-xs">Loading item catalog form...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-12">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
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
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Inventory & Catalog</span>
              <span className="text-xs text-slate-300">/</span>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                {itemId ? 'Modify Catalog Item' : 'Add New Catalog Item'}
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Full dedicated item master • Direct keyboard entry (<kbd className="px-1 py-0.5 bg-slate-100 rounded text-[10px]">Enter</kbd> to next field, <kbd className="px-1 py-0.5 bg-slate-100 rounded text-[10px]">Esc</kbd> to return)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReturn}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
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
            <span>{saving ? 'Saving...' : 'Save Item (Alt+S)'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Form */}
      <form
        ref={formRef}
        onSubmit={handleSave}
        onKeyDown={(e) => handleFormEnterKeyDown(e, { onSave: () => formRef.current?.requestSubmit() })}
        className="space-y-6"
      >
        {/* Section 1: Classification & Type */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Package className="w-4 h-4 text-rsm-600" />
              <span>1. Item Classification & Group</span>
            </h2>

            {/* Type Switcher */}
            <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
              <button
                type="button"
                onClick={() => {
                  setItemType('book');
                  setTaxCategory('EXEMPT');
                }}
                className={`px-3 py-1 font-semibold rounded transition-colors flex items-center gap-1.5 ${
                  itemType === 'book' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Textbook / Literature</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setItemType('stationery');
                  setTaxCategory('VAT_13');
                }}
                className={`px-3 py-1 font-semibold rounded transition-colors flex items-center gap-1.5 ${
                  itemType === 'stationery' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Stationery / Goods</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Item / Book Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Asmita Basic Mathematics Grade 11"
                autoFocus
                required
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs focus:ring-1 focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Item Code / SKU <span className="text-slate-400 font-normal">(Auto)</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ITM-1001"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs focus:ring-1 focus:ring-rsm-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Print Name / Alias
              </label>
              <input
                type="text"
                value={printName}
                onChange={(e) => {
                  setPrintName(e.target.value);
                  setPrintNameManuallyEdited(true);
                }}
                placeholder="Name printed on bills"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs focus:ring-1 focus:ring-rsm-500"
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Item Group <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddItemGroupRedirect}
                  className="text-[11px] font-semibold text-rsm-600 hover:text-rsm-800 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>+ Add Item Group</span>
                </button>
              </div>
              <select
                value={itemGroupId}
                onChange={(e) => setItemGroupId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white focus:ring-1 focus:ring-rsm-500"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unit of Measure <span className="text-rose-500">*</span>
              </label>
              <select
                value={unitId}
                onChange={(e) => setUnitId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white focus:ring-1 focus:ring-rsm-500"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Book / Publication Specifics (Only if Book) */}
        {itemType === 'book' && (
          <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>2. Book & Publication Details</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Publisher</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="e.g. Asmita / Ekta"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Author</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Dr. K. N. Joshi"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class / Grade</label>
                <input
                  type="text"
                  value={gradeClass}
                  onChange={(e) => setGradeClass(e.target.value)}
                  placeholder="e.g. Grade 10 / Class 12"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Accountancy / Science"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ISBN / Barcode</label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="10 or 13 digit ISBN"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Edition / Year</label>
                <input
                  type="text"
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  placeholder="e.g. 2082 Revised Edition"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Medium / Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="Nepali / English"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* Section 3: Pricing, Discounts & Opening Inventory */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <Banknote className="w-4 h-4 text-emerald-600" />
            <span>3. Pricing, Wholesale Discounts & Valuation</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                MRP (Printed Price)
              </label>
              <input
                type="number"
                step="0.01"
                value={mrp}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : parseFloat(e.target.value);
                  setMrp(val);
                  if (sellingPrice === '' && val !== '') setSellingPrice(val);
                }}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Wholesale Selling Price
              </label>
              <input
                type="number"
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cost / Purchase Price
              </label>
              <input
                type="number"
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Selling Price Floor
              </label>
              <input
                type="number"
                step="0.01"
                value={minSellingPrice}
                onChange={(e) => setMinSellingPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Sales Discount (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={defaultSalesDiscount}
                onChange={(e) => setDefaultSalesDiscount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="15"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Purchase Discount (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={defaultPurchaseDiscount}
                onChange={(e) => setDefaultPurchaseDiscount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="25"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tax Category
              </label>
              <select
                value={taxCategory}
                onChange={(e) => setTaxCategory(e.target.value as any)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white"
              >
                <option value="EXEMPT">Tax Exempt (Books)</option>
                <option value="VAT_13">13% VAT Taxable</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Active Status
              </label>
              <select
                value={isActive ? '1' : '0'}
                onChange={(e) => setIsActive(e.target.value === '1')}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs bg-white"
              >
                <option value="1">Active in Catalog</option>
                <option value="0">Inactive / Archived</option>
              </select>
            </div>

            {/* Opening Stock for Active Fiscal Year */}
            <div className="md:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-800 mb-2">
                Opening Stock ({activeFiscalYear?.name || 'Active FY'})
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Opening Quantity</label>
                  <input
                    type="number"
                    step="1"
                    value={openingQty}
                    onChange={(e) => setOpeningQty(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Opening Stock Value (रु.)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={openingValue}
                    onChange={(e) => setOpeningValue(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder="0.00"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white shadow-2xs"
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Notes</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Additional specifications, bin location, rack number..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
          <span className="text-xs text-slate-400">
            Tip: Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono">Alt+S</kbd> to save or <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono">Esc</kbd> to cancel.
          </span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReturn}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Cancel & Return
            </button>
            <button
              type="submit"
              data-save-button="true"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md shadow-md transition-all disabled:opacity-50 focus:ring-4 focus:ring-rsm-500/50 focus:outline-hidden ring-offset-2 ring-2 ring-rsm-600 focus:scale-[1.02] cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save & Select Item'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
