import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { ShieldCheck, Search, RefreshCw } from 'lucide-react';

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/settings/audit-logs');
      if (res.success) {
        setLogs(res.logs || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter(l => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      l.action?.toLowerCase().includes(s) ||
      l.entity_type?.toLowerCase().includes(s) ||
      l.details?.toLowerCase().includes(s) ||
      l.username?.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Immutable Audit Trail</h3>
          <p className="text-xs text-slate-500">Chronological history of security, financial, and operational operations</p>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-300 rounded bg-white"
          title="Refresh Audit Logs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by action, user, or change details..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-rsm-500 focus:border-rsm-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="px-3.5 py-2.5">Timestamp (UTC)</th>
                <th className="px-3.5 py-2.5">User</th>
                <th className="px-3.5 py-2.5">Action</th>
                <th className="px-3.5 py-2.5">Entity</th>
                <th className="px-3.5 py-2.5">Entity ID</th>
                <th className="px-3.5 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700 font-mono text-[11px]">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2 text-slate-500 whitespace-nowrap">{l.timestamp}</td>
                    <td className="px-3.5 py-2 font-sans font-semibold text-slate-800">{l.username || 'System'}</td>
                    <td className="px-3.5 py-2">
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-800 font-bold border border-slate-200">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-slate-600">{l.entity_type}</td>
                    <td className="px-3.5 py-2 text-slate-500">{l.entity_id || '—'}</td>
                    <td className="px-3.5 py-2 font-sans text-slate-700 max-w-md truncate">
                      {l.details || '—'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 italic font-sans">
                    {loading ? 'Loading audit records...' : 'No audit entries found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
