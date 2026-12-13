import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCircle2,
  FileImage,
  Hash,
  Loader2,
  PackagePlus,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { Modal } from './Modal';
import { SearchableCombobox, ComboboxOption } from './SearchableCombobox';
import { useConfirm } from './ConfirmDialog';
import { QuickItemModal } from './QuickItemModal';
import { QuickPartyModal } from './QuickPartyModal';
import {
  BillScanItemOption,
  BillScanKind,
  BillScanPartyOption,
  ScannedBill,
  scanBillPhoto,
} from '../services/billScan';
import { Account, Item } from '../types';

interface BillScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  kind: BillScanKind;
  items: BillScanItemOption[];
  parties: BillScanPartyOption[];
  hasExistingData?: boolean;
  onApply: (bill: ScannedBill) => void;
  onItemCreated?: (item: Item) => void;
  onPartyCreated?: (account: Account) => void;
}

type Phase = 'capture' | 'scanning' | 'review';
type ScannedLine = ScannedBill['items'][number];

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const KIND_LABELS: Record<BillScanKind, { title: string; party: string; subtitle: string }> = {
  purchase: {
    title: 'Scan Purchase Bill',
    party: 'Supplier',
    subtitle: 'Photo of a supplier bill — fills the purchase form, you review and save.',
  },
  sale: {
    title: 'Scan Sales Bill',
    party: 'Customer',
    subtitle: 'Photo of a customer bill or sales slip — fills the invoice, you review and save.',
  },
  purchaseReturn: {
    title: 'Scan Bill for Purchase Return',
    party: 'Supplier',
    subtitle: 'Scan the original supplier bill, then set the quantity you are returning.',
  },
  saleReturn: {
    title: 'Scan Bill for Sales Return',
    party: 'Customer',
    subtitle: 'Scan the original customer invoice, then set the quantity being returned.',
  },
};

const TIPS = [
  'Place the bill flat on a table in good light.',
  'Keep the whole bill inside the photo, including the total.',
  'Avoid shadows and blurry fingers over the amount.',
];

function recalcLine(line: ScannedLine): ScannedLine {
  const gross = round2(line.quantity * line.rate);
  const discount = round2(gross * ((Number(line.discountPct) || 0) / 100));
  const net = round2(gross - discount);
  return {
    ...line,
    grossAmount: gross,
    discountAmount: discount,
    netAmount: net,
    amount: net,
  };
}

export const BillScanModal: React.FC<BillScanModalProps> = ({
  isOpen,
  onClose,
  kind,
  items,
  parties,
  hasExistingData = false,
  onApply,
  onItemCreated,
  onPartyCreated,
}) => {
  const { confirm } = useConfirm();
  const [phase, setPhase] = useState<Phase>('capture');
  const [preview, setPreview] = useState<string | null>(null);
  const [data, setData] = useState<ScannedBill | null>(null);
  const [partyId, setPartyId] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [extraItems, setExtraItems] = useState<BillScanItemOption[]>([]);
  const [extraParties, setExtraParties] = useState<BillScanPartyOption[]>([]);
  const [createItemIndex, setCreateItemIndex] = useState<number | null>(null);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const labels = KIND_LABELS[kind];
  const usesSupplier = kind === 'purchase' || kind === 'purchaseReturn';

  useEffect(() => {
    if (!isOpen) {
      setPhase('capture');
      setPreview(null);
      setData(null);
      setPartyId(0);
      setError(null);
      setIsDragging(false);
      setExtraItems([]);
      setExtraParties([]);
      setCreateItemIndex(null);
      setPartyModalOpen(false);
      setDuplicateAcknowledged(false);
    }
  }, [isOpen]);

  const mergedItems = useMemo(() => {
    const seen = new Set<number>();
    return [...items, ...extraItems].filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }, [items, extraItems]);

  const mergedParties = useMemo(() => {
    const seen = new Set<number>();
    return [...parties, ...extraParties].filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }, [parties, extraParties]);

  const itemOptions: ComboboxOption[] = useMemo(
    () =>
      mergedItems.map((item) => ({
        id: item.id,
        label: `[${item.code}] ${item.name}`,
        subLabel: item.unitSymbol ? `Unit: ${item.unitSymbol}` : undefined,
        badge: item.rate ? `NPR ${item.rate}` : undefined,
        badgeColor: 'bg-slate-100 text-slate-600 border border-slate-200',
        raw: item,
      })),
    [mergedItems]
  );

  const partyOptions: ComboboxOption[] = useMemo(
    () =>
      mergedParties.map((party) => ({
        id: party.id,
        label: party.name,
        subLabel: [party.phone, party.address].filter(Boolean).join(' • ') || undefined,
        badge: party.pan ? `PAN: ${party.pan}` : undefined,
        badgeColor: 'bg-amber-50 text-amber-800 border border-amber-200',
        raw: party,
      })),
    [mergedParties]
  );

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;

    setError(null);
    setData(null);
    setPreview(null);
    setDuplicateAcknowledged(false);
    setPhase('scanning');

    try {
      const result = await scanBillPhoto(kind, file);
      setPreview(result.preview);
      setData(result.bill);
      setPartyId(result.bill.partyId || 0);
      setPhase('review');
    } catch (err: any) {
      setError(err?.message || 'Could not read this bill. Try again with a clearer photo.');
      setPhase('capture');
    }
  };

  const patchHeader = (patch: Partial<ScannedBill>) => {
    setData((previous) => (previous ? { ...previous, ...patch } : previous));
  };

  const patchLine = (index: number, patch: Partial<ScannedLine>) => {
    setData((previous) => {
      if (!previous) return previous;
      const nextItems = previous.items.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        return recalcLine({ ...line, ...patch });
      });
      return { ...previous, items: nextItems };
    });
  };

  const addLine = () => {
    setData((previous) =>
      previous
        ? {
            ...previous,
            items: [
              ...previous.items,
              recalcLine({
                rawName: '',
                name: '',
                nameEnglish: null,
                code: null,
                itemId: null,
                unitId: null,
                unitSymbol: null,
                quantity: 1,
                rate: 0,
                grossAmount: 0,
                discountPct: 0,
                discountAmount: 0,
                netAmount: 0,
                amount: 0,
                matched: false,
                matchScore: 0,
                matchConfidence: 'NONE',
                suggestions: [],
                catalogPrice: 0,
              }),
            ],
          }
        : previous
    );
  };

  const removeLine = (index: number) => {
    setData((previous) =>
      previous
        ? { ...previous, items: previous.items.filter((_, lineIndex) => lineIndex !== index) }
        : previous
    );
  };

  const chooseParty = (value: number | string) => {
    const numeric = Number(value) || 0;
    const party = mergedParties.find((entry) => entry.id === numeric);
    setPartyId(numeric);
    patchHeader({
      partyId: numeric || null,
      partyName: party?.name || data?.partyName || null,
      partyMatched: Boolean(party),
      partyMatchMethod: party ? 'NAME' : 'NONE',
      partyPhone: party?.phone ?? data?.partyPhone ?? null,
      partyAddress: party?.address ?? data?.partyAddress ?? null,
      partyPan: party?.pan ?? data?.partyPan ?? null,
    });
  };

  const chooseItem = (index: number, value: number | string, option?: ComboboxOption) => {
    const item = option?.raw as BillScanItemOption | undefined;
    if (!item) {
      patchLine(index, {
        itemId: null,
        matched: false,
        name: data?.items[index]?.rawName || '',
        code: null,
        matchConfidence: 'NONE',
      });
      return;
    }

    const current = data?.items[index];
    patchLine(index, {
      itemId: item.id,
      name: item.name,
      code: item.code,
      unitId: item.unitId ?? null,
      unitSymbol: item.unitSymbol ?? null,
      matched: true,
      matchConfidence: 'HIGH',
      rate: current && current.rate > 0 ? current.rate : item.rate || 0,
    });
  };

  const applySuggestion = (index: number, suggestion: ScannedLine['suggestions'][number]) => {
    const item = mergedItems.find((entry) => entry.id === suggestion.itemId);
    if (!item) return;
    const current = data?.items[index];
    patchLine(index, {
      itemId: item.id,
      name: item.name,
      code: item.code,
      unitId: item.unitId ?? null,
      unitSymbol: item.unitSymbol ?? null,
      matched: true,
      matchConfidence: 'HIGH',
      rate: current && current.rate > 0 ? current.rate : item.rate || 0,
    });
  };

  const creatingLine = createItemIndex !== null ? data?.items[createItemIndex] : null;

  const grossSubtotal = round2(
    (data?.items || []).reduce((sum, line) => sum + round2(line.quantity * line.rate), 0)
  );
  const lineDiscountTotal = round2(
    (data?.items || []).reduce((sum, line) => sum + round2(line.grossAmount * (line.discountPct / 100)), 0)
  );
  const netSubtotal = round2(grossSubtotal - lineDiscountTotal);
  const invoiceDiscount =
    data?.discountMode === 'INVOICE' ? round2(data.tradeDiscount) : 0;
  const expectedTotal = round2(netSubtotal - invoiceDiscount + (data?.vat || 0));
  const unmatchedCount = (data?.items || []).filter((line) => !line.itemId).length;
  const hasQuantity = (data?.items || []).some((line) => line.quantity > 0);
  const duplicateBlocked = Boolean(data?.duplicateInvoice && !duplicateAcknowledged);
  const canApply = Boolean(data && data.items.length > 0 && hasQuantity && !duplicateBlocked);

  const handleApply = async () => {
    if (!data) return;

    if (hasExistingData) {
      const proceed = await confirm({
        title: 'Replace the current lines?',
        message:
          'This form already has item lines. Filling from the scanned bill will replace them. Your saved transactions are not affected.',
        confirmLabel: 'Fill form',
        cancelLabel: 'Keep current lines',
        tone: 'warning',
      });
      if (!proceed) return;
    }

    const party = mergedParties.find((entry) => entry.id === partyId);
    const cleaned: ScannedBill = {
      ...data,
      partyId: party?.id ?? data.partyId ?? null,
      partyName: party?.name ?? data.partyName ?? null,
      partyMatched: Boolean(party) || data.partyMatched,
      items: data.items.filter((line) => line.quantity > 0),
      grossSubtotal,
      subtotal: netSubtotal,
      total: data.total > 0 ? data.total : expectedTotal,
    };

    onApply(cleaned);
    onClose();
  };

  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
      >
        Cancel
      </button>

      <div className="flex items-center gap-2">
        {phase === 'review' && (
          <button
            type="button"
            onClick={() => {
              setPhase('capture');
              setData(null);
              setPreview(null);
              setError(null);
              setDuplicateAcknowledged(false);
            }}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:inline-flex"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Scan another
          </button>
        )}

        <button
          type="button"
          disabled={phase !== 'review' || !canApply}
          onClick={handleApply}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          Fill form
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={labels.title} subtitle={labels.subtitle} size="lg" footer={footer}>
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11.5px] leading-5 text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {phase === 'capture' && (
          <>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                const file = event.dataTransfer.files?.[0];
                handleFile(file);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging ? 'border-blue-400 bg-blue-50' : 'border-slate-300 bg-slate-50'
              }`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200">
                <ScanLine className="h-7 w-7" />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-800">Take a photo of the bill</p>
              <p className="mt-1 text-[11.5px] leading-5 text-slate-500">
                Works with any supplier format. The photo is read on the server, then deleted.
                Nothing is saved until you press the save button in the form.
              </p>

              <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <Camera className="h-4 w-4" />
                  Take photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  Choose image
                </button>
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(event) => {
                  handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                className="hidden"
                onChange={(event) => {
                  handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                For the best result
              </p>
              <ul className="mt-1.5 space-y-1 text-[11px] leading-5 text-slate-600">
                {TIPS.map((tip) => (
                  <li key={tip} className="flex gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {phase === 'scanning' && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 px-6 py-12 text-center">
            <div className="relative flex h-16 w-16 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-blue-100" />
              <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <Loader2 className="h-7 w-7 animate-spin" />
              </span>
            </div>
            <p className="mt-4 text-sm font-bold text-slate-800">Reading the bill...</p>
            <p className="mt-1 max-w-xs text-[11.5px] leading-5 text-slate-500">
              Finding the {labels.party.toLowerCase()}, bill number, date, items, quantity, rate
              and discount. This usually takes 3–10 seconds.
            </p>
          </div>
        )}

        {phase === 'review' && data && (
          <>
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {preview ? (
                <img
                  src={preview}
                  alt="Scanned bill"
                  className="h-20 w-16 shrink-0 rounded-lg border border-slate-200 object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                  <FileImage className="h-6 w-6" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Bill read successfully
                  {data.confidence !== null && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 ring-1 ring-emerald-100">
                      {Math.round(data.confidence * 100)}% confidence
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[10.5px] leading-4 text-slate-500">
                  Check every line below. You can change the {labels.party.toLowerCase()}, bill
                  number, date, item, quantity, rate and discount before filling the form.
                </p>
                <p className="mt-1 text-[9.5px] text-slate-400">
                  {data.meta.model} • {(data.meta.elapsedMs / 1000).toFixed(1)}s
                </p>
              </div>
            </div>

            {data.missingFields.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Needs your attention:</strong> {data.missingFields.join(', ')}.
                </span>
              </div>
            )}

            {data.duplicateInvoice && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-rose-800">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Possible duplicate invoice
                </p>
                <p className="mt-1 text-[10.5px] leading-5 text-rose-700">
                  Bill <strong>{data.billNo}</strong> from{' '}
                  <strong>{data.duplicateInvoice.partyName || data.partyName}</strong> already
                  exists as <strong>{data.duplicateInvoice.number}</strong>
                  {data.duplicateInvoice.dateAd ? ` dated ${data.duplicateInvoice.dateAd}` : ''} for
                  NPR {data.duplicateInvoice.total.toFixed(2)}.
                </p>
                <label className="mt-2 flex cursor-pointer items-start gap-2 text-[10.5px] font-medium text-rose-800">
                  <input
                    type="checkbox"
                    checked={duplicateAcknowledged}
                    onChange={(event) => setDuplicateAcknowledged(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-rose-300 text-rose-600"
                  />
                  <span>I checked the photo — this is a different bill, not a duplicate.</span>
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <UserRound className="h-3 w-3" />
                  {labels.party}
                  {!partyId && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-800">
                      CHECK
                    </span>
                  )}
                </label>
                <div className="flex items-start gap-1.5">
                  <div className="min-w-0 flex-1">
                    <div className={!partyId ? 'rounded-lg ring-2 ring-amber-300' : ''}>
                      <SearchableCombobox
                        options={partyOptions}
                        value={partyId}
                        onChange={(value) => chooseParty(value)}
                        placeholder={`Search or select ${labels.party.toLowerCase()}...`}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPartyModalOpen(true)}
                    className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"
                    title={`Create a new ${labels.party.toLowerCase()}`}
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                </div>
                {data.partyName && (
                  <p className="mt-1 truncate text-[10px] text-slate-500">
                    On bill: <span className="font-medium text-slate-700">{data.partyName}</span>
                    {data.partyPan ? ` • PAN ${data.partyPan}` : ''}
                    {data.partyAddress ? ` • ${data.partyAddress}` : ''}
                    {data.partyMatchMethod === 'PAN' ? ' • matched by PAN' : ''}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Hash className="h-3 w-3" />
                    Bill No.
                  </label>
                  <input
                    type="text"
                    value={data.billNo || ''}
                    onChange={(event) => patchHeader({ billNo: event.target.value || null })}
                    placeholder="Bill number"
                    className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400 ${
                      data.billNo ? 'border-slate-300' : 'border-amber-400 bg-amber-50'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <CalendarDays className="h-3 w-3" />
                    Bill date (AD)
                  </label>
                  <input
                    type="date"
                    value={data.dateAd || ''}
                    onChange={(event) => patchHeader({ dateAd: event.target.value || null })}
                    className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400 ${
                      data.dateAd ? 'border-slate-300' : 'border-amber-400 bg-amber-50'
                    }`}
                  />
                  {data.dateBs && (
                    <p className="mt-1 text-[9.5px] text-slate-400">Printed BS: {data.dateBs}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">Payment on bill</span>
              <span className="font-semibold text-slate-700">
                {data.paymentMode || 'Not printed'}
              </span>
              {data.paymentModeAmbiguous && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-800">
                  choose cash/credit when saving
                </span>
              )}
            </div>

            {!data.totalMatches && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800 ring-1 ring-amber-100">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  The bill total does not match the scanned lines. Compare against the photo and
                  fix any quantity, rate or discount before saving.
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Items found ({data.items.length})
                </p>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3 w-3" />
                  Add line
                </button>
              </div>

              {data.items.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-[11px] text-amber-800">
                  No items were detected. Add the item lines manually below, or scan a clearer
                  photo.
                </div>
              ) : (
                data.items.map((line, index) => (
                  <div
                    key={`${line.rawName}-${index}`}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                          Line {index + 1}
                          {!line.itemId && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-800">
                              MATCH ITEM
                            </span>
                          )}
                          {line.itemId && line.matchConfidence === 'HIGH' && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-800">
                              MATCHED
                            </span>
                          )}
                          {line.itemId && line.matchConfidence !== 'HIGH' && (
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[8.5px] font-bold text-sky-800">
                              CHECK MATCH
                            </span>
                          )}
                        </p>
                        {line.rawName && line.rawName !== line.name && (
                          <p className="mt-0.5 truncate text-[10px] text-slate-500">
                            On bill: <span className="font-medium text-slate-700">{line.rawName}</span>
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(index)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove this line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-1.5">
                      <SearchableCombobox
                        options={itemOptions}
                        value={line.itemId || 0}
                        onChange={(value, option) => chooseItem(index, value, option)}
                        placeholder="Search catalog item..."
                      />
                    </div>

                    {(!line.itemId || line.matchConfidence !== 'HIGH') &&
                      line.suggestions.filter((suggestion) => suggestion.itemId !== line.itemId).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Similar:
                        </span>
                        {line.suggestions
                          .filter((suggestion) => suggestion.itemId !== line.itemId)
                          .slice(0, 3)
                          .map((suggestion) => (
                            <button
                              key={suggestion.itemId}
                              type="button"
                              onClick={() => applySuggestion(index, suggestion)}
                              className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9.5px] font-medium text-sky-800 hover:bg-sky-100"
                              title={`${suggestion.code} • ${Math.round(suggestion.score * 100)}% match`}
                            >
                              {suggestion.name} ({Math.round(suggestion.score * 100)}%)
                            </button>
                          ))}
                      </div>
                    )}

                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setCreateItemIndex(index)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <PackagePlus className="h-3 w-3" />
                        Create new item from this line
                      </button>

                      <span className="text-[9.5px] text-slate-400">
                        Gross {round2(line.quantity * line.rate).toFixed(2)} • Disc{' '}
                        {round2(line.quantity * line.rate * (line.discountPct / 100)).toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="mb-0.5 block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Qty
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.quantity}
                          onChange={(event) =>
                            patchLine(index, { quantity: Number(event.target.value) || 0 })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-xs font-medium tabular-nums focus:border-blue-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Rate (gross)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.rate}
                          onChange={(event) =>
                            patchLine(index, { rate: Number(event.target.value) || 0 })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-xs font-medium tabular-nums focus:border-blue-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Dis. %
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={line.discountPct}
                          onChange={(event) =>
                            patchLine(index, { discountPct: Number(event.target.value) || 0 })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-xs font-medium tabular-nums focus:border-blue-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Net amount
                        </label>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-right text-xs font-bold tabular-nums text-slate-800">
                          {round2(
                            line.quantity * line.rate * (1 - (line.discountPct || 0) / 100)
                          ).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Gross subtotal (qty × rate)</span>
                <span className="font-semibold tabular-nums">NPR {grossSubtotal.toFixed(2)}</span>
              </div>
              {lineDiscountTotal > 0 && (
                <div className="flex justify-between py-0.5 text-slate-600">
                  <span>Line discounts</span>
                  <span className="font-semibold tabular-nums">- NPR {lineDiscountTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Net subtotal</span>
                <span className="font-semibold tabular-nums">NPR {netSubtotal.toFixed(2)}</span>
              </div>
              {data.tradeDiscount > 0 && (
                <div className="flex justify-between py-0.5 text-slate-600">
                  <span>
                    Trade discount
                    {data.discountMode === 'LINE' ? ' (already included above)' : ''}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {data.discountMode === 'INVOICE' ? '- ' : ''}NPR {data.tradeDiscount.toFixed(2)}
                  </span>
                </div>
              )}
              {data.vat > 0 && (
                <div className="flex justify-between py-0.5 text-slate-600">
                  <span>VAT on bill</span>
                  <span className="font-semibold tabular-nums">NPR {data.vat.toFixed(2)}</span>
                </div>
              )}
              <div className="mt-1 flex justify-between border-t border-slate-300 pt-1.5 text-sm font-bold text-slate-900">
                <span>Bill total</span>
                <span className="tabular-nums">NPR {data.total.toFixed(2)}</span>
              </div>
              <div className="mt-1 flex justify-between text-[10.5px] text-slate-500">
                <span>Catalog total from lines</span>
                <span className="tabular-nums">NPR {expectedTotal.toFixed(2)}</span>
              </div>
            </div>

            {data.discountMode === 'LINE' && (
              <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[10.5px] leading-5 text-sky-800 ring-1 ring-sky-100">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  The trade discount is already included in the line discounts. It will not be
                  deducted a second time.
                </span>
              </div>
            )}

            {data.discountMode === 'INVOICE' && (
              <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[10.5px] leading-5 text-sky-800 ring-1 ring-sky-100">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  The trade discount is a bill-level discount. It will be applied once as the
                  invoice discount in the form.
                </span>
              </div>
            )}

            {data.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Check before saving
                </p>
                <ul className="mt-1 space-y-0.5 text-[10.5px] leading-5 text-amber-800">
                  {data.warnings.map((warning) => (
                    <li key={warning}>• {warning}</li>
                  ))}
                  {unmatchedCount > 0 && (
                    <li>
                      • {unmatchedCount} line{unmatchedCount > 1 ? 's' : ''} not matched to an
                      item. Pick an item, create one, or the form will ask you to match it.
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[10.5px] leading-5 text-sky-800 ring-1 ring-sky-100">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                This only fills the form. Nothing is saved until you press{' '}
                <strong>Post &amp; Save</strong>, so you can correct any misread number.
              </span>
            </div>
          </>
        )}
      </div>

      </Modal>

      <QuickItemModal
        isOpen={createItemIndex !== null}
        onClose={() => setCreateItemIndex(null)}
        defaultType="BOOK"
        initialValues={
          creatingLine
            ? {
                name: creatingLine.rawName || creatingLine.name,
                unitId: creatingLine.unitId || undefined,
                unitSymbol: creatingLine.unitSymbol || undefined,
                purchasePrice: creatingLine.rate,
                defaultPurchaseDiscountPct: creatingLine.discountPct,
                mrp: usesSupplier ? undefined : creatingLine.rate,
                sellingPrice: usesSupplier ? undefined : creatingLine.rate,
              }
            : undefined
        }
        onCreated={(item) => {
          const index = createItemIndex;
          if (index === null) return;
          const option: BillScanItemOption = {
            id: item.id,
            name: item.name,
            code: item.code,
            unitId: item.unit_id ?? null,
            unitSymbol: item.unit_symbol ?? null,
            rate: usesSupplier
              ? item.purchase_price || item.mrp || item.selling_price || 0
              : item.mrp || item.selling_price || item.purchase_price || 0,
          };
          setExtraItems((previous) => [...previous.filter((entry) => entry.id !== item.id), option]);
          onItemCreated?.(item);
          patchLine(index, {
            itemId: item.id,
            name: item.name,
            code: item.code,
            unitId: item.unit_id ?? data?.items[index]?.unitId ?? null,
            unitSymbol: item.unit_symbol ?? data?.items[index]?.unitSymbol ?? null,
            matched: true,
            matchConfidence: 'HIGH',
            suggestions: [],
          });
          setCreateItemIndex(null);
        }}
      />

      <QuickPartyModal
        isOpen={partyModalOpen}
        onClose={() => setPartyModalOpen(false)}
        partyType={usesSupplier ? 'SUPPLIER' : 'CUSTOMER'}
        initialValues={{
          name: data?.partyName || '',
          phone: data?.partyPhone || '',
          panNumber: data?.partyPan || '',
          address: data?.partyAddress || '',
        }}
        onCreated={(account) => {
          const option: BillScanPartyOption = {
            id: account.id,
            name: account.name,
            address: account.address,
            phone: account.phone,
            pan: account.pan_number,
          };
          setExtraParties((previous) => [
            ...previous.filter((entry) => entry.id !== account.id),
            option,
          ]);
          onPartyCreated?.(account);
          setPartyId(account.id);
          patchHeader({
            partyId: account.id,
            partyName: account.name,
            partyMatched: true,
            partyMatchMethod: 'NAME',
            partyAddress: account.address,
            partyPhone: account.phone,
            partyPan: account.pan_number,
          });
          setPartyModalOpen(false);
        }}
      />
    </>
  );
};
