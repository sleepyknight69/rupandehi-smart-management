import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Info, Trash2, X } from 'lucide-react';

type ConfirmTone = 'danger' | 'warning' | 'primary';

interface ConfirmInputOptions {
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  multiline?: boolean;
  type?: 'text' | 'password';
  helperText?: string;
}

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  input?: ConfirmInputOptions;
}

interface DialogState extends ConfirmOptions {
  mode: 'confirm' | 'prompt';
  resolve: (value: any) => void;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: ConfirmOptions & { input?: ConfirmInputOptions }) => Promise<string | null>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

const toneStyles: Record<ConfirmTone, {
  iconWrap: string;
  icon: React.ComponentType<{ className?: string }>;
  confirmButton: string;
  accent: string;
}> = {
  danger: {
    iconWrap: 'bg-rose-100 text-rose-600 ring-rose-200',
    icon: Trash2,
    confirmButton: 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-400/40',
    accent: 'from-rose-500 via-red-500 to-orange-500',
  },
  warning: {
    iconWrap: 'bg-amber-100 text-amber-600 ring-amber-200',
    icon: AlertTriangle,
    confirmButton: 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-400/40',
    accent: 'from-amber-400 via-orange-400 to-rose-400',
  },
  primary: {
    iconWrap: 'bg-purple-100 text-purple-600 ring-purple-200',
    icon: Info,
    confirmButton: 'bg-purple-600 hover:bg-purple-700 focus-visible:ring-purple-400/40',
    accent: 'from-purple-500 via-violet-500 to-indigo-500',
  },
};

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<DialogState | null>(null);

  const close = useCallback((value: any) => {
    const current = dialogRef.current;
    dialogRef.current = null;
    current?.resolve(value);
    setDialog(null);
    setInputValue('');
    setInputError(null);
  }, []);

  const cancel = useCallback(() => {
    if (!dialog) return;
    close(dialog.mode === 'prompt' ? null : false);
  }, [dialog, close]);

  const accept = useCallback(() => {
    if (!dialog) return;
    if (dialog.input?.required && !inputValue.trim()) {
      setInputError('This field is required.');
      inputRef.current?.focus();
      return;
    }
    close(dialog.mode === 'prompt' ? inputValue.trim() : true);
  }, [dialog, inputValue, close]);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setInputError(null);
        setInputValue(options.input?.defaultValue || '');
        const next: DialogState = { ...options, mode: 'confirm', resolve };
        dialogRef.current = next;
        setDialog(next);
      }),
    []
  );

  const prompt = useCallback(
    (options: ConfirmOptions & { input?: ConfirmInputOptions }) =>
      new Promise<string | null>((resolve) => {
        setInputError(null);
        setInputValue(options.input?.defaultValue || '');
        const next: DialogState = { ...options, mode: 'prompt', resolve };
        dialogRef.current = next;
        setDialog(next);
      }),
    []
  );

  const isDialogOpen = Boolean(dialog);

  useEffect(() => {
    if (!isDialogOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.dataset.rsmConfirmOpen = 'true';
    return () => {
      document.body.style.overflow = previousOverflow;
      delete document.body.dataset.rsmConfirmOpen;
    };
  }, [isDialogOpen]);

  // Focus only when a dialog opens. This must NOT depend on inputValue,
  // otherwise every keystroke would re-focus and re-select the field.
  useEffect(() => {
    if (!dialog) return;

    const timer = window.setTimeout(() => {
      if (dialog.input) {
        inputRef.current?.focus();
        if (
          inputRef.current instanceof HTMLInputElement &&
          dialog.input.type !== 'password'
        ) {
          inputRef.current.select();
        }
      } else if ((dialog.tone || 'danger') === 'danger') {
        cancelButtonRef.current?.focus();
      } else {
        confirmButtonRef.current?.focus();
      }
    }, 80);

    return () => window.clearTimeout(timer);
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
        return;
      }

      if (event.key === 'Enter') {
        const target = event.target as HTMLElement | null;
        const isLongText = target?.tagName === 'TEXTAREA' || target?.tagName === 'BUTTON';
        if (!isLongText) {
          event.preventDefault();
          event.stopImmediatePropagation();
          accept();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [dialog, cancel, accept]);

  const value: ConfirmContextValue = { confirm, prompt };

  return (
    <ConfirmContext.Provider value={value}>
      {children}

      {dialog && (() => {
        const tone = dialog.tone || (dialog.mode === 'prompt' ? 'primary' : 'danger');
        const styles = toneStyles[tone];
        const Icon = styles.icon;

        return (
          <div
            className="fixed inset-0 z-[100000] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[3px] animate-fade-in no-print"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) cancel();
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rsm-confirm-title"
            aria-describedby={dialog.message ? 'rsm-confirm-message' : undefined}
          >
            <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-fade-in-zoom-in-95">
              <div className={`h-1 w-full bg-gradient-to-r ${styles.accent}`} />

              <button
                type="button"
                onClick={cancel}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="px-5 pb-5 pt-5">
                <div className="flex items-start gap-3.5">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${styles.iconWrap}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 pr-5">
                    <h2 id="rsm-confirm-title" className="text-[15px] font-bold leading-6 text-slate-900">
                      {dialog.title}
                    </h2>
                    {dialog.message && (
                      <p
                        id="rsm-confirm-message"
                        className="mt-1 whitespace-pre-line text-[12px] leading-5 text-slate-600"
                      >
                        {dialog.message}
                      </p>
                    )}
                  </div>
                </div>

                {dialog.input && (
                  <div className="mt-4">
                    {dialog.input.label && (
                      <label className="mb-1.5 block text-[11px] font-semibold text-slate-700">
                        {dialog.input.label}
                      </label>
                    )}
                    {dialog.input.multiline ? (
                      <textarea
                        ref={inputRef as React.RefObject<HTMLTextAreaElement>}
                        value={inputValue}
                        onChange={(event) => {
                          setInputValue(event.target.value);
                          if (inputError) setInputError(null);
                        }}
                        placeholder={dialog.input.placeholder}
                        rows={3}
                        className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-[12px] leading-5 text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-purple-400 focus:ring-4 focus:ring-purple-500/10"
                      />
                    ) : (
                      <input
                        ref={inputRef as React.RefObject<HTMLInputElement>}
                        type={dialog.input.type || 'text'}
                        autoComplete={dialog.input.type === 'password' ? 'off' : undefined}
                        value={inputValue}
                        onChange={(event) => {
                          setInputValue(event.target.value);
                          if (inputError) setInputError(null);
                        }}
                        placeholder={dialog.input.placeholder}
                        className={`w-full rounded-xl border px-3 py-2 text-[12px] text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:ring-4 ${
                          inputError
                            ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/10'
                            : 'border-slate-300 focus:border-purple-400 focus:ring-purple-500/10'
                        }`}
                      />
                    )}
                    {dialog.input.helperText && !inputError && (
                      <p className="mt-1 text-[10px] text-slate-500">{dialog.input.helperText}</p>
                    )}
                    {inputError && (
                      <p className="mt-1 flex items-center gap-1 text-[10.5px] font-medium text-rose-600">
                        <AlertCircle className="h-3 w-3" />
                        {inputError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
                <button
                  ref={cancelButtonRef}
                  type="button"
                  onClick={cancel}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[11.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300/50"
                >
                  {dialog.cancelLabel || 'Cancel'}
                </button>
                <button
                  ref={confirmButtonRef}
                  type="button"
                  onClick={accept}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[11.5px] font-bold text-white shadow-sm transition-all hover:brightness-110 focus:outline-none focus-visible:ring-4 active:scale-[0.99] ${styles.confirmButton}`}
                >
                  <Check className="h-3.5 w-3.5" />
                  {dialog.confirmLabel || (dialog.mode === 'prompt' ? 'Save' : 'Confirm')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </ConfirmContext.Provider>
  );
};

export function useConfirm(): ConfirmContextValue {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirm must be used inside a ConfirmProvider');
  }
  return context;
}
