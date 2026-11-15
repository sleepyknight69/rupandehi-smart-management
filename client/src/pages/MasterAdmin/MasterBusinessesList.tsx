import React, { useState, useEffect } from 'react';
import {
  Building2,
  Search,
  Plus,
  Filter,
  Users,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  Archive,
  RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import { Business } from '../../types';
import { Modal } from '../../components/Modal';

interface MasterBusinessesListProps {
  onNavigate: (nav: any, params?: any) => void;
}

export const MasterBusinessesList: React.FC<MasterBusinessesListProps> = ({ onNavigate }) => {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Add Business Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Wholesale Books & Stationery');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [currency, setCurrency] = useState('NPR');
  const [timezone, setTimezone] = useState('Asia/Kathmandu');
  const [datePreference, setDatePreference] = useState<'BS' | 'AD'>('BS');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdInviteToken, setCreatedInviteToken] = useState<string | null>(null);

  const fetchBusinesses = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: '20',
        search: search.trim(),
        status: statusFilter === 'ALL' ? '' : statusFilter,
        type: typeFilter === 'ALL' ? '' : typeFilter,
        businessType: typeFilter === 'ALL' ? '' : typeFilter
      });
      const res = await api.get(`/master/businesses?${query.toString()}`);
      if (res.success) {
        setBusinesses(res.businesses || []);
        const total = res.pagination?.total ?? res.total ?? (res.businesses ? res.businesses.length : 0);
        const pages = res.pagination?.totalPages ?? res.totalPages ?? 1;
        setTotalPages(pages);
        setTotalCount(total);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBusinesses();
  }, [page, statusFilter, typeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchBusinesses();
  };

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !ownerName.trim() || !ownerEmail.trim()) {
      setErrorMsg('Business name, owner name, and owner email are required.');
      return;
    }

    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await api.post('/master/businesses', {
        name: name.trim(),
        businessType,
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        panNumber: panNumber.trim() || null,
        currency,
        timezone,
        datePreference
      });

      if (res.success) {
        setCreatedInviteToken(res.invitationToken || 'GENERATED');
        await fetchBusinesses();
      } else {
        setErrorMsg(res.error || 'Failed to create business.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error creating business.');
    } finally {
      setCreating(false);
    }
  };

  const resetAddForm = () => {
    setShowAddModal(false);
    setName('');
    setOwnerName('');
    setOwnerEmail('');
    setPhone('');
    setAddress('');
    setPanNumber('');
    setCreatedInviteToken(null);
    setErrorMsg(null);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">Active</span>;
      case 'SUSPENDED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">Suspended</span>;
      case 'ARCHIVED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200 text-slate-700 border border-slate-300">Archived</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">Onboarding</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">Registered Business Tenants</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage commercial businesses, memberships, support sessions, and tenant lifecycles.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetAddForm();
            setShowAddModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Business</span>
        </button>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID, name, owner, email, or city..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs border border-slate-300 rounded px-2.5 py-2 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs border border-slate-300 rounded px-2.5 py-2 bg-white"
            >
              <option value="ALL">All Business Types</option>
              <option value="Wholesale Books & Stationery">Wholesale Books & Stationery</option>
              <option value="Bookstore & Retail Stationery">Bookstore & Retail Stationery</option>
              <option value="Publishing & Distribution">Publishing & Distribution</option>
              <option value="General Trading">General Trading</option>
            </select>

            <button
              type="submit"
              className="px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 transition-colors"
            >
              Search
            </button>
          </div>
        </form>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Business ID</th>
                <th className="py-3 px-4">Business Name & Type</th>
                <th className="py-3 px-4">Owner & Contact</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Registered Date</th>
                <th className="py-3 px-4">Users</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading businesses directory...
                  </td>
                </tr>
              ) : businesses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No businesses match your search filters.
                  </td>
                </tr>
              ) : (
                businesses.map((biz) => (
                  <tr
                    key={biz.id}
                    onClick={() => onNavigate('business-detail', { businessId: biz.id })}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {biz.id}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 truncate max-w-[200px]">
                        {biz.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {biz.business_type}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{biz.owner_name}</div>
                      <div className="text-[11px] text-slate-500">{biz.owner_email}</div>
                    </td>
                    <td className="py-3 px-4 truncate max-w-[150px]">
                      {biz.address || 'Nepal'}
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-500">
                      {new Date(biz.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {biz.user_count ?? 1}
                    </td>
                    <td className="py-3 px-4">
                      {getStatusBadge(biz.status)}
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onNavigate('business-detail', { businessId: biz.id })}
                        className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors inline-flex items-center gap-1"
                      >
                        <span>Manage</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {businesses.length} of {totalCount} total businesses</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-slate-300 rounded bg-white disabled:opacity-50"
            >
              Previous
            </button>
            <span className="px-2">Page {page} of {totalPages}</span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-slate-300 rounded bg-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add Business Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={resetAddForm}
        title="Register New Business Tenant"
      >
        <div className="p-5">
          {createdInviteToken ? (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 space-y-2">
                <h4 className="text-sm font-bold">Business Tenant Registered Successfully!</h4>
                <p className="text-xs">
                  A secure owner invitation has been created. The owner can accept this invitation without transmitting plaintext passwords.
                </p>
                <div className="mt-2 p-2 bg-white border border-emerald-300 rounded text-xs font-mono break-all text-slate-800">
                  Invitation Token: {createdInviteToken}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={resetAddForm}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded hover:bg-blue-700"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateBusiness} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kathmandu Educational Traders"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Type *
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 bg-white"
                  >
                    <option value="Wholesale Books & Stationery">Wholesale Books & Stationery</option>
                    <option value="Bookstore & Retail Stationery">Bookstore & Retail Stationery</option>
                    <option value="Publishing & Distribution">Publishing & Distribution</option>
                    <option value="General Trading">General Trading</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suman Sharma"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Verified Owner Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="owner@example.com"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    placeholder="98XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PAN / VAT Number (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="9 digits"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Address
                </label>
                <input
                  type="text"
                  placeholder="Ward No., City, Province, Nepal"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded px-2.5 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2 py-2 bg-white"
                  >
                    <option value="NPR">NPR (रू)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Timezone
                  </label>
                  <input
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Calendar System
                  </label>
                  <select
                    value={datePreference}
                    onChange={(e: any) => setDatePreference(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded px-2 py-2 bg-white"
                  >
                    <option value="BS">Bikram Sambat (BS)</option>
                    <option value="AD">Anno Domini (AD)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={resetAddForm}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create & Generate Invitation'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
};
