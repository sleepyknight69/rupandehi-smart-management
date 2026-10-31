import React, { useState } from 'react';
import { api } from '../../services/api';
import { Download, Upload, ShieldAlert, CheckCircle2, AlertCircle } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';

export const BackupRestoreView: React.FC = () => {
  const { refreshMe } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const [downloadingDb, setDownloadingDb] = useState(false);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleDownloadBackup = async () => {
    setDownloading(true);
    try {
      await api.download('/settings/backup', `RSM_Backup_${new Date().toISOString().slice(0, 10)}.json`);
    } catch {
      alert('Failed to download database backup.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadSqlite = async () => {
    setDownloadingDb(true);
    try {
      await api.download('/settings/backup/sqlite', `rsm_database_${new Date().toISOString().slice(0, 10)}.db`);
    } catch {
      alert('Failed to download raw database file.');
    } finally {
      setDownloadingDb(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setRestoreFile(e.target.files[0]);
      setRestoreMsg(null);
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreFile) return;

    setRestoring(true);
    setRestoreMsg(null);

    try {
      const text = await restoreFile.text();
      const backupData = JSON.parse(text);

      const res = await api.post('/settings/restore', { backupData });
      if (res.success) {
        setRestoreMsg({
          type: 'success',
          text: 'Database successfully restored from backup snapshot. Reloading system...'
        });
        await refreshMe();
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        setRestoreMsg({
          type: 'error',
          text: res.error || 'Failed to restore database from backup.'
        });
      }
    } catch (err: any) {
      setRestoreMsg({
        type: 'error',
        text: err.message || 'Error parsing or restoring backup file.'
      });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Database Backup & Disaster Recovery</h3>
        <p className="text-xs text-slate-500">
          Export full JSON snapshots with cryptographic SHA256 checksums, or restore from earlier states
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Backup Card */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-md bg-rsm-50 text-rsm-600">
              <Download className="w-5 h-5" />
            </span>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Create Full Database Backup</h4>
              <p className="text-xs text-slate-500">Downloads a complete, encrypted JSON archive with SHA256 hash</p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Archive includes all fiscal years, accounts, item catalog, stock movements, sales invoices, purchase bills, and double-entry journals. Keep this backup in safe cloud storage or an external drive.
          </p>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded-md transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Generating Snapshot...' : 'Download Backup (.json)'}</span>
            </button>

            <button
              type="button"
              disabled={downloadingDb}
              onClick={handleDownloadSqlite}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>{downloadingDb ? 'Exporting Database...' : 'Download Raw SQLite (.db)'}</span>
            </button>
          </div>
        </div>

        {/* Restore Card */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-md bg-amber-50 text-amber-600">
              <Upload className="w-5 h-5" />
            </span>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Restore System State</h4>
              <p className="text-xs text-slate-500">Replaces current records with a validated backup file</p>
            </div>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Caution:</strong> Restoration replaces current active records with the contents of the uploaded snapshot.
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setRestoreFile(null);
              setRestoreMsg(null);
              setRestoreModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Select Backup File to Restore...</span>
          </button>
        </div>
      </div>

      {/* Restore Confirmation Modal */}
      <Modal
        isOpen={restoreModalOpen}
        onClose={() => setRestoreModalOpen(false)}
        title="Restore Database Snapshot"
        subtitle="Upload a previously exported RSM JSON backup archive."
      >
        <div className="space-y-4">
          {restoreMsg && (
            <div
              className={`p-3 rounded text-xs flex items-start gap-2 ${
                restoreMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {restoreMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{restoreMsg.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Select RSM Backup JSON File
            </label>
            <input
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded file:border-0 file:text-xs file:font-medium file:bg-rsm-50 file:text-rsm-700 hover:file:bg-rsm-100"
            />
          </div>

          {restoreFile && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1 font-mono">
              <div>File: <strong>{restoreFile.name}</strong></div>
              <div>Size: <strong>{(restoreFile.size / 1024).toFixed(1)} KB</strong></div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRestoreModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!restoreFile || restoring}
              onClick={handleExecuteRestore}
              className="px-4 py-2 text-xs font-medium text-white bg-amber-600 rounded hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{restoring ? 'Restoring System...' : 'Proceed with Restoration'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
