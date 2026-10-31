import React from 'react';
import {
  ShoppingBag,
  ShoppingCart,
  RotateCcw,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  LayoutDashboard,
  Scale,
  Zap
} from 'lucide-react';

interface QuickJumpBarProps {
  currentNav: string;
  onNavigate: (nav: any) => void;
}

export const QuickJumpBar: React.FC<QuickJumpBarProps> = ({ currentNav, onNavigate }) => {
  const links = [
    { key: 'sales-add', label: 'Add Sale', shortcut: 'Alt+S', icon: ShoppingBag, color: 'text-rsm-600' },
    { key: 'purchases-add', label: 'Add Purchase', shortcut: 'Alt+P', icon: ShoppingCart, color: 'text-blue-600' },
    { key: 'receipts-add', label: 'Add Receipt', shortcut: 'Alt+R', icon: ArrowDownLeft, color: 'text-emerald-600' },
    { key: 'payments-add', label: 'Add Payment', shortcut: 'Alt+Y', icon: ArrowUpRight, color: 'text-rose-600' },
    { key: 'returns-sales-add', label: 'Sales Return', icon: RotateCcw, color: 'text-amber-600' },
    { key: 'financial-notes', label: 'Debit/Credit Notes', shortcut: 'Alt+N', icon: Scale, color: 'text-purple-600' },
    { key: 'calendar', label: 'Cheques & Calendar', shortcut: 'Alt+C', icon: Calendar, color: 'text-indigo-600' },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-1.5 shadow-2xs flex items-center gap-1 overflow-x-auto no-print">
      <div className="px-2 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1 shrink-0 border-r border-slate-200 mr-1">
        <Zap className="w-3.5 h-3.5 text-amber-500" />
        <span>Quick Jump:</span>
      </div>

      <div className="flex items-center gap-1 flex-1">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = currentNav === link.key;
          return (
            <button
              key={link.key}
              type="button"
              onClick={() => onNavigate(link.key)}
              className={`px-2.5 py-1 text-xs rounded font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : link.color}`} />
              <span>{link.label}</span>
              {link.shortcut && (
                <kbd className={`text-[10px] px-1 py-0.2 rounded font-mono ${isActive ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-400'}`}>
                  {link.shortcut}
                </kbd>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
