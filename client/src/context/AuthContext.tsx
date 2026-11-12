import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, BusinessSettings, FiscalYear, DatePreference } from '../types';
import { api } from '../services/api';

interface AuthContextType {
  user: User | null;
  settings: BusinessSettings | null;
  fiscalYears: FiscalYear[];
  activeFiscalYear: FiscalYear | null;
  datePreference: DatePreference;
  loading: boolean;
  login: (token: string, user: User, settings: BusinessSettings) => void;
  logout: () => void;
  setActiveFiscalYear: (fy: FiscalYear) => void;
  setDatePreference: (pref: DatePreference) => void;
  refreshMe: () => Promise<void>;
  updateSettings: (newSettings: BusinessSettings) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [activeFiscalYear, setActiveFiscalYearState] = useState<FiscalYear | null>(null);
  const [datePreference, setDatePreferenceState] = useState<DatePreference>('BS');
  const [loading, setLoading] = useState(true);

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

        // Retrieve preferred fiscal year or default to current calendar open year
        const savedFyId = localStorage.getItem('rsm_active_fy');
        let selectedFy: FiscalYear | undefined;
        if (savedFyId) {
          selectedFy = data.fiscalYears?.find((fy: FiscalYear) => fy.id === parseInt(savedFyId, 10));
        }

        const todayStr = new Date().toISOString().slice(0, 10);
        const currentCalendarFy = data.fiscalYears?.find((fy: FiscalYear) => todayStr >= fy.start_date_ad && todayStr <= fy.end_date_ad && !fy.is_closed);

        if (!selectedFy) {
          selectedFy = currentCalendarFy || data.fiscalYears?.[0];
        } else if (selectedFy.is_closed && currentCalendarFy) {
          // If saved was closed, upgrade to current open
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

  useEffect(() => {
    fetchMe();

    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('rsm_unauthorized', handleUnauthorized);

    // Keep-alive heartbeat: ping /api/health every 4 minutes so Render never spins down while tab is open
    const heartbeat = setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 4 * 60 * 1000);

    return () => {
      window.removeEventListener('rsm_unauthorized', handleUnauthorized);
      clearInterval(heartbeat);
    };
  }, []);

  const login = (token: string, newUser: User, newSettings: BusinessSettings) => {
    localStorage.setItem('rsm_token', token);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        fiscalYears,
        activeFiscalYear,
        datePreference,
        loading,
        login,
        logout,
        setActiveFiscalYear,
        setDatePreference,
        refreshMe: fetchMe,
        updateSettings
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
