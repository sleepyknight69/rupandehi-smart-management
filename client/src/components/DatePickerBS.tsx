import React, { useState, useEffect, useRef } from 'react';
import { Calendar as CalendarIcon, ArrowRightLeft, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { focusNextFormField } from '../utils/keyboardNavigation';
import {
  adToBs,
  bsToAd,
  isValidBsDate,
  parseBsDate,
  formatBsDate,
  getTodayDatePair,
  getDaysInBsMonth,
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NP,
  BS_DAYS_OF_WEEK_NP,
  toNepaliDigits
} from '../services/dateUtils';
import { useAuth } from '../context/AuthContext';

interface DatePickerProps {
  label?: string;
  valueAd: string; // YYYY-MM-DD
  valueBs: string; // YYYY-MM-DD
  onChange: (ad: string, bs: string) => void;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  hint?: string;
}

export const DatePickerBS: React.FC<DatePickerProps> = ({
  label = 'Date',
  valueAd,
  valueBs,
  onChange,
  required = false,
  disabled = false,
  error,
  hint
}) => {
  const { datePreference, activeFiscalYear } = useAuth();
  const [activeInputMode, setActiveInputMode] = useState<'BS' | 'AD'>(datePreference || 'BS');
  const [bsInput, setBsInput] = useState(valueBs || '');
  const [adInput, setAdInput] = useState(valueAd || '');
  const [localError, setLocalError] = useState<string | null>(null);

  // Calendar popover state
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Active view in BS calendar
  const today = getTodayDatePair();
  const initialParsed = parseBsDate(valueBs || today.bs);
  const [viewYear, setViewYear] = useState<number>(initialParsed.year || 2082);
  const [viewMonth, setViewMonth] = useState<number>(initialParsed.month || 4); // 1-12

  useEffect(() => {
    setActiveInputMode(datePreference || 'BS');
  }, [datePreference]);

  useEffect(() => {
    setBsInput(valueBs || '');
    setAdInput(valueAd || '');
    if (valueBs) {
      const p = parseBsDate(valueBs);
      if (p.year >= 2000) {
        setViewYear(p.year);
        setViewMonth(p.month);
      }
    }
  }, [valueAd, valueBs]);

  // Click outside listener to close calendar popup
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setIsCalendarOpen(false);
      }
    };
    if (isCalendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCalendarOpen]);

  const commitBsDate = (cleanBs: string) => {
    if (isValidBsDate(cleanBs)) {
      try {
        const derivedAd = bsToAd(cleanBs);
        setAdInput(derivedAd);
        setLocalError(null);

        // Validate fiscal year range if active
        if (activeFiscalYear) {
          if (cleanBs < activeFiscalYear.start_date_bs || cleanBs > activeFiscalYear.end_date_bs) {
            setLocalError(`Date outside active FY (${activeFiscalYear.start_date_bs} to ${activeFiscalYear.end_date_bs})`);
          }
        }
        onChange(derivedAd, cleanBs);
      } catch {
        setLocalError('Invalid BS date format.');
      }
    } else {
      setLocalError('Invalid BS date format or month day count (e.g. YYYY-MM-DD)');
    }
  };

  const handleBsChange = (newBs: string) => {
    setBsInput(newBs);
    setLocalError(null);

    if (!newBs.trim()) {
      if (required) setLocalError('Date is required');
      return;
    }

    // If typed a full 10-char date or matches standard format, try committing
    const parts = newBs.trim().split(/[-/.]/);
    if (parts.length === 3 && parts[0].length === 4 && parts[1].length >= 1 && parts[2].length >= 1) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 32) {
        const formatted = formatBsDate(y, m, d);
        if (isValidBsDate(formatted)) {
          commitBsDate(formatted);
        }
      }
    }
  };

  const handleBsBlur = () => {
    if (!bsInput.trim()) return;
    const parts = bsInput.trim().split(/[-/.]/);
    if (parts.length === 3) {
      let y: number;
      let m: number;
      let d: number;
      if (parts[0].length === 4) {
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
        d = parseInt(parts[2], 10);
      } else {
        d = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
        y = parseInt(parts[2], 10);
      }
      if (!isNaN(y) && !isNaN(m) && !isNaN(d) && y >= 2000) {
        const formatted = formatBsDate(y, m, d);
        setBsInput(formatted);
        commitBsDate(formatted);
        return;
      }
    }
    if (!isValidBsDate(bsInput)) {
      setLocalError('Invalid BS date format (use YYYY-MM-DD, e.g. 2082-04-15)');
    }
  };

  const handleAdChange = (newAd: string) => {
    setAdInput(newAd);
    setLocalError(null);

    if (!newAd) {
      if (required) setLocalError('Date is required');
      return;
    }

    const derivedBs = adToBs(newAd);
    setBsInput(derivedBs);

    if (activeFiscalYear) {
      if (newAd < activeFiscalYear.start_date_ad || newAd > activeFiscalYear.end_date_ad) {
        setLocalError(`Date outside fiscal year (${activeFiscalYear.start_date_ad} to ${activeFiscalYear.end_date_ad})`);
      }
    }
    onChange(newAd, derivedBs);
  };

  const handleSelectBsDay = (day: number) => {
    const formatted = formatBsDate(viewYear, viewMonth, day);
    setBsInput(formatted);
    commitBsDate(formatted);
    setIsCalendarOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const setToday = () => {
    const t = getTodayDatePair();
    setAdInput(t.ad);
    setBsInput(t.bs);
    const p = parseBsDate(t.bs);
    setViewYear(p.year);
    setViewMonth(p.month);
    setLocalError(null);
    onChange(t.ad, t.bs);
  };

  // Calendar calculations for viewYear and viewMonth
  const daysInCurrentMonth = getDaysInBsMonth(viewYear, viewMonth);
  let firstDayWeekday = 0; // 0 = Sunday, 6 = Saturday
  try {
    const firstDayAd = bsToAd(formatBsDate(viewYear, viewMonth, 1));
    firstDayWeekday = new Date(firstDayAd).getDay();
  } catch {
    firstDayWeekday = 0;
  }

  const selectedBsParsed = valueBs ? parseBsDate(valueBs) : null;
  const todayBsParsed = parseBsDate(today.bs);

  const availableYears = [2078, 2079, 2080, 2081, 2082, 2083, 2084, 2085, 2086, 2087, 2088, 2089, 2090];

  return (
    <div className="w-full relative" ref={containerRef}>
      <div className="h-5 flex items-center justify-between mb-1.5">
        <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wide truncate">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={setToday}
            className="text-[11px] text-rsm-600 hover:text-rsm-800 font-semibold cursor-pointer px-1 py-0.5 rounded hover:bg-rsm-50"
          >
            Today
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setActiveInputMode((prev) => (prev === 'BS' ? 'AD' : 'BS'))}
            className="inline-flex items-center gap-1 text-[10px] text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded font-medium transition-colors cursor-pointer"
            title="Switch input between Bikram Sambat (BS) and English (AD)"
          >
            <ArrowRightLeft className="w-3 h-3 text-rsm-600" />
            Mode: <span className="font-bold text-rsm-700">{activeInputMode}</span>
          </button>
        </div>
      </div>

      <div className="relative rounded-md shadow-2xs h-9">
        {/* Calendar popover toggle button */}
        <button
          type="button"
          onClick={() => {
            if (!disabled) setIsCalendarOpen(!isCalendarOpen);
          }}
          title="Open Bikram Sambat Calendar (Hamro Patro)"
          className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-500 hover:text-rsm-600 cursor-pointer transition-colors"
        >
          <CalendarIcon className="w-4 h-4" />
        </button>

        {activeInputMode === 'BS' ? (
          <input
            type="text"
            value={bsInput}
            onChange={(e) => handleBsChange(e.target.value)}
            onBlur={handleBsBlur}
            onFocus={() => { if (!disabled) setIsCalendarOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleBsBlur();
                setIsCalendarOpen(false);
                focusNextFormField(e.currentTarget);
              }
            }}
            placeholder="YYYY-MM-DD (e.g. 2082-04-15)"
            disabled={disabled}
            className={`block w-full h-9 pl-8 pr-22 py-1.5 text-xs rounded-md border ${
              localError || error
                ? 'border-red-400 focus:ring-red-500 focus:border-red-500'
                : 'border-slate-300 focus:ring-rsm-500 focus:border-rsm-500'
            } text-slate-900 bg-white placeholder-slate-400 font-mono focus:outline-hidden disabled:bg-slate-100 disabled:cursor-not-allowed`}
          />
        ) : (
          <input
            type="date"
            value={adInput}
            onChange={(e) => handleAdChange(e.target.value)}
            onFocus={() => { if (!disabled) setIsCalendarOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setIsCalendarOpen(false);
                focusNextFormField(e.currentTarget);
              }
            }}
            disabled={disabled}
            className={`block w-full h-9 pl-8 pr-22 py-1.5 text-xs rounded-md border ${
              localError || error
                ? 'border-red-400 focus:ring-red-500 focus:border-red-500'
                : 'border-slate-300 focus:ring-rsm-500 focus:border-rsm-500'
            } text-slate-900 bg-white font-mono focus:outline-hidden disabled:bg-slate-100 disabled:cursor-not-allowed`}
          />
        )}

        {/* Equivalent date counterpart badge */}
        <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none">
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
            {activeInputMode === 'BS' ? (adInput ? `AD: ${adInput}` : 'AD: -') : (bsInput ? `BS: ${bsInput}` : 'BS: -')}
          </span>
        </div>
      </div>

      {(localError || error) ? (
        <p className="mt-1 text-xs text-red-600 font-medium">{localError || error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}

      {/* Interactive Bikram Sambat Mini Calendar Popover */}
      {isCalendarOpen && (
        <div
          ref={popoverRef}
          className="absolute z-50 mt-1 left-0 w-72 bg-white rounded-lg shadow-xl border border-slate-200 p-3 text-xs select-none"
        >
          {/* Header Controls: Month & Year Selector */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
            <div className="flex items-center gap-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 text-slate-800 rounded px-1.5 py-1 text-xs font-bold cursor-pointer"
              >
                {BS_MONTH_NAMES_NP.map((nameNp, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {nameNp} ({BS_MONTH_NAMES_EN[idx]})
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 text-slate-800 rounded px-1.5 py-1 text-xs font-bold cursor-pointer font-mono"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} ({toNepaliDigits(yr)})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900 cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900 cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsCalendarOpen(false)}
                className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 cursor-pointer ml-1"
                title="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Weekday Labels (Sun to Sat) */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-slate-500 mb-1 text-[11px]">
            {BS_DAYS_OF_WEEK_NP.map((dayName, idx) => (
              <div key={idx} className={idx === 6 ? 'text-red-500' : ''}>
                {dayName}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {/* Blank offset cells for starting weekday */}
            {Array.from({ length: firstDayWeekday }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-7 w-7" />
            ))}

            {/* Day numbers */}
            {Array.from({ length: daysInCurrentMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const isSelected =
                selectedBsParsed &&
                selectedBsParsed.year === viewYear &&
                selectedBsParsed.month === viewMonth &&
                selectedBsParsed.day === dayNum;

              const isToday =
                todayBsParsed.year === viewYear &&
                todayBsParsed.month === viewMonth &&
                todayBsParsed.day === dayNum;

              const weekdayCol = (firstDayWeekday + idx) % 7;
              const isSaturday = weekdayCol === 6;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => handleSelectBsDay(dayNum)}
                  className={`h-7 w-7 flex items-center justify-center rounded-md font-medium text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-rsm-600 text-white font-bold shadow-xs'
                      : isToday
                      ? 'bg-rsm-100 text-rsm-800 font-bold border border-rsm-400'
                      : isSaturday
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Footer with Today Jump */}
          <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Hamro Patro BS Calendar</span>
            <button
              type="button"
              onClick={() => {
                setToday();
                setIsCalendarOpen(false);
              }}
              className="text-rsm-600 font-bold hover:underline cursor-pointer"
            >
              Today: {toNepaliDigits(today.bs)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
