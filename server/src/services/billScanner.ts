import { dbHelper } from '../db/connection';
import { bsToAd, isValidBsDate } from './nepaliDate';

export type BillScanKind = 'purchase' | 'sale' | 'purchaseReturn' | 'saleReturn';

const KINDS: BillScanKind[] = ['purchase', 'sale', 'purchaseReturn', 'saleReturn'];

export interface VisionConfig {
  endpoint: string;
  model: string;
  apiKey: string;
}

export interface ScannedLine {
  rawName: string;
  name: string;
  code: string | null;
  itemId: number | null;
  unitId: number | null;
  unitSymbol: string | null;
  quantity: number;
  rate: number;
  amount: number;
  matched: boolean;
  matchScore: number;
  catalogPrice: number;
}

export interface ScannedBill {
  kind: BillScanKind;
  partyName: string | null;
  partyId: number | null;
  partyMatched: boolean;
  partyAddress: string | null;
  partyPhone: string | null;
  partyPan: string | null;
  billNo: string | null;
  dateAd: string | null;
  dateBs: string | null;
  items: ScannedLine[];
  subtotal: number;
  discount: number;
  vat: number;
  total: number;
  totalMatches: boolean;
  matchedDocumentId: number | null;
  matchedDocumentNumber: string | null;
  confidence: number | null;
  warnings: string[];
  meta: {
    model: string;
    elapsedMs: number;
  };
}

interface CatalogItem {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  unit_id: number | null;
  unit_symbol: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number;
}

interface CatalogAccount {
  id: number;
  name: string;
  alias: string | null;
  address: string | null;
  phone: string | null;
  pan_number: string | null;
  group_name: string | null;
  group_nature: string | null;
}

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function isBillScanKind(value: unknown): value is BillScanKind {
  return typeof value === 'string' && KINDS.includes(value as BillScanKind);
}

function normalizeText(value: string | null | undefined): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const previous = new Array<number>(b.length + 1);
  const current = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) previous[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }

  return previous[b.length];
}

function textSimilarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;

  if (left.includes(right) || right.includes(left)) {
    const ratio = Math.min(left.length, right.length) / Math.max(left.length, right.length);
    return clamp(0.68 + ratio * 0.27, 0, 0.98);
  }

  const leftTokens = new Set(left.split(' ').filter(Boolean));
  const rightTokens = new Set(right.split(' ').filter(Boolean));
  let shared = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) shared += 1;
  });
  const union = new Set([...leftTokens, ...rightTokens]).size || 1;
  const jaccard = shared / union;

  const distance = levenshtein(left, right);
  const levenshteinScore = 1 - distance / Math.max(left.length, right.length);

  return clamp(Math.max(jaccard * 0.95, levenshteinScore * 0.9), 0, 0.97);
}

function bestTextScore(candidate: string, targets: Array<string | null | undefined>): number {
  let best = 0;
  for (const target of targets) {
    if (!target) continue;
    best = Math.max(best, textSimilarity(candidate, target));
  }
  return best;
}

function normalizeEndpoint(endpoint: string): string {
  let value = (endpoint || '').trim().replace(/\/+$/, '');
  if (!value) value = 'https://generativelanguage.googleapis.com/v1beta/openai';
  if (value.endsWith('/chat/completions')) {
    value = value.slice(0, -'/chat/completions'.length);
  }
  return value;
}

export async function loadVisionConfig(businessId: string): Promise<VisionConfig | null> {
  let setting: any = null;

  try {
    setting = await dbHelper.get(
      `SELECT bill_scan_api_key, bill_scan_model, bill_scan_endpoint
       FROM business_settings
       WHERE business_id = ?`,
      [businessId]
    );

    if (!setting) {
      setting = await dbHelper.get(
        `SELECT bill_scan_api_key, bill_scan_model, bill_scan_endpoint
         FROM business_settings WHERE id = 1`
      );
    }
  } catch {
    // Older databases may not have the bill scan columns until migration runs.
    setting = null;
  }

  const apiKey = String(setting?.bill_scan_api_key || process.env.VISION_API_KEY || '').trim();
  if (!apiKey) return null;

  return {
    apiKey,
    model: String(setting?.bill_scan_model || process.env.VISION_MODEL || 'gemini-3.5-flash-lite').trim(),
    endpoint: normalizeEndpoint(String(setting?.bill_scan_endpoint || process.env.VISION_ENDPOINT || '')),
  };
}

function buildPrompt(kind: BillScanKind): string {
  const kindHint: Record<BillScanKind, string> = {
    purchase:
      'This is a supplier / purchase bill for goods bought by our shop. The party on the bill is the SUPPLIER.',
    sale:
      'This is a customer bill / sales invoice. Our shop is the seller. The party on the bill is the CUSTOMER / buyer.',
    purchaseReturn:
      'This is the original supplier bill for goods we are returning to the supplier. The party is the SUPPLIER.',
    saleReturn:
      'This is the original customer invoice for goods the customer is returning to us. The party is the CUSTOMER.',
  };

  return `You are an expert Nepali accounting bill reader. Read the attached photo of a bill, invoice, purchase voucher, or sales slip and extract its data.

CONTEXT: ${kindHint[kind]}

RULES:
1. Return ONLY one valid JSON object. No markdown, no code fences, no explanation.
2. Never invent items. Only include lines that are actually printed on the bill.
3. Convert Devanagari digits (० १ २ ३ ४ ५ ६ ७ ८ ९) to normal digits.
4. Numbers must be plain JSON numbers without commas, currency symbols, or text.
5. Copy item names exactly as printed. If the printed name is in Nepali, also provide a short English or romanised version in nameEnglish.
6. If quantity is missing, use 1. If rate is missing but amount is present, compute rate = amount / quantity. If amount is missing but rate is present, compute amount = rate * quantity.
7. billDateAd must be in YYYY-MM-DD only when the bill clearly shows an AD (Gregorian) date. If the date is Bikram Sambat, put the printed value in billDateBs and leave billDateAd null. Never guess dates.
8. confidence is a number from 0 to 1 describing how sure you are that the extraction is correct.
9. discount and vat are amounts in NPR, not percentages. If the bill prints only a percentage, put the computed NPR amount.

Return this exact shape:
{
  "partyName": string | null,
  "partyAddress": string | null,
  "partyPhone": string | null,
  "partyPan": string | null,
  "billNo": string | null,
  "billDateAd": string | null,
  "billDateBs": string | null,
  "items": [
    {
      "name": string,
      "nameEnglish": string | null,
      "code": string | null,
      "quantity": number,
      "unit": string | null,
      "rate": number,
      "amount": number
    }
  ],
  "subtotal": number | null,
  "discount": number | null,
  "vat": number | null,
  "total": number | null,
  "confidence": number
}`;
}

function extractJson(text: string): any {
  const cleaned = String(text || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  const candidate = first >= 0 && last > first ? cleaned.slice(first, last + 1) : cleaned;

  return JSON.parse(candidate);
}

function readMessageText(payload: any): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part: any) => (typeof part === 'string' ? part : part?.text || ''))
      .join('\n');
  }
  if (typeof payload?.choices?.[0]?.text === 'string') return payload.choices[0].text;
  return '';
}

async function callVisionModel(
  config: VisionConfig,
  imageBase64: string,
  mimeType: string,
  kind: BillScanKind
): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(`${config.endpoint}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: buildPrompt(kind) },
              {
                type: 'image_url',
                image_url: { url: `data:${mimeType};base64,${imageBase64}` },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const raw = await response.text();
      let detail = raw.slice(0, 400);
      try {
        const parsed = JSON.parse(raw);
        detail = parsed?.error?.message || parsed?.message || detail;
      } catch {
        // Keep the raw text.
      }

      if (response.status === 401 || response.status === 403) {
        throw new Error(`Bill scanner API key was rejected by the vision provider. ${detail}`);
      }
      if (response.status === 404) {
        throw new Error(
          `Vision model "${config.model}" was not found at ${config.endpoint}. Check the model name in Settings → Bill Scanner. ${detail}`
        );
      }
      if (response.status === 429) {
        throw new Error(
          'The free vision API limit has been reached. Wait a minute or try again later, or switch the model in Settings → Bill Scanner.'
        );
      }
      throw new Error(`Vision provider error (${response.status}): ${detail}`);
    }

    const payload = await response.json();
    const text = readMessageText(payload);
    if (!text.trim()) {
      throw new Error('The vision model returned an empty response. Try a clearer photo.');
    }
    return extractJson(text);
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Bill scanning timed out after 90 seconds. Try a smaller or clearer photo.');
    }
    if (err instanceof SyntaxError) {
      throw new Error('The vision model did not return valid JSON. Try scanning the bill again.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.-]/g, '');
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toStringOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text && text.toLowerCase() !== 'null' ? text : null;
}

function parseBillDate(adRaw: unknown, bsRaw: unknown): { dateAd: string | null; dateBs: string | null } {
  const adText = toStringOrNull(adRaw);
  const bsText = toStringOrNull(bsRaw);

  if (adText) {
    const match = adText.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (match) {
      const year = Number(match[1]);
      if (year >= 1990 && year <= 2099) {
        const value = `${year}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
        const parsed = new Date(`${value}T00:00:00Z`);
        if (!Number.isNaN(parsed.getTime())) return { dateAd: value, dateBs: null };
      }
    }
  }

  if (bsText) {
    const match = bsText.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (match) {
      const year = Number(match[1]);
      if (year >= 2070 && year <= 2100) {
        const value = `${year}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
        if (isValidBsDate(value)) {
          return { dateAd: bsToAd(value), dateBs: value };
        }
      }
    }
  }

  return { dateAd: null, dateBs: null };
}

function kindUsesSupplier(kind: BillScanKind): boolean {
  return kind === 'purchase' || kind === 'purchaseReturn';
}

async function loadCatalog(businessId: string): Promise<{ items: CatalogItem[]; accounts: CatalogAccount[] }> {
  const items = await dbHelper.all<CatalogItem>(
    `SELECT i.id, i.code, i.name, i.alias, i.unit_id, u.symbol AS unit_symbol,
            i.purchase_price, i.selling_price, i.mrp
     FROM items i
     LEFT JOIN units u ON i.unit_id = u.id
     WHERE i.is_active = 1`
  );

  let accounts: CatalogAccount[] = [];
  try {
    accounts = await dbHelper.all<CatalogAccount>(
      `SELECT a.id, a.name, a.alias, a.address, a.phone, a.pan_number,
              ag.name AS group_name, ag.nature AS group_nature
       FROM accounts a
       LEFT JOIN account_groups ag ON a.group_id = ag.id
       WHERE a.is_active = 1 AND (a.business_id = ? OR a.business_id IS NULL)`,
      [businessId]
    );
  } catch {
    accounts = await dbHelper.all<CatalogAccount>(
      `SELECT a.id, a.name, a.alias, a.address, a.phone, a.pan_number,
              ag.name AS group_name, ag.nature AS group_nature
       FROM accounts a
       LEFT JOIN account_groups ag ON a.group_id = ag.id
       WHERE a.is_active = 1`
    );
  }

  return { items, accounts };
}

function accountMatchesKind(account: CatalogAccount, kind: BillScanKind): boolean {
  const group = `${account.group_name || ''} ${account.group_nature || ''}`.toLowerCase();
  if (kindUsesSupplier(kind)) {
    return group.includes('creditor') || group.includes('supplier') || account.group_nature === 'LIABILITY';
  }
  return group.includes('debtor') || group.includes('customer') || account.group_nature === 'ASSET';
}

function matchAccount(
  accounts: CatalogAccount[],
  partyName: string | null,
  kind: BillScanKind
): { account: CatalogAccount | null; score: number } {
  const name = toStringOrNull(partyName);
  if (!name) return { account: null, score: 0 };

  let best: CatalogAccount | null = null;
  let bestScore = 0;

  for (const account of accounts) {
    const score = bestTextScore(name, [account.name, account.alias]);
    const adjusted = accountMatchesKind(account, kind) ? clamp(score + 0.06, 0, 1) : score;
    if (adjusted > bestScore) {
      best = account;
      bestScore = adjusted;
    }
  }

  if (!best || bestScore < 0.6) return { account: null, score: bestScore };
  return { account: best, score: bestScore };
}

function matchItem(
  items: CatalogItem[],
  rawName: string,
  englishName: string | null,
  code: string | null,
  kind: BillScanKind
): { item: CatalogItem | null; score: number } {
  const names = [rawName, englishName].filter(Boolean) as string[];
  if (names.length === 0) return { item: null, score: 0 };

  let best: CatalogItem | null = null;
  let bestScore = 0;

  for (const item of items) {
    const score = Math.max(
      ...names.map((name) => bestTextScore(name, [item.name, item.alias]))
    );
    if (code && item.code && normalizeText(code) === normalizeText(item.code)) {
      best = item;
      bestScore = 1;
      break;
    }
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  if (!best || bestScore < 0.62) return { item: null, score: bestScore };
  return { item: best, score: bestScore };
}

function catalogPriceFor(item: CatalogItem | null, kind: BillScanKind): number {
  if (!item) return 0;
  if (kindUsesSupplier(kind)) {
    return round2(item.purchase_price || item.mrp || 0);
  }
  return round2(item.mrp || item.selling_price || 0);
}

async function matchDocument(
  businessId: string,
  kind: BillScanKind,
  billNo: string | null,
  partyId: number | null
): Promise<{ id: number | null; number: string | null }> {
  const number = toStringOrNull(billNo);
  if (!number) return { id: null, number: null };

  try {
    if (kindUsesSupplier(kind)) {
      const row = await dbHelper.get<any>(
        `SELECT id, purchase_number
         FROM purchase_invoices
         WHERE (business_id = ? OR business_id IS NULL)
           AND (LOWER(purchase_number) = LOWER(?) OR LOWER(COALESCE(supplier_bill_no, '')) = LOWER(?))
         ORDER BY id DESC
         LIMIT 1`,
        [businessId, number, number]
      );
      return row ? { id: row.id, number: row.purchase_number } : { id: null, number: null };
    }

    const row = await dbHelper.get<any>(
      `SELECT id, invoice_number
       FROM sales_invoices
       WHERE (business_id = ? OR business_id IS NULL)
         AND LOWER(invoice_number) = LOWER(?)
       ORDER BY id DESC
       LIMIT 1`,
      [businessId, number]
    );
    return row ? { id: row.id, number: row.invoice_number } : { id: null, number: null };
  } catch {
    return { id: null, number: null };
  }
}

export async function scanBillImage(input: {
  businessId: string;
  kind: BillScanKind;
  imageBase64: string;
  mimeType: string;
  config: VisionConfig;
}): Promise<ScannedBill> {
  const startedAt = Date.now();
  const raw = await callVisionModel(input.config, input.imageBase64, input.mimeType, input.kind);

  const warnings: string[] = [];
  const { items: catalogItems, accounts } = await loadCatalog(input.businessId);

  const partyName = toStringOrNull(raw?.partyName);
  const partyMatch = matchAccount(accounts, partyName, input.kind);
  if (partyName && !partyMatch.account) {
    warnings.push(
      `${kindUsesSupplier(input.kind) ? 'Supplier' : 'Customer'} "${partyName}" was not found in your accounts. Select it manually before saving.`
    );
  }

  const rawItems: any[] = Array.isArray(raw?.items) ? raw.items : [];
  if (rawItems.length === 0) {
    warnings.push('No line items were detected on this bill. You can add them manually.');
  }

  const lines: ScannedLine[] = [];

  for (const rawItem of rawItems) {
    const rawName = toStringOrNull(rawItem?.name) || toStringOrNull(rawItem?.nameEnglish) || '';
    if (!rawName) continue;

    const englishName = toStringOrNull(rawItem?.nameEnglish);
    const code = toStringOrNull(rawItem?.code);
    const quantity = Math.max(0, round2(toNumber(rawItem?.quantity)));
    const itemMatch = matchItem(catalogItems, rawName, englishName, code, input.kind);
    const catalogPrice = catalogPriceFor(itemMatch.item, input.kind);

    let rate = round2(toNumber(rawItem?.rate));
    let amount = round2(toNumber(rawItem?.amount));

    const safeQty = quantity > 0 ? quantity : 1;
    if (rate <= 0 && amount > 0) rate = round2(amount / safeQty);
    if (amount <= 0 && rate > 0) amount = round2(rate * safeQty);
    if (rate <= 0) rate = catalogPrice;
    if (amount <= 0) amount = round2(rate * safeQty);

    if (!itemMatch.item) {
      warnings.push(`Item "${rawName}" is not in the catalog. Match or add it before saving.`);
    }

    lines.push({
      rawName,
      name: itemMatch.item?.name || englishName || rawName,
      code: itemMatch.item?.code || code,
      itemId: itemMatch.item?.id || null,
      unitId: itemMatch.item?.unit_id ?? null,
      unitSymbol: itemMatch.item?.unit_symbol ?? null,
      quantity: safeQty,
      rate,
      amount,
      matched: Boolean(itemMatch.item),
      matchScore: round2(itemMatch.score),
      catalogPrice,
    });
  }

  const computedSubtotal = round2(lines.reduce((sum, line) => sum + line.amount, 0));
  const extractedSubtotal = round2(toNumber(raw?.subtotal));
  const discount = round2(toNumber(raw?.discount));
  const vat = round2(toNumber(raw?.vat));
  const extractedTotal = round2(toNumber(raw?.total));

  const total = extractedTotal > 0 ? extractedTotal : round2(computedSubtotal - discount + vat);
  const expectedTotal = round2(computedSubtotal - discount + vat);
  const totalMatches =
    extractedTotal <= 0 ? true : Math.abs(extractedTotal - expectedTotal) <= Math.max(2, expectedTotal * 0.02);

  if (!totalMatches && extractedTotal > 0) {
    warnings.push(
      `Bill total NPR ${extractedTotal.toFixed(2)} does not match the scanned lines (NPR ${expectedTotal.toFixed(2)}). Check the quantity and rate.`
    );
  }

  const { dateAd, dateBs } = parseBillDate(raw?.billDateAd, raw?.billDateBs);
  if (!dateAd) {
    warnings.push('Bill date could not be read. Set the date manually.');
  }

  const document = await matchDocument(input.businessId, input.kind, toStringOrNull(raw?.billNo), partyMatch.account?.id ?? null);

  return {
    kind: input.kind,
    partyName,
    partyId: partyMatch.account?.id ?? null,
    partyMatched: Boolean(partyMatch.account),
    partyAddress: partyMatch.account?.address ?? toStringOrNull(raw?.partyAddress),
    partyPhone: partyMatch.account?.phone ?? toStringOrNull(raw?.partyPhone),
    partyPan: partyMatch.account?.pan_number ?? toStringOrNull(raw?.partyPan),
    billNo: toStringOrNull(raw?.billNo),
    dateAd,
    dateBs,
    items: lines,
    subtotal: extractedSubtotal > 0 ? extractedSubtotal : computedSubtotal,
    discount,
    vat,
    total,
    totalMatches,
    matchedDocumentId: document.id,
    matchedDocumentNumber: document.number,
    confidence: Number.isFinite(Number(raw?.confidence)) ? clamp(Number(raw?.confidence), 0, 1) : null,
    warnings: Array.from(new Set(warnings)),
    meta: {
      model: input.config.model,
      elapsedMs: Date.now() - startedAt,
    },
  };
}
