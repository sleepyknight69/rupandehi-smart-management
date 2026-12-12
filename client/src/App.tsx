import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';
import { Layout } from './components/Layout';
import { NavItemKey } from './components/Sidebar';

import { MasterGateway } from './pages/Gateway/MasterGateway';
import { Overview } from './pages/Overview';
import { AccountsList } from './pages/Accounts/AccountsList';
import { AccountEntryPage } from './pages/Accounts/AccountEntryPage';
import { AccountGroupEntryPage } from './pages/Accounts/AccountGroupEntryPage';
import { ItemsList } from './pages/Items/ItemsList';
import { ItemEntryPage } from './pages/Items/ItemEntryPage';
import { ItemGroupEntryPage } from './pages/Items/ItemGroupEntryPage';
import { SalesList } from './pages/Sales/SalesList';
import { SalesEntry } from './pages/Sales/SalesEntry';
import { SalesReturnEntry } from './pages/Sales/SalesReturnEntry';
import { SalesReturnsList } from './pages/Sales/SalesReturnsList';
import { SalesConfirmationHub } from './pages/SalesConfirmation/SalesConfirmationHub';
import { PurchasesList } from './pages/Purchases/PurchasesList';
import { PurchaseEntry } from './pages/Purchases/PurchaseEntry';
import { PurchaseReturnEntry } from './pages/Purchases/PurchaseReturnEntry';
import { PaymentsList } from './pages/Payments/PaymentsList';
import { ReceiptsList } from './pages/Receipts/ReceiptsList';
import { FinancialNotesList } from './pages/FinancialNotes/FinancialNotesList';
import { CalendarView } from './pages/Calendar/CalendarView';
import { ReportsHub } from './pages/Reports/ReportsHub';
import { SettingsHub } from './pages/Settings/SettingsHub';
import { DocumentsView } from './pages/Documents/DocumentsView';
import { GlobalAlertModal } from './components/GlobalAlertModal';
import { MasterPortalRoot } from './pages/MasterAdmin/MasterPortalRoot';
import { BusinessSupportHub } from './pages/Support/BusinessSupportHub';
import { AIAssistantPage } from './pages/AIAssistant/AIAssistantPage';

export const App: React.FC = () => {
  const { user, masterAdmin, settings, loading, masterAdminLoading } = useAuth();
  const [portalMode, setPortalModeState] = useState<'BUSINESS' | 'MASTER'>(() => {
    const saved = localStorage.getItem('rsm_portal_mode');
    if (saved === 'MASTER' || saved === 'BUSINESS') return saved;
    if (localStorage.getItem('rsm_master_admin_token')) return 'MASTER';
    return window.location.hash.includes('master') || window.location.pathname.startsWith('/master')
      ? 'MASTER'
      : 'BUSINESS';
  });

  const setPortalMode = (mode: 'BUSINESS' | 'MASTER') => {
    localStorage.setItem('rsm_portal_mode', mode);
    setPortalModeState(mode);
  };

  const [currentNav, setCurrentNav] = useState<NavItemKey>('overview');
  const [navParams, setNavParams] = useState<any>({});
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState<number | null>(null);
  const [serverConnecting, setServerConnecting] = useState(false);

  React.useEffect(() => {
    const handleConnecting = () => setServerConnecting(true);
    const handleConnected = () => setServerConnecting(false);

    window.addEventListener('rsm_server_connecting', handleConnecting);
    window.addEventListener('rsm_server_connected', handleConnected);

    return () => {
      window.removeEventListener('rsm_server_connecting', handleConnecting);
      window.removeEventListener('rsm_server_connected', handleConnected);
    };
  }, []);

  const handleNavigate = (nav: NavItemKey, params?: any) => {
    setCurrentNav(nav);
    setNavParams(params || {});
  };

  // Splash Loading
  const hasMasterToken = Boolean(localStorage.getItem('rsm_master_admin_token'));
  const hasUserToken = Boolean(localStorage.getItem('rsm_token'));
  const isResolvingAuth = (hasUserToken && loading) || (hasMasterToken && masterAdminLoading) || (loading && masterAdminLoading);

  if (isResolvingAuth) {
    const isMasterStyle = hasMasterToken || portalMode === 'MASTER';
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-4 ${isMasterStyle ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-800'}`}>
        <img
          src="/logo.png"
          alt="RSM Logo"
          className="w-16 h-16 object-contain mb-3 animate-pulse"
        />
        <h2 className={`text-base font-bold ${isMasterStyle ? 'text-white' : 'text-slate-800'}`}>Rupandehi Smart Management</h2>
        <p className={`text-xs mt-1 ${isMasterStyle ? 'text-slate-400' : 'text-slate-500'}`}>
          {isMasterStyle ? 'Verifying operator session...' : 'Starting wholesale system...'}
        </p>
      </div>
    );
  }

  // Master Admin Portal Route (Active Master Admin Session)
  if (masterAdmin && (!user || portalMode === 'MASTER')) {
    return (
      <>
        <GlobalAlertModal />
        <MasterPortalRoot
          onExitToPortal={() => {
            setPortalMode('BUSINESS');
          }}
          onNavigateToBusinessPortalSupport={(bizId) => {
            setPortalMode('BUSINESS');
            setCurrentNav('overview');
          }}
        />
      </>
    );
  }

  // Not Authenticated
  if (!user && !masterAdmin) {
    return (
      <>
        {serverConnecting && (
          <div className="bg-amber-600 text-white text-xs font-medium py-1.5 px-4 text-center sticky top-0 z-50 flex items-center justify-center gap-2 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>Connecting to cloud server... Cloud instance is waking up, retrying automatically.</span>
          </div>
        )}
        <GlobalAlertModal />
        <Login
          onLoginSuccess={(mode) => setPortalMode(mode)}
        />
      </>
    );
  }

  // Main Authenticated Application Layout
  return (
    <>
      {serverConnecting && (
        <div className="bg-amber-600 text-white text-xs font-medium py-1.5 px-4 text-center sticky top-0 z-50 flex items-center justify-center gap-2 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-white animate-ping" />
          <span>Connecting to cloud server... Cloud instance is waking up, retrying automatically.</span>
        </div>
      )}
      <GlobalAlertModal />
      <Layout
        currentNav={currentNav}
        onNavigate={handleNavigate}
        onOpenMasterPortal={() => setPortalMode('MASTER')}
      >
      {/* 0. Master Gateway */}
      {currentNav === 'gateway' && (
        <MasterGateway onNavigate={handleNavigate} />
      )}

      {/* 1. Dashboard Overview */}
      {currentNav === 'overview' && (
        <Overview onNavigate={handleNavigate} />
      )}

      {/* 2. Accounts & Ledger */}
      {currentNav === 'accounts' && (
        <AccountsList
          onNavigate={handleNavigate}
          onSelectAccountForLedger={(accId) => {
            setSelectedLedgerAccountId(accId);
            handleNavigate('reports');
          }}
        />
      )}

      {/* Dedicated Full Page Account Add / Edit */}
      {currentNav === 'account-add' && (
        <AccountEntryPage
          accountId={navParams.accountId || null}
          onNavigate={handleNavigate}
        />
      )}

      {/* Dedicated Full Page Account Group Add */}
      {currentNav === 'account-group-add' && (
        <AccountGroupEntryPage onNavigate={handleNavigate} />
      )}

      {/* 3. Items & Inventory */}
      {currentNav === 'items' && (
        <ItemsList onNavigate={handleNavigate} />
      )}

      {/* Dedicated Full Page Item Add / Edit */}
      {currentNav === 'item-add' && (
        <ItemEntryPage
          itemId={navParams.itemId || null}
          onNavigate={handleNavigate}
        />
      )}

      {/* Dedicated Full Page Item Group Add */}
      {currentNav === 'item-group-add' && (
        <ItemGroupEntryPage onNavigate={handleNavigate} />
      )}

      {/* 4. Sales Suite (Add, Modify/Edit, List, Returns) */}
      {currentNav === 'sales-add' && (
        <SalesEntry mode="add" onNavigate={handleNavigate} />
      )}

      {currentNav === 'sales-edit' && (
        <SalesEntry
          mode="edit"
          editInvoiceId={navParams.invoiceId || null}
          onNavigate={handleNavigate}
        />
      )}

      {(currentNav === 'sales' || currentNav === 'sales-list') && (
        <SalesList onNavigate={handleNavigate} />
      )}

      {currentNav === 'returns-sales-add' && (
        <SalesReturnEntry onNavigate={handleNavigate} />
      )}

      {currentNav === 'returns-sales-list' && (
        <SalesReturnsList onNavigate={handleNavigate} />
      )}

      {/* Sales Confirmation (Transaction & Balance Audit Letters) */}
      {currentNav === 'sales-confirmation' && (
        <SalesConfirmationHub onNavigate={handleNavigate} />
      )}

      {/* 5. Purchases Suite (Add, Modify/Edit, List, Returns) */}
      {currentNav === 'purchases-add' && (
        <PurchaseEntry mode="add" onNavigate={handleNavigate} />
      )}

      {currentNav === 'purchases-edit' && (
        <PurchaseEntry
          mode="edit"
          editPurchaseId={navParams.purchaseId || null}
          onNavigate={handleNavigate}
        />
      )}

      {(currentNav === 'purchases' || currentNav === 'purchases-list') && (
        <PurchasesList onNavigate={handleNavigate} />
      )}

      {currentNav === 'returns-purchases-add' && (
        <PurchaseReturnEntry onNavigate={handleNavigate} />
      )}

      {currentNav === 'returns-purchases-list' && (
        <PurchasesList onNavigate={handleNavigate} initialTab="returns" />
      )}

      {/* 6. Cheques & BS/AD Calendar */}
      {currentNav === 'calendar' && (
        <CalendarView onNavigate={handleNavigate} />
      )}

      {/* 7. Receipts (Inward Collections) */}
      {currentNav === 'receipts-add' && (
        <ReceiptsList onNavigate={handleNavigate} initialOpenAdd={true} />
      )}

      {(currentNav === 'receipts' || currentNav === 'receipts-list') && (
        <ReceiptsList onNavigate={handleNavigate} />
      )}

      {/* 8. Payments (Outward Disbursements) */}
      {currentNav === 'payments-add' && (
        <PaymentsList onNavigate={handleNavigate} initialOpenAdd={true} />
      )}

      {(currentNav === 'payments' || currentNav === 'payments-list') && (
        <PaymentsList onNavigate={handleNavigate} />
      )}

      {/* Financial Notes (Debit & Credit Notes) */}
      {currentNav === 'financial-notes' && (
        <FinancialNotesList onNavigate={handleNavigate} />
      )}

      {/* 9. Financial & Tax Reports Hub */}
      {currentNav === 'reports' && (
        <ReportsHub initialAccountId={selectedLedgerAccountId} />
      )}

      {/* 10. System Settings */}
      {currentNav === 'settings' && (
        <SettingsHub />
      )}

      {/* 11. Business Documents Vault */}
      {currentNav === 'documents' && (
        <DocumentsView onNavigate={handleNavigate} />
      )}

      {/* 12. Business Support Desk */}
      {currentNav === 'support' && (
        <BusinessSupportHub />
      )}

      {/* 13. AI Assistant */}
      {currentNav === 'ai-assistant' && (
        <AIAssistantPage />
      )}
    </Layout>
    </>
  );
};

export default App;
