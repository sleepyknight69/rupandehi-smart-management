import React, { useMemo, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { AlertCircle, Check, Copy, Download, QrCode, Smartphone } from 'lucide-react';
import { Modal } from './Modal';
import { buildDynamicFonePayQr } from '../services/fonepayQr';
import { showPopupAlert } from '../services/alert';

interface FonePayQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  amount: number;
  qrString?: string | null;
  invoiceNumber?: string;
  merchantName?: string;
}

export const FonePayQRModal: React.FC<FonePayQRModalProps> = ({
  isOpen,
  onClose,
  amount,
  qrString,
  invoiceNumber,
  merchantName,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const result = useMemo(() => {
    if (!qrString || !qrString.trim()) {
      return { qr: null as string | null, error: 'No FonePay QR string is configured.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { qr: null as string | null, error: 'Add at least one item with a valid amount first.' };
    }
    try {
      return { qr: buildDynamicFonePayQr(qrString, amount), error: null as string | null };
    } catch (err: any) {
      return { qr: null as string | null, error: err?.message || 'Could not generate the FonePay QR.' };
    }
  }, [qrString, amount]);

  const copyQrString = async () => {
    if (!result.qr) return;
    try {
      await navigator.clipboard.writeText(result.qr);
      showPopupAlert('FonePay QR string copied.', 'Copied', 'success');
    } catch {
      showPopupAlert('Could not copy the FonePay QR string.', 'Copy Failed', 'error');
    }
  };

  const downloadQr = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `fonepay-${invoiceNumber || `qr-${amount.toFixed(2)}`}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="FonePay QR"
      subtitle="Scan with any FonePay-supported banking app"
      size="sm"
    >
      <div className="space-y-4">
        {result.error ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
            <p className="mt-2 text-sm font-semibold text-amber-800">QR not available</p>
            <p className="mt-1 text-xs leading-5 text-amber-700">{result.error}</p>
            {!qrString && (
              <p className="mt-2 text-[11px] leading-5 text-amber-700">
                Add your FonePay merchant QR string in <strong>Settings → Profile &amp; Tax</strong>.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-4 text-center shadow-sm">
              <div className="mb-3 flex items-center justify-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-100">
                  <QrCode className="h-4 w-4" />
                </span>
                <div className="text-left">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-rose-600">
                    FonePay
                  </p>
                  <p className="text-[10px] text-slate-500">Dynamic payment QR</p>
                </div>
              </div>

              <div className="mx-auto inline-flex rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <QRCodeCanvas
                  value={result.qr as string}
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
              {invoiceNumber && <p className="text-[10px] text-slate-400">{invoiceNumber}</p>}
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[11px] leading-5 text-sky-800 ring-1 ring-sky-100">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This QR contains the exact invoice amount. Ask the customer to verify the amount
                shown in their banking app before paying.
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
                onClick={copyQrString}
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
                {result.qr}
              </pre>
            </details>

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-emerald-600">
              <Check className="h-3 w-3" />
              Amount embedded and CRC verified
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
