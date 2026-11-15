import React, { useState, useEffect } from 'react';
import { Megaphone, X, ArrowUpRight, History, Info, AlertTriangle, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { PlatformAnnouncement } from '../types';
import { Modal } from './Modal';

export const AnnouncementsBanner: React.FC = () => {
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [historyList, setHistoryList] = useState<PlatformAnnouncement[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchAnnouncements = async () => {
    try {
      const res = await api.get('/business/announcements');
      if (res.success) {
        setAnnouncements(res.announcements || []);
      }
    } catch {}
  };

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await api.get('/business/announcements/history');
      if (res.success) {
        setHistoryList(res.announcements || []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const handleDismiss = async (annId: number) => {
    try {
      await api.post(`/business/announcements/${annId}/dismiss`);
      setAnnouncements(prev => prev.filter(a => a.id !== annId));
    } catch {
      // Fallback local dismiss
      setAnnouncements(prev => prev.filter(a => a.id !== annId));
    }
  };

  const getTypeStyle = (type: string) => {
    switch (type) {
      case 'PRODUCT_UPDATE':
        return {
          bg: 'bg-blue-50 border-blue-200 text-blue-900',
          badge: 'bg-blue-600 text-white',
          label: 'Product Update',
          icon: <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
        };
      case 'IMPORTANT_NOTICE':
        return {
          bg: 'bg-amber-50 border-amber-200 text-amber-950',
          badge: 'bg-amber-600 text-white',
          label: 'Important Notice',
          icon: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        };
      case 'ADVERTISEMENT':
      default:
        return {
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-950',
          badge: 'bg-emerald-700 text-white',
          label: 'Announcement',
          icon: <Megaphone className="w-4 h-4 text-emerald-700 shrink-0" />
        };
    }
  };

  if (announcements.length === 0) {
    return null;
  }

  return (
    <>
      <div className="space-y-2 mb-4 no-print">
        {announcements.map((ann) => {
          const style = getTypeStyle(ann.type);
          return (
            <div
              key={ann.id}
              className={`border rounded-lg p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${style.bg}`}
            >
              <div className="flex items-start gap-3 min-w-0">
                {style.icon}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${style.badge}`}>
                      {style.label}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 truncate">
                      {ann.title}
                    </h4>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {ann.content}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                {ann.action_label && ann.action_url && (
                  <a
                    href={ann.action_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 rounded transition-colors"
                  >
                    <span>{ann.action_label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    fetchHistory();
                    setShowHistoryModal(true);
                  }}
                  className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 hover:bg-white/60 rounded flex items-center gap-1 transition-colors"
                  title="View Notice History"
                >
                  <History className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">History</span>
                </button>

                {Boolean(ann.dismissible) && (
                  <button
                    type="button"
                    onClick={() => handleDismiss(ann.id)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white/60 rounded transition-colors"
                    title="Dismiss"
                    aria-label="Dismiss notice"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Notice History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title="Platform Notices & Updates History"
      >
        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {loading ? (
            <p className="text-xs text-slate-500 py-6 text-center">Loading platform history...</p>
          ) : historyList.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No past platform notices found.</p>
          ) : (
            <div className="space-y-3">
              {historyList.map((ann) => {
                const style = getTypeStyle(ann.type);
                return (
                  <div key={ann.id} className="border border-slate-200 rounded-md p-3 bg-white">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${style.badge}`}>
                        {style.label}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(ann.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h5 className="text-sm font-semibold text-slate-900 mb-1">{ann.title}</h5>
                    <p className="text-xs text-slate-600 leading-relaxed">{ann.content}</p>
                    {ann.action_label && ann.action_url && (
                      <a
                        href={ann.action_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-blue-700 hover:underline"
                      >
                        <span>{ann.action_label}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};
