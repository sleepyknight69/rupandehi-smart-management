import NepaliDate from 'nepali-date-converter';

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra'
];

export const BS_MONTH_NAMES_NP = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मङ्सिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत'
];

export const CONFIG_MONTH_MAP = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Aswin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra'
];

/**
 * Standard Bikram Sambat astronomical calendar tables referenced directly
 * from Hamro Patro and Nepal Panchanga Nirnayak Samiti.
 */
export const HAMRO_PATRO_MONTH_DAYS: Record<number, number[]> = {
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [30, 32, 31, 32, 31, 30, 30, 29, 30, 30, 29, 31],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 30, 29, 31],
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2088: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2089: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2090: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31]
};

// Patch NepaliDate dateConfigMap with Hamro Patro calendar days
try {
  const targetMap = (NepaliDate as any).dateConfigMap || (NepaliDate as any).default?.dateConfigMap;
  if (targetMap) {
    for (const [yStr, days] of Object.entries(HAMRO_PATRO_MONTH_DAYS)) {
      const y = parseInt(yStr, 10);
      targetMap[y] = {
        Baisakh: days[0],
        Jestha: days[1],
        Asar: days[2],
        Shrawan: days[3],
        Bhadra: days[4],
        Aswin: days[5],
        Kartik: days[6],
        Mangsir: days[7],
        Poush: days[8],
        Magh: days[9],
        Falgun: days[10],
        Chaitra: days[11]
      };
    }
  }
} catch {}

/**
 * Returns exact days in BS month per Hamro Patro
 */
export function getDaysInBsMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0;
  if (HAMRO_PATRO_MONTH_DAYS[year]) {
    return HAMRO_PATRO_MONTH_DAYS[year][month - 1];
  }
  const config = (NepaliDate as any).dateConfigMap?.[year] || (NepaliDate as any).default?.dateConfigMap?.[year];
  if (config) {
    const monthKey = CONFIG_MONTH_MAP[month - 1];
    return config[monthKey] || 30;
  }
  return 30;
}

/**
 * Validates whether a BS date string (YYYY-MM-DD or DD-MM-YYYY or flexible delimiters) is valid
 * according to Hamro Patro / Bikram Sambat tables.
 */
export function isValidBsDate(bsStr: string): boolean {
  if (!bsStr || typeof bsStr !== 'string') return false;

  const parts = bsStr.trim().split(/[-/.]/);
  if (parts.length !== 3) return false;

  const { year, month, day } = parseBsDate(bsStr);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return false;
  if (year < 2000 || year > 2095) return false;
  if (month < 1 || month > 12) return false;

  const maxDays = getDaysInBsMonth(year, month);
  if (!maxDays) return false;

  return day >= 1 && day <= maxDays;
}

/**
 * Parse a BS date string into year, month (1-12), day
 */
export function parseBsDate(bsStr: string): { year: number; month: number; day: number } {
  const parts = bsStr.trim().split(/[-/.]/);
  if (parts.length !== 3) return { year: 0, month: 0, day: 0 };

  if (parts[0].length === 4) {
    return {
      year: parseInt(parts[0], 10),
      month: parseInt(parts[1], 10),
      day: parseInt(parts[2], 10)
    };
  }
  return {
    day: parseInt(parts[0], 10),
    month: parseInt(parts[1], 10),
    year: parseInt(parts[2], 10)
  };
}

/**
 * Normalizes any BS date into standard YYYY-MM-DD format
 */
export function formatBsDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Convert Gregorian AD Date ('YYYY-MM-DD' or Date) to Bikram Sambat BS ('YYYY-MM-DD')
 */
export function adToBs(adDate: string | Date): string {
  try {
    const dateObj = typeof adDate === 'string' ? new Date(adDate) : adDate;
    // Use noon to avoid timezone rollover issues
    const safeDate = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 12, 0, 0);
    const np = new (NepaliDate as any)(safeDate);
    const year = np.getYear();
    const month = String(np.getMonth() + 1).padStart(2, '0');
    const day = String(np.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return '';
  }
}

/**
 * Convert Bikram Sambat BS Date ('YYYY-MM-DD' or 'DD-MM-YYYY') to Gregorian AD ('YYYY-MM-DD')
 */
export function bsToAd(bsStr: string): string {
  if (!isValidBsDate(bsStr)) {
    throw new Error(`Invalid BS Date: ${bsStr}`);
  }
  const { year, month, day } = parseBsDate(bsStr);
  const np = new (NepaliDate as any)(year, month - 1, day);
  const jsDate = np.toJsDate();
  const y = jsDate.getFullYear();
  const m = String(jsDate.getMonth() + 1).padStart(2, '0');
  const d = String(jsDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Get current system date in both AD and BS
 */
export function getCurrentDatePair(): { ad: string; bs: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const ad = `${y}-${m}-${d}`;
  const bs = adToBs(now);
  return { ad, bs };
}

/**
 * Check whether a transaction date falls strictly within the fiscal year
 */
export function isDateInFiscalYear(dateAd: string, fyStartAd: string, fyEndAd: string): boolean {
  return dateAd >= fyStartAd && dateAd <= fyEndAd;
}
