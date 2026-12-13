import { api } from './api';

export type BillScanKind = 'purchase' | 'sale' | 'purchaseReturn' | 'saleReturn';
export type MatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
export type DiscountMode = 'LINE' | 'INVOICE' | 'MIXED' | 'NONE';

export interface ItemSuggestion {
  itemId: number;
  name: string;
  code: string;
  score: number;
  edition: string | null;
  gradeClass: string | null;
}

export interface ScannedBillLine {
  rawName: string;
  name: string;
  nameEnglish: string | null;
  code: string | null;
  itemId: number | null;
  unitId: number | null;
  unitSymbol: string | null;
  quantity: number;
  rate: number;
  grossAmount: number;
  discountPct: number;
  discountAmount: number;
  netAmount: number;
  amount: number;
  matched: boolean;
  matchScore: number;
  matchConfidence: MatchConfidence;
  suggestions: ItemSuggestion[];
  catalogPrice: number;
}

export interface DuplicateInvoice {
  id: number;
  number: string;
  dateAd: string | null;
  total: number;
  partyName: string | null;
}

export interface ScannedBill {
  kind: BillScanKind;
  partyName: string | null;
  partyId: number | null;
  partyMatched: boolean;
  partyMatchMethod: 'PAN' | 'NAME' | 'NONE';
  partyAddress: string | null;
  partyPhone: string | null;
  partyPan: string | null;
  billNo: string | null;
  dateAd: string | null;
  dateBs: string | null;
  paymentMode: string | null;
  paymentModeAmbiguous: boolean;
  items: ScannedBillLine[];
  grossSubtotal: number;
  subtotal: number;
  tradeDiscount: number;
  discountMode: DiscountMode;
  vat: number;
  total: number;
  totalMatches: boolean;
  duplicateInvoice: DuplicateInvoice | null;
  matchedDocumentId: number | null;
  matchedDocumentNumber: string | null;
  missingFields: string[];
  confidence: number | null;
  warnings: string[];
  meta: {
    model: string;
    elapsedMs: number;
  };
}

export interface BillScanItemOption {
  id: number;
  name: string;
  code: string;
  unitId?: number | null;
  unitSymbol?: string | null;
  rate?: number;
}

export interface BillScanPartyOption {
  id: number;
  name: string;
  address?: string | null;
  phone?: string | null;
  pan?: string | null;
}

export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

const MAX_DIMENSION = 1800;
const JPEG_QUALITY = 0.85;

async function loadBitmap(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D) => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx) => ctx.drawImage(bitmap, 0, 0),
      };
    } catch {
      // Fall through to the HTMLImageElement path.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(
          new Error(
            'This image format is not supported by the browser. If it is an iPhone HEIC photo, take a screenshot or convert it to JPG first.'
          )
        );
      element.src = objectUrl;
    });

    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: (ctx) => ctx.drawImage(image, 0, 0),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageFile(file: File): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a photo of the bill (JPG, PNG or WebP).');
  }

  if (file.size > 25 * 1024 * 1024) {
    throw new Error('This photo is larger than 25 MB. Take a smaller photo.');
  }

  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the photo in this browser.');

  // White background keeps transparent PNGs readable as JPEG.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  bitmap.draw(ctx);

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const base64 = dataUrl.split(',')[1] || '';
  return { dataUrl, base64, mimeType: 'image/jpeg' };
}

export async function scanBillPhoto(
  kind: BillScanKind,
  file: File
): Promise<{ bill: ScannedBill; preview: string }> {
  const compressed = await compressImageFile(file);

  const response = await api.post('/scan/bill', {
    kind,
    imageBase64: compressed.base64,
    mimeType: compressed.mimeType,
  });

  if (!response?.success || !response?.data) {
    throw new Error(response?.error || 'Could not read this bill. Try a clearer photo.');
  }

  return { bill: response.data as ScannedBill, preview: compressed.dataUrl };
}
