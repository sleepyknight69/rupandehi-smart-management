import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { showPopupAlert } from '../../services/alert';
import { useConfirm } from '../../components/ConfirmDialog';
import { CalendarEvent } from '../../types';
import { DatePickerBS } from '../../components/DatePickerBS';
import { Modal } from '../../components/Modal';
import { QuickJumpBar } from '../../components/QuickJumpBar';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Banknote,
  Bell,
  Trash2,
  RefreshCw,
  Check
} from 'lucide-react';
import NepaliDate from 'nepali-date-converter';
import {
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NP,
  HAMRO_PATRO_MONTH_DAYS,
  toNepaliDigits,
  adToBs
} from '../../services/dateUtils';

interface CalendarViewProps {
  onNavigate: (nav: any, extraParams?: any) => void;
}

interface CalendarDayItem {
  dateAd: string;
  dateBs: string;
  primaryNum: string | number;
  secondaryLabel: string;
  isCurrentMonth: boolean;
  isSaturday: boolean;
  isToday: boolean;
  cellEvents: CalendarEvent[];
}

export const CalendarView: React.FC<CalendarViewProps> = ({ onNavigate }) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const { confirm } = useConfirm();

  // Mode Selection: BS (Nepali) or AD (English)
  const [calendarMode, setCalendarMode] = useState<'BS' | 'AD'>(datePreference || 'BS');

  // BS State
  const initialNp = new NepaliDate();
  const [bsYear, setBsYear] = useState<number>(initialNp.getYear());
  const [bsMonth, setBsMonth] = useState<number>(initialNp.getMonth()); // 0-based: 0=Baisakh, 6=Kartik

  // AD State
  const initialAd = new Date();
  const [adYear, setAdYear] = useState<number>(initialAd.getFullYear());
  const [adMonth, setAdMonth] = useState<number>(initialAd.getMonth()); // 0-based: 0=Jan

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected Date for Side Agenda
  const todayStrAd = initialAd.toISOString().slice(0, 10);
  const todayStrBs = adToBs(todayStrAd);
  const [selectedDateAd, setSelectedDateAd] = useState<string>(todayStrAd);
  const [selectedDateBs, setSelectedDateBs] = useState<string>(todayStrBs);

  // Add Event Modal
  const [addEventOpen, setAddEventOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<'CHEQUE_REMINDER' | 'CUSTOM_EVENT' | 'PAYMENT_DUE' | 'TASK'>('CHEQUE_REMINDER');
  const [newDateAd, setNewDateAd] = useState(todayStrAd);
  const [newDateBs, setNewDateBs] = useState(todayStrBs);
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState<number>(0);
  const [newChequeNo, setNewChequeNo] = useState('');
  const [newBank, setNewBank] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const res = await api.get('/calendar/events');
      if (res.success) {
        setEvents(res.events || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [activeFiscalYear]);

  useEffect(() => {
    const handleDataChanged = () => {
      fetchEvents();
    };
    window.addEventListener('rsm_data_changed', handleDataChanged);
    return () => window.removeEventListener('rsm_data_changed', handleDataChanged);
  }, []);

  // Month navigation handlers
  const handlePrevMonth = () => {
    if (calendarMode === 'BS') {
      if (bsMonth === 0) {
        setBsYear((prev) => prev - 1);
        setBsMonth(11);
      } else {
        setBsMonth((prev) => prev - 1);
      }
    } else {
      if (adMonth === 0) {
        setAdYear((prev) => prev - 1);
        setAdMonth(11);
      } else {
        setAdMonth((prev) => prev - 1);
      }
    }
  };

  const handleNextMonth = () => {
    if (calendarMode === 'BS') {
      if (bsMonth === 11) {
        setBsYear((prev) => prev + 1);
        setBsMonth(0);
      } else {
        setBsMonth((prev) => prev + 1);
      }
    } else {
      if (adMonth === 11) {
        setAdYear((prev) => prev + 1);
        setAdMonth(0);
      } else {
        setAdMonth((prev) => prev + 1);
      }
    }
  };

  const handleToday = () => {
    const nowAd = new Date();
    const nowNp = new NepaliDate();
    setAdYear(nowAd.getFullYear());
    setAdMonth(nowAd.getMonth());
    setBsYear(nowNp.getYear());
    setBsMonth(nowNp.getMonth());
    const adStr = nowAd.toISOString().slice(0, 10);
    setSelectedDateAd(adStr);
    setSelectedDateBs(adToBs(adStr));
  };

  // Helper to get days in BS month
  const getDaysInBsMonth = (y: number, m: number): number => {
    const list = HAMRO_PATRO_MONTH_DAYS[y];
    if (list && list[m]) return list[m];
    // Fallback detection
    for (let d = 32; d >= 28; d--) {
      try {
        const testD = new NepaliDate(y, m, d);
        if (testD.getMonth() === m) return d;
      } catch {}
    }
    return 30;
  };

  // Build Calendar Days
  const calendarDays: CalendarDayItem[] = [];

  if (calendarMode === 'BS') {
    // PURE NEPALI BIKRAM SAMBAT CALENDAR GRID
    const daysInCurrentMonth = getDaysInBsMonth(bsYear, bsMonth);
    const firstDayOfWeek = new NepaliDate(bsYear, bsMonth, 1).getDay(); // 0 = Sunday, 6 = Saturday

    // Previous BS month padding
    const prevYear = bsMonth === 0 ? bsYear - 1 : bsYear;
    const prevMonth = bsMonth === 0 ? 11 : bsMonth - 1;
    const prevMonthDays = getDaysInBsMonth(prevYear, prevMonth);

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dNum = prevMonthDays - i;
      try {
        const npDate = new NepaliDate(prevYear, prevMonth, dNum);
        const jsDate = npDate.toJsDate();
        const dateAd = jsDate.toISOString().slice(0, 10);
        const dateBs = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
        calendarDays.push({
          dateAd,
          dateBs,
          primaryNum: toNepaliDigits(dNum),
          secondaryLabel: `${jsDate.getDate()} ${jsDate.toLocaleString('default', { month: 'short' })}`,
          isCurrentMonth: false,
          isSaturday: npDate.getDay() === 6,
          isToday: dateBs === todayStrBs,
          cellEvents: events.filter((e) => e.date_bs === dateBs || e.date_ad === dateAd)
        });
      } catch {}
    }

    // Current BS month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      try {
        const npDate = new NepaliDate(bsYear, bsMonth, d);
        const jsDate = npDate.toJsDate();
        const dateAd = jsDate.toISOString().slice(0, 10);
        const dateBs = `${bsYear}-${String(bsMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        calendarDays.push({
          dateAd,
          dateBs,
          primaryNum: toNepaliDigits(d),
          secondaryLabel: `${jsDate.getDate()} ${jsDate.toLocaleString('default', { month: 'short' })}`,
          isCurrentMonth: true,
          isSaturday: npDate.getDay() === 6,
          isToday: dateBs === todayStrBs,
          cellEvents: events.filter((e) => e.date_bs === dateBs || e.date_ad === dateAd)
        });
      } catch {}
    }

    // Trailing next BS month padding to complete 35 or 42 cells
    const targetTotal = calendarDays.length > 35 ? 42 : 35;
    const remaining = targetTotal - calendarDays.length;
    const nextYear = bsMonth === 11 ? bsYear + 1 : bsYear;
    const nextMonth = bsMonth === 11 ? 0 : bsMonth + 1;

    for (let d = 1; d <= remaining; d++) {
      try {
        const npDate = new NepaliDate(nextYear, nextMonth, d);
        const jsDate = npDate.toJsDate();
        const dateAd = jsDate.toISOString().slice(0, 10);
        const dateBs = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        calendarDays.push({
          dateAd,
          dateBs,
          primaryNum: toNepaliDigits(d),
          secondaryLabel: `${jsDate.getDate()} ${jsDate.toLocaleString('default', { month: 'short' })}`,
          isCurrentMonth: false,
          isSaturday: npDate.getDay() === 6,
          isToday: dateBs === todayStrBs,
          cellEvents: events.filter((e) => e.date_bs === dateBs || e.date_ad === dateAd)
        });
      } catch {}
    }
  } else {
    // PURE ENGLISH GREGORIAN CALENDAR GRID
    const daysInCurrentMonth = new Date(adYear, adMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(adYear, adMonth, 1).getDay(); // 0 = Sunday

    // Previous AD month padding
    const prevMonthDays = new Date(adYear, adMonth, 0).getDate();
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dNum = prevMonthDays - i;
      const jsDate = new Date(adYear, adMonth - 1, dNum);
      const dateAd = jsDate.toISOString().slice(0, 10);
      const dateBs = adToBs(dateAd);
      calendarDays.push({
        dateAd,
        dateBs,
        primaryNum: dNum,
        secondaryLabel: dateBs.slice(5), // MM-DD
        isCurrentMonth: false,
        isSaturday: jsDate.getDay() === 6,
        isToday: dateAd === todayStrAd,
        cellEvents: events.filter((e) => e.date_ad === dateAd || e.date_bs === dateBs)
      });
    }

    // Current AD month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const jsDate = new Date(adYear, adMonth, d);
      const dateAd = jsDate.toISOString().slice(0, 10);
      const dateBs = adToBs(dateAd);
      calendarDays.push({
        dateAd,
        dateBs,
        primaryNum: d,
        secondaryLabel: dateBs.slice(5),
        isCurrentMonth: true,
        isSaturday: jsDate.getDay() === 6,
        isToday: dateAd === todayStrAd,
        cellEvents: events.filter((e) => e.date_ad === dateAd || e.date_bs === dateBs)
      });
    }

    // Trailing next AD month padding
    const targetTotal = calendarDays.length > 35 ? 42 : 35;
    const remaining = targetTotal - calendarDays.length;
    for (let d = 1; d <= remaining; d++) {
      const jsDate = new Date(adYear, adMonth + 1, d);
      const dateAd = jsDate.toISOString().slice(0, 10);
      const dateBs = adToBs(dateAd);
      calendarDays.push({
        dateAd,
        dateBs,
        primaryNum: d,
        secondaryLabel: dateBs.slice(5),
        isCurrentMonth: false,
        isSaturday: jsDate.getDay() === 6,
        isToday: dateAd === todayStrAd,
        cellEvents: events.filter((e) => e.date_ad === dateAd || e.date_bs === dateBs)
      });
    }
  }

  // Selected date events
  const selectedDateEvents = events.filter(
    (e) => e.date_bs === selectedDateBs || e.date_ad === selectedDateAd
  );

  // Status updates for Cheques / Reminders
  const handleUpdateStatus = async (
    eventId: number,
    status: 'CLEARED' | 'PENDING' | 'BOUNCED' | 'CANCELLED'
  ) => {
    try {
      await api.put(`/calendar/events/${eventId}`, { status });
      fetchEvents();
    } catch {
      alert('Failed to update event status');
    }
  };

  const handleDeleteEvent = async (eventId: number) => {
    const confirmed = await confirm({
      title: 'Delete this event?',
      message: 'This calendar event or reminder will be permanently removed.',
      confirmLabel: 'Delete event',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      await api.delete(`/calendar/events/${eventId}`);
      fetchEvents();
    } catch {
      showPopupAlert('Failed to delete the event. Please try again.', 'Delete Failed', 'error');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventError(null);

    if (!newTitle.trim()) {
      setEventError('Event title is required.');
      return;
    }

    setSavingEvent(true);
    try {
      const res = await api.post('/calendar/events', {
        title: newTitle.trim(),
        eventType: newType,
        dateAd: newDateAd,
        dateBs: newDateBs,
        description: newDesc.trim() || null,
        amount: parseFloat(String(newAmount)) || 0,
        chequeNumber: newChequeNo.trim() || null,
        bankName: newBank.trim() || null,
        fiscalYearId: activeFiscalYear?.id
      });

      if (res.success) {
        setAddEventOpen(false);
        setNewTitle('');
        setNewDesc('');
        setNewAmount(0);
        setNewChequeNo('');
        setNewBank('');
        fetchEvents();
      } else {
        setEventError(res.error || 'Failed to create event.');
      }
    } catch (err: any) {
      setEventError(err.message || 'An error occurred while saving.');
    } finally {
      setSavingEvent(false);
    }
  };

  // KPI Calculations
  const pendingCheques = events.filter(
    (e) => e.event_type === 'CHEQUE_REMINDER' && e.status === 'PENDING'
  );
  const pendingTotalAmount = pendingCheques.reduce((sum, c) => sum + (c.amount || 0), 0);
  const dueTodayCount = events.filter(
    (e) => (e.date_bs === todayStrBs || e.date_ad === todayStrAd) && e.status === 'PENDING'
  ).length;

  return (
    <div className="space-y-4">
      {/* Quick Jump Bar */}
      <QuickJumpBar currentNav="calendar" onNavigate={onNavigate} />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-indigo-600" />
            <span>Cheque Clearances & Calendar</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Maturity tracking, party cheque clearance alerts, and business schedule
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Calendar Type Switch: BS vs AD */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setCalendarMode('BS')}
              className={`px-3 py-1 rounded-md font-medium transition-all ${
                calendarMode === 'BS'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              वि.सं. (BS Nepali)
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode('AD')}
              className={`px-3 py-1 rounded-md font-medium transition-all ${
                calendarMode === 'AD'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ई.सं. (AD English)
            </button>
          </div>

          <button
            type="button"
            onClick={fetchEvents}
            className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded-md shadow-2xs"
            title="Refresh events"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setNewDateAd(selectedDateAd);
              setNewDateBs(selectedDateBs);
              setAddEventOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Cheque / Reminder</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Pending Cheques</span>
            <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
              {pendingCheques.length} <span className="text-xs font-sans text-slate-400 font-normal">cheques</span>
            </div>
            <div className="text-[11px] text-indigo-700 font-mono font-semibold mt-0.5">
              NPR {pendingTotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-lg">
            <Banknote className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Due Today</span>
            <div className="text-xl font-bold font-mono text-rose-700 mt-0.5">
              {dueTodayCount} <span className="text-xs font-sans text-slate-400 font-normal">actionable</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Maturity is today</div>
          </div>
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded-lg">
            <Bell className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Total Logged Items</span>
            <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
              {events.length} <span className="text-xs font-sans text-slate-400 font-normal">records</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">All scheduled records</div>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
            <CalendarIcon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Calendar View and Selected Date Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Calendar Grid (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
          {/* Month Navigation Header */}
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  {calendarMode === 'BS' ? (
                    <span className="text-indigo-900 font-extrabold text-lg">
                      {BS_MONTH_NAMES_NP[bsMonth]} {toNepaliDigits(bsYear)}
                      <span className="text-xs font-normal text-slate-500 ml-2">
                        ({BS_MONTH_NAMES_EN[bsMonth]} {bsYear} BS)
                      </span>
                    </span>
                  ) : (
                    <span className="text-indigo-900 font-extrabold text-lg">
                      {new Date(adYear, adMonth, 1).toLocaleString('default', { month: 'long', year: 'numeric' })}
                    </span>
                  )}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleToday}
                className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 rounded-md hover:bg-indigo-50 shadow-2xs transition-colors"
              >
                Today (आज)
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-md border border-slate-200 bg-white shadow-2xs"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-md border border-slate-200 bg-white shadow-2xs"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/90 text-center text-xs font-bold text-slate-700 py-2">
            {calendarMode === 'BS' ? (
              <>
                <span className="text-slate-800">आइतबार</span>
                <span className="text-slate-800">सोमबार</span>
                <span className="text-slate-800">मङ्गलबार</span>
                <span className="text-slate-800">बुधबार</span>
                <span className="text-slate-800">बिहीबार</span>
                <span className="text-slate-800">शुक्रबार</span>
                <span className="text-rose-600 font-extrabold">शनिबार (बिदा)</span>
              </>
            ) : (
              <>
                <span>Sun</span>
                <span>Mon</span>
                <span>Tue</span>
                <span>Wed</span>
                <span>Thu</span>
                <span>Fri</span>
                <span className="text-rose-600 font-bold">Sat</span>
              </>
            )}
          </div>

          {/* Calendar Grid Cells */}
          <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 text-xs">
            {calendarDays.map((dayObj, idx) => {
              const isSelected =
                calendarMode === 'BS'
                  ? dayObj.dateBs === selectedDateBs
                  : dayObj.dateAd === selectedDateAd;

              const cheques = dayObj.cellEvents.filter((e) => e.event_type === 'CHEQUE_REMINDER');
              const customEvts = dayObj.cellEvents.filter((e) => e.event_type !== 'CHEQUE_REMINDER');

              return (
                <div
                  key={`${dayObj.dateAd}-${dayObj.dateBs}-${idx}`}
                  onClick={() => {
                    setSelectedDateAd(dayObj.dateAd);
                    setSelectedDateBs(dayObj.dateBs);
                  }}
                  className={`min-h-[82px] p-2 flex flex-col justify-between cursor-pointer transition-all ${
                    !dayObj.isCurrentMonth
                      ? 'bg-slate-50/40 text-slate-300'
                      : isSelected
                      ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-500 shadow-2xs'
                      : dayObj.isSaturday
                      ? 'bg-rose-50/20 hover:bg-rose-50/40'
                      : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    {/* Primary Date Number */}
                    <div className="flex flex-col items-start leading-none">
                      <span
                        className={`inline-flex items-center justify-center font-bold text-sm tabular-nums rounded px-1.5 py-0.5 ${
                          dayObj.isToday
                            ? 'bg-indigo-600 text-white font-extrabold shadow-xs'
                            : isSelected
                            ? 'text-indigo-900 bg-indigo-100 font-extrabold'
                            : dayObj.isSaturday
                            ? 'text-rose-600 font-bold'
                            : dayObj.isCurrentMonth
                            ? 'text-slate-900 font-bold'
                            : 'text-slate-400 font-medium'
                        }`}
                      >
                        {dayObj.primaryNum}
                      </span>
                    </div>

                    {/* Secondary Date Tag */}
                    <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                      {dayObj.secondaryLabel}
                    </span>
                  </div>

                  {/* Cheque & Event Badges */}
                  <div className="space-y-1 mt-1.5">
                    {cheques.length > 0 && (
                      <div
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold truncate flex items-center gap-1 ${
                          cheques.some((c) => c.status === 'PENDING')
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : cheques.some((c) => c.status === 'BOUNCED')
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                        title={`${cheques.length} Cheque(s)`}
                      >
                        <span>💰 {cheques.length} Chq</span>
                      </div>
                    )}

                    {customEvts.length > 0 && (
                      <div
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium truncate bg-purple-50 text-purple-800 border border-purple-200"
                        title={customEvts[0].title}
                      >
                        <span>🔔 {customEvts[0].title}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Date Agenda Drawer (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block tracking-wider">
                Selected Date Agenda
              </span>
              <h4 className="text-base font-bold text-slate-900 mt-0.5">
                {calendarMode === 'BS' ? (
                  <>
                    <span className="text-indigo-900">{selectedDateBs} BS</span>
                    <span className="text-xs text-slate-500 font-normal ml-2">({selectedDateAd} AD)</span>
                  </>
                ) : (
                  <>
                    <span className="text-indigo-900">{selectedDateAd} AD</span>
                    <span className="text-xs text-slate-500 font-normal ml-2">({selectedDateBs} BS)</span>
                  </>
                )}
              </h4>
            </div>

            <button
              type="button"
              onClick={() => {
                setNewDateAd(selectedDateAd);
                setNewDateBs(selectedDateBs);
                setAddEventOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded shadow-2xs transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>

          <div className="p-3.5 flex-1 overflow-y-auto space-y-3">
            {selectedDateEvents.length > 0 ? (
              selectedDateEvents.map((evt) => (
                <div
                  key={evt.id}
                  className={`p-3 rounded-lg border text-xs space-y-2 transition-all ${
                    evt.status === 'CLEARED'
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : evt.status === 'BOUNCED' || evt.status === 'CANCELLED'
                      ? 'bg-rose-50/40 border-rose-200'
                      : 'bg-white border-slate-200 shadow-2xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {evt.event_type === 'CHEQUE_REMINDER' ? (
                          <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                          <Bell className="w-4 h-4 text-indigo-600 shrink-0" />
                        )}
                        <span>{evt.title}</span>
                      </div>
                      {evt.party_name && (
                        <div className="text-[11px] text-slate-600 mt-0.5 font-medium">
                          Party: {evt.party_name}
                        </div>
                      )}
                      {evt.cheque_number && (
                        <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                          Cheque No: {evt.cheque_number} {evt.bank_name ? `(${evt.bank_name})` : ''}
                        </div>
                      )}
                      {evt.amount && evt.amount > 0 ? (
                        <div className="text-xs font-bold text-indigo-800 font-mono mt-1">
                          NPR {evt.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </div>
                      ) : null}
                    </div>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        evt.status === 'CLEARED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : evt.status === 'BOUNCED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {evt.status}
                    </span>
                  </div>

                  {evt.description && (
                    <p className="text-[11px] text-slate-500 italic">{evt.description}</p>
                  )}

                  {/* Actions for Cheque / Event */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    {evt.status === 'PENDING' ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(evt.id, 'CLEARED')}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded flex items-center gap-1 shadow-2xs"
                        >
                          <Check className="w-3 h-3" />
                          <span>Clear Cheque</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(evt.id, 'BOUNCED')}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200"
                        >
                          Bounce
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(evt.id, 'PENDING')}
                        className="text-[10px] text-slate-500 hover:text-slate-800 underline"
                      >
                        Reset to Pending
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(evt.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-xs text-slate-400 italic">
                No cheques or events scheduled on {calendarMode === 'BS' ? selectedDateBs : selectedDateAd}.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Custom Event Modal */}
      <Modal
        isOpen={addEventOpen}
        onClose={() => setAddEventOpen(false)}
        title="Add Cheque or Calendar Reminder"
        subtitle="Mark an alert for cheque maturity, tax dates, or supplier tasks"
        size="md"
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          {eventError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{eventError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event / Reminder Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewType('CHEQUE_REMINDER')}
                className={`py-1.5 px-3 text-xs font-semibold rounded-md border text-center transition-colors ${
                  newType === 'CHEQUE_REMINDER'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Cheque Clearance
              </button>
              <button
                type="button"
                onClick={() => setNewType('CUSTOM_EVENT')}
                className={`py-1.5 px-3 text-xs font-semibold rounded-md border text-center transition-colors ${
                  newType === 'CUSTOM_EVENT'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Custom Event / Reminder
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Title / Memo <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={newType === 'CHEQUE_REMINDER' ? 'e.g., Lumbini Pustak Cheque Clearance' : 'e.g., Monthly VAT/PAN Return Due'}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <DatePickerBS
            label="Maturity / Event Date"
            valueAd={newDateAd}
            valueBs={newDateBs}
            onChange={(ad, bs) => {
              setNewDateAd(ad);
              setNewDateBs(bs);
            }}
            required
          />

          {newType === 'CHEQUE_REMINDER' && (
            <div className="space-y-3 p-3 bg-slate-50 rounded-md border border-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cheque Number</label>
                  <input
                    type="text"
                    value={newChequeNo}
                    onChange={(e) => setNewChequeNo(e.target.value)}
                    placeholder="0041289"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={newBank}
                    onChange={(e) => setNewBank(e.target.value)}
                    placeholder="e.g., Siddhartha Bank"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cheque Amount (NPR)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newAmount || ''}
                  onChange={(e) => setNewAmount(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded font-mono font-bold"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description / Notes</label>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional notes or details to remember..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAddEventOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEvent}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors shadow-2xs disabled:opacity-50"
            >
              {savingEvent ? 'Saving...' : 'Save Reminder'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
