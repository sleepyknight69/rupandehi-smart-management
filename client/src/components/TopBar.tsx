import React, { useState, useEffect } from 'react';
import {
  Menu,
  Calendar,
  Lock,
  ChevronDown,
  User as UserIcon,
  LogOut,
  KeyRound,
  ShieldAlert,
  Bell,
  Banknote,
  ArrowRight,
  Command,
  Type,
  Search,
  Building2,
  LifeBuoy,
  ShieldCheck,
  Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FiscalYear } from '../types';
import { Modal } from './Modal';
import { api } from '../services/api';
import { getStoredFontSize, applyFontSize, FontSizeKey } from '../utils/fontSize';

interface TopBarProps {
  onToggleMobileSidebar: () => void;
  onNavigate?: (nav: any) => void;
  onOpenSearch?: () => void;
  onOpenMasterPortal?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleMobileSidebar,
  onNavigate = () => {},
  onOpenSearch,
  onOpenMasterPortal
}) => {
  const {
    user,
    settings,
    fiscalYears,
    activeFiscalYear,
    setActiveFiscalYear,
    datePreference,
    setDatePreference,
    memberships,
    activeBusinessId,
    switchBusiness,
    supportSession,
    endSupportSession,
    logout
  } = useAuth();

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [fyDropdownOpen, setFyDropdownOpen] = useState(false);
  const [bizDropdownOpen, setBizDropdownOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  // Reminders Bell Dropdown
  const [remindersDropdownOpen, setRemindersDropdownOpen] = useState(false);
  const [pendingRemindersCount, setPendingRemindersCount] = useState(0);
  const [dueTodayList, setDueTodayList] = useState<any[]>([]);

  // Change Password Form State
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [submittingPwd, setSubmittingPwd] = useState(false);
  const [, setFontTicker] = useState(0);

  const fetchRemindersDue = async () => {
    try {
      const res = await api.get('/calendar/reminders/due');
      if (res.success) {
        setPendingRemindersCount(res.totalPendingCount || 0);
        setDueTodayList(res.dueToday || []);
      }
    } catch {}
  };

  useEffect(() => {
    fetchRemindersDue();
    const interval = setInterval(fetchRemindersDue, 60000); // 1 min poll
    return () => clearInterval(interval);
  }, [activeFiscalYear]);

  const handleFiscalYearSelect = (fy: FiscalYear) => {
    setActiveFiscalYear(fy);
    setFyDropdownOpen(false);
  };

  const handleDatePrefToggle = () => {
    setDatePreference(datePreference === 'BS' ? 'AD' : 'BS');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);

    if (newPassword.length < 8) {
      setPwdError('New password must be at least 8 characters long');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwdError('New password confirmation does not match');
      return;
    }

    setSubmittingPwd(true);
    try {
      const res = await api.post('/auth/change-password', {
        oldPassword,
        newPassword
      });
      if (res.success) {
        setPwdSuccess('Password changed successfully');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setChangePasswordOpen(false);
          setPwdSuccess(null);
        }, 1500);
      } else {
        setPwdError(res.message || 'Failed to update password');
      }
    } catch (err: any) {
      setPwdError(err.message || 'Error updating password');
    } finally {
      setSubmittingPwd(false);
    }
  };

  return (
    <>
      {/* 0. Support Access Session Notice Banner */}
      {supportSession && (
        <div className="bg-amber-800 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md no-print">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-300 animate-ping shrink-0" />
            <span className="truncate">
              SUPPORT ACCESS SESSION: Viewing <strong>{supportSession.businessName}</strong> ({supportSession.businessId}) &bull; Reason: &quot;{supportSession.reason}&quot; &bull; All activity is recorded in platform audit logs.
            </span>
          </div>
          <button
            type="button"
            onClick={endSupportSession}
            className="ml-4 px-2.5 py-1 bg-white text-amber-900 hover:bg-amber-100 rounded text-xs font-bold shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            Exit Support Session
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-4 md:px-6 flex items-center justify-between no-print gap-2">
        {/* Left Side: Mobile toggle + Business Title & Multi-Business Switcher */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="md:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md shrink-0"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm md:text-base font-semibold text-slate-900 leading-tight truncate">
                {settings?.business_name || 'My Business'}
              </h1>

              {/* Multi-Business Selector Dropdown */}
              {memberships.length > 1 && (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setBizDropdownOpen(!bizDropdownOpen)}
                    className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
                    title="Switch Business"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {bizDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setBizDropdownOpen(false)}
                      />
                      <div className="absolute left-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-md shadow-xl py-1 z-40">
                        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          Your Businesses ({memberships.length})
                        </div>
                        {memberships.map((m) => {
                          const isCurrent = m.business_id === activeBusinessId;
                          return (
                            <button
                              key={m.business_id}
                              type="button"
                              onClick={() => {
                                setBizDropdownOpen(false);
                                switchBusiness(m.business_id);
                              }}
                              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 ${
                                isCurrent ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700'
                              }`}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="truncate">{m.business_name || m.business_id}</div>
                                <div className="text-[10px] text-slate-400 font-mono">{m.business_id} • {m.role}</div>
                              </div>
                              {isCurrent && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              {settings?.business_type || 'Commercial Enterprise'} {settings?.address ? `• ${settings.address}` : ''}
            </p>
          </div>
        </div>

        {/* Right Side: Fiscal Year Switcher + Date Pref + Reminders Bell + User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          {/* Support Desk Quick Button */}
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
            title="Open Business Support Desk"
          >
            <LifeBuoy className="w-3.5 h-3.5 text-blue-600" />
            <span>Support</span>
          </button>

          {/* Fiscal Year Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFyDropdownOpen(!fyDropdownOpen)}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors"
              title="Current Active Fiscal Year"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden sm:inline">FY: {activeFiscalYear ? activeFiscalYear.name : 'Select FY'}</span>
              <span className="inline sm:hidden font-mono text-[11px]">{activeFiscalYear ? activeFiscalYear.name.split(' ')[0] : 'FY'}</span>
              {activeFiscalYear?.is_closed ? (
                <span className="px-1.5 py-0.2 rounded text-[10px] bg-amber-100 text-amber-800 border border-amber-300 hidden sm:inline">
                  Closed
                </span>
              ) : (
                <span className="px-1.5 py-0.2 rounded text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 hidden sm:inline">
                  Open
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-0.5 shrink-0" />
            </button>

            {fyDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setFyDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-40">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    Switch Fiscal Year
                  </div>
                  {fiscalYears.map((fy) => (
                    <button
                      key={fy.id}
                      type="button"
                      onClick={() => handleFiscalYearSelect(fy)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 ${
                        activeFiscalYear?.id === fy.id ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700'
                      }`}
                    >
                      <div>
                        <div>{fy.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {fy.start_date_bs} to {fy.end_date_bs}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          fy.is_closed ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {fy.is_closed ? 'Closed' : 'Active'}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Universal Feature Search Button */}
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs transition-colors cursor-pointer"
              title="Search Features, Vouchers & Masters (Alt+K / Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.2 text-[10px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-300 rounded">
                Alt+K
              </kbd>
            </button>
          )}

          {/* Date Preference Switcher Button */}
          <button
            type="button"
            onClick={handleDatePrefToggle}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs cursor-pointer"
            title={`Active display format: ${datePreference}. Click to toggle.`}
          >
            <span className="text-slate-400 text-[10px] hidden sm:inline">Calendar:</span>
            <span className="font-mono text-blue-600 font-bold">{datePreference}</span>
          </button>

          {/* Font Size Quick Switcher */}
          <button
            type="button"
            onClick={() => {
              const current = getStoredFontSize();
              const cycle: FontSizeKey[] = ['compact', 'normal', 'large', 'xlarge'];
              const nextIdx = (cycle.indexOf(current) + 1) % cycle.length;
              applyFontSize(cycle[nextIdx]);
              setFontTicker((prev) => prev + 1);
            }}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs cursor-pointer"
            title="Cycle UI font size (Compact -> Standard -> Large -> Extra Large)"
          >
            <Type className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-400 text-[10px] hidden md:inline">Font:</span>
            <span className="font-mono text-blue-600 capitalize text-[11px]">{getStoredFontSize()}</span>
          </button>

          {/* Cheque & Reminder Bell with Badge */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setRemindersDropdownOpen(!remindersDropdownOpen)}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
              title="Cheques & Calendar Reminders"
            >
              <Bell className="w-4 h-4" />
              {pendingRemindersCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white ring-2 ring-white">
                  {pendingRemindersCount}
                </span>
              )}
            </button>

            {remindersDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setRemindersDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-40">
                  <div className="px-3 py-1 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Banknote className="w-4 h-4 text-amber-600" />
                      <span>Cheque Reminders</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRemindersDropdownOpen(false);
                        onNavigate('calendar');
                      }}
                      className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold"
                    >
                      Calendar &rarr;
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {dueTodayList.length > 0 ? (
                      dueTodayList.map((chq: any) => (
                        <div key={chq.id} className="p-2.5 hover:bg-slate-50 transition-colors">
                          <div className="font-semibold text-slate-900 truncate">{chq.title}</div>
                          <div className="text-[11px] text-slate-500 font-mono flex justify-between mt-0.5">
                            <span>Cheque: #{chq.cheque_number || 'N/A'}</span>
                            <span className="font-bold text-slate-800">NPR {(chq.amount || 0).toLocaleString()}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-4 text-center text-xs text-slate-400 italic">
                        {pendingRemindersCount > 0
                          ? `${pendingRemindersCount} cheques pending in calendar.`
                          : 'No cheques due today.'}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 px-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setRemindersDropdownOpen(false);
                        onNavigate('calendar');
                      }}
                      className="w-full py-1.5 text-center text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded"
                    >
                      Open Full Cheques Calendar
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* User Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors"
            >
              <UserIcon className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline font-medium">{user?.username || 'User'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {userDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setUserDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-40">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">{user?.username}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email || 'Authorized Staff'}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      onNavigate('support');
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <LifeBuoy className="w-3.5 h-3.5 text-blue-600" />
                    <span>Support Desk</span>
                  </button>

                  {onOpenMasterPortal && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        onOpenMasterPortal();
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                      <span>Platform Operator Portal</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      setChangePasswordOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                    <span>Change Password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      logout();
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 border-t border-slate-100"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Change Password Modal */}
      <Modal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        title="Change Admin Password"
        subtitle="Ensure high security for Rupandehi Smart Management accounts"
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          {pwdError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pwdError}</span>
            </div>
          )}
          {pwdSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 rounded-md">
              {pwdSuccess}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Current Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              New Password (min 8 chars) <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Confirm New Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setChangePasswordOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPwd}
              className="px-4 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors disabled:opacity-50"
            >
              {submittingPwd ? 'Saving...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
