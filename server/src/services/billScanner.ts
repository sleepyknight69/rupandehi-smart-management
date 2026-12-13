import { dbHelper } from '../db/connection';
import { bsToAd, isValidBsDate } from './nepaliDate';

export type BillScanKind = 'purchase' | 'sale' | 'purchaseReturn' | 'saleReturn';
export type MatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
export type DiscountMode = 'LINE' | 'INVOICE' | 'MIXED' | 'NONE';

const KINDS: BillScanKind[] = ['purchase', 'sale', 'purchaseReturn', 'saleReturn'];

export interface VisionConfig {
  endpoint: string;
  model: string;
  apiKey: string;
}

export interface ItemSuggestion {
  itemId: number;
  name: string;
  code: string;
  score: number;
  edition: string | null;
  gradeClass: string | null;
}

export interface ScannedLine {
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
  /** Kept as an alias of netAmount for backward compatibility. */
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
  items: ScannedLine[];
  grossSubtotal: number;
  /** Net after line discounts, before any invoice-level trade discount. */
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
  edition: string | null;
  grade_class: string | null;
  subject: string | null;
  language: string | null;
  publisher: string | null;
  isbn: string | null;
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

/* -------------------------------------------------------------------------- */
/* Text normalization and fuzzy matching                                       */
/* -------------------------------------------------------------------------- */

const TOKEN_ALIASES: Record<string, string> = {
  gr: 'grade',
  std: 'grade',
  standard: 'grade',
  class: 'grade',
  edn: 'edition',
  ed: 'edition',
  phy: 'physics',
  chem: 'chemistry',
  maths: 'mathematics',
  math: 'mathematics',
  eng: 'english',
  nep: 'nepali',
  sci: 'science',
  opt: 'optional',
  pcs: '',
  pc: '',
  nos: '',
  pkg: '',
};

function normalizeText(value: string | null | undefined): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalize(value: string | null | undefined): string {
  return normalizeText(value)
    .split(' ')
    .map((token) => (Object.prototype.hasOwnProperty.call(TOKEN_ALIASES, token) ? TOKEN_ALIASES[token] : token))
    .filter(Boolean)
    .join(' ');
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
  const left = canonicalize(a);
  const right = canonicalize(b);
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

/* -------------------------------------------------------------------------- */
/* Grade, edition and subject awareness                                        */
/* -------------------------------------------------------------------------- */

function extractGrade(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = canonicalize(value);

  const explicit = text.match(/\bgrade\s*(\d{1,2})\b/);
  if (explicit) return explicit[1];

  const reversed = text.match(/\b(\d{1,2})\s*grade\b/);
  if (reversed) return reversed[1];

  // A grade field stored as "12" or "Grade-12".
  const onlyNumber = text.match(/^(\d{1,2})$/);
  return onlyNumber ? onlyNumber[1] : null;
}

function extractEdition(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = canonicalize(value);
  // Matches "2082", "2082ed", "2082 edition", etc.
  const match = text.match(/(?:^|\D)(20\d{2})(?!\d)/);
  return match ? match[1] : null;
}

const SUBJECT_WORDS = [
  'physics',
  'chemistry',
  'mathematics',
  'english',
  'nepali',
  'science',
  'accountancy',
  'accounting',
  'economics',
  'social',
  'computer',
  'hindi',
  'sanskrit',
  'health',
  'population',
  'optional',
];

function extractSubjects(value: string | null | undefined): string[] {
  if (!value) return [];
  const tokens = new Set(canonicalize(value).split(' ').filter(Boolean));
  return SUBJECT_WORDS.filter((subject) => tokens.has(subject));
}

function itemGrade(item: CatalogItem): string | null {
  return extractGrade(item.grade_class) || extractGrade(`${item.name} ${item.alias || ''}`);
}

function itemEdition(item: CatalogItem): string | null {
  return extractEdition(item.edition) || extractEdition(item.name);
}

function itemSubjects(item: CatalogItem): string[] {
  const fromFields = extractSubjects(`${item.subject || ''} ${item.name} ${item.alias || ''}`);
  return Array.from(new Set(fromFields));
}

/* -------------------------------------------------------------------------- */
/* Vision provider configuration and call                                      */
/* -------------------------------------------------------------------------- */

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

The bill may come from ANY Nepali publisher, distributor or supplier. Different suppliers use different layouts, so read the printed labels instead of assuming a fixed format. Never hardcode or assume a specific company name.

COMMON ROW FORMAT (but not the only one):
Product description | Qty | Uom | Rate | Dis.% | Net Amount

CALCULATION RULES:
1. grossAmount = quantity * rate (the rate printed before discount).
2. discountAmount = grossAmount * discountPct / 100 when a discount percentage is printed.
3. netAmount = grossAmount - discountAmount. The printed "Net Amount" or "Amount" is normally this net value.
4. Some invoices print a GROSS SUBTOTAL, a separate TRADE DISCOUNT, and a TOTAL that is ALREADY after the trade discount. In that case the line net amounts and the trade discount describe the same discount. Return both, and never subtract the discount twice.
5. If the printed rate is already net of discount and no discount column exists, set discountPct to 0 and grossAmount = netAmount.
6. If a bill-level discount is printed but no per-line discount exists, put it in tradeDiscount and leave per-line discountPct at 0.

GENERAL RULES:
7. Return ONLY one valid JSON object. No markdown, no code fences, no explanation.
8. Never invent items. Only include lines actually printed on the bill.
9. Convert Devanagari digits (० १ २ ३ ४ ५ ६ ७ ८ ९) to normal digits.
10. Numbers must be plain JSON numbers without commas, currency symbols or text.
11. Copy item names exactly as printed. If the printed name is in Nepali, also provide a short English or romanised version in nameEnglish. Keep grade/class and edition details in the name.
12. If quantity is missing use 1. If rate is missing but netAmount is present, compute a best-effort rate. If netAmount is missing but rate is present, compute it.
13. billDateAd must be YYYY-MM-DD only when the bill clearly shows an AD (Gregorian) date. If the date is Bikram Sambat, put the printed value in billDateBs and leave billDateAd null. Never guess dates.
14. paymentModeText must copy exactly what is printed (Cash, Credit, Cash/Credit, नगद, उधार, etc.). If both cash and credit are printed, or it is blank, set paymentModeAmbiguous to true. NEVER guess cash or credit.
15. confidence is a number from 0 to 1 describing how sure you are that the extraction is correct.

Return this exact shape:
{
  "partyName": string | null,
  "partyAddress": string | null,
  "partyPhone": string | null,
  "partyPan": string | null,
  "billNo": string | null,
  "billDateAd": string | null,
  "billDateBs": string | null,
  "paymentModeText": string | null,
  "paymentModeAmbiguous": boolean,
  "items": [
    {
      "name": string,
      "nameEnglish": string | null,
      "code": string | null,
      "quantity": number,
      "unit": string | null,
      "rate": number,
      "discountPct": number,
      "grossAmount": number | null,
      "netAmount": number | null
    }
  ],
  "grossSubtotal": number | null,
  "tradeDiscount": number | null,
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

/* -------------------------------------------------------------------------- */
/* Value helpers                                                               */
/* -------------------------------------------------------------------------- */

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

function normalizePan(value: unknown): string {
  return String(value || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
}

function parseDateParts(
  text: string,
  minYear: number,
  maxYear: number
): { year: number; month: number; day: number } | null {
  let year = 0;
  let month = 0;
  let day = 0;

  const yearFirst = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (yearFirst) {
    year = Number(yearFirst[1]);
    month = Number(yearFirst[2]);
    day = Number(yearFirst[3]);
  } else {
    // Nepali bills often print DD/MM/YYYY (e.g. 31/02/2083).
    const dayFirst = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (dayFirst) {
      day = Number(dayFirst[1]);
      month = Number(dayFirst[2]);
      year = Number(dayFirst[3]);
    }
  }

  if (!year || year < minYear || year > maxYear) return null;
  if (month < 1 || month > 12 || day < 1 || day > 32) return null;
  return { year, month, day };
}

function parseBillDate(adRaw: unknown, bsRaw: unknown): { dateAd: string | null; dateBs: string | null } {
  const adText = toStringOrNull(adRaw);
  const bsText = toStringOrNull(bsRaw);

  if (adText) {
    const parts = parseDateParts(adText, 1990, 2099);
    if (parts) {
      const value = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
      const parsed = new Date(`${value}T00:00:00Z`);
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.getUTCFullYear() === parts.year &&
        parsed.getUTCMonth() + 1 === parts.month &&
        parsed.getUTCDate() === parts.day
      ) {
        return { dateAd: value, dateBs: null };
      }
    }
  }

  if (bsText) {
    const parts = parseDateParts(bsText, 2070, 2100);
    if (parts) {
      const value = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
      if (isValidBsDate(value)) {
        return { dateAd: bsToAd(value), dateBs: value };
      }
    }
  }

  return { dateAd: null, dateBs: null };
}

function kindUsesSupplier(kind: BillScanKind): boolean {
  return kind === 'purchase' || kind === 'purchaseReturn';
}

/* -------------------------------------------------------------------------- */
/* Catalog and matching                                                        */
/* -------------------------------------------------------------------------- */

async function loadCatalog(businessId: string): Promise<{ items: CatalogItem[]; accounts: CatalogAccount[] }> {
  const items = await dbHelper.all<CatalogItem>(
    `SELECT i.id, i.code, i.name, i.alias, i.unit_id, u.symbol AS unit_symbol,
            i.purchase_price, i.selling_price, i.mrp,
            i.edition, i.grade_class, i.subject, i.language, i.publisher, i.isbn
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
  partyPan: string | null,
  kind: BillScanKind
): { account: CatalogAccount | null; score: number; method: 'PAN' | 'NAME' | 'NONE' } {
  const pan = normalizePan(partyPan);
  if (pan) {
    const panMatches = accounts.filter((account) => normalizePan(account.pan_number) === pan);
    if (panMatches.length > 0) {
      const preferred = panMatches.find((account) => accountMatchesKind(account, kind)) || panMatches[0];
      return { account: preferred, score: 1, method: 'PAN' };
    }
  }

  const name = toStringOrNull(partyName);
  if (!name) return { account: null, score: 0, method: 'NONE' };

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

  if (!best || bestScore < 0.6) return { account: null, score: bestScore, method: 'NONE' };
  return { account: best, score: bestScore, method: 'NAME' };
}

interface ItemMatch {
  item: CatalogItem | null;
  score: number;
  confidence: MatchConfidence;
  suggestions: ItemSuggestion[];
}

function matchItem(
  items: CatalogItem[],
  rawName: string,
  englishName: string | null,
  code: string | null,
  kind: BillScanKind
): ItemMatch {
  const names = [rawName, englishName].filter(Boolean) as string[];
  if (names.length === 0) {
    return { item: null, score: 0, confidence: 'NONE', suggestions: [] };
  }

  const scannedGrade = extractGrade(names.join(' '));
  const scannedEdition = extractEdition(names.join(' '));
  const scannedSubjects = extractSubjects(names.join(' '));
  const normalizedCode = code ? normalizeText(code) : '';

  const scored: Array<{ item: CatalogItem; score: number }> = [];

  for (const item of items) {
    if (normalizedCode && item.code && normalizeText(item.code) === normalizedCode) {
      scored.push({ item, score: 1 });
      continue;
    }

    const catalogGrade = itemGrade(item);
    if (scannedGrade && catalogGrade && scannedGrade !== catalogGrade) {
      continue; // Never match a different grade/class.
    }

    const catalogEdition = itemEdition(item);
    if (scannedEdition && catalogEdition && scannedEdition !== catalogEdition) {
      continue; // Never match a different edition/year.
    }

    const catalogSubjects = itemSubjects(item);
    if (
      scannedSubjects.length > 0 &&
      catalogSubjects.length > 0 &&
      !scannedSubjects.some((subject) => catalogSubjects.includes(subject))
    ) {
      continue; // Never match a different subject.
    }

    let score = Math.max(...names.map((name) => bestTextScore(name, [item.name, item.alias])));

    if (scannedGrade && catalogGrade) score += 0.06;
    else if (scannedGrade || catalogGrade) score -= 0.04;

    if (scannedEdition && catalogEdition) score += 0.05;
    else if (scannedEdition || catalogEdition) score -= 0.06;

    if (scannedSubjects.length > 0 && catalogSubjects.length > 0) score += 0.04;

    scored.push({ item, score: clamp(score, 0, 1) });
  }

  scored.sort((a, b) => b.score - a.score);

  const best = scored[0] || null;
  const second = scored[1] || null;
  const bestScore = best ? best.score : 0;
  const isAmbiguous = Boolean(second && bestScore - second.score < 0.02);

  const suggestions: ItemSuggestion[] = scored
    .filter((entry) => entry.score >= 0.45)
    .slice(0, 3)
    .map((entry) => ({
      itemId: entry.item.id,
      name: entry.item.name,
      code: entry.item.code,
      score: round2(entry.score),
      edition: itemEdition(entry.item),
      gradeClass: itemGrade(entry.item),
    }));

  let confidence: MatchConfidence = 'NONE';
  if (bestScore >= 0.8 && !isAmbiguous) confidence = 'HIGH';
  else if (bestScore >= 0.66) confidence = 'MEDIUM';
  else if (bestScore >= 0.5) confidence = 'LOW';

  const selected = confidence === 'HIGH' ? best?.item || null : null;

  return {
    item: selected,
    score: round2(bestScore),
    confidence: selected ? 'HIGH' : confidence,
    suggestions,
  };
}

function catalogPriceFor(item: CatalogItem | null, kind: BillScanKind): number {
  if (!item) return 0;
  if (kindUsesSupplier(kind)) {
    return round2(item.purchase_price || item.mrp || 0);
  }
  return round2(item.mrp || item.selling_price || 0);
}

/* -------------------------------------------------------------------------- */
/* Duplicate invoice detection                                                 */
/* -------------------------------------------------------------------------- */

async function findDuplicateInvoice(
  businessId: string,
  kind: BillScanKind,
  billNo: string | null,
  partyId: number | null
): Promise<DuplicateInvoice | null> {
  const number = toStringOrNull(billNo);
  if (!number || !partyId) return null;

  try {
    if (kindUsesSupplier(kind)) {
      const row = await dbHelper.get<any>(
        `SELECT p.id, p.purchase_number, p.date_ad, p.total_amount, a.name AS party_name
         FROM purchase_invoices p
         LEFT JOIN accounts a ON p.supplier_account_id = a.id
         WHERE (p.business_id = ? OR p.business_id IS NULL)
           AND p.supplier_account_id = ?
           AND (
             REPLACE(REPLACE(LOWER(TRIM(COALESCE(p.supplier_bill_no, ''))), ' ', ''), '-', '') =
             REPLACE(REPLACE(LOWER(TRIM(?)), ' ', ''), '-', '')
             OR
             REPLACE(REPLACE(LOWER(TRIM(p.purchase_number)), ' ', ''), '-', '') =
             REPLACE(REPLACE(LOWER(TRIM(?)), ' ', ''), '-', '')
           )
         ORDER BY p.id DESC
         LIMIT 1`,
        [businessId, partyId, number, number]
      );
      return row
        ? {
            id: row.id,
            number: row.purchase_number,
            dateAd: row.date_ad || null,
            total: round2(toNumber(row.total_amount)),
            partyName: row.party_name || null,
          }
        : null;
    }

    const row = await dbHelper.get<any>(
      `SELECT s.id, s.invoice_number, s.date_ad, s.total_amount, a.name AS party_name
       FROM sales_invoices s
       LEFT JOIN accounts a ON s.customer_account_id = a.id
       WHERE (s.business_id = ? OR s.business_id IS NULL)
         AND s.customer_account_id = ?
         AND REPLACE(REPLACE(LOWER(TRIM(s.invoice_number)), ' ', ''), '-', '') =
             REPLACE(REPLACE(LOWER(TRIM(?)), ' ', ''), '-', '')
       ORDER BY s.id DESC
       LIMIT 1`,
      [businessId, partyId, number]
    );
    return row
      ? {
          id: row.id,
          number: row.invoice_number,
          dateAd: row.date_ad || null,
          total: round2(toNumber(row.total_amount)),
          partyName: row.party_name || null,
        }
      : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Main scan                                                                   */
/* -------------------------------------------------------------------------- */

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
  const missingFields: string[] = [];
  const { items: catalogItems, accounts } = await loadCatalog(input.businessId);

  const partyName = toStringOrNull(raw?.partyName);
  const partyPan = toStringOrNull(raw?.partyPan);
  const partyMatch = matchAccount(accounts, partyName, partyPan, input.kind);

  const partyLabel = kindUsesSupplier(input.kind) ? 'Supplier' : 'Customer';
  if (!partyName) {
    missingFields.push(`${partyLabel} name`);
  } else if (!partyMatch.account) {
    missingFields.push(`${partyLabel} account match`);
    warnings.push(
      `${partyLabel} "${partyName}" was not found in your accounts. Create or select it before saving.`
    );
  }

  const rawItems: any[] = Array.isArray(raw?.items) ? raw.items : [];
  if (rawItems.length === 0) {
    missingFields.push('Line items');
    warnings.push('No line items were detected on this bill. You can add them manually.');
  }

  const lines: ScannedLine[] = [];
  let lineDiscountTotal = 0;
  let grossTotal = 0;

  for (const rawItem of rawItems) {
    const rawName = toStringOrNull(rawItem?.name) || toStringOrNull(rawItem?.nameEnglish) || '';
    if (!rawName) continue;

    const englishName = toStringOrNull(rawItem?.nameEnglish);
    const code = toStringOrNull(rawItem?.code);
    const quantityRaw = round2(toNumber(rawItem?.quantity));
    const rateRaw = round2(toNumber(rawItem?.rate));

    const itemMatch = matchItem(catalogItems, rawName, englishName, code, input.kind);
    const catalogPrice = catalogPriceFor(itemMatch.item, input.kind);

    const quantity = quantityRaw > 0 ? quantityRaw : 1;
    let rate = rateRaw;

    let gross = round2(toNumber(rawItem?.grossAmount));
    if (quantity > 0 && rate > 0) gross = round2(quantity * rate);
    if (gross <= 0) gross = round2(toNumber(rawItem?.netAmount) + toNumber(rawItem?.discountAmount));

    let discountPct = round2(toNumber(rawItem?.discountPct));
    let discountAmount = round2(toNumber(rawItem?.discountAmount));
    let net = round2(toNumber(rawItem?.netAmount));

    // Resolve the gross rate first, so a catalog fallback price can still receive
    // the printed discount.
    if (rate <= 0 && gross > 0 && quantity > 0) rate = round2(gross / quantity);
    if (rate <= 0) rate = catalogPrice;
    if (gross <= 0 && rate > 0) gross = round2(rate * quantity);

    // Some suppliers print the rate after discount even when a discount % is shown.
    // If qty × rate already equals the printed net, rebuild the gross rate so the
    // discount is not applied twice.
    if (discountPct > 0 && discountPct < 100 && net > 0 && rate > 0 && quantity > 0) {
      const rateTimesQty = round2(quantity * rate);
      if (Math.abs(rateTimesQty - net) <= Math.max(1, net * 0.01)) {
        gross = round2(net / (1 - discountPct / 100));
        rate = round2(gross / quantity);
        warnings.push(
          `Line "${rawName}": the printed rate looks like a net rate. The gross rate was recalculated as NPR ${rate.toFixed(2)} so the discount is applied only once.`
        );
      }
    }

    if (discountPct > 0 && gross > 0) {
      discountAmount = round2(gross * (discountPct / 100));
    } else if (discountAmount > 0 && gross > 0) {
      discountPct = round2((discountAmount / gross) * 100);
    }

    // If the bill only printed a net amount, derive the missing discount so the
    // purchase/sales entry can reproduce the same net total.
    if (discountPct <= 0 && discountAmount <= 0 && net > 0 && gross > net) {
      discountAmount = round2(gross - net);
      discountPct = round2((discountAmount / gross) * 100);
    }

    if (net <= 0) net = round2(gross - discountAmount);

    const computedNet = round2(gross - discountAmount);
    if (net > 0 && Math.abs(net - computedNet) > Math.max(1, gross * 0.01)) {
      warnings.push(
        `Line "${rawName}" net amount NPR ${net.toFixed(2)} does not match qty × rate − discount (NPR ${computedNet.toFixed(2)}). Check it.`
      );
    }
    if (Math.abs(net - computedNet) <= Math.max(1, gross * 0.01)) {
      net = computedNet;
    }

    if (!itemMatch.item) {
      if (itemMatch.suggestions.length > 0) {
        warnings.push(
          `Item "${rawName}" has ${itemMatch.suggestions.length} possible catalog match(es). Choose the correct one.`
        );
      } else {
        warnings.push(`Item "${rawName}" is not in the catalog. Match or create it before saving.`);
      }
    }

    grossTotal = round2(grossTotal + gross);
    lineDiscountTotal = round2(lineDiscountTotal + discountAmount);

    lines.push({
      rawName,
      name: itemMatch.item?.name || englishName || rawName,
      nameEnglish: englishName,
      code: itemMatch.item?.code || code,
      itemId: itemMatch.item?.id || null,
      unitId: itemMatch.item?.unit_id ?? null,
      unitSymbol: itemMatch.item?.unit_symbol ?? toStringOrNull(rawItem?.unit),
      quantity,
      rate,
      grossAmount: gross,
      discountPct,
      discountAmount,
      netAmount: net,
      amount: net,
      matched: Boolean(itemMatch.item),
      matchScore: itemMatch.score,
      matchConfidence: itemMatch.confidence,
      suggestions: itemMatch.suggestions,
      catalogPrice,
    });
  }

  const netSubtotal = round2(lines.reduce((sum, line) => sum + line.netAmount, 0));
  const extractedGrossSubtotal = round2(toNumber(raw?.grossSubtotal));
  const extractedTradeDiscount = round2(toNumber(raw?.tradeDiscount) || toNumber(raw?.discount));
  const vat = round2(toNumber(raw?.vat));
  const extractedTotal = round2(toNumber(raw?.total));

  const grossSubtotal = extractedGrossSubtotal > 0 ? extractedGrossSubtotal : grossTotal;
  const tradeDiscount = extractedTradeDiscount;

  let discountMode: DiscountMode = 'NONE';
  if (lineDiscountTotal > 0 && tradeDiscount > 0) {
    discountMode =
      Math.abs(lineDiscountTotal - tradeDiscount) <= Math.max(1, netSubtotal * 0.01) ? 'LINE' : 'MIXED';
  } else if (lineDiscountTotal > 0) {
    discountMode = 'LINE';
  } else if (tradeDiscount > 0) {
    discountMode = 'INVOICE';
  }

  if (discountMode === 'MIXED') {
    warnings.push(
      'The bill has both line discounts and a separate trade discount that do not match. Check whether the trade discount is already included in the line rates.'
    );
  }

  const invoiceDiscount = discountMode === 'INVOICE' ? tradeDiscount : 0;
  const expectedTotal = round2(netSubtotal - invoiceDiscount + vat);
  const total = extractedTotal > 0 ? extractedTotal : expectedTotal;
  const totalMatches =
    extractedTotal <= 0
      ? true
      : Math.abs(extractedTotal - expectedTotal) <= Math.max(2, Math.abs(expectedTotal) * 0.02);

  if (!totalMatches && extractedTotal > 0) {
    warnings.push(
      `Bill total NPR ${extractedTotal.toFixed(2)} does not match the scanned lines (NPR ${expectedTotal.toFixed(2)}). Check quantity, rate and discount.`
    );
  }

  const { dateAd, dateBs } = parseBillDate(raw?.billDateAd, raw?.billDateBs);
  if (!dateAd) {
    missingFields.push('Bill date');
    warnings.push('Bill date could not be read. Set the date manually.');
  }

  const billNo = toStringOrNull(raw?.billNo);
  if (!billNo) {
    missingFields.push('Bill number');
    warnings.push('Bill number could not be read. Enter it manually to detect duplicates.');
  }

  const rawPaymentMode = toStringOrNull(raw?.paymentModeText ?? raw?.paymentMode);
  const paymentLower = (rawPaymentMode || '').toLowerCase();
  const hasCash = paymentLower.includes('cash') || paymentLower.includes('नगद');
  const hasCredit = paymentLower.includes('credit') || paymentLower.includes('उधार');
  const paymentModeAmbiguous =
    raw?.paymentModeAmbiguous === true || !rawPaymentMode || (hasCash && hasCredit);

  if (paymentModeAmbiguous) {
    missingFields.push('Payment mode (cash or credit)');
  }

  const existingInvoice =
    billNo && partyMatch.account
      ? await findDuplicateInvoice(input.businessId, input.kind, billNo, partyMatch.account.id)
      : null;

  const isReturnScan = input.kind === 'purchaseReturn' || input.kind === 'saleReturn';
  // For a return scan, finding the original bill is expected, not a duplicate.
  const duplicateInvoice = isReturnScan ? null : existingInvoice;
  const matchedOriginal = isReturnScan ? existingInvoice : null;

  if (duplicateInvoice) {
    warnings.push(
      `Possible duplicate: bill ${billNo} from ${partyMatch.account?.name || partyLabel} already exists as ${duplicateInvoice.number}.`
    );
  }

  return {
    kind: input.kind,
    partyName,
    partyId: partyMatch.account?.id ?? null,
    partyMatched: Boolean(partyMatch.account),
    partyMatchMethod: partyMatch.method,
    partyAddress: partyMatch.account?.address ?? toStringOrNull(raw?.partyAddress),
    partyPhone: partyMatch.account?.phone ?? toStringOrNull(raw?.partyPhone),
    partyPan: partyMatch.account?.pan_number ?? partyPan,
    billNo,
    dateAd,
    dateBs,
    paymentMode: rawPaymentMode,
    paymentModeAmbiguous,
    items: lines,
    grossSubtotal,
    subtotal: netSubtotal,
    tradeDiscount,
    discountMode,
    vat,
    total,
    totalMatches,
    duplicateInvoice,
    matchedDocumentId: matchedOriginal?.id ?? duplicateInvoice?.id ?? null,
    matchedDocumentNumber: matchedOriginal?.number ?? duplicateInvoice?.number ?? null,
    missingFields: Array.from(new Set(missingFields)),
    confidence: Number.isFinite(Number(raw?.confidence)) ? clamp(Number(raw?.confidence), 0, 1) : null,
    warnings: Array.from(new Set(warnings)),
    meta: {
      model: input.config.model,
      elapsedMs: Date.now() - startedAt,
    },
  };
}
