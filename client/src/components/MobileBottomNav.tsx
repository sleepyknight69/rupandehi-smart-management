import React from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  FileSpreadsheet,
  Menu,
  Sparkles
} from 'lucide-react';
import { NavItemKey } from './Sidebar';

interface MobileBottomNavProps {
  currentNav: NavItemKey;
  onNavigate: (nav: NavItemKey) => void;
  onOpenSidebar: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentNav,
  onNavigate,
  onOpenSidebar
}) => {
  const isSales = currentNav.startsWith('sales');
  const isAccounts = currentNav.startsWith('account');
  const isReports = currentNav === 'reports';
  const isDashboard = currentNav === 'overview' || currentNav === 'gateway';

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 md:hidden bg-slate-950/95 backdrop-blur-md border-t border-slate-800 flex items-center justify-around px-2 py-1.5 shadow-lg select-none no-print"
      aria-label="Mobile Navigation"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      {/* 1. Dashboard */}
      <button
        type="button"
        onClick={() => onNavigate('overview')}
        className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg transition-colors ${
          isDashboard ? 'text-rsm-500 font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <LayoutDashboard className={`w-5 h-5 ${isDashboard ? 'text-rsm-500 scale-110' : ''} transition-transform`} />
        <span className="text-[10px] mt-0.5 tracking-tight">Home</span>
      </button>

      {/* 2. Sales Billing */}
      <button
        type="button"
        onClick={() => onNavigate('sales-add')}
        className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg transition-colors ${
          isSales ? 'text-rsm-500 font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <ShoppingBag className={`w-5 h-5 ${isSales ? 'text-rsm-500 scale-110' : ''} transition-transform`} />
        <span className="text-[10px] mt-0.5 tracking-tight">Sales</span>
      </button>

      {/* 3. Accounts & Khatas */}
      <button
        type="button"
        onClick={() => onNavigate('accounts')}
        className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg transition-colors ${
          isAccounts ? 'text-rsm-500 font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <Users className={`w-5 h-5 ${isAccounts ? 'text-rsm-500 scale-110' : ''} transition-transform`} />
        <span className="text-[10px] mt-0.5 tracking-tight">Accounts</span>
      </button>

      {/* 4. Reports */}
      <button
        type="button"
        onClick={() => onNavigate('reports')}
        className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg transition-colors ${
          isReports ? 'text-rsm-500 font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <FileSpreadsheet className={`w-5 h-5 ${isReports ? 'text-rsm-500 scale-110' : ''} transition-transform`} />
        <span className="text-[10px] mt-0.5 tracking-tight">Reports</span>
      </button>

      {/* 5. AI Assistant */}
      <button
        type="button"
        onClick={() => onNavigate('ai-assistant')}
        className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg text-slate-400 hover:text-white transition-colors"
      >
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center mb-1">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <span className="text-[10px] mt-0.5 tracking-tight">AI</span>
      </button>

      {/* 6. More / Full Menu Drawer */}
      <button
        type="button"
        onClick={onOpenSidebar}
        className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-lg text-slate-400 hover:text-white transition-colors"
      >
        <Menu className="w-5 h-5" />
        <span className="text-[10px] mt-0.5 tracking-tight">Menu</span>
      </button>
    </nav>
  );
};
