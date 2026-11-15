import React, { useState, useEffect } from 'react';
import {
  HardDriveDownload,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RotateCcw,
  Sliders,
  Download,
  Play,
  FileCheck2,
  RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import { BackupJob, Business } from '../../types';
import { Modal } from '../../components/Modal';

export const MasterBackups: React.FC = () => {
  const [backups, setBackups] = useState<BackupJob[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [loading, setLoading] = useState(true);

  // Single business export
  const [selectedBizId, setSelectedBizId] = useState('');
  const [generatingSingle, setGeneratingSingle] = useState(false);

  // All businesses job tracking
  const [allBizJobId, setAllBizJobId] = useState<number | null>(null);
  const [allBizJob, setAllBizJob] = useState<BackupJob | null>(null);
  const [startingAllJob, setStartingAllJob] = useState(false);

  // Sandbox Verification Tester
  const [sandboxBizId, setSandboxBizId] = useState('');
  const [verifyingSandbox, setVerifyingSandbox] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<any | null>(null);

  const fetchBackups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/master/backups');
      if (res.success) {
        setBackups(res.backups || []);
        if (res.retentionDays) {
          setRetentionDays(res.retentionDays);
        }
      }
      const bRes = await api.get('/master/businesses?limit=100');
      if (bRes.success) {
        setBusinesses(bRes.businesses || []);
        if (bRes.businesses?.length > 0 && !selectedBizId) {
          setSelectedBizId(bRes.businesses[0].id);
          setSandboxBizId(bRes.businesses[0].id);
        }
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, []);

  // Poll background job when running
  useEffect(() => {
    if (!allBizJobId) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.get(`/master/backups/job/${allBizJobId}`);
        if (res.success && res.job) {
          setAllBizJob(res.job);
          if (res.job.status === 'COMPLETED' || res.job.status === 'FAILED') {
            clearInterval(interval);
            await fetchBackups();
          }
        }
      } catch {
        clearInterval(interval);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [allBizJobId]);

  const handleGenerateSingle = async () => {
    if (!selectedBizId) return;
    setGeneratingSingle(true);
    try {
      const res = await api.post(`/master/backups/single/${selectedBizId}`);
      if (res.success) {
        alert(`Portable export generated successfully! Records: ${res.backup.recordsCount}, SHA256: ${res.backup.checksumSha256.slice(0, 16)}...`);
        await fetchBackups();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to generate single business backup');
    } finally {
      setGeneratingSingle(false);
    }
  };

  const handleStartAllJob = async () => {
    setStartingAllJob(true);
    try {
      const res = await api.post('/master/backups/all');
      if (res.success && res.jobId) {
        setAllBizJobId(res.jobId);
        setAllBizJob({
          id: res.jobId,
          scope: 'ALL_BUSINESSES',
          status: 'RUNNING',
          created_at: new Date().toISOString()
        });
      }
    } catch (err: any) {
      alert(err.message || 'Failed to start all businesses backup job');
    } finally {
      setStartingAllJob(false);
    }
  };

  const handleUpdateRetention = async () => {
    try {
      await api.put('/master/backups/settings', { retentionDays });
      alert(`Retention policy updated to ${retentionDays} days.`);
    } catch (err: any) {
      alert(err.message || 'Failed to update retention policy');
    }
  };

  const handleRunSandboxVerification = async () => {
    if (!sandboxBizId) return;
    setVerifyingSandbox(true);
    setSandboxResult(null);
    try {
      const res = await api.post(`/master/backups/verify-sandbox/${sandboxBizId}`);
      if (res.success) {
        setSandboxResult(res.verification);
      }
    } catch (err: any) {
      setSandboxResult({ success: false, error: err.message || 'Sandbox verification failed.' });
    } finally {
      setVerifyingSandbox(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">Platform Backups & Disaster Recovery</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Per-business portable archives, scheduled DR jobs, and isolated sandbox restoration verification.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchBackups}
          className="p-2 border border-slate-300 rounded hover:bg-slate-50 text-slate-600 self-start md:self-auto"
          title="Refresh Backups List"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Action Panels Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Panel 1: Single Business Export */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <HardDriveDownload className="w-4 h-4 text-blue-600 shrink-0" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              On-Demand Business Export
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Generates a standalone, encrypted gzip export containing only that tenant&apos;s data, with checksum and credentials excluded.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Business</label>
            <select
              value={selectedBizId}
              onChange={(e) => setSelectedBizId(e.target.value)}
              className="w-full text-xs border border-slate-300 rounded p-2 bg-white"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.id})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={generatingSingle || !selectedBizId}
            onClick={handleGenerateSingle}
            className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>{generatingSingle ? 'Packaging Export...' : 'Generate Tenant Export'}</span>
          </button>
        </div>

        {/* Panel 2: All Businesses Background Job */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Download className="w-4 h-4 text-emerald-600 shrink-0" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Download All Businesses
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Packages separate archives for all registered businesses and manifests them asynchronously without blocking HTTP requests.
          </p>

          {allBizJob ? (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Job #{allBizJob.id}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  allBizJob.status === 'COMPLETED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : allBizJob.status === 'FAILED'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800 animate-pulse'
                }`}>
                  {allBizJob.status}
                </span>
              </div>

              {allBizJob.status === 'COMPLETED' && allBizJob.download_token && (
                <a
                  href={`/api/master/backups/download/${allBizJob.download_token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded text-center block"
                >
                  Download Master Archive
                </a>
              )}

              {allBizJob.status === 'FAILED' && (
                <p className="text-rose-700 text-[11px]">{allBizJob.error_message}</p>
              )}
            </div>
          ) : (
            <div className="py-2 text-xs text-slate-500 text-center">
              No active background job running.
            </div>
          )}

          <button
            type="button"
            disabled={startingAllJob || (allBizJob?.status === 'RUNNING')}
            onClick={handleStartAllJob}
            className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{startingAllJob ? 'Starting Job...' : 'Start All Businesses Export Job'}</span>
          </button>
        </div>

        {/* Panel 3: Retention Policy Settings */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Sliders className="w-4 h-4 text-purple-600 shrink-0" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Backup Retention Policy
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Define how many days portable archives and immutable recovery points remain preserved before automatic expiration.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Retention Days (1 - 365)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={retentionDays}
              onChange={(e) => setRetentionDays(parseInt(e.target.value, 10) || 30)}
              className="w-full text-xs border border-slate-300 rounded p-2"
            />
          </div>

          <button
            type="button"
            onClick={handleUpdateRetention}
            className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded shadow-xs transition-colors"
          >
            Save Retention Policy
          </button>
        </div>
      </div>

      {/* Sandbox Restoration Integrity Tester */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Isolated Sandbox Restoration Verification Tester
          </h3>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Tests restoration of a business archive inside an isolated temporary memory sandbox. Verifies manifest validity, row counts, and double-entry consistency without overwriting live platform tables or resetting the platform.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <select
            value={sandboxBizId}
            onChange={(e) => setSandboxBizId(e.target.value)}
            className="text-xs border border-slate-300 rounded p-2 bg-white flex-1"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.id})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={verifyingSandbox || !sandboxBizId}
            onClick={handleRunSandboxVerification}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs transition-colors disabled:opacity-50 shrink-0"
          >
            {verifyingSandbox ? 'Testing In Sandbox...' : 'Run Isolated Sandbox Test'}
          </button>
        </div>

        {sandboxResult && (
          <div className={`p-4 rounded-lg border text-xs space-y-2 ${
            sandboxResult.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}>
            <div className="flex items-center gap-2 font-bold">
              {sandboxResult.success ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Sandbox Restoration Verification: PASSED</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-700" />
                  <span>Sandbox Restoration Verification: FAILED</span>
                </>
              )}
            </div>

            {sandboxResult.success ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                <div>Target: <strong>{sandboxResult.businessId}</strong></div>
                <div>Accounts: <strong>{sandboxResult.verifiedRecords?.accounts ?? 0}</strong></div>
                <div>Items: <strong>{sandboxResult.verifiedRecords?.items ?? 0}</strong></div>
                <div>Sales: <strong>{sandboxResult.verifiedRecords?.sales ?? 0}</strong></div>
              </div>
            ) : (
              <p className="text-xs text-rose-800">{sandboxResult.error}</p>
            )}
          </div>
        )}
      </div>

      {/* Backups History Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Backup History & Manifest Checksums ({backups.length})
          </h4>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Job ID</th>
                <th className="py-3 px-4">Scope</th>
                <th className="py-3 px-4">Target Business</th>
                <th className="py-3 px-4">Checksum (SHA-256)</th>
                <th className="py-3 px-4">Size</th>
                <th className="py-3 px-4">Records</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading backups list...
                  </td>
                </tr>
              ) : backups.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No backup records created yet.
                  </td>
                </tr>
              ) : (
                backups.map((bk) => (
                  <tr key={bk.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      #{bk.id}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {bk.scope}
                    </td>
                    <td className="py-3 px-4">
                      {bk.business_name ? (
                        <span>{bk.business_name} (<strong className="font-mono">{bk.business_id}</strong>)</span>
                      ) : (
                        <span className="text-slate-400">Platform Wide</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 truncate max-w-[150px]">
                      {bk.checksum_sha256 ? bk.checksum_sha256.slice(0, 16) + '...' : 'N/A'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {bk.file_size_bytes ? `${Math.round(bk.file_size_bytes / 1024)} KB` : 'N/A'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {bk.records_count ?? 'N/A'}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        bk.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : bk.status === 'FAILED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {bk.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 text-[11px]">
                      {new Date(bk.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
