import React, { useState } from 'react';
import { Modal } from './Modal';
import { Printer, PlusCircle, CheckCircle2, ArrowRight, Settings } from 'lucide-react';

interface PrintPromptModalProps {
  isOpen: boolean;
  onPrint: () => void;
  onNewInvoice: () => void;
  onViewList: () => void;
  invoiceNumber: string;
  partyName: string;
  totalAmount: number;
  printBehavior: 'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT';
  onUpdatePrintBehavior: (behavior: 'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT') => void;
}

export const PrintPromptModal: React.FC<PrintPromptModalProps> = ({
  isOpen,
  onPrint,
  onNewInvoice,
  onViewList,
  invoiceNumber,
  partyName,
  totalAmount,
  printBehavior,
  onUpdatePrintBehavior
}) => {
  const [selectedPref, setSelectedPref] = useState<'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT'>(printBehavior || 'ASK');

  const handlePrefChange = (pref: 'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT') => {
    setSelectedPref(pref);
    onUpdatePrintBehavior(pref);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onNewInvoice}
      title="Invoice Saved Successfully!"
      subtitle="Document finalized and posted to ledgers"
      size="sm"
    >
      <div className="space-y-4 py-1">
        {/* Success badge & invoice details */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-center">
          <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto mb-2">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-900 font-mono">Invoice #{invoiceNumber}</h4>
          <p className="text-xs text-slate-600 mt-0.5 truncate">{partyName}</p>
          <div className="mt-2 text-base font-bold font-mono text-emerald-800">
            NPR {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <p className="text-xs text-slate-600 text-center font-medium">
          Would you like to print this wholesale bill right now?
        </p>

        {/* Primary Action Buttons */}
        <div className="space-y-2">
          <button
            type="button"
            autoFocus
            onClick={onPrint}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors shadow-xs flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>Print Invoice (A4)</span>
          </button>

          <button
            type="button"
            onClick={onNewInvoice}
            className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors flex items-center justify-center gap-2"
          >
            <PlusCircle className="w-4 h-4 text-rsm-600" />
            <span>Enter Next Invoice (Stay in Add)</span>
          </button>

          <button
            type="button"
            onClick={onViewList}
            className="w-full py-1.5 px-4 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors text-center"
          >
            Go to Sales List &rarr;
          </button>
        </div>

        {/* Future Print Preference Selector */}
        <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-500 space-y-1.5">
          <div className="flex items-center gap-1 font-semibold text-slate-700">
            <Settings className="w-3.5 h-3.5" />
            <span>Automated Save Preference:</span>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="printPref"
                checked={selectedPref === 'ASK'}
                onChange={() => handlePrefChange('ASK')}
                className="text-rsm-600 focus:ring-rsm-500 text-xs"
              />
              <span>Always ask</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="printPref"
                checked={selectedPref === 'AUTO_PRINT'}
                onChange={() => handlePrefChange('AUTO_PRINT')}
                className="text-rsm-600 focus:ring-rsm-500 text-xs"
              />
              <span>Auto-print</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="printPref"
                checked={selectedPref === 'DO_NOT_PRINT'}
                onChange={() => handlePrefChange('DO_NOT_PRINT')}
                className="text-rsm-600 focus:ring-rsm-500 text-xs"
              />
              <span>Don&apos;t print</span>
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
};
