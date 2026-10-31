import React, { useState } from 'react';
import {
  FileText,
  ShoppingBag,
  ShoppingCart,
  Package
} from 'lucide-react';
import { AccountLedgerReport } from './AccountLedgerReport';
import { SalesRegisterReport } from './SalesRegisterReport';
import { PurchaseRegisterReport } from './PurchaseRegisterReport';
import { StockSummaryReport } from './StockSummaryReport';

interface ReportsHubProps {
  initialAccountId?: number | null;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({ initialAccountId }) => {
  const [activeTab, setActiveTab] = useState<'ledger' | 'sales' | 'purchases' | 'stock'>('ledger');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Financial & Stock Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            General ledgers, tax registers, and perpetual inventory valuations
          </p>
        </div>

        {/* Tab switch buttons */}
        <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'ledger' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Account Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'sales' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Sales Register</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('purchases')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'purchases' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Purchase Register</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
              activeTab === 'stock' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Stock Summary</span>
          </button>
        </div>
      </div>

      {/* Selected Report Content */}
      {activeTab === 'ledger' && <AccountLedgerReport initialAccountId={initialAccountId} />}
      {activeTab === 'sales' && <SalesRegisterReport />}
      {activeTab === 'purchases' && <PurchaseRegisterReport />}
      {activeTab === 'stock' && <StockSummaryReport />}
    </div>
  );
};
