import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  ShoppingCart,
  ArrowUpRight,
  ArrowDownLeft,
  FileSpreadsheet,
  Settings as SettingsIcon,
  RotateCcw,
  Calendar,
  ChevronDown,
  ChevronRight,
  Plus,
  List,
  Edit,
  FolderArchive,
  Scale,
  FileCheck,
  Command,
  X,
  LifeBuoy,
  Bot,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type NavItemKey =
  | 'gateway'
  | 'overview'
  | 'accounts'
  | 'account-add'
  | 'account-group-add'
  | 'items'
  | 'item-add'
  | 'item-group-add'
  | 'sales'
  | 'sales-add'
  | 'sales-edit'
  | 'sales-list'
  | 'purchases'
  | 'purchases-add'
  | 'purchases-edit'
  | 'purchases-list'
  | 'returns-sales-add'
  | 'returns-sales-list'
  | 'sales-confirmation'
  | 'returns-purchases-add'
  | 'returns-purchases-list'
  | 'payments'
  | 'payments-add'
  | 'payments-list'
  | 'receipts'
  | 'receipts-add'
  | 'receipts-list'
  | 'financial-notes'
  | 'calendar'
  | 'reports'
  | 'documents'
  | 'settings'
  | 'support'
  | 'ai-assistant';

interface SidebarProps {
  currentNav: NavItemKey;
  onNavigate: (nav: NavItemKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentNav,
  onNavigate,
  mobileOpen,
  onCloseMobile
}) => {
  const { settings } = useAuth();

  // Collapsible category states
  const [salesExpanded, setSalesExpanded] = useState(true);
  const [purchasesExpanded, setPurchasesExpanded] = useState(true);
  const [receiptsExpanded, setReceiptsExpanded] = useState(false);
  const [paymentsExpanded, setPaymentsExpanded] = useState(false);

  const isSalesActive = currentNav === 'sales' || currentNav === 'sales-add' || currentNav === 'sales-edit' || currentNav === 'sales-list' || currentNav === 'returns-sales-add' || currentNav === 'returns-sales-list' || currentNav === 'sales-confirmation';
  const isPurchasesActive = currentNav === 'purchases' || currentNav === 'purchases-add' || currentNav === 'purchases-edit' || currentNav === 'purchases-list' || currentNav === 'returns-purchases-add' || currentNav === 'returns-purchases-list';
  const isReceiptsActive = currentNav === 'receipts' || currentNav === 'receipts-add' || currentNav === 'receipts-list';
  const isPaymentsActive = currentNav === 'payments' || currentNav === 'payments-add' || currentNav === 'payments-list';

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Sidebar container - Expanded width (w-72) for clean single-line labels even at large fonts */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-72 bg-slate-950 text-slate-200 border-r border-slate-800/80 flex flex-col transition-transform duration-200 ease-in-out md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } no-print`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 bg-slate-950">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-white p-1 flex items-center justify-center shrink-0 shadow-xs border border-slate-700">
              <img
                src="/logo.png"
                alt="RSM Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="leading-tight min-w-0">
              <span className="block text-sm font-extrabold text-white tracking-tight truncate">
                {settings?.short_name || 'RSM'}
              </span>
              <span className="block text-[11px] font-medium text-slate-400 truncate max-w-[170px]">
                {settings?.business_name || 'My Business'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 px-3 py-3 space-y-1.5 overflow-y-auto text-sm">
          {/* 1. Dashboard Overview */}
          <button
            type="button"
            onClick={() => {
              onNavigate('overview');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors whitespace-nowrap ${
              currentNav === 'overview'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <LayoutDashboard className={`w-4 h-4 shrink-0 ${currentNav === 'overview' ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">Dashboard</span>
            </div>
            <kbd className="text-[11px] text-slate-400 font-mono shrink-0 ml-2">Alt+D</kbd>
          </button>

          {/* Accounts & Khatas - Top Priority */}
          <button
            type="button"
            onClick={() => {
              onNavigate('accounts');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'accounts' || currentNav === 'account-add' || currentNav === 'account-group-add'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <Users className={`w-4 h-4 ${currentNav === 'accounts' || currentNav === 'account-add' || currentNav === 'account-group-add' ? 'text-white' : 'text-slate-400'}`} />
              <span>Accounts & Khatas</span>
            </div>
            <kbd className="text-[11px] text-slate-400 font-mono">Alt+A</kbd>
          </button>

          {/* Items & Inventory - Below Accounts */}
          <button
            type="button"
            onClick={() => {
              onNavigate('items');
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'items' || currentNav === 'item-add' || currentNav === 'item-group-add'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <Package className={`w-4 h-4 ${currentNav === 'items' || currentNav === 'item-add' || currentNav === 'item-group-add' ? 'text-white' : 'text-slate-400'}`} />
            <span>Items & Inventory</span>
            <kbd className="text-[11px] text-slate-400 font-mono">Alt+I</kbd>
          </button>

          {/* Reports & Registers - Top Priority */}
          <button
            type="button"
            onClick={() => {
              onNavigate('reports');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'reports'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <FileSpreadsheet className={`w-4 h-4 ${currentNav === 'reports' ? 'text-white' : 'text-slate-400'}`} />
              <span>Reports & Registers</span>
            </div>
          </button>

          {/* Documents Vault - Top Priority */}
          <button
            type="button"
            onClick={() => {
              onNavigate('documents');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'documents'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <FolderArchive className={`w-4 h-4 ${currentNav === 'documents' ? 'text-white' : 'text-slate-400'}`} />
              <span>Documents Vault</span>
            </div>
          </button>

          {/* AI Assistant - Top Priority */}
          <button
            type="button"
            onClick={() => {
              onNavigate('ai-assistant');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'ai-assistant'
                ? 'bg-purple-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span>AI Staff</span>
            </div>
            <Bot className={`w-4 h-4 ${currentNav === 'ai-assistant' ? 'text-white' : 'text-slate-400'}`} />
            <kbd className="text-[11px] text-slate-400 font-mono">Alt+Shift+A</kbd>
          </button>

          {/* Section Divider */}
          <div className="pt-3 pb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Billing & Invoices
          </div>

          {/* 2. SALES CATEGORY (Add, Modify, List) */}
          <div className="space-y-1">
            <div
              onClick={() => setSalesExpanded(!salesExpanded)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-sm cursor-pointer select-none transition-colors ${
                isSalesActive && !salesExpanded ? 'bg-slate-900 text-white font-semibold' : 'text-slate-300 hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <ShoppingBag className="w-4 h-4 text-slate-400" />
                <span>Sales Billing</span>
              </div>
              {salesExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </div>

            {salesExpanded && (
              <div className="pl-6 pr-1 py-1 space-y-1 border-l border-slate-800 ml-4">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('sales-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'sales-add'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Sale</span>
                  </div>
                  <kbd className="text-[10px] text-slate-400 font-mono">Alt+S</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('sales-edit');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'sales-edit'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Edit className="w-3.5 h-3.5" />
                    <span>Modify Sale</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('sales-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'sales-list' || currentNav === 'sales'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <List className="w-3.5 h-3.5" />
                    <span>Sales List</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('returns-sales-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'returns-sales-add'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Add Sales Return</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('returns-sales-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'returns-sales-list'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <List className="w-3.5 h-3.5" />
                    <span>Sales Returns List</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('sales-confirmation');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'sales-confirmation'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>Sales Confirmation</span>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-900/70 text-indigo-200 font-medium">Letter</span>
                </button>
              </div>
            )}
          </div>

          {/* 3. PURCHASES CATEGORY (Add, Modify, List) */}
          <div className="space-y-1">
            <div
              onClick={() => setPurchasesExpanded(!purchasesExpanded)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-sm cursor-pointer select-none transition-colors ${
                isPurchasesActive && !purchasesExpanded ? 'bg-slate-900 text-white font-semibold' : 'text-slate-300 hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <ShoppingCart className="w-4 h-4 text-slate-400" />
                <span>Purchases</span>
              </div>
              {purchasesExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </div>

            {purchasesExpanded && (
              <div className="pl-6 pr-1 py-1 space-y-1 border-l border-slate-800 ml-4">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('purchases-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'purchases-add'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Purchase</span>
                  </div>
                  <kbd className="text-[10px] text-slate-400 font-mono">Alt+P</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('purchases-edit');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'purchases-edit'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Edit className="w-3.5 h-3.5" />
                    <span>Modify Purchase</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('purchases-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'purchases-list' || currentNav === 'purchases'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <List className="w-3.5 h-3.5" />
                    <span>Purchases List</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('returns-purchases-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'returns-purchases-add'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Add Purchase Return</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigate('returns-purchases-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'returns-purchases-list'
                      ? 'bg-rsm-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <List className="w-3.5 h-3.5" />
                    <span>Purchase Returns List</span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Debit & Credit Notes */}
          <button
            type="button"
            onClick={() => {
              onNavigate('financial-notes');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'financial-notes'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <Scale className={`w-4 h-4 ${currentNav === 'financial-notes' ? 'text-white' : 'text-slate-400'}`} />
              <span>Debit / Credit Notes</span>
            </div>
            <kbd className="text-[11px] text-slate-400 font-mono">Alt+N</kbd>
          </button>

          {/* Section Divider */}
          <div className="pt-3 pb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Cash, Cheques & Khatas
          </div>

          {/* 4. Cheques & Calendar Reminders */}
          <button
            type="button"
            onClick={() => {
              onNavigate('calendar');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'calendar'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <Calendar className={`w-4 h-4 ${currentNav === 'calendar' ? 'text-white' : 'text-slate-400'}`} />
              <span>Cheques & Calendar</span>
            </div>
            <kbd className="text-[11px] text-slate-400 font-mono">Alt+C</kbd>
          </button>

          {/* 5. Receipts (Inward from Customer) */}
          <div className="space-y-1">
            <div
              onClick={() => setReceiptsExpanded(!receiptsExpanded)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-sm cursor-pointer select-none transition-colors ${
                isReceiptsActive && !receiptsExpanded ? 'bg-slate-900 text-white font-semibold' : 'text-slate-300 hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <ArrowDownLeft className="w-4 h-4 text-slate-400" />
                <span>Receipts (Money In)</span>
              </div>
              {receiptsExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </div>

            {receiptsExpanded && (
              <div className="pl-6 pr-1 py-1 space-y-1 border-l border-slate-800 ml-4">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('receipts-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'receipts-add' ? 'bg-rsm-600 text-white font-semibold' : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <span>Add Receipt</span>
                  <kbd className="text-[10px] text-slate-400 font-mono">Alt+R</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('receipts-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'receipts-list' || currentNav === 'receipts' ? 'bg-rsm-600 text-white font-semibold' : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <span>Receipts List</span>
                </button>
              </div>
            )}
          </div>

          {/* 6. Payments (Outward to Supplier) */}
          <div className="space-y-1">
            <div
              onClick={() => setPaymentsExpanded(!paymentsExpanded)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-sm cursor-pointer select-none transition-colors ${
                isPaymentsActive && !paymentsExpanded ? 'bg-slate-900 text-white font-semibold' : 'text-slate-300 hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
                <span>Payments (Money Out)</span>
              </div>
              {paymentsExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </div>

            {paymentsExpanded && (
              <div className="pl-6 pr-1 py-1 space-y-1 border-l border-slate-800 ml-4">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('payments-add');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'payments-add' ? 'bg-rsm-600 text-white font-semibold' : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <span>Add Payment</span>
                  <kbd className="text-[10px] text-slate-400 font-mono">Alt+Y</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('payments-list');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                    currentNav === 'payments-list' || currentNav === 'payments' ? 'bg-rsm-600 text-white font-semibold' : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <span>Payments List</span>
                </button>
              </div>
            )}
          </div>

          {/* Section Divider */}
          <div className="pt-3 pb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            System
          </div>

          {/* Settings */}
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'settings'
                ? 'bg-rsm-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <SettingsIcon className={`w-4 h-4 ${currentNav === 'settings' ? 'text-white' : 'text-slate-400'}`} />
            <span>System Settings</span>
          </button>

          {/* Support Desk */}
          <button
            type="button"
            onClick={() => {
              onNavigate('support');
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md font-medium text-sm transition-colors ${
              currentNav === 'support'
                ? 'bg-blue-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <LifeBuoy className={`w-4 h-4 ${currentNav === 'support' ? 'text-white' : 'text-blue-400'}`} />
            <span>Support & Help Desk</span>
          </button>
        </nav>

        {/* Business details footer */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/80 text-[11px] text-slate-400 space-y-1">
          <div className="flex items-center justify-between">
            <span>Business Type:</span>
            <span className="font-semibold text-emerald-400 truncate max-w-[130px]">{settings?.business_type || 'Wholesale'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>PAN / VAT:</span>
            <span className="font-mono text-slate-300">{settings?.pan_number || 'N/A'}</span>
          </div>
        </div>
      </aside>
    </>
  );
};
