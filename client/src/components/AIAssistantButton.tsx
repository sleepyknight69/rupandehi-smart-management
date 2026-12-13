import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { AIAssistantChat } from './AIAssistantChat';

export const AIAssistantButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [reminderCount, setReminderCount] = useState(0);
  const [reminderUrgent, setReminderUrgent] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadReminders = async () => {
      try {
        const res = await api.get('/calendar/reminders/due');
        if (cancelled || !res?.success) return;
        const overdue = res.overdue?.length || 0;
        const dueToday = res.dueToday?.length || 0;
        const upcoming = res.upcoming?.length || 0;
        setReminderCount(overdue + dueToday + upcoming);
        setReminderUrgent(overdue + dueToday > 0);
      } catch {
        // Reminders are optional; the AI button still works without them.
      }
    };

    loadReminders();
    const timer = window.setInterval(loadReminders, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.body.dataset.rsmConfirmOpen === 'true') return;
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <>
      {!isOpen && (
        <div className="fixed bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-3 z-50 sm:bottom-6 sm:right-6">
          <div className="group relative flex flex-col items-center">
            {/* Desktop tooltip */}
            <div className="pointer-events-none absolute bottom-full right-0 mb-2 hidden translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100 sm:block">
              <div>Ask RSM AI Staff</div>
              {reminderCount > 0 && (
                <div className="mt-0.5 text-[10px] font-semibold text-amber-300">
                  {reminderCount} calendar reminder{reminderCount === 1 ? '' : 's'} need attention
                </div>
              )}
              <span className="mt-1 inline-block rounded border border-white/20 px-1 py-0.5 text-[9px] text-slate-300">
                Alt+Shift+A
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-600 text-white shadow-lg shadow-purple-600/30 transition-all duration-200 hover:scale-105 hover:shadow-xl hover:shadow-purple-600/40 focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-400/40 active:scale-95 sm:h-14 sm:w-14"
              aria-label="Open RSM AI Staff (Alt+Shift+A)"
              aria-expanded={isOpen}
              aria-controls="rsm-ai-staff-panel"
            >
              <span className="absolute inset-0 rounded-2xl bg-gradient-to-br from-purple-400 to-indigo-400 opacity-40 blur-md" />
              <span className="relative flex h-full w-full items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-600">
                <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-white" />
              {reminderCount > 0 && (
                <span
                  className={`absolute -left-1 -top-1 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ring-2 ring-white ${
                    reminderUrgent ? 'bg-rose-500' : 'bg-amber-500'
                  }`}
                >
                  {reminderCount > 9 ? '9+' : reminderCount}
                </span>
              )}
            </button>

            <span className="mt-1 rounded-full bg-white/95 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-purple-700 shadow-sm ring-1 ring-purple-100 sm:hidden">
              AI
            </span>
          </div>
        </div>
      )}

      <AIAssistantChat isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
};
