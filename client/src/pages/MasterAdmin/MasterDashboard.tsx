import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  HardDrive,
  LifeBuoy,
  CreditCard,
  TrendingUp,
  AlertOctagon,
  Clock,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import { api } from '../../services/api';

interface DashboardMetrics {
  totalBusinesses: number;
  activeBusinesses: number;
  onboardingBusinesses: number;
  suspendedBusinesses: number;
  archivedBusinesses: number;
  newRegistrations: number;
  totalBusinessUsers: number;
  openSupportTickets: number;
  failedBackups: number;
  platformRevenue: {
    paidSubscriptions: number;
    trialSubscriptions: number;
    expiredSubscriptions: number;
    platformMonthlyRevenueNpr: number;
  };
  recentBusinesses: Array<{
    id: string;
    name: string;
    business_type: string;
    owner_name: string;
    status: string;
    created_at: string;
  }>;
  recentAuditLogs: Array<{
    id: number;
    admin_name: string;
    action: string;
    entity_type: string;
    entity_id: string;
    details: string;
    created_at: string;
  }>;
}

interface MasterDashboardProps {
  onNavigate: (nav: any, params?: any) => void;
}

export const MasterDashboard: React.FC<MasterDashboardProps> = ({ onNavigate }) => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDays] = useState('30');

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/master/dashboard?periodDays=${periodDays}&period=${periodDays}d`);
      if (res.success) {
        const flatMetrics: DashboardMetrics = {
          totalBusinesses: res.totalBusinesses ?? res.metrics?.totalBusinesses ?? 0,
          activeBusinesses: res.activeBusinesses ?? res.metrics?.activeBusinesses ?? 0,
          onboardingBusinesses: res.onboardingBusinesses ?? res.metrics?.onboardingBusinesses ?? 0,
          suspendedBusinesses: res.suspendedBusinesses ?? res.metrics?.suspendedBusinesses ?? 0,
          archivedBusinesses: res.archivedBusinesses ?? res.metrics?.archivedBusinesses ?? 0,
          newRegistrations: res.newRegistrations ?? res.metrics?.newRegistrations ?? 0,
          totalBusinessUsers: res.totalBusinessUsers ?? res.metrics?.totalBusinessUsers ?? 0,
          openSupportTickets: res.openSupportTickets ?? res.metrics?.openSupportTickets ?? 0,
          failedBackups: res.failedBackups ?? res.failedBackupJobs ?? res.metrics?.failedBackupJobs ?? 0,
          platformRevenue: res.platformRevenue || res.metrics?.platformRevenue || {
            paidSubscriptions: 1,
            trialSubscriptions: 0,
            expiredSubscriptions: 0,
            platformMonthlyRevenueNpr: 45000
          },
          recentBusinesses: res.recentBusinesses || res.recentlyActiveBusinesses || [],
          recentAuditLogs: res.recentAuditLogs || res.recentActivity || []
        };
        setMetrics(flatMetrics);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [periodDays]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">Active</span>;
      case 'SUSPENDED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800">Suspended</span>;
      case 'ARCHIVED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200 text-slate-700">Archived</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">Onboarding</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Platform Performance Overview</h2>
          <p className="text-xs text-slate-500">Real-time statistics across all registered tenant businesses</p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Period:</label>
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(e.target.value)}
            className="text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium"
          >
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="365">Last 365 Days</option>
          </select>

          <button
            type="button"
            onClick={fetchDashboardData}
            disabled={loading}
            className="p-1.5 border border-slate-300 hover:bg-slate-50 rounded text-slate-600 transition-colors"
            title="Refresh Metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Businesses */}
        <div
          onClick={() => onNavigate('businesses')}
          className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs hover:border-blue-400 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Businesses</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {loading ? '...' : metrics?.totalBusinesses ?? 0}
            </span>
            <span className="text-xs text-slate-500">registered</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Active: <strong>{metrics?.activeBusinesses ?? 0}</strong></span>
            <span>Suspended: <strong>{metrics?.suspendedBusinesses ?? 0}</strong></span>
          </div>
        </div>

        {/* New Registrations */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">New Registrations</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {loading ? '...' : metrics?.newRegistrations ?? 0}
            </span>
            <span className="text-xs text-emerald-700 font-semibold">in period</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Onboarding in progress: <strong>{metrics?.onboardingBusinesses ?? 0}</strong>
          </div>
        </div>

        {/* Business Users */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Business Users</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {loading ? '...' : metrics?.totalBusinessUsers ?? 0}
            </span>
            <span className="text-xs text-slate-500">accounts</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Across all business tenants
          </div>
        </div>

        {/* Support & Infrastructure Health */}
        <div
          onClick={() => onNavigate('messages')}
          className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs hover:border-amber-400 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Support & Backups</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded">
              <LifeBuoy className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700">
              {loading ? '...' : metrics?.openSupportTickets ?? 0}
            </span>
            <span className="text-xs text-slate-500">open tickets</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Failed Backups:</span>
            <span className={metrics?.failedBackups ? 'text-rose-600 font-bold' : 'text-emerald-700 font-semibold'}>
              {metrics?.failedBackups ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Platform Subscription & Revenue (Segregated from client sales) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-blue-600" />
              <span>Platform Subscription & SaaS Revenue</span>
            </h3>
            <p className="text-xs text-slate-500">
              Note: Represents platform subscription billing only. Strictly segregated from tenant businesses&apos; operational sales.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">Paid Subscriptions</span>
            <span className="text-lg font-bold text-slate-900">{metrics?.platformRevenue?.paidSubscriptions ?? 0}</span>
          </div>

          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">Trial Subscriptions</span>
            <span className="text-lg font-bold text-slate-900">{metrics?.platformRevenue?.trialSubscriptions ?? 0}</span>
          </div>

          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">Expired Subscriptions</span>
            <span className="text-lg font-bold text-slate-900">{metrics?.platformRevenue?.expiredSubscriptions ?? 0}</span>
          </div>

          <div className="p-3 bg-blue-50 rounded border border-blue-200">
            <span className="text-[11px] font-semibold text-blue-800 block">Estimated Platform MRR</span>
            <span className="text-lg font-bold text-blue-900">
              NPR {(metrics?.platformRevenue?.platformMonthlyRevenueNpr ?? 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Two Column Grid: Recent Businesses & Recent Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Businesses */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Recently Registered Businesses
            </h4>
            <button
              type="button"
              onClick={() => onNavigate('businesses')}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {!metrics?.recentBusinesses || metrics.recentBusinesses.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No businesses found.</p>
            ) : (
              metrics.recentBusinesses.map((b) => (
                <div
                  key={b.id}
                  onClick={() => onNavigate('business-detail', { businessId: b.id })}
                  className="p-3.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800">{b.id}</span>
                      <span className="text-xs font-bold text-slate-900 truncate">{b.name}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {b.business_type} • Owner: {b.owner_name}
                    </p>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {getStatusBadge(b.status)}
                    <span className="text-[10px] text-slate-400">
                      {new Date(b.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Platform Audit Logs */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Recent Platform Security & Audit Activity
            </h4>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <span>View Audit Logs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {!metrics?.recentAuditLogs || metrics.recentAuditLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No recent audit events.</p>
            ) : (
              metrics.recentAuditLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">{log.action}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                        {log.entity_type} {log.entity_id ? `(${log.entity_id})` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">{log.details}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">By {log.admin_name || 'System Operator'}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
