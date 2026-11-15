import React from 'react';
import {
  LayoutDashboard,
  Building2,
  HardDriveDownload,
  Megaphone,
  MessageSquare,
  Sliders,
  LogOut,
  ExternalLink,
  ShieldCheck,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type MasterNavKey =
  | 'dashboard'
  | 'businesses'
  | 'business-detail'
  | 'backups'
  | 'announcements'
  | 'messages'
  | 'settings';

interface MasterAdminLayoutProps {
  currentNav: MasterNavKey;
  onNavigate: (nav: MasterNavKey, params?: any) => void;
  onExitToPortal?: () => void;
  children: React.ReactNode;
}

export const MasterAdminLayout: React.FC<MasterAdminLayoutProps> = ({
  currentNav,
  onNavigate,
  onExitToPortal,
  children
}) => {
  const { masterAdmin, logoutMasterAdmin } = useAuth();

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'businesses', label: 'Businesses', icon: <Building2 className="w-4 h-4" /> },
    { key: 'backups', label: 'Backups', icon: <HardDriveDownload className="w-4 h-4" /> },
    { key: 'announcements', label: 'Updates & Notices', icon: <Megaphone className="w-4 h-4" /> },
    { key: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
    { key: 'settings', label: 'Settings', icon: <Sliders className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row text-slate-800">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-950 text-slate-300 flex flex-col border-r border-slate-800 shrink-0">
        {/* Brand */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-white tracking-wide">
                Master Admin
              </span>
              <span className="block text-[10px] text-slate-400">
                Platform Operator
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1 flex-1">
          {navItems.map((item) => {
            const isActive = currentNav === item.key || (item.key === 'businesses' && currentNav === 'business-detail');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key as MasterNavKey)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Return to business portal */}
        {onExitToPortal && (
          <div className="p-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onExitToPortal}
              className="w-full flex items-center justify-between px-3 py-2 rounded text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
            >
              <div className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Client Business Portal</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Operator Profile & Logout */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/50 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-xs font-bold text-white truncate">
              {masterAdmin?.full_name || masterAdmin?.username || 'Operator'}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {masterAdmin?.role || 'SUPER_ADMIN'}
            </p>
          </div>
          <button
            type="button"
            onClick={logoutMasterAdmin}
            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors"
            title="Log Out of Master Admin"
            aria-label="Log Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto max-h-screen">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 shadow-xs">
          <div>
            <h1 className="text-base font-bold text-slate-900 capitalize">
              {currentNav.replace('-', ' ')}
            </h1>
            <p className="text-xs text-slate-500">
              Commercial SaaS Multi-Tenant Administration
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Platform Online
            </span>
          </div>
        </header>

        <main className="p-6 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
};
