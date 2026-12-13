import React, { useMemo, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { AlertCircle, Check, Copy, Download, QrCode, Smartphone } from 'lucide-react';
import { Modal } from './Modal';
import {
  buildDynamicPaymentQr,
  PaymentProviderConfig,
} from '../services/fonepayQr';
import { showPopupAlert } from '../services/alert';

interface PaymentQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  provider: PaymentProviderConfig | null;
  amount: number;
  billNumber?: string;
  merchantName?: string;
}

const themeForProvider = (provider: PaymentProviderConfig | null) => {
  const id = (provider?.id || '').toLowerCase();
  const kind = provider?.kind;

  if (id === 'esewa' || kind === 'esewa') {
    return {
      labelClass: 'text-emerald-700',
      chipClass: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
      iconClass: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    };
  }
  if (id === 'khalti' || kind === 'khalti') {
    return {
      labelClass: 'text-purple-700',
      chipClass: 'bg-purple-50 text-purple-700 ring-purple-100',
      iconClass: 'bg-purple-50 text-purple-600 ring-purple-100',
    };
  }
  if (id.includes('bank')) {
    return {
      labelClass: 'text-sky-700',
      chipClass: 'bg-sky-50 text-sky-700 ring-sky-100',
      iconClass: 'bg-sky-50 text-sky-600 ring-sky-100',
    };
  }
  return {
    labelClass: 'text-rose-700',
    chipClass: 'bg-rose-50 text-rose-700 ring-rose-100',
    iconClass: 'bg-rose-50 text-rose-600 ring-rose-100',
  };
};

export const PaymentQRModal: React.FC<PaymentQRModalProps> = ({
  isOpen,
  onClose,
  provider,
  amount,
  billNumber,
  merchantName,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = themeForProvider(provider);

  const result = useMemo(() => {
    if (!provider) {
      return { payload: null as string | null, warning: null as string | null, error: 'No payment provider selected.' };
    }
    if (!provider.template || !provider.template.trim()) {
      return { payload: null, warning: null, error: `${provider.label} QR string is not configured.` };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { payload: null, warning: null, error: 'Add at least one item with a valid amount first.' };
    }
    try {
      const built = buildDynamicPaymentQr(provider, amount, billNumber);
      return { payload: built.payload, warning: built.warning || null, error: null };
    } catch (err: any) {
      return { payload: null, warning: null, error: err?.message || `Could not generate the ${provider.label} QR.` };
    }
  }, [provider, amount, billNumber]);

  const copyPayload = async () => {
    if (!result.payload) return;
    try {
      await navigator.clipboard.writeText(result.payload);
      showPopupAlert('Payment QR string copied.', 'Copied', 'success');
    } catch {
      showPopupAlert('Could not copy the payment QR string.', 'Copy Failed', 'error');
    }
  };

  const downloadQr = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${(provider?.id || 'payment-qr').replace(/[^a-z0-9-]/gi, '-')}-${billNumber || amount.toFixed(2)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${provider?.label || 'Payment'} QR`}
      subtitle="Scan with the matching mobile banking or wallet app"
      size="sm"
    >
      <div className="space-y-4">
        {result.error ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
            <p className="mt-2 text-sm font-semibold text-amber-800">QR not available</p>
            <p className="mt-1 text-xs leading-5 text-amber-700">{result.error}</p>
            <p className="mt-2 text-[11px] leading-5 text-amber-700">
              Configure it in <strong>Settings → Profile &amp; Tax → Dynamic Payment QR</strong>.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-4 text-center shadow-sm">
              <div className="mb-3 flex items-center justify-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${theme.iconClass}`}>
                  <QrCode className="h-4 w-4" />
                </span>
                <div className="text-left">
                  <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${theme.labelClass}`}>
                    {provider?.label}
                  </p>
                  <p className="text-[10px] text-slate-500">Dynamic payment QR</p>
                </div>
              </div>

              <div className="mx-auto inline-flex rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <QRCodeCanvas
                  value={result.payload as string}
                  size={230}
                  level="M"
                  includeMargin
                  ref={canvasRef}
                />
              </div>

              <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Amount to pay
              </p>
              <p className="text-2xl font-bold tabular-nums text-slate-900">
                NPR {amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-700">
                {merchantName || 'RSM Merchant'}
              </p>
              {billNumber && (
                <p className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${theme.chipClass}`}>
                  Paid to bill : {billNumber}
                </p>
              )}
            </div>

            {result.warning && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[10.5px] leading-5 text-amber-800 ring-1 ring-amber-100">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{result.warning}</span>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[11px] leading-5 text-sky-800 ring-1 ring-sky-100">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This QR is generated for the exact invoice amount. Verify the payment in the
                provider/bank app before clearing the invoice.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={downloadQr}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={copyPayload}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy QR string
              </button>
            </div>

            <details className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <summary className="cursor-pointer text-[10px] font-semibold text-slate-500">
                Technical QR details
              </summary>
              <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-2 text-[9px] leading-4 text-slate-200">
                {result.payload}
              </pre>
            </details>

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-emerald-600">
              <Check className="h-3 w-3" />
              Amount embedded in QR
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
