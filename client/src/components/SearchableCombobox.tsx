import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Check, ChevronDown, X } from 'lucide-react';
import { focusNextFormField } from '../utils/keyboardNavigation';

export interface ComboboxOption {
  id: number | string;
  label: string;
  subLabel?: string;
  badge?: string;
  badgeColor?: string;
  raw?: any;
}

interface SearchableComboboxProps {
  options: ComboboxOption[];
  value: number | string | null;
  onChange: (value: any, option?: ComboboxOption) => void;
  placeholder?: string;
  disabled?: boolean;
  onAddNew?: () => void;
  addNewText?: string;
  className?: string;
  autoFocus?: boolean;
  id?: string;
  name?: string;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

export const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Type to search...',
  disabled = false,
  onAddNew,
  addNewText = '+ Add',
  className = '',
  autoFocus = false,
  id,
  name,
  inputProps
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    width: 0,
    placeAbove: false
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => String(o.id) === String(value));

  // Determine current text displayed in the input
  const displayValue = isTyping ? query : selectedOption ? selectedOption.label : '';

  // Filter options based on typed query - fuzzy/word-by-word search
  const filteredOptions = options.filter((o) => {
    if (!isTyping || !query.trim()) return true;
    const terms = query.toLowerCase().split(/\s+/).filter(t => t.length > 0);
    const label = o.label.toLowerCase();
    const subLabel = o.subLabel?.toLowerCase() || '';
    const badge = o.badge?.toLowerCase() || '';
    const haystack = `${label} ${subLabel} ${badge}`;
    
    // All search terms must match somewhere in the combined text (word-by-word fuzzy)
    return terms.every(term => haystack.includes(term));
  });

  const updatePosition = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const placeAbove = spaceBelow < 320 && rect.top > 320;
      // Increased min width from 280 to 420 to show full item names
      const calculatedWidth = Math.min(window.innerWidth - 16, Math.max(rect.width, 420));
      const calculatedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - calculatedWidth - 8));
      setMenuPos({
        top: placeAbove ? rect.top - 4 : rect.bottom + 4,
        left: calculatedLeft,
        width: calculatedWidth,
        placeAbove
      });
    }
  };

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScroll = (e: Event) => {
        if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {
          return;
        }
        updatePosition();
      };
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', updatePosition);
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', updatePosition);
      };
    }
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
        setIsTyping(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Keep highlighted item visible on arrow keys
  useEffect(() => {
    if (isOpen && listRef.current) {
      const activeEl = listRef.current.children[highlightedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleSelect = (option: ComboboxOption, advanceFocus = true) => {
    onChange(option.id, option);
    setIsOpen(false);
    setIsTyping(false);
    setQuery('');

    if (advanceFocus && inputRef.current) {
      // Advance to next field in the form
      setTimeout(() => {
        if (inputRef.current) {
          focusNextFormField(inputRef.current);
        }
      }, 50);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(0, undefined);
    setQuery('');
    setIsTyping(false);
    inputRef.current?.focus();
  };

  const handleFocus = () => {
    if (disabled) return;
    updatePosition();
    setIsOpen(true);
    // Auto-select text so typing directly replaces previous value
    inputRef.current?.select();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setQuery(text);
    setIsTyping(true);
    setHighlightedIndex(0);
    if (!isOpen) {
      updatePosition();
      setIsOpen(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        updatePosition();
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev < filteredOptions.length - 1 ? prev + 1 : prev));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        updatePosition();
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
      }
    } else if (e.key === 'Enter') {
      if (isOpen && filteredOptions.length > 0 && filteredOptions[highlightedIndex]) {
        e.preventDefault();
        e.stopPropagation();
        handleSelect(filteredOptions[highlightedIndex], true);
      } else if (!isOpen) {
        // Dropdown closed: let normal Enter navigation advance to next field
        e.preventDefault();
        if (inputRef.current) {
          focusNextFormField(inputRef.current);
        }
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        setIsTyping(false);
      }
    } else if (e.key === 'Tab') {
      if (isOpen && filteredOptions.length > 0 && isTyping) {
        // Select highlighted on Tab
        handleSelect(filteredOptions[highlightedIndex], false);
      }
      setIsOpen(false);
      setIsTyping(false);
    }
  };

  const dropdownPortal = isOpen && !disabled && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={dropdownRef}
          role="listbox"
          style={{
            position: 'fixed',
            top: menuPos.placeAbove ? undefined : `${menuPos.top}px`,
            bottom: menuPos.placeAbove ? `${window.innerHeight - menuPos.top}px` : undefined,
            left: `${menuPos.left}px`,
            width: `${menuPos.width}px`,
            zIndex: 9999
          }}
          className="bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[45dvh] sm:max-h-72 animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Header indicator when filtering */}
          {isTyping && query.trim() && (
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Matching: &ldquo;<strong className="text-slate-800">{query}</strong>&rdquo;</span>
              <span>{filteredOptions.length} found</span>
            </div>
          )}

          {/* Options List */}
          <div ref={listRef} className="overflow-y-auto max-h-[38dvh] sm:max-h-56 divide-y divide-slate-50">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const isSelected = String(opt.id) === String(value);
                const isHighlighted = idx === highlightedIndex;
                return (
                  <div
                    key={opt.id}
                    onClick={() => handleSelect(opt, true)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`px-3 py-2.5 text-sm font-medium cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-rsm-50 text-rsm-900 font-bold'
                        : isHighlighted
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="whitespace-normal break-words font-semibold">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                              opt.badgeColor || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subLabel && (
                        <div className="text-xs text-slate-400 whitespace-normal break-words mt-0.5">
                          {opt.subLabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-rsm-600" />
                      )}
                      {isHighlighted && !isSelected && (
                        <span className="text-[10px] text-slate-400 font-mono">↵ Enter</span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">
                <p>No matching records found.</p>
                {onAddNew && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      setIsTyping(false);
                      onAddNew();
                    }}
                    className="mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{addNewText} &ldquo;{query}&rdquo;</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Add row footer */}
          {onAddNew && filteredOptions.length > 0 && (
            <div className="p-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Can&apos;t find what you need?</span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsTyping(false);
                  onAddNew();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-rsm-600 hover:bg-rsm-700 rounded shadow-xs transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>{addNewText}</span>
              </button>
            </div>
          )}
        </div>,
        document.body
      )
    : null;

  return (
    <div
      ref={containerRef}
      className={`relative inline-block w-full ${className}`}
    >
      <div className="relative flex items-center">
        {/* Directly editable input box */}
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          value={displayValue}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          {...inputProps}
          className={`w-full py-2 pl-3 pr-14 text-sm font-semibold bg-white border rounded-md shadow-2xs transition-colors focus:outline-none focus:ring-1 focus:ring-rsm-500 focus:border-rsm-500 ${
            disabled ? 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200' : 'text-slate-900 border-slate-300 hover:border-slate-400'
          }`}
        />

        {/* Action icons right inside the input box */}
        <div className="absolute right-1.5 flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              onClick={handleClear}
              className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
              title="Clear selection"
            >
              <X className="w-3 h-3" />
            </button>
          )}

          {onAddNew && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                setIsOpen(false);
                setIsTyping(false);
                onAddNew();
              }}
              className="p-1 text-rsm-600 hover:text-rsm-800 hover:bg-rsm-50 rounded transition-colors"
              title={addNewText}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setIsTyping(false);
              } else {
                inputRef.current?.focus();
              }
            }}
            className="p-1 text-slate-400 hover:text-slate-600 rounded"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {dropdownPortal}
    </div>
  );
};
