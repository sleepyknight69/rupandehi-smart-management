import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, BusinessSettings, FiscalYear, DatePreference, BusinessMembership, MasterAdmin } from '../types';
import { api } from '../services/api';

interface SupportSessionInfo {
  businessId: string;
  businessName: string;
  reason: string;
  expiresAt: string;
}

interface AuthContextType {
  // Business Portal state
  user: User | null;
  settings: BusinessSettings | null;
  fiscalYears: FiscalYear[];
  activeFiscalYear: FiscalYear | null;
  datePreference: DatePreference;
  loading: boolean;
  memberships: BusinessMembership[];
  activeBusinessId: string;
  activeMembership: BusinessMembership | null;
  login: (token: string, user: User, settings: BusinessSettings, activeBizId?: string) => void;
  logout: () => void;
  switchBusiness: (bizId: string) => Promise<void>;
  setActiveFiscalYear: (fy: FiscalYear) => void;
  setDatePreference: (pref: DatePreference) => void;
  refreshMe: () => Promise<void>;
  updateSettings: (newSettings: BusinessSettings) => void;

  // Master Admin Portal state
  masterAdmin: MasterAdmin | null;
  masterAdminLoading: boolean;
  loginMasterAdmin: (emailOrUsername: string, password: string) => Promise<{ requiresMfa: boolean; mfaToken?: string; user?: any; token?: string; mfaCodePreview?: string }>;
  loginAsMasterAdmin: (token: string, admin: MasterAdmin) => void;
  verifyMasterAdminMfa: (mfaToken: string, code: string) => Promise<void>;
  logoutMasterAdmin: () => Promise<void>;
  refreshMasterAdmin: () => Promise<void>;

  // Master Admin Support Session state
  supportSession: SupportSessionInfo | null;
  startSupportSession: (token: string, businessId: string, businessName: string, reason: string, expiresAt: string) => void;
  endSupportSession: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Business Portal state
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [activeFiscalYear, setActiveFiscalYearState] = useState<FiscalYear | null>(null);
  const [datePreference, setDatePreferenceState] = useState<DatePreference>('BS');
  const [memberships, setMemberships] = useState<BusinessMembership[]>([]);
  const [activeBusinessId, setActiveBusinessIdState] = useState<string>(
    localStorage.getItem('rsm_active_business_id') || 'BIZ-0001'
  );
  const [loading, setLoading] = useState(true);

  // Master Admin state
  const [masterAdmin, setMasterAdmin] = useState<MasterAdmin | null>(null);
  const [masterAdminLoading, setMasterAdminLoading] = useState(true);

  // Support Session state
  const [supportSession, setSupportSession] = useState<SupportSessionInfo | null>(() => {
    const raw = localStorage.getItem('rsm_support_info');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (new Date(parsed.expiresAt) > new Date()) return parsed;
      } catch {}
    }
    return null;
  });

  const fetchMe = async () => {
    const token = localStorage.getItem('rsm_token');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const data = await api.get('/auth/me');
      if (data.success) {
        setUser(data.user);
        setSettings(data.settings);
        setFiscalYears(data.fiscalYears || []);
        setMemberships(data.memberships || []);

        const currentActiveBiz = data.activeBusinessId || localStorage.getItem('rsm_active_business_id') || 'BIZ-0001';
        setActiveBusinessIdState(currentActiveBiz);
        localStorage.setItem('rsm_active_business_id', currentActiveBiz);

        // Retrieve preferred fiscal year or default to current calendar open year
        const savedFyId = localStorage.getItem('rsm_active_fy');
        let selectedFy: FiscalYear | undefined;
        if (savedFyId) {
          selectedFy = data.fiscalYears?.find((fy: FiscalYear) => fy.id === parseInt(savedFyId, 10));
        }

        const todayStr = new Date().toISOString().slice(0, 10);
        const currentCalendarFy = data.fiscalYears?.find(
          (fy: FiscalYear) => todayStr >= fy.start_date_ad && todayStr <= fy.end_date_ad && !fy.is_closed
        );

        if (!selectedFy) {
          selectedFy = currentCalendarFy || data.fiscalYears?.[0];
        } else if (selectedFy.is_closed && currentCalendarFy) {
          selectedFy = currentCalendarFy;
        }

        if (selectedFy) {
          setActiveFiscalYearState(selectedFy);
        }

        const savedPref = (localStorage.getItem('rsm_date_pref') || data.settings?.date_preference || 'BS') as DatePreference;
        setDatePreferenceState(savedPref);
      }
    } catch {
      localStorage.removeItem('rsm_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchMasterAdminMe = async () => {
    const mToken = localStorage.getItem('rsm_master_admin_token');
    if (!mToken) {
      setMasterAdminLoading(false);
      return;
    }

    try {
      const res = await api.get('/master/auth/me');
      const adminData = res?.masterAdmin || res?.admin;
      if (res.success && adminData) {
        setMasterAdmin(adminData);
      } else {
        localStorage.removeItem('rsm_master_admin_token');
        setMasterAdmin(null);
      }
    } catch {
      localStorage.removeItem('rsm_master_admin_token');
      setMasterAdmin(null);
    } finally {
      setMasterAdminLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
    fetchMasterAdminMe();

    const handleUnauthorized = () => {
      setUser(null);
    };
    const handleMasterUnauthorized = () => {
      setMasterAdmin(null);
    };

    window.addEventListener('rsm_unauthorized', handleUnauthorized);
    window.addEventListener('rsm_master_unauthorized', handleMasterUnauthorized);

    const heartbeat = setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 4 * 60 * 1000);

    return () => {
      window.removeEventListener('rsm_unauthorized', handleUnauthorized);
      window.removeEventListener('rsm_master_unauthorized', handleMasterUnauthorized);
      clearInterval(heartbeat);
    };
  }, []);

  const login = (token: string, newUser: User, newSettings: BusinessSettings, activeBizId?: string) => {
    localStorage.setItem('rsm_token', token);
    if (activeBizId) {
      localStorage.setItem('rsm_active_business_id', activeBizId);
      setActiveBusinessIdState(activeBizId);
    }
    setUser(newUser);
    setSettings(newSettings);
    fetchMe();
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {}
    localStorage.removeItem('rsm_token');
    setUser(null);
  };

  const switchBusiness = async (bizId: string) => {
    localStorage.setItem('rsm_active_business_id', bizId);
    setActiveBusinessIdState(bizId);
    setLoading(true);
    await fetchMe();
  };

  const setActiveFiscalYear = (fy: FiscalYear) => {
    setActiveFiscalYearState(fy);
    localStorage.setItem('rsm_active_fy', String(fy.id));
  };

  const setDatePreference = (pref: DatePreference) => {
    setDatePreferenceState(pref);
    localStorage.setItem('rsm_date_pref', pref);
  };

  const updateSettings = (newSettings: BusinessSettings) => {
    setSettings(newSettings);
  };

  // Master Admin authentication methods
  const loginMasterAdmin = async (emailOrUsername: string, password: string) => {
    const res = await api.post('/master/auth/login', {
      emailOrUsername,
      username: emailOrUsername,
      password
    });
    if (!res.requiresMfa && res.token) {
      localStorage.setItem('rsm_master_admin_token', res.token);
      setMasterAdmin(res.admin || res.user);
    }
    return res;
  };

  const verifyMasterAdminMfa = async (mfaToken: string, code: string) => {
    const res = await api.post('/master/auth/verify-mfa', { mfaToken, code });
    if (res.token) {
      localStorage.setItem('rsm_master_admin_token', res.token);
      setMasterAdmin(res.admin || res.masterAdmin);
    }
  };

  const loginAsMasterAdmin = (token: string, admin: MasterAdmin) => {
    localStorage.setItem('rsm_master_admin_token', token);
    localStorage.setItem('rsm_portal_mode', 'MASTER');
    setMasterAdmin(admin);
  };

  const logoutMasterAdmin = async () => {
    try {
      await api.post('/master/auth/logout');
    } catch {}
    localStorage.removeItem('rsm_master_admin_token');
    localStorage.removeItem('rsm_portal_mode');
    setMasterAdmin(null);
  };

  // Support Session methods
  const startSupportSession = (token: string, businessId: string, businessName: string, reason: string, expiresAt: string) => {
    const sessionInfo: SupportSessionInfo = { businessId, businessName, reason, expiresAt };
    localStorage.setItem('rsm_support_token', token);
    localStorage.setItem('rsm_support_info', JSON.stringify(sessionInfo));
    localStorage.setItem('rsm_active_business_id', businessId);
    setActiveBusinessIdState(businessId);
    setSupportSession(sessionInfo);
    fetchMe();
  };

  const endSupportSession = () => {
    localStorage.removeItem('rsm_support_token');
    localStorage.removeItem('rsm_support_info');
    setSupportSession(null);
    fetchMe();
  };

  const activeMembership = memberships.find(m => m.business_id === activeBusinessId) || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        fiscalYears,
        activeFiscalYear,
        datePreference,
        loading,
        memberships,
        activeBusinessId,
        activeMembership,
        login,
        logout,
        switchBusiness,
        setActiveFiscalYear,
        setDatePreference,
        refreshMe: fetchMe,
        updateSettings,

        masterAdmin,
        masterAdminLoading,
        loginMasterAdmin,
        loginAsMasterAdmin,
        verifyMasterAdminMfa,
        logoutMasterAdmin,
        refreshMasterAdmin: fetchMasterAdminMe,

        supportSession,
        startSupportSession,
        endSupportSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
