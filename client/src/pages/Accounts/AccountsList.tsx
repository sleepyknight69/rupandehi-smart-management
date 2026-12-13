import React, { useState, useEffect } from 'react';
import {
  Users,
  FolderTree,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Power,
  RefreshCw,
  Building2,
  Trash2,
  AlertCircle,
  AlertTriangle
} from 'lucide-react';
import { Account, AccountGroup } from '../../types';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { AccountModal } from './AccountModal';
import { AccountDetailModal } from './AccountDetailModal';
import { AccountGroupsList } from './AccountGroupsList';
import { NavItemKey } from '../../components/Sidebar';

interface AccountsListProps {
  onNavigate: (nav: NavItemKey, params?: any) => void;
  onSelectAccountForLedger?: (accountId: number) => void;
}

export const AccountsList: React.FC<AccountsListProps> = ({
  onNavigate,
  onSelectAccountForLedger
}) => {
  const { activeFiscalYear } = useAuth();
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<'accounts' | 'groups'>('accounts');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedNature, setSelectedNature] = useState<string>('');

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);

  const fetchAccounts = async () => {
    if (!activeFiscalYear) return;
    setLoading(true);
    setFetchError(null);
    try {
      let query = `/accounts?fiscalYearId=${activeFiscalYear.id}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;
      if (selectedGroup) query += `&groupId=${selectedGroup}`;
      if (selectedNature) query += `&nature=${selectedNature}`;

      const res = await api.get(query);
      if (res.success) {
        setAccounts(res.accounts || []);
      } else {
        setFetchError(res.error || 'Server error loading accounts');
      }
    } catch (err: any) {
      console.error('[RSM Accounts Fetch Error]', err);
      setFetchError(err.message || 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  };

  const fetchGroups = async () => {
    try {
      const res = await api.get('/accounts/groups');
      if (res.success) {
        setGroups(res.groups || []);
      }
    } catch {}
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [activeFiscalYear, search, selectedGroup, selectedNature]);

  const handleToggleActive = async (account: Account) => {
    try {
      await api.put(`/accounts/${account.id}`, {
        is_active: account.is_active ? 0 : 1,
        fiscalYearId: activeFiscalYear?.id
      });
      fetchAccounts();
    } catch (err: any) {
      alert(err.message || 'Failed to toggle account status.');
    }
  };

  const handleDeleteAccount = async (account: Account) => {
    const confirmed = await confirm({
      title: `Delete "${account.name}"?`,
      message:
        'If this account has any transactions (sales, purchases, vouchers, journals), it will be deactivated instead of deleted.\n\nThis action cannot be undone.',
      confirmLabel: 'Delete account',
      tone: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await api.delete(`/accounts/${account.id}`);
      if (res.success) {
        if (res.deactivated) {
          showPopupAlert(
            `Account "${account.name}" has transaction history and was deactivated instead of deleted.`,
            'Account Deactivated',
            'success'
          );
        } else {
          showPopupAlert(`Account "${account.name}" was permanently deleted.`, 'Account Deleted', 'success');
        }
        fetchAccounts();
      } else {
        showPopupAlert(res.error || 'Failed to delete account', 'Delete Failed', 'error');
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Error deleting account', 'Delete Failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Module Header & View Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Chart of Accounts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage debtors (customers), creditors (suppliers), bank, cash, and wholesale ledgers
          </p>
        </div>

        {/* View Tabs: Accounts vs Account Groups */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'accounts' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Accounts</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className={`px-3 py-1.5 font-medium rounded transition-colors flex items-center gap-1.5 ${
                activeTab === 'groups' ? 'bg-white text-rsm-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Account Groups</span>
            </button>
          </div>

          {activeTab === 'accounts' && (
            <button
              type="button"
              onClick={() => {
                if (onNavigate) {
                  onNavigate('account-add');
                } else {
                  setEditingAccount(null);
                  setModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Account</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'groups' ? (
        <AccountGroupsList />
      ) : (
        <>
          {/* Filters Bar */}
          <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by account name, code, phone, or PAN..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
              />
            </div>

            <div className="w-44">
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
              >
                <option value="">All Groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="w-36">
              <select
                value={selectedNature}
                onChange={(e) => setSelectedNature(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:ring-rsm-500 focus:border-rsm-500"
              >
                <option value="">All Natures</option>
                <option value="ASSET">Assets</option>
                <option value="LIABILITY">Liabilities</option>
                <option value="REVENUE">Revenue</option>
                <option value="EXPENSE">Expenses</option>
              </select>
            </div>

            <button
              type="button"
              onClick={fetchAccounts}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md border border-slate-300"
              title="Refresh Accounts"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Accounts Table */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2.5">Code</th>
                    <th className="px-3.5 py-2.5">Account Title</th>
                    <th className="px-3.5 py-2.5">Group</th>
                    <th className="px-3.5 py-2.5">Phone / Contact</th>
                    <th className="px-3.5 py-2.5">PAN / VAT</th>
                    <th className="px-3.5 py-2.5 text-right">Current Balance (NPR)</th>
                    <th className="px-3.5 py-2.5 text-center">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {accounts.length > 0 ? (
                    accounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3.5 py-2.5 font-mono text-slate-500">{acc.code}</td>
                        <td className="px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAccountId(acc.id);
                              setDetailModalOpen(true);
                            }}
                            className="text-left font-semibold text-slate-900 hover:text-rsm-600 transition-colors"
                          >
                            {acc.name}
                          </button>
                          {acc.alias && (
                            <div className="text-[10px] text-slate-400 font-normal">Alias: {acc.alias}</div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="inline-block text-[11px] font-medium text-slate-700">
                            {acc.group_name}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div>{acc.phone || '—'}</div>
                          {acc.contact_person && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[120px]">
                              {acc.contact_person}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                          {acc.pan_number || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold">
                          <span
                            className={
                              acc.currentBalanceType === 'DR'
                                ? 'text-blue-700'
                                : 'text-emerald-700'
                            }
                          >
                            {Number(acc.currentBalance || 0).toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2
                            })}
                          </span>{' '}
                          <span className="text-[10px] text-slate-400">{acc.currentBalanceType || 'DR'}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              acc.is_active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {acc.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAccountId(acc.id);
                              setDetailModalOpen(true);
                            }}
                            className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                            title="View Account Details & Balances"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (onNavigate) {
                                onNavigate('account-add', { accountId: acc.id });
                              } else {
                                setEditingAccount(acc);
                                setModalOpen(true);
                              }
                            }}
                            className="p-1 text-slate-500 hover:text-rsm-600 hover:bg-slate-100 rounded"
                            title="Edit Account"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {!acc.is_system && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(acc)}
                                className={`p-1 rounded ${
                                  acc.is_active
                                    ? 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                    : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={acc.is_active ? 'Deactivate Account' : 'Reactivate Account'}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(acc)}
                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                                title="Delete Account"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">
                        {loading ? 'Loading accounts...' : fetchError ? (
                          <span className="text-rose-500 font-medium not-italic">{fetchError}</span>
                        ) : 'No accounts matching current criteria.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Account Add/Edit Modal */}
      <AccountModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={fetchAccounts}
        account={editingAccount}
        groups={groups}
      />

      {/* Account Details & Balances Modal */}
      <AccountDetailModal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        accountId={selectedAccountId}
        onViewLedger={(accId) => {
          if (onSelectAccountForLedger) {
            onSelectAccountForLedger(accId);
          }
          onNavigate('reports');
        }}
      />
    </div>
  );
};
