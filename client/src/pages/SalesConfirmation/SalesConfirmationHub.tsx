import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  History,
  Plus,
  SlidersHorizontal,
  ArrowLeft
} from 'lucide-react';
import { SalesConfirmationForm } from './SalesConfirmationForm';
import { ConfirmationPreview } from './ConfirmationPreview';
import { SalesConfirmationHistory } from './SalesConfirmationHistory';
import { DocumentSettingsModal } from './DocumentSettingsModal';
import { SalesConfirmationTemplate, SalesConfirmation } from '../../types';
import { api } from '../../services/api';
import { FACTORY_DEFAULT_TEMPLATE } from './DocumentSettingsModal';
import { useAuth } from '../../context/AuthContext';

interface SalesConfirmationHubProps {
  onNavigate?: (nav: any, params?: any) => void;
}

export const SalesConfirmationHub: React.FC<SalesConfirmationHubProps> = ({
  onNavigate
}) => {
  const { settings } = useAuth();

  // Active View Tab: 'form' | 'preview' | 'history'
  const [activeTab, setActiveTab] = useState<'form' | 'preview' | 'history'>('form');

  // Active Template
  const [currentTemplate, setCurrentTemplate] = useState<SalesConfirmationTemplate>(FACTORY_DEFAULT_TEMPLATE);

  // Settings Modal Open
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Form Data for Preview
  const [previewData, setPreviewData] = useState<any | null>(null);

  // Currently Editing Confirmation (if editing from history)
  const [editingRecord, setEditingRecord] = useState<SalesConfirmation | null>(null);

  // Business Settings
  const [businessSettings, setBusinessSettings] = useState({
    business_name: settings?.business_name || 'New Rupandehi Books and Stationers',
    short_name: settings?.short_name || 'RSM',
    address: settings?.address || 'Ward No. 4, Butwal, Rupandehi, Nepal',
    pan_number: settings?.pan_number || '300670905',
    phone: settings?.phone || '',
    email: settings?.email || ''
  });

  // Load Defaults & System Template on Mount
  useEffect(() => {
    api.get('/sales-confirmations/defaults')
      .then((res) => {
        if (res.success) {
          if (res.defaultTemplate) {
            setCurrentTemplate(res.defaultTemplate);
          }
          if (res.businessSettings) {
            setBusinessSettings(res.businessSettings);
          }
        }
      })
      .catch(() => {});
  }, [settings]);

  // Handle Form Submit -> Switch to Preview
  const handlePreview = (formData: any) => {
    setPreviewData(formData);
    setActiveTab('preview');
  };

  // Handle Reopen from History -> Switch to Preview directly
  const handleReopenFromHistory = (conf: SalesConfirmation) => {
    setPreviewData({
      id: conf.id,
      confirmation_number: conf.confirmation_number,
      fiscal_year_id: conf.fiscal_year_id,
      fiscal_year_name: conf.fiscal_year_name,
      account_id: conf.account_id,
      customer_name: conf.customer_name,
      customer_address: conf.customer_address,
      customer_pan: conf.customer_pan,
      customer_phone: conf.customer_phone,
      opening_balance: conf.opening_balance,
      opening_balance_type: conf.opening_balance_type,
      net_sales: conf.net_sales,
      closing_balance: conf.closing_balance,
      closing_balance_type: conf.closing_balance_type,
      date_ad: conf.date_ad,
      date_bs: conf.date_bs,
      template: conf.template || currentTemplate,
      notes: conf.notes,
      is_manual_override: conf.is_manual_override
    });
    setActiveTab('preview');
  };

  // Handle Edit from History -> Switch to Form with record populated
  const handleEditFromHistory = (conf: SalesConfirmation) => {
    setEditingRecord(conf);
    if (conf.template) {
      setCurrentTemplate(conf.template);
    }
    setActiveTab('form');
  };

  // Handle Start New Confirmation
  const handleStartNew = () => {
    setEditingRecord(null);
    setPreviewData(null);
    setActiveTab('form');
  };

  return (
    <div className="space-y-4">
      {/* Top Navigation Tabs (Hidden in Preview and when Printing) */}
      {activeTab !== 'preview' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3 no-print">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
            <button
              type="button"
              onClick={handleStartNew}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'form'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Sales Confirmation</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Confirmation History</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-2xs transition-colors self-start sm:self-auto"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
            <span>Document Settings & Placeholders</span>
          </button>
        </div>
      )}

      {/* View 1: Form View */}
      {activeTab === 'form' && (
        <SalesConfirmationForm
          onPreview={handlePreview}
          onOpenSettings={() => setSettingsModalOpen(true)}
          currentTemplate={currentTemplate}
          editingRecord={editingRecord}
        />
      )}

      {/* View 2: A4 Portrait Preview & PDF/Print Actions */}
      {activeTab === 'preview' && previewData && (
        <ConfirmationPreview
          confirmation={previewData}
          businessSettings={businessSettings}
          onBack={() => setActiveTab('form')}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onSavedSuccessfully={() => {
            // Can stay in preview or move to history
          }}
        />
      )}

      {/* View 3: Searchable Confirmation History */}
      {activeTab === 'history' && (
        <SalesConfirmationHistory
          onReopen={handleReopenFromHistory}
          onEdit={handleEditFromHistory}
          onNewConfirmation={handleStartNew}
        />
      )}

      {/* Document Settings Modal */}
      <DocumentSettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        currentTemplate={currentTemplate}
        onApplyTemplate={(tmpl) => {
          setCurrentTemplate(tmpl);
          if (previewData) {
            setPreviewData({
              ...previewData,
              template: tmpl
            });
          }
        }}
        onSavedDefault={(tmpl) => {
          setCurrentTemplate(tmpl);
        }}
      />
    </div>
  );
};
export default SalesConfirmationHub;
