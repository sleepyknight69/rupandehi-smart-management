import React, { useState, useEffect } from 'react';
import {
  Settings,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  Check,
  Eye,
  FileText,
  Copy,
  Info,
  Globe
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { SalesConfirmationTemplate } from '../../types';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';

interface DocumentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTemplate: SalesConfirmationTemplate;
  onApplyTemplate: (template: SalesConfirmationTemplate) => void;
  onSavedDefault?: (template: SalesConfirmationTemplate) => void;
}

export const PLACEHOLDERS = [
  { key: '{store_name}', desc: 'Company / Business Name' },
  { key: '{store_address}', desc: 'Store Address & Location' },
  { key: '{store_pan}', desc: 'Company PAN / Tax ID' },
  { key: '{customer_name}', desc: 'Customer / Party Name' },
  { key: '{customer_address}', desc: 'Customer Address' },
  { key: '{customer_pan}', desc: 'Customer PAN Number' },
  { key: '{fiscal_year}', desc: 'Fiscal Year Name (e.g., 2082/83)' },
  { key: '{fy_start}', desc: 'FY Start Date (BS / AD)' },
  { key: '{fy_end}', desc: 'FY End Date (BS / AD)' },
  { key: '{date}', desc: 'Letter Confirmation Date' },
  { key: '{opening_balance}', desc: 'Opening Balance (with Dr/Cr)' },
  { key: '{net_sales}', desc: 'Net Sales Amount (NPR)' },
  { key: '{closing_balance}', desc: 'Closing Balance (with Dr/Cr)' }
];

export const FACTORY_DEFAULT_TEMPLATE: SalesConfirmationTemplate = {
  name: 'Standard Audit & Balance Confirmation (English)',
  language: 'en',
  is_default: 1,
  title: 'TRANSACTION & BALANCE CONFIRMATION',
  subject: 'Transaction & Balance Confirmation for the F/Y {fiscal_year}.',
  greeting: 'Dear Sir/Madam,',
  body_paragraphs: [
    'In connection with the audit of our financial statements for the fiscal year {fiscal_year}, we request you to kindly confirm the correctness of the transactions and balance of your account as per our books of account detailed below:',
    'Please examine the balance and transactions carefully. If the details stated above agree with your books of account, kindly sign and return this confirmation letter affixed with your official company seal/stamp.',
    'If you find any discrepancy or difference in the figures, please note details of the difference on this letter or attach an account reconciliation statement.'
  ],
  table_labels: {
    opening_balance: '1. Opening Balance as on {fy_start}',
    net_sales: '2. Net Sales during the F/Y {fiscal_year}',
    closing_balance: '3. Closing Balance as on {fy_end}'
  },
  closing_message: 'Thanking you for your continued cooperation and support.',
  signoff_text: 'Yours faithfully,',
  signatory_label: 'Authorized Signatory',
  seal_label: 'Company Seal / Stamp',
  confirmation_footer_text: "CUSTOMER'S CONFIRMATION & VERIFICATION\nWe hereby confirm that the above stated transactions and closing balance for the F/Y {fiscal_year} agree with our records.\n(Discrepancy, if any: ____________________________________________________________________)\n\nCustomer Signature & Seal: __________________________     Date: _________________________"
};

export const DocumentSettingsModal: React.FC<DocumentSettingsModalProps> = ({
  isOpen,
  onClose,
  currentTemplate,
  onApplyTemplate,
  onSavedDefault
}) => {
  const [template, setTemplate] = useState<SalesConfirmationTemplate>({ ...currentTemplate });
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');
  const [savingDefault, setSavingDefault] = useState(false);
  const [restoringDefault, setRestoringDefault] = useState(false);
  const [copiedPlaceholder, setCopiedPlaceholder] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTemplate({
        ...currentTemplate,
        body_paragraphs: Array.isArray(currentTemplate.body_paragraphs)
          ? [...currentTemplate.body_paragraphs]
          : [],
        table_labels: { ...currentTemplate.table_labels }
      });
      setActiveTab('editor');
    }
  }, [isOpen, currentTemplate]);

  if (!isOpen) return null;

  const handleParagraphChange = (index: number, val: string) => {
    const updated = [...template.body_paragraphs];
    updated[index] = val;
    setTemplate({ ...template, body_paragraphs: updated });
  };

  const handleAddParagraph = () => {
    setTemplate({
      ...template,
      body_paragraphs: [...template.body_paragraphs, '']
    });
  };

  const handleRemoveParagraph = (index: number) => {
    if (template.body_paragraphs.length <= 1) {
      showPopupAlert('At least one confirmation paragraph is required in the document.', 'Notice');
      return;
    }
    const updated = template.body_paragraphs.filter((_, i) => i !== index);
    setTemplate({ ...template, body_paragraphs: updated });
  };

  const handleMoveParagraph = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= template.body_paragraphs.length) return;
    const updated = [...template.body_paragraphs];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setTemplate({ ...template, body_paragraphs: updated });
  };

  const handleCopyPlaceholder = (placeholderKey: string) => {
    navigator.clipboard.writeText(placeholderKey);
    setCopiedPlaceholder(placeholderKey);
    setTimeout(() => setCopiedPlaceholder(null), 2000);
  };

  const handleSaveAsDefault = async () => {
    if (!template.subject.trim() || !template.greeting.trim()) {
      showPopupAlert('Please provide a valid subject and greeting.', 'Validation Required');
      return;
    }

    setSavingDefault(true);
    try {
      const res = await api.post('/sales-confirmations/templates', {
        ...template,
        is_default: 1
      });

      if (res.success) {
        showPopupAlert('This template has been saved as the system-wide default for all new confirmations.', 'Default Saved');
        if (onSavedDefault) {
          onSavedDefault(template);
        }
        onApplyTemplate(template);
        onClose();
      } else {
        showPopupAlert(res.error || 'Failed to save template as default.', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error connecting to server.', 'Error');
    } finally {
      setSavingDefault(false);
    }
  };

  const handleRestoreOriginal = async () => {
    setRestoringDefault(true);
    try {
      const res = await api.post('/sales-confirmations/templates/restore-default', {});
      if (res.success && res.defaultTemplate) {
        setTemplate(res.defaultTemplate);
        onApplyTemplate(res.defaultTemplate);
        if (onSavedDefault) {
          onSavedDefault(res.defaultTemplate);
        }
        showPopupAlert('Original standard audit confirmation template restored.', 'Template Restored');
      } else {
        showPopupAlert(res.error || 'Failed to restore original template.', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error restoring original template.', 'Error');
    } finally {
      setRestoringDefault(false);
    }
  };

  const handleApplyOnlyCurrent = () => {
    onApplyTemplate(template);
    onClose();
  };

  // Sample data for settings preview
  const sampleData = {
    store_name: 'NEW RUPANDEHI BOOKS AND STATIONERS',
    store_address: 'Ward No. 4, Butwal, Rupandehi, Nepal',
    store_pan: '300670905',
    customer_name: 'Lumbini Pustak Pasal',
    customer_address: 'Main Road, Butwal, Rupandehi',
    customer_pan: '301245678',
    fiscal_year: '2082/83 BS',
    fy_start: '2082-04-01',
    fy_end: '2083-03-31',
    date: '2082-07-15 BS',
    opening_balance: 'Rs. 24,500.00 Dr',
    net_sales: 'Rs. 1,48,750.00',
    closing_balance: 'Rs. 18,200.00 Dr'
  };

  const renderSampleText = (text: string) => {
    let result = text || '';
    Object.entries(sampleData).forEach(([k, v]) => {
      result = result.split(`{${k}}`).join(v);
    });
    return result;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Sales Confirmation Document Settings & Template"
      subtitle="Customize wording, structure, table labels, paragraphs, and language without touching code"
      size="xl"
      footer={
        <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
          <button
            type="button"
            onClick={handleRestoreOriginal}
            disabled={restoringDefault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${restoringDefault ? 'animate-spin' : ''}`} />
            <span>Restore Factory Template</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyOnlyCurrent}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors shadow-2xs"
            >
              Apply to This Document Only
            </button>

            <button
              type="button"
              onClick={handleSaveAsDefault}
              disabled={savingDefault}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded transition-colors shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingDefault ? 'Saving Default...' : 'Save as Default Template'}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Navigation Tabs between Editor & Live Preview */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'editor'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 inline mr-1.5" />
              Document Text Editor
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'preview'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5 inline mr-1.5" />
              Live Template Preview
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Globe className="w-3.5 h-3.5" />
            <span>Language:</span>
            <select
              value={template.language}
              onChange={(e) => setTemplate({ ...template, language: e.target.value as any })}
              className="px-2 py-0.5 text-xs border border-slate-300 rounded bg-white font-medium"
            >
              <option value="en">English</option>
              <option value="np">नेपाली (Nepali)</option>
              <option value="mixed">Mixed (English / नेपाली)</option>
            </select>
          </div>
        </div>

        {activeTab === 'editor' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left 2 Columns: Editable Template Sections */}
            <div className="lg:col-span-2 space-y-4 max-h-[62vh] overflow-y-auto pr-1">
              {/* Template Name & Document Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Template Display Name
                  </label>
                  <input
                    type="text"
                    value={template.name}
                    onChange={(e) => setTemplate({ ...template, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Letter Header / Title
                  </label>
                  <input
                    type="text"
                    value={template.title}
                    onChange={(e) => setTemplate({ ...template, title: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500 uppercase font-semibold"
                  />
                </div>
              </div>

              {/* Subject & Greeting */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Letter Subject Line <span className="text-slate-400 font-normal">(Underlined in letter)</span>
                  </label>
                  <input
                    type="text"
                    value={template.subject}
                    onChange={(e) => setTemplate({ ...template, subject: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Salutation / Greeting
                  </label>
                  <input
                    type="text"
                    value={template.greeting}
                    onChange={(e) => setTemplate({ ...template, greeting: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Dynamic Body Paragraphs (Add, Remove, Reorder) */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Confirmation Body Paragraphs ({template.body_paragraphs.length})
                  </label>
                  <button
                    type="button"
                    onClick={handleAddParagraph}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+ Add Paragraph</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {template.body_paragraphs.map((para, index) => (
                    <div key={index} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                        <span>Paragraph {index + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveParagraph(index, 'up')}
                            disabled={index === 0}
                            className="p-1 hover:bg-slate-200 rounded disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveParagraph(index, 'down')}
                            disabled={index === template.body_paragraphs.length - 1}
                            className="p-1 hover:bg-slate-200 rounded disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveParagraph(index)}
                            className="p-1 text-rose-600 hover:bg-rose-100 rounded ml-1"
                            title="Delete Paragraph"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={3}
                        value={para}
                        onChange={(e) => handleParagraphChange(index, e.target.value)}
                        className="w-full p-2 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-indigo-500 font-sans leading-relaxed"
                        placeholder="Enter paragraph text with placeholders like {fiscal_year}..."
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Table Labels */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wide block">
                  Three-Row Financial Table Labels
                </label>
                <div className="grid grid-cols-1 gap-2.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Row 1: Opening Balance Label
                    </label>
                    <input
                      type="text"
                      value={template.table_labels.opening_balance}
                      onChange={(e) =>
                        setTemplate({
                          ...template,
                          table_labels: { ...template.table_labels, opening_balance: e.target.value }
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Row 2: Net Sales Label
                    </label>
                    <input
                      type="text"
                      value={template.table_labels.net_sales}
                      onChange={(e) =>
                        setTemplate({
                          ...template,
                          table_labels: { ...template.table_labels, net_sales: e.target.value }
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Row 3: Closing Balance Label
                    </label>
                    <input
                      type="text"
                      value={template.table_labels.closing_balance}
                      onChange={(e) =>
                        setTemplate({
                          ...template,
                          table_labels: { ...template.table_labels, closing_balance: e.target.value }
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Closing Sign-off, Signatory & Seal Labels */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Thanking / Closing Message
                  </label>
                  <input
                    type="text"
                    value={template.closing_message}
                    onChange={(e) => setTemplate({ ...template, closing_message: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sign-off Text
                    </label>
                    <input
                      type="text"
                      value={template.signoff_text}
                      onChange={(e) => setTemplate({ ...template, signoff_text: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signature Label
                    </label>
                    <input
                      type="text"
                      value={template.signatory_label}
                      onChange={(e) => setTemplate({ ...template, signatory_label: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Company Seal Label
                    </label>
                    <input
                      type="text"
                      value={template.seal_label}
                      onChange={(e) => setTemplate({ ...template, seal_label: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Confirmation Slip Footer Block <span className="text-slate-400 font-normal">(Bottom receipt)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={template.confirmation_footer_text || ''}
                    onChange={(e) => setTemplate({ ...template, confirmation_footer_text: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Placeholders Reference Guide */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3 h-fit">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
                <Info className="w-4 h-4 text-indigo-600" />
                <span>Placeholders Reference</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Click any placeholder tag to copy it. When generating the confirmation letter, RSM will automatically
                substitute each tag with the customer's actual live data.
              </p>

              <div className="space-y-1.5 max-h-[50vh] overflow-y-auto pr-1">
                {PLACEHOLDERS.map((p) => {
                  const isCopied = copiedPlaceholder === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => handleCopyPlaceholder(p.key)}
                      className={`w-full text-left p-2 rounded border transition-all flex items-start justify-between gap-2 text-xs ${
                        isCopied
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30'
                      }`}
                    >
                      <div>
                        <code className="font-mono font-bold text-[11px] text-indigo-700 block">
                          {p.key}
                        </code>
                        <span className="text-[10px] text-slate-600 block mt-0.5">
                          {p.desc}
                        </span>
                      </div>
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-1" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400 shrink-0 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Live Preview Tab */
          <div className="bg-slate-100 p-4 rounded-lg overflow-x-auto max-h-[64vh]">
            <div className="bg-white p-8 max-w-2xl mx-auto rounded shadow border border-slate-200 text-xs space-y-4 font-sans text-slate-900 leading-relaxed">
              {/* Header */}
              <div className="text-center space-y-0.5">
                <h2 className="text-base font-bold uppercase tracking-wide">{sampleData.store_name}</h2>
                <p className="text-[11px] text-slate-600">{sampleData.store_address}</p>
                <p className="text-[11px] font-mono font-bold text-slate-800">PAN No: {sampleData.store_pan}</p>
              </div>

              <hr className="border-t-2 border-slate-900" />

              {/* Date */}
              <div className="text-right font-mono text-xs">
                Date: <strong>{sampleData.date}</strong>
              </div>

              {/* Customer */}
              <div className="space-y-0.5">
                <div className="text-slate-500">To,</div>
                <div className="font-bold text-sm text-slate-900">M/S {sampleData.customer_name}</div>
                <div>{sampleData.customer_address}</div>
                <div className="font-mono">PAN No: {sampleData.customer_pan}</div>
              </div>

              {/* Subject */}
              <div className="pt-2 text-center">
                <span className="font-bold underline text-xs">
                  Subject: {renderSampleText(template.subject)}
                </span>
              </div>

              {/* Greeting */}
              <div className="font-semibold pt-1">{template.greeting}</div>

              {/* Paragraphs */}
              {template.body_paragraphs.map((p, idx) => (
                <p key={idx} className="text-justify text-slate-800">
                  {renderSampleText(p)}
                </p>
              ))}

              {/* Three Row Table */}
              <table className="w-full border-collapse border border-slate-900 text-xs my-4">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-900">
                    <th className="p-2 border-r border-slate-900 text-left">Particulars</th>
                    <th className="p-2 text-right w-40">Amount (NPR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900 font-medium">
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      {renderSampleText(template.table_labels.opening_balance)}
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      {sampleData.opening_balance}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      {renderSampleText(template.table_labels.net_sales)}
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      {sampleData.net_sales}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold">
                    <td className="p-2 border-r border-slate-900">
                      {renderSampleText(template.table_labels.closing_balance)}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-slate-900">
                      {sampleData.closing_balance}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Closing Message */}
              <p className="pt-1 text-slate-800">{renderSampleText(template.closing_message)}</p>

              {/* Store Sign-off & Seal */}
              <div className="pt-4 flex items-end justify-between">
                <div>
                  <div className="italic">{template.signoff_text}</div>
                  <div className="font-bold mt-1">For: {sampleData.store_name}</div>
                  <div className="mt-12 pt-1 border-t border-slate-800 text-center font-medium">
                    {template.signatory_label}
                  </div>
                </div>

                <div className="w-36 h-24 border border-dashed border-slate-400 rounded flex items-center justify-center text-center p-2 text-slate-400 text-[10px]">
                  {template.seal_label}
                </div>
              </div>

              {/* Customer Footer Block */}
              {template.confirmation_footer_text && (
                <div className="mt-8 pt-4 border-t-2 border-dashed border-slate-300 text-[11px] space-y-2">
                  <div className="whitespace-pre-line text-slate-700 font-sans">
                    {renderSampleText(template.confirmation_footer_text)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
