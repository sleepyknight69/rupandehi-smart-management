import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle, Check } from 'lucide-react';
import { AlertDetails } from '../services/alert';

export const GlobalAlertModal: React.FC = () => {
  const [alert, setAlert] = useState<AlertDetails | null>(null);

  useEffect(() => {
    const handleAlert = (event: Event) => {
      const customEvent = event as CustomEvent<AlertDetails>;
      if (customEvent.detail && customEvent.detail.message) {
        setAlert(customEvent.detail);
      }
    };

    window.addEventListener('rsm_popup_alert', handleAlert);
    return () => window.removeEventListener('rsm_popup_alert', handleAlert);
  }, []);

  useEffect(() => {
    if (!alert) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        setAlert(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [alert]);

  if (!alert) return null;

  const isSuccess = alert.type === 'success';
  const isWarning = alert.type === 'warning';
  const isInfo = alert.type === 'info';

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs select-none no-print">
      <div
        className="fixed inset-0"
        onClick={() => setAlert(null)}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden transform transition-all p-6 text-center space-y-4"
      >
        {/* Icon */}
        <div className="flex justify-center">
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center ${
              isSuccess
                ? 'bg-emerald-100 text-emerald-600'
                : isInfo
                ? 'bg-blue-100 text-blue-600'
                : isWarning
                ? 'bg-amber-100 text-amber-600'
                : 'bg-rose-100 text-rose-600'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-7 h-7" />
            ) : isInfo ? (
              <Info className="w-7 h-7" />
            ) : isWarning ? (
              <AlertTriangle className="w-7 h-7" />
            ) : (
              <XCircle className="w-7 h-7" />
            )}
          </div>
        </div>

        {/* Content */}
        <div className="space-y-2">
          <h3 className="text-base font-bold text-slate-900">
            {alert.title || 'Notice'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans px-2">
            {alert.message}
          </p>
        </div>

        {/* Action button */}
        <div className="pt-2">
          <button
            type="button"
            autoFocus
            onClick={() => setAlert(null)}
            className={`w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white rounded-lg shadow-sm transition-colors cursor-pointer ${
              isSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800'
                : 'bg-rsm-600 hover:bg-rsm-700 active:bg-rsm-800'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>OK, Understood</span>
          </button>
        </div>
      </div>
    </div>
  );
};
