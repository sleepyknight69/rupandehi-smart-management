import React, { useState, useEffect } from 'react';
import { Sidebar, NavItemKey } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';
import { MobileBottomNav } from './MobileBottomNav';
import { AnnouncementsBanner } from './AnnouncementsBanner';
import { AIAssistantButton } from './AIAssistantButton';

interface LayoutProps {
  currentNav: NavItemKey;
  onNavigate: (nav: NavItemKey, params?: any) => void;
  onOpenMasterPortal?: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ currentNav, onNavigate, onOpenMasterPortal, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchPaletteOpen, setSearchPaletteOpen] = useState(false);

  // Global hotkeys for rapid ERP navigation (Alt+K for search, Alt+S, Alt+P, etc.)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // A modal confirmation owns the keyboard while it is open.
      if (document.body.dataset.rsmConfirmOpen === 'true') return;

      // Alt+K or Ctrl+K / Cmd+K triggers universal feature search palette
      if ((e.altKey && e.key.toLowerCase() === 'k') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setSearchPaletteOpen((prev) => !prev);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 's') {
          e.preventDefault();
          onNavigate('sales-add');
        } else if (key === 'p') {
          e.preventDefault();
          onNavigate('purchases-add');
        } else if (key === 'r') {
          e.preventDefault();
          onNavigate('receipts-add');
        } else if (key === 'y') {
          e.preventDefault();
          onNavigate('payments-add');
        } else if (key === 'c') {
          e.preventDefault();
          onNavigate('calendar');
        } else if (key === 'n') {
          e.preventDefault();
          onNavigate('financial-notes');
        } else if (key === 'd') {
          e.preventDefault();
          onNavigate('overview');
        } else if (key === 'g') {
          e.preventDefault();
          onNavigate('gateway');
        }
      } else if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        if (searchPaletteOpen) {
          e.preventDefault();
          setSearchPaletteOpen(false);
          return;
        }
        // Global Esc step-back to Gateway if not already on Gateway and no modal is capturing it
        const hasOpenModal = Boolean(document.querySelector('[role="dialog"], [role="listbox"]'));
        if (!hasOpenModal && currentNav !== 'gateway') {
          e.preventDefault();
          onNavigate('gateway');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNavigate, searchPaletteOpen, currentNav]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Universal Search Command Palette */}
      <CommandPalette
        isOpen={searchPaletteOpen}
        onClose={() => setSearchPaletteOpen(false)}
        onNavigate={onNavigate}
      />

      {/* Sidebar Navigation */}
      <Sidebar
        currentNav={currentNav}
        onNavigate={onNavigate}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Content Area */}
      <div className="md:pl-72 flex flex-col flex-1 min-w-0">
        <TopBar
          onToggleMobileSidebar={() => setMobileOpen(true)}
          onNavigate={onNavigate}
          onOpenSearch={() => setSearchPaletteOpen(true)}
          onOpenMasterPortal={onOpenMasterPortal}
        />

        <main className="flex-1 p-3 sm:p-4 md:p-6 max-w-7xl w-full mx-auto pb-20 md:pb-6">
          <AnnouncementsBanner />
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentNav={currentNav}
        onNavigate={onNavigate}
        onOpenSidebar={() => setMobileOpen(true)}
      />

      {/* AI Assistant Floating Button (hidden on the dedicated AI page) */}
      {currentNav !== 'ai-assistant' && <AIAssistantButton />}
    </div>
  );
};
