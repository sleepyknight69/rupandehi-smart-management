export type FontSizeKey = 'compact' | 'normal' | 'large' | 'xlarge';

export interface FontSizeOption {
  key: FontSizeKey;
  label: string;
  description: string;
  sizePx: string;
}

export const FONT_SIZE_OPTIONS: FontSizeOption[] = [
  {
    key: 'compact',
    label: 'Compact (85%)',
    description: 'High data density for fast tabular entry and tight rows',
    sizePx: '13px'
  },
  {
    key: 'normal',
    label: 'Standard (100%)',
    description: 'Balanced default layout recommended for most screens',
    sizePx: '14.5px'
  },
  {
    key: 'large',
    label: 'Large (115%)',
    description: 'Enlarged font size for comfortable reading and larger buttons',
    sizePx: '16px'
  },
  {
    key: 'xlarge',
    label: 'Extra Large (125%)',
    description: 'Maximum readability for high-resolution displays or distance',
    sizePx: '17.5px'
  }
];

const STORAGE_KEY = 'rsm_ui_font_size';

export function getStoredFontSize(): FontSizeKey {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as FontSizeKey | null;
    if (saved && ['compact', 'normal', 'large', 'xlarge'].includes(saved)) {
      return saved;
    }
  } catch {}
  return 'normal';
}

export function applyFontSize(sizeKey: FontSizeKey): void {
  if (typeof document === 'undefined') return;

  const opt = FONT_SIZE_OPTIONS.find((o) => o.key === sizeKey) || FONT_SIZE_OPTIONS[1];
  
  // Set root font size so all rem units scale perfectly
  document.documentElement.style.fontSize = opt.sizePx;

  // Also maintain class for CSS targeting
  document.documentElement.classList.remove(
    'font-scale-compact',
    'font-scale-normal',
    'font-scale-large',
    'font-scale-xlarge'
  );
  document.documentElement.classList.add(`font-scale-${sizeKey}`);

  try {
    localStorage.setItem(STORAGE_KEY, sizeKey);
  } catch {}
}

export function initFontSize(): FontSizeKey {
  const current = getStoredFontSize();
  applyFontSize(current);
  return current;
}
