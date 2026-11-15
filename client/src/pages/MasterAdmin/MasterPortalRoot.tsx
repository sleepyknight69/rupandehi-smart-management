import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { MasterLogin } from './MasterLogin';
import { MasterAdminLayout, MasterNavKey } from './MasterAdminLayout';
import { MasterDashboard } from './MasterDashboard';
import { MasterBusinessesList } from './MasterBusinessesList';
import { MasterBusinessDetail } from './MasterBusinessDetail';
import { MasterBackups } from './MasterBackups';
import { MasterAnnouncements } from './MasterAnnouncements';
import { MasterMessages } from './MasterMessages';
import { MasterSettings } from './MasterSettings';

interface MasterPortalRootProps {
  onExitToPortal: () => void;
  onNavigateToBusinessPortalSupport?: (bizId: string) => void;
}

export const MasterPortalRoot: React.FC<MasterPortalRootProps> = ({
  onExitToPortal,
  onNavigateToBusinessPortalSupport
}) => {
  const { masterAdmin, masterAdminLoading } = useAuth();
  const [currentNav, setCurrentNav] = useState<MasterNavKey>('dashboard');
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);

  if (masterAdminLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-white">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-slate-400">Verifying Master Admin Authorization...</p>
      </div>
    );
  }

  if (!masterAdmin) {
    return (
      <MasterLogin
        onSuccess={() => setCurrentNav('dashboard')}
        onBackToPortal={onExitToPortal}
      />
    );
  }

  const handleNavigate = (nav: MasterNavKey, params?: any) => {
    setCurrentNav(nav);
    if (params?.businessId) {
      setSelectedBusinessId(params.businessId);
    }
  };

  return (
    <MasterAdminLayout
      currentNav={currentNav}
      onNavigate={handleNavigate}
      onExitToPortal={onExitToPortal}
    >
      {currentNav === 'dashboard' && (
        <MasterDashboard onNavigate={handleNavigate} />
      )}

      {currentNav === 'businesses' && (
        <MasterBusinessesList onNavigate={handleNavigate} />
      )}

      {currentNav === 'business-detail' && selectedBusinessId && (
        <MasterBusinessDetail
          businessId={selectedBusinessId}
          onBack={() => setCurrentNav('businesses')}
          onNavigateToSupport={(bizId) => {
            if (onNavigateToBusinessPortalSupport) {
              onNavigateToBusinessPortalSupport(bizId);
            } else {
              onExitToPortal();
            }
          }}
        />
      )}

      {currentNav === 'backups' && (
        <MasterBackups />
      )}

      {currentNav === 'announcements' && (
        <MasterAnnouncements />
      )}

      {currentNav === 'messages' && (
        <MasterMessages />
      )}

      {currentNav === 'settings' && (
        <MasterSettings />
      )}
    </MasterAdminLayout>
  );
};
