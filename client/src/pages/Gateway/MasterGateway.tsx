import React, { useState, useEffect, useRef, useMemo } from 'react';
import { NavItemKey } from '../../components/Sidebar';
import { useAuth } from '../../context/AuthContext';
import {
  ShoppingBag,
  ShoppingCart,
  RotateCcw,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  FileCheck,
  Package,
  Users,
  Layers,
  Building2,
  FileSpreadsheet,
  List,
  Calendar,
  FolderArchive,
  Settings as SettingsIcon,
  LayoutDashboard,
  Search,
  Plus,
  ArrowRight,
  Sparkles,
  Command
} from 'lucide-react';

interface GatewayTile {
  id: string;
  category: 'vouchers' | 'masters' | 'reports' | 'utilities';
  title: string;
  nepaliTitle?: string;
  subtitle: string;
  nav: NavItemKey;
  params?: any;
  hotkey: string;
  icon: any;
  accentColor: string;
  badge?: string;
}

const GATEWAY_TILES: GatewayTile[] = [
  // 1. VOUCHERS & TRANSACTIONS
  {
    id: 'sales-add',
    category: 'vouchers',
    title: 'Sales Invoice',
    nepaliTitle: 'बिक्री बिल',
    subtitle: 'Issue wholesale tax invoice with BS date & discount',
    nav: 'sales-add',
    hotkey: 'S',
    icon: ShoppingBag,
    accentColor: 'text-emerald-700 bg-emerald-50 border-emerald-300 ring-emerald-500'
  },
  {
    id: 'sales-return',
    category: 'vouchers',
    title: 'Sales Return',
    nepaliTitle: 'बिक्री फिर्ता',
    subtitle: 'Credit note return for returned textbooks or items',
    nav: 'returns-sales-add',
    hotkey: 'R',
    icon: RotateCcw,
    accentColor: 'text-teal-700 bg-teal-50 border-teal-300 ring-teal-500'
  },
  {
    id: 'purchases-add',
    category: 'vouchers',
    title: 'Purchase Invoice',
    nepaliTitle: 'खरिद बिल',
    subtitle: 'Record publisher consignments & stationery purchase',
    nav: 'purchases-add',
    hotkey: 'P',
    icon: ShoppingCart,
    accentColor: 'text-blue-700 bg-blue-50 border-blue-300 ring-blue-500'
  },
  {
    id: 'purchases-return',
    category: 'vouchers',
    title: 'Purchase Return',
    nepaliTitle: 'खरिद फिर्ता',
    subtitle: 'Return defectives or excess stock back to publisher',
    nav: 'returns-purchases-add',
    hotkey: 'E',
    icon: RotateCcw,
    accentColor: 'text-indigo-700 bg-indigo-50 border-indigo-300 ring-indigo-500'
  },
  {
    id: 'receipts-add',
    category: 'vouchers',
    title: 'Receipt Voucher',
    nepaliTitle: 'नगद/बैंक रसिद',
    subtitle: 'Record inward customer collections & cheque clearance',
    nav: 'receipts-add',
    hotkey: 'C',
    icon: ArrowDownLeft,
    accentColor: 'text-cyan-700 bg-cyan-50 border-cyan-300 ring-cyan-500'
  },
  {
    id: 'payments-add',
    category: 'vouchers',
    title: 'Payment Voucher',
    nepaliTitle: 'भुक्तानी भौचर',
    subtitle: 'Record outward supplier disbursement & expense payouts',
    nav: 'payments-add',
    hotkey: 'Y',
    icon: ArrowUpRight,
    accentColor: 'text-amber-700 bg-amber-50 border-amber-300 ring-amber-500'
  },
  {
    id: 'financial-notes',
    category: 'vouchers',
    title: 'Debit / Credit Notes',
    nepaliTitle: 'डेबिट / क्रेडिट नोट',
    subtitle: 'Party balance adjustments & settlement discount waivers',
    nav: 'financial-notes',
    hotkey: 'N',
    icon: Scale,
    accentColor: 'text-violet-700 bg-violet-50 border-violet-300 ring-violet-500'
  },
  {
    id: 'sales-confirmation',
    category: 'vouchers',
    title: 'Sales Confirmation',
    nepaliTitle: 'बिक्री प्रमाणीकरण पत्र',
    subtitle: 'Generate A4 balance & transaction audit letters',
    nav: 'sales-confirmation',
    hotkey: 'F',
    icon: FileCheck,
    accentColor: 'text-sky-700 bg-sky-50 border-sky-300 ring-sky-500'
  },

  // 2. MASTERS & DIRECT ENTRY
  {
    id: 'item-add',
    category: 'masters',
    title: 'Add New Item',
    nepaliTitle: 'नयाँ सामान थप्नुहोस्',
    subtitle: 'Create catalog book or stationery with opening stock',
    nav: 'item-add',
    hotkey: 'I',
    icon: Plus,
    accentColor: 'text-fuchsia-700 bg-fuchsia-50 border-fuchsia-300 ring-fuchsia-500'
  },
  {
    id: 'items',
    category: 'masters',
    title: 'Items & Stock Catalog',
    nepaliTitle: 'सामान तथा मौज्दात सूची',
    subtitle: 'Browse all textbooks, stationery, prices & live stock',
    nav: 'items',
    hotkey: 'T',
    icon: Package,
    accentColor: 'text-purple-700 bg-purple-50 border-purple-300 ring-purple-500'
  },
  {
    id: 'item-group-add',
    category: 'masters',
    title: 'Add Item Group',
    nepaliTitle: 'सामान समूह थप्नुहोस्',
    subtitle: 'Create textbook or stationery category classifications',
    nav: 'item-group-add',
    hotkey: 'G',
    icon: Layers,
    accentColor: 'text-pink-700 bg-pink-50 border-pink-300 ring-pink-500'
  },
  {
    id: 'account-add',
    category: 'masters',
    title: 'Add New Account',
    nepaliTitle: 'नयाँ खाता थप्नुहोस्',
    subtitle: 'Create customer, supplier, bank, or expense ledger',
    nav: 'account-add',
    hotkey: 'A',
    icon: Plus,
    accentColor: 'text-rose-700 bg-rose-50 border-rose-300 ring-rose-500'
  },
  {
    id: 'accounts',
    category: 'masters',
    title: 'Accounts & Parties',
    nepaliTitle: 'खाता तथा ग्राहक सूची',
    subtitle: 'View all party ledgers, PAN numbers & closing balances',
    nav: 'accounts',
    hotkey: 'M',
    icon: Users,
    accentColor: 'text-orange-700 bg-orange-50 border-orange-300 ring-orange-500'
  },
  {
    id: 'account-group-add',
    category: 'masters',
    title: 'Add Account Group',
    nepaliTitle: 'खाता समूह थप्नुहोस्',
    subtitle: 'Create debtor, creditor, asset, or liability groups',
    nav: 'account-group-add',
    hotkey: 'O',
    icon: Building2,
    accentColor: 'text-stone-700 bg-stone-50 border-stone-300 ring-stone-500'
  },

  // 3. REPORTS & AUDIT
  {
    id: 'reports',
    category: 'reports',
    title: 'Day Book & Ledger',
    nepaliTitle: 'दैनिक बही तथा लेजर',
    subtitle: 'Audit ledger statements, party statements & day book',
    nav: 'reports',
    hotkey: 'L',
    icon: FileSpreadsheet,
    accentColor: 'text-emerald-700 bg-emerald-50 border-emerald-300 ring-emerald-500'
  },
  {
    id: 'sales-list',
    category: 'reports',
    title: 'Sales Register',
    nepaliTitle: 'बिक्री खाता (Register)',
    subtitle: 'Search, filter, reprint, or export saved tax invoices',
    nav: 'sales-list',
    hotkey: 'V',
    icon: List,
    accentColor: 'text-blue-700 bg-blue-50 border-blue-300 ring-blue-500'
  },
  {
    id: 'purchases-list',
    category: 'reports',
    title: 'Purchases Register',
    nepaliTitle: 'खरिद खाता (Register)',
    subtitle: 'Review publisher purchase bills and inward consignments',
    nav: 'purchases-list',
    hotkey: 'U',
    icon: List,
    accentColor: 'text-indigo-700 bg-indigo-50 border-indigo-300 ring-indigo-500'
  },

  // 4. UTILITIES & TOOLS
  {
    id: 'calendar',
    category: 'utilities',
    title: 'Cheque & BS Calendar',
    nepaliTitle: 'चेक तथा नेपाली क्यालेन्डर',
    subtitle: 'Post-dated cheque tracking & Bikram Sambat dates',
    nav: 'calendar',
    hotkey: 'K',
    icon: Calendar,
    accentColor: 'text-amber-700 bg-amber-50 border-amber-300 ring-amber-500'
  },
  {
    id: 'documents',
    category: 'utilities',
    title: 'Documents Vault',
    nepaliTitle: 'कागजात भल्ट',
    subtitle: 'PAN certificates, registration documents & contracts',
    nav: 'documents',
    hotkey: 'D',
    icon: FolderArchive,
    accentColor: 'text-cyan-700 bg-cyan-50 border-cyan-300 ring-cyan-500'
  },
  {
    id: 'settings',
    category: 'utilities',
    title: 'System Settings & Fonts',
    nepaliTitle: 'सेटिङ तथा फन्ट साइज',
    subtitle: 'Business PAN, fiscal years, UI font scale & backups',
    nav: 'settings',
    hotkey: 'Z',
    icon: SettingsIcon,
    accentColor: 'text-slate-700 bg-slate-50 border-slate-300 ring-slate-500'
  },
  {
    id: 'overview',
    category: 'utilities',
    title: 'Dashboard Overview',
    nepaliTitle: 'ड्यासबोर्ड विश्लेषण',
    subtitle: 'High-level business analytics, metrics & charts',
    nav: 'overview',
    hotkey: 'B',
    icon: LayoutDashboard,
    accentColor: 'text-rsm-700 bg-rsm-50 border-rsm-300 ring-rsm-500'
  }
];

interface MasterGatewayProps {
  onNavigate: (nav: NavItemKey, params?: any) => void;
}

export const MasterGateway: React.FC<MasterGatewayProps> = ({ onNavigate }) => {
  const { activeFiscalYear, datePreference, settings } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);

  // Filter tiles based on search query
  const filteredTiles = useMemo(() => {
    if (!search.trim()) return GATEWAY_TILES;
    const term = search.toLowerCase().trim();
    return GATEWAY_TILES.filter(
      (t) =>
        t.title.toLowerCase().includes(term) ||
        (t.nepaliTitle && t.nepaliTitle.toLowerCase().includes(term)) ||
        t.subtitle.toLowerCase().includes(term) ||
        t.hotkey.toLowerCase() === term
    );
  }, [search]);

  // Keep index within bounds
  useEffect(() => {
    if (selectedIndex >= filteredTiles.length) {
      setSelectedIndex(Math.max(0, filteredTiles.length - 1));
    }
  }, [filteredTiles.length, selectedIndex]);

  // Scroll active tile into view
  useEffect(() => {
    if (gridContainerRef.current) {
      const activeCard = gridContainerRef.current.querySelector(`[data-index="${selectedIndex}"]`) as HTMLElement;
      if (activeCard) {
        activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [selectedIndex]);

  // Arrow Key & Hotkey Navigation across the grid
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If typing in the search box, only handle ArrowDown, Enter, or Escape
      const isInputFocused = document.activeElement === searchInputRef.current;

      if (e.key === 'Escape') {
        if (search) {
          e.preventDefault();
          setSearch('');
        }
        // Do not redirect to dashboard overview; stay on Gateway
        return;
      }

      // Check single-key hotkeys (when search input is NOT focused)
      if (!isInputFocused && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) {
        const pressedKey = e.key.toUpperCase();
        const matchedTile = GATEWAY_TILES.find((t) => t.hotkey.toUpperCase() === pressedKey);
        if (matchedTile) {
          e.preventDefault();
          onNavigate(matchedTile.nav, matchedTile.params);
          return;
        }
      }

      // Grid navigation columns calculation (responsive: 2 on mobile, 3 on sm, 4 on md, 6 on lg)
      let numCols = 6;
      if (window.innerWidth < 640) numCols = 2;
      else if (window.innerWidth < 768) numCols = 3;
      else if (window.innerWidth < 1024) numCols = 4;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < filteredTiles.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredTiles.length - 1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (isInputFocused) {
          searchInputRef.current?.blur();
        } else {
          setSelectedIndex((prev) => (prev + numCols < filteredTiles.length ? prev + numCols : prev));
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (selectedIndex < numCols) {
          searchInputRef.current?.focus();
        } else {
          setSelectedIndex((prev) => (prev - numCols >= 0 ? prev - numCols : 0));
        }
      } else if (e.key === 'Enter') {
        if (filteredTiles[selectedIndex]) {
          e.preventDefault();
          const target = filteredTiles[selectedIndex];
          onNavigate(target.nav, target.params);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredTiles, selectedIndex, search, onNavigate]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-150">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-rsm-950 to-slate-900 text-white rounded-xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded bg-rsm-600/30 border border-rsm-500/40 text-rsm-300 text-[11px] font-mono font-bold tracking-wider uppercase">
                Gateway of RSM
              </span>
              <span className="text-xs text-slate-400">
                {activeFiscalYear?.name || 'Active FY'} • {datePreference} Calendar
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white flex items-center gap-2">
              <span>{settings?.business_name || 'Rupandehi Smart Management'}</span>
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-xl">
              Wholesale ERP Central Gateway. Use <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px] text-amber-300 font-mono">Arrow Keys</kbd> to move, <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px] text-emerald-300 font-mono">Enter</kbd> to open, or press any letter key directly.
            </p>
          </div>

          {/* Quick Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="Search feature or type hotkey..."
              className="w-full py-2 pl-9 pr-8 text-xs bg-slate-800/90 border border-slate-700 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rsm-500 focus:border-rsm-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grid of Navigation Boxes - Compact Buttons without Subtitles */}
      <div ref={gridContainerRef} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-2.5">
        {filteredTiles.map((tile, idx) => {
          const isSelected = idx === selectedIndex;
          const Icon = tile.icon;

          return (
            <div
              key={tile.id}
              data-index={idx}
              onClick={() => onNavigate(tile.nav, tile.params)}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`p-2.5 rounded-lg border cursor-pointer transition-all flex flex-col justify-between select-none relative group ${
                isSelected
                  ? 'border-rsm-600 bg-white shadow-md ring-2 ring-rsm-600 scale-[1.02] z-10'
                  : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs hover:shadow-xs'
              }`}
            >
              {/* Top Row: Icon + Hotkey Badge */}
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <div className={`p-1.5 rounded-md border ${tile.accentColor}`}>
                  <Icon className="w-4 h-4" />
                </div>

                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold uppercase border shadow-2xs ${
                    isSelected
                      ? 'bg-rsm-600 text-white border-rsm-600'
                      : 'bg-slate-100 text-slate-700 border-slate-200 group-hover:bg-slate-200'
                  }`}
                  title={`Press [${tile.hotkey}] to open immediately`}
                >
                  {tile.hotkey}
                </span>
              </div>

              {/* Title & Nepali subtitle */}
              <div className="flex-1 min-w-0">
                <h3 className="text-xs font-bold text-slate-900 group-hover:text-rsm-700 transition-colors truncate leading-tight">
                  {tile.title}
                </h3>
                {tile.nepaliTitle && (
                  <div className="text-[10px] text-slate-400 font-medium truncate mt-0.5 leading-none">
                    {tile.nepaliTitle}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredTiles.length === 0 && (
        <div className="p-12 text-center bg-white rounded-xl border border-slate-200 shadow-2xs">
          <Search className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-bold text-slate-700">No matching menu features found.</p>
          <p className="text-xs text-slate-400 mt-1">Try searching for sales, purchase, item, account, or report.</p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="mt-3 px-3 py-1.5 text-xs font-semibold rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            Clear Search Filter
          </button>
        </div>
      )}

      {/* Keyboard Shortcuts Reference Bar at Bottom */}
      <div className="p-3 bg-slate-100 rounded-lg border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-slate-800 flex items-center gap-1">
            <Command className="w-3.5 h-3.5" />
            <span>Keyboard Shortcuts:</span>
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] font-bold">↑ ↓ ← →</kbd> Navigate Grid
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] font-bold">Enter</kbd> Launch Box
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] font-bold">Esc</kbd> Clear Search
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
          <span>Alt+S (Sales)</span>
          <span>•</span>
          <span>Alt+P (Purchase)</span>
          <span>•</span>
          <span>Alt+R (Receipts)</span>
          <span>•</span>
          <span>Alt+G (Gateway)</span>
        </div>
      </div>
    </div>
  );
};
