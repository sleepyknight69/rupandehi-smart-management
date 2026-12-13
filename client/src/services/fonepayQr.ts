/**
 * FonePay / EMVCo QR helpers.
 *
 * FonePay merchant QR codes are EMVCo TLV strings:
 *   TT LL VV...
 * where TT is a two-digit tag, LL is the two-digit decimal length and VV is
 * the value. Dynamic QR codes use tag 01 = "12", add tag 54 (amount) and
 * finish with tag 63 (CRC-16/CCITT-FALSE).
 */

export interface TlvField {
  tag: string;
  value: string;
}

export class FonePayQrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FonePayQrError';
  }
}

export function parseTlv(payload: string): TlvField[] {
  // Preserve spaces inside merchant name/city values. Only remove outer
  // whitespace and line breaks introduced by copy/paste.
  const clean = String(payload || '').replace(/[\r\n\t]+/g, '').trim();
  if (!clean) throw new FonePayQrError('FonePay QR string is empty.');

  const fields: TlvField[] = [];
  let index = 0;

  while (index < clean.length) {
    if (index + 4 > clean.length) {
      throw new FonePayQrError('FonePay QR string is truncated.');
    }

    const tag = clean.slice(index, index + 2);
    const lengthText = clean.slice(index + 2, index + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText)) {
      throw new FonePayQrError('FonePay QR string has an invalid tag or length.');
    }

    const length = Number(lengthText);
    const valueStart = index + 4;
    const valueEnd = valueStart + length;
    if (valueEnd > clean.length) {
      throw new FonePayQrError(`FonePay QR tag ${tag} is shorter than its declared length.`);
    }

    fields.push({ tag, value: clean.slice(valueStart, valueEnd) });
    index = valueEnd;
  }

  return fields;
}

export function buildTlv(fields: TlvField[]): string {
  return fields
    .map((field) => {
      const length = field.value.length;
      if (length > 99) {
        throw new FonePayQrError(`FonePay QR value for tag ${field.tag} is too long.`);
      }
      return `${field.tag}${String(length).padStart(2, '0')}${field.value}`;
    })
    .join('');
}

/** CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;

  for (let index = 0; index < payload.length; index += 1) {
    crc ^= payload.charCodeAt(index) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Convert a static FonePay merchant QR string into a dynamic QR string for
 * the given amount. The merchant identity, MCC, currency, name, city and
 * additional data are preserved.
 */
export function buildDynamicFonePayQr(
  staticQr: string,
  amount: number,
  billNumber?: string
): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new FonePayQrError('A positive invoice amount is required.');
  }

  const fields = parseTlv(staticQr);

  const payloadFormat = fields.find((field) => field.tag === '00');
  const currency = fields.find((field) => field.tag === '53');
  const country = fields.find((field) => field.tag === '58');

  if (!payloadFormat || payloadFormat.value !== '01') {
    throw new FonePayQrError('FonePay QR is missing the EMVCo payload format tag (00).');
  }
  if (!currency) {
    throw new FonePayQrError('FonePay QR is missing the currency tag (53).');
  }
  if (!country) {
    throw new FonePayQrError('FonePay QR is missing the country tag (58).');
  }
  const hasMerchantAccount = fields.some((field) => {
    const tagNumber = Number(field.tag);
    return field.tag === '29' || (tagNumber >= 26 && tagNumber <= 51);
  });
  if (!hasMerchantAccount) {
    throw new FonePayQrError('QR is missing a merchant account tag (26–51 or 29).');
  }

  const withoutAmountAndCrc = fields.filter((field) => field.tag !== '54' && field.tag !== '63');

  const pointOfInitiationIndex = withoutAmountAndCrc.findIndex((field) => field.tag === '01');
  if (pointOfInitiationIndex >= 0) {
    withoutAmountAndCrc[pointOfInitiationIndex] = { tag: '01', value: '12' };
  } else {
    const formatIndex = withoutAmountAndCrc.findIndex((field) => field.tag === '00');
    withoutAmountAndCrc.splice(formatIndex + 1, 0, { tag: '01', value: '12' });
  }

  const remark = billNumber ? `Paid to bill : ${String(billNumber).trim()}` : '';
  if (remark) {
    const remarkValue = remark.slice(0, 80);
    const tag62Index = withoutAmountAndCrc.findIndex((field) => field.tag === '62');
    if (tag62Index >= 0) {
      const subFields = parseTlv(withoutAmountAndCrc[tag62Index].value);
      const remarkIndex = subFields.findIndex((field) => field.tag === '08');
      if (remarkIndex >= 0) {
        subFields[remarkIndex] = { tag: '08', value: remarkValue };
      } else {
        subFields.push({ tag: '08', value: remarkValue });
      }
      withoutAmountAndCrc[tag62Index] = { tag: '62', value: buildTlv(subFields) };
    } else {
      const tag60Index = withoutAmountAndCrc.findIndex((field) => field.tag === '60');
      const insertAt = tag60Index >= 0 ? tag60Index + 1 : withoutAmountAndCrc.length;
      withoutAmountAndCrc.splice(insertAt, 0, {
        tag: '62',
        value: buildTlv([{ tag: '08', value: remarkValue }]),
      });
    }
  }

  const amountValue = amount.toFixed(2);
  if (amountValue.length > 13) {
    throw new FonePayQrError('Invoice amount is too large for an EMVCo QR code.');
  }

  const amountField: TlvField = { tag: '54', value: amountValue };
  const countryIndex = withoutAmountAndCrc.findIndex((field) => field.tag === '58');
  const currencyIndex = withoutAmountAndCrc.findIndex((field) => field.tag === '53');
  const insertAt = countryIndex >= 0 ? countryIndex : currencyIndex >= 0 ? currencyIndex + 1 : withoutAmountAndCrc.length;
  withoutAmountAndCrc.splice(insertAt, 0, amountField);

  // The CRC is calculated over everything including the "6304" tag header,
  // but excluding the CRC value itself.
  const payloadWithoutCrc = `${buildTlv(withoutAmountAndCrc)}6304`;
  const checksum = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${checksum}`;
}

export function getDynamicFonePayQr(
  staticQr: string | null | undefined,
  amount: number,
  billNumber?: string
): string | null {
  if (!staticQr || !staticQr.trim()) return null;
  try {
    return buildDynamicFonePayQr(staticQr, amount, billNumber);
  } catch {
    return null;
  }
}

export type PaymentQrKind = 'emvco' | 'esewa' | 'khalti' | 'custom';

export interface PaymentProviderConfig {
  id: string;
  label: string;
  kind: PaymentQrKind;
  template: string;
  enabled?: boolean;
}

export interface DynamicPaymentQrResult {
  payload: string;
  warning?: string;
}

/**
 * Build a dynamic payload for any configured payment provider.
 *
 * - EMVCo / FonePay / NepalPay bank QRs: inserts the amount and remark and
 *   recalculates the CRC.
 * - JSON providers (eSewa/Khalti style): adds amount/bill/remarks fields.
 * - Template strings: replaces {{amount}}, {{bill}} and {{remarks}}.
 * - URLs: appends amount and remarks query parameters.
 */
export function buildDynamicPaymentQr(
  provider: PaymentProviderConfig,
  amount: number,
  billNumber?: string
): DynamicPaymentQrResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new FonePayQrError('A positive invoice amount is required.');
  }

  const template = String(provider.template || '').trim();
  if (!template) throw new FonePayQrError(`${provider.label} QR string is empty.`);

  const remark = billNumber ? `Paid to bill : ${String(billNumber).trim()}` : '';

  const replacePlaceholders = (input: string) =>
    input
      .replace(/\{\{\s*amount\s*\}\}/gi, amount.toFixed(2))
      .replace(/\{\{\s*bill\s*\}\}/gi, billNumber || '')
      .replace(/\{\{\s*remarks\s*\}\}/gi, remark);

  const placeholderReplaced = replacePlaceholders(template);
  if (placeholderReplaced !== template) {
    return {
      payload: placeholderReplaced,
      warning: 'Template placeholders were replaced with the invoice amount and bill number.',
    };
  }

  if (template.startsWith('000201')) {
    return { payload: buildDynamicFonePayQr(template, amount, billNumber) };
  }

  if (template.startsWith('{')) {
    let parsed: any;
    try {
      parsed = JSON.parse(template);
    } catch {
      throw new FonePayQrError(`${provider.label} QR JSON is invalid.`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new FonePayQrError(`${provider.label} QR JSON must be an object.`);
    }

    parsed.amount = amount.toFixed(2);
    if (billNumber) {
      parsed.billNumber = billNumber;
      parsed.remarks = remark;
    }

    return {
      payload: JSON.stringify(parsed),
      warning:
        'Amount and bill fields were added to the JSON. Test one small payment with this provider before going live.',
    };
  }

  try {
    const url = new URL(template);
    url.searchParams.set('amount', amount.toFixed(2));
    if (billNumber) {
      url.searchParams.set('billNumber', billNumber);
      url.searchParams.set('remarks', remark);
    }
    return {
      payload: url.toString(),
      warning:
        'Amount and bill parameters were appended to the URL. Test one small payment with this provider before going live.',
    };
  } catch {
    // Not a URL; fall through.
  }

  return {
    payload: template,
    warning:
      'This provider string has no {{amount}} placeholder or supported format, so the QR is static.',
  };
}

export function getDynamicPaymentQr(
  provider: PaymentProviderConfig | null | undefined,
  amount: number,
  billNumber?: string
): DynamicPaymentQrResult | null {
  if (!provider || !provider.template || !provider.template.trim()) return null;
  try {
    return buildDynamicPaymentQr(provider, amount, billNumber);
  } catch {
    return null;
  }
}

export function parsePaymentProviders(raw: string | null | undefined): PaymentProviderConfig[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((provider: any) => provider && provider.template && provider.label)
      .map((provider: any) => ({
        id: String(provider.id || provider.label),
        label: String(provider.label),
        kind: (['emvco', 'esewa', 'khalti', 'custom'].includes(provider.kind)
          ? provider.kind
          : 'custom') as PaymentQrKind,
        template: String(provider.template),
        enabled: provider.enabled !== false,
      }));
  } catch {
    return [];
  }
}
