import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  ShoppingBag,
  ShoppingCart,
  Users,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Calendar,
  FileSpreadsheet,
  Settings,
  FolderArchive,
  FileCheck,
  Grid,
  LayoutDashboard,
  Plus,
  List,
  Edit,
  ArrowRight
} from 'lucide-react';
import { NavItemKey } from './Sidebar';

export interface CommandItem {
  id: string;
  title: string;
  nepaliTitle?: string;
  category: 'Sales' | 'Purchases' | 'Vouchers & Notes' | 'Inventory & Books' | 'Accounts & Parties' | 'Reports' | 'System';
  navKey: NavItemKey;
  params?: any;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const COMMAND_REGISTRY: CommandItem[] = [
  // Sales & Billing
  {
    id: 'sales-add',
    title: 'Add Sales Tax Invoice',
    nepaliTitle: 'नयाँ बिक्री बिल प्रविष्टि',
    category: 'Sales',
    navKey: 'sales-add',
    keywords: ['sales', 'bill', 'invoice', 'bikri', 'tax invoice', 'customer sale', 'add sale', 'vat', 'pan bill'],
    icon: ShoppingBag,
    badge: 'Voucher'
  },
  {
    id: 'sales-list',
    title: 'Sales Invoices Register',
    nepaliTitle: 'बिक्री बिल दर्ता सूची',
    category: 'Sales',
    navKey: 'sales-list',
    keywords: ['sales list', 'invoices', 'bill list', 'sales book', 'all sales', 'bills'],
    icon: List,
    badge: 'Register'
  },
  {
    id: 'sales-edit',
    title: 'Modify / Edit Sales Invoice',
    nepaliTitle: 'बिक्री बिल सच्याउने',
    category: 'Sales',
    navKey: 'sales-edit',
    keywords: ['edit invoice', 'modify sale', 'change bill', 'search invoice'],
    icon: Edit,
    badge: 'Edit'
  },
  {
    id: 'sales-return-add',
    title: 'Sales Return (Credit Note with items)',
    nepaliTitle: 'बिक्री फिर्ता प्रविष्टि',
    category: 'Sales',
    navKey: 'returns-sales-add',
    keywords: ['sales return', 'bikri firta', 'return sale', 'item credit note'],
    icon: ShoppingBag,
    badge: 'Return'
  },
  {
    id: 'sales-returns-list',
    title: 'Sales Returns Register',
    nepaliTitle: 'बिक्री फिर्ता सूची',
    category: 'Sales',
    navKey: 'returns-sales-list',
    keywords: ['returns list', 'sales return register'],
    icon: List,
    badge: 'Register'
  },
  {
    id: 'sales-confirmation',
    title: 'Sales Confirmation & Balance Verification',
    nepaliTitle: 'बिक्री तथा मौज्दात पुष्टि पत्र',
    category: 'Sales',
    navKey: 'sales-confirmation',
    keywords: ['sales confirmation', 'balance confirmation', 'party confirmation', 'letter', 'audit confirmation'],
    icon: FileCheck,
    badge: 'Audit / Doc'
  },

  // Purchases & Vendors
  {
    id: 'purchases-add',
    title: 'Add Purchase Voucher',
    nepaliTitle: 'नयाँ खरिद भौचर प्रविष्टि',
    category: 'Purchases',
    navKey: 'purchases-add',
    keywords: ['purchase', 'kharid', 'vendor bill', 'supplier invoice', 'goods inward', 'stock in'],
    icon: ShoppingCart,
    badge: 'Voucher'
  },
  {
    id: 'purchases-list',
    title: 'Purchase Vouchers Register',
    nepaliTitle: 'खरिद भौचर दर्ता सूची',
    category: 'Purchases',
    navKey: 'purchases-list',
    keywords: ['purchase list', 'purchases book', 'kharid suchi', 'all purchases'],
    icon: List,
    badge: 'Register'
  },
  {
    id: 'purchases-edit',
    title: 'Modify / Edit Purchase Voucher',
    nepaliTitle: 'खरिद भौचर सच्याउने',
    category: 'Purchases',
    navKey: 'purchases-edit',
    keywords: ['edit purchase', 'modify kharid', 'update purchase'],
    icon: Edit,
    badge: 'Edit'
  },
  {
    id: 'purchases-return-add',
    title: 'Purchase Return (Debit Note with items)',
    nepaliTitle: 'खरिद फिर्ता प्रविष्टि',
    category: 'Purchases',
    navKey: 'returns-purchases-add',
    keywords: ['purchase return', 'kharid firta', 'item debit note', 'return to supplier'],
    icon: ShoppingCart,
    badge: 'Return'
  },

  // Financial Notes & Vouchers
  {
    id: 'financial-notes',
    title: 'Debit & Credit Notes (Adjustments / Discounts)',
    nepaliTitle: 'डेबिट र क्रेडिट नोट (ब्यालेन्स समायोजन र छुट)',
    category: 'Vouchers & Notes',
    navKey: 'financial-notes',
    keywords: ['debit note', 'credit note', 'discount allowed', 'discount received', 'waiver', 'party adjustment', 'settlement'],
    icon: Scale,
    badge: 'Adjustment'
  },
  {
    id: 'receipts-add',
    title: 'Add Money Receipt (Cash / Bank Inward)',
    nepaliTitle: 'नयाँ रसिद भौचर (रकम आम्दानी)',
    category: 'Vouchers & Notes',
    navKey: 'receipts-add',
    keywords: ['receipt', 'rasid', 'customer payment', 'cash received', 'bank receipt', 'inward money'],
    icon: ArrowDownLeft,
    badge: 'Voucher'
  },
  {
    id: 'receipts-list',
    title: 'Receipts Register',
    nepaliTitle: 'रसिद दर्ता सूची',
    category: 'Vouchers & Notes',
    navKey: 'receipts-list',
    keywords: ['receipts list', 'all receipts', 'payment inward book'],
    icon: List,
    badge: 'Register'
  },
  {
    id: 'payments-add',
    title: 'Add Payment Voucher (Cash / Bank Outward)',
    nepaliTitle: 'नयाँ भुक्तानी भौचर (रकम भुक्तानी)',
    category: 'Vouchers & Notes',
    navKey: 'payments-add',
    keywords: ['payment', 'bhuktani', 'supplier payment', 'expense payment', 'bank payment', 'cash payment'],
    icon: ArrowUpRight,
    badge: 'Voucher'
  },
  {
    id: 'payments-list',
    title: 'Payments Register',
    nepaliTitle: 'भुक्तानी दर्ता सूची',
    category: 'Vouchers & Notes',
    navKey: 'payments-list',
    keywords: ['payments list', 'all payments', 'disbursement book'],
    icon: List,
    badge: 'Register'
  },

  // Inventory & Books
  {
    id: 'items',
    title: 'Books & Items Inventory Master',
    nepaliTitle: 'किताब तथा सामान सूची',
    category: 'Inventory & Books',
    navKey: 'items',
    keywords: ['items', 'books', 'stock', 'inventory', 'products', 'stationery', 'price list', 'mrp', 'isbn'],
    icon: Package,
    badge: 'Master'
  },
  {
    id: 'item-add',
    title: 'Add New Book / Item (Master Page)',
    nepaliTitle: 'नयाँ किताब वा सामान दर्ता',
    category: 'Inventory & Books',
    navKey: 'item-add',
    keywords: ['add item', 'create book', 'new product', 'new stock', 'item add'],
    icon: Plus,
    badge: 'Create'
  },
  {
    id: 'item-group-add',
    title: 'Add New Item Group / Category',
    nepaliTitle: 'नयाँ सामान समूह दर्ता',
    category: 'Inventory & Books',
    navKey: 'item-group-add',
    keywords: ['item group', 'book group', 'category', 'add group'],
    icon: Plus,
    badge: 'Category'
  },

  // Accounts & Parties
  {
    id: 'accounts',
    title: 'Chart of Accounts & Parties',
    nepaliTitle: 'खाता तथा ग्राहक/आपूर्तिकर्ता सूची',
    category: 'Accounts & Parties',
    navKey: 'accounts',
    keywords: ['accounts', 'customers', 'suppliers', 'parties', 'khata', 'ledger', 'balance', 'pan'],
    icon: Users,
    badge: 'Master'
  },
  {
    id: 'account-add',
    title: 'Add New Account / Party (Master Page)',
    nepaliTitle: 'नयाँ खाता दर्ता',
    category: 'Accounts & Parties',
    navKey: 'account-add',
    keywords: ['add account', 'create customer', 'create supplier', 'new party', 'add khata'],
    icon: Plus,
    badge: 'Create'
  },
  {
    id: 'account-group-add',
    title: 'Add New Account Group',
    nepaliTitle: 'नयाँ खाता समूह दर्ता',
    category: 'Accounts & Parties',
    navKey: 'account-group-add',
    keywords: ['account group', 'khata group', 'create group'],
    icon: Plus,
    badge: 'Category'
  },

  // Reports
  {
    id: 'reports',
    title: 'Financial Reports & Day Book',
    nepaliTitle: 'वित्तीय तथा मौज्दात प्रतिवेदन',
    category: 'Reports',
    navKey: 'reports',
    keywords: ['reports', 'day book', 'ledger statement', 'party statement', 'trial balance', 'profit loss', 'balance sheet', 'stock summary', 'vat register'],
    icon: FileSpreadsheet,
    badge: 'Reports'
  },
  {
    id: 'calendar',
    title: 'Nepali Calendar & Cheque Tracker',
    nepaliTitle: 'पात्रो तथा चेक अनुगमन',
    category: 'Reports',
    navKey: 'calendar',
    keywords: ['calendar', 'patro', 'hamro patro', 'cheque', 'due cheques', 'post dated cheques', 'reminders'],
    icon: Calendar,
    badge: 'Tools'
  },
  {
    id: 'documents',
    title: 'Documents & Attachments Hub',
    nepaliTitle: 'कागजात तथा फोटो अभिलेख',
    category: 'Reports',
    navKey: 'documents',
    keywords: ['documents', 'attachments', 'scans', 'bills', 'files'],
    icon: FolderArchive,
    badge: 'Docs'
  },

  // System
  {
    id: 'gateway',
    title: 'Main Navigation Gateway (ERP Matrix)',
    nepaliTitle: 'मुख्य प्रणाली गेटवे (२-डी किबोर्ड मेनु)',
    category: 'System',
    navKey: 'gateway',
    keywords: ['gateway', 'main menu', 'home', 'keyboard', 'tiles', 'hub'],
    icon: Grid,
    badge: 'Navigation'
  },
  {
    id: 'overview',
    title: 'Dashboard Overview & Metrics',
    nepaliTitle: 'मुख्य ड्यासबोर्ड',
    category: 'System',
    navKey: 'overview',
    keywords: ['dashboard', 'overview', 'summary', 'sales chart', 'metrics'],
    icon: LayoutDashboard,
    badge: 'Dashboard'
  },
  {
    id: 'settings',
    title: 'Company & System Settings',
    nepaliTitle: 'कम्पनी तथा प्रणाली सेटिङ',
    category: 'System',
    navKey: 'settings',
    keywords: ['settings', 'company', 'fiscal year', 'backup', 'database', 'users', 'preferences', 'pan', 'vat'],
    icon: Settings,
    badge: 'Settings'
  }
];

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (nav: NavItemKey, params?: any) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onNavigate
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return COMMAND_REGISTRY;
    }
    return COMMAND_REGISTRY.filter((cmd) => {
      const matchTitle = cmd.title.toLowerCase().includes(q);
      const matchNp = cmd.nepaliTitle ? cmd.nepaliTitle.toLowerCase().includes(q) : false;
      const matchCat = cmd.category.toLowerCase().includes(q);
      const matchKeywords = cmd.keywords.some((k) => k.toLowerCase().includes(q));
      return matchTitle || matchNp || matchCat || matchKeywords;
    });
  }, [query]);

  // Keep selected index within bounds
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (filteredCommands.length === 0) return 0;
      return Math.min(prev, filteredCommands.length - 1);
    });
  }, [filteredCommands.length]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.children[selectedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const handleSelect = (item: CommandItem) => {
    onClose();
    onNavigate(item.navKey, item.params);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredCommands.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredCommands.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        handleSelect(filteredCommands[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-start justify-center pt-14 md:pt-20 p-4">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[82vh] animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-200 bg-slate-50 gap-3">
          <Search className="w-5 h-5 text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a feature name, report, voucher, or book title... (Alt+K)"
            className="flex-1 bg-transparent text-sm md:text-base font-medium text-slate-900 placeholder-slate-400 focus:outline-hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1 text-slate-400 hover:text-slate-600 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-500 bg-white border border-slate-300 rounded shadow-2xs">
              ESC to close
            </kbd>
          )}
        </div>

        {/* Results Count Banner */}
        <div className="px-4 py-1.5 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
          <span>
            {query.trim()
              ? `Matches for "${query}" (${filteredCommands.length})`
              : `All Available Features (${filteredCommands.length})`}
          </span>
          <span className="font-mono text-slate-400">Navigate with ↑ ↓ and press ↵ Enter</span>
        </div>

        {/* Command Items List */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto divide-y divide-slate-100 p-1.5"
        >
          {filteredCommands.length > 0 ? (
            filteredCommands.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`px-3 py-2.5 rounded-lg cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-rsm-600 text-white shadow-sm'
                      : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-md shrink-0 ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs md:text-sm font-bold truncate">
                          {item.title}
                        </span>
                        {item.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 uppercase tracking-wider ${
                              isSelected
                                ? 'bg-white/25 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      {item.nepaliTitle && (
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            isSelected ? 'text-rsm-100' : 'text-slate-500'
                          }`}
                        >
                          {item.nepaliTitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-medium hidden md:inline-block ${
                        isSelected ? 'text-rsm-200' : 'text-slate-400'
                      }`}
                    >
                      {item.category}
                    </span>
                    {isSelected && (
                      <span className="flex items-center gap-1 text-[11px] font-mono font-bold bg-white/20 px-2 py-0.5 rounded">
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-slate-500 text-xs">
              <p className="font-semibold text-slate-700">No features found matching &ldquo;{query}&rdquo;</p>
              <p className="mt-1 text-slate-400">Try searching for keywords like &ldquo;sales&rdquo;, &ldquo;khata&rdquo;, &ldquo;book&rdquo;, &ldquo;vat&rdquo;, or &ldquo;settings&rdquo;.</p>
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-semibold">↑</kbd>
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-semibold">↓</kbd>
              <span>Move</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-semibold">↵</kbd>
              <span>Select</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-semibold">Esc</kbd>
              <span>Exit</span>
            </span>
          </div>
          <span className="font-mono text-slate-400">Rupandehi Smart Management ERP</span>
        </div>
      </div>
    </div>
  );
};
