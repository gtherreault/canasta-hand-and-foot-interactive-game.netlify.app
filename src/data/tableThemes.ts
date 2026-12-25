export type TableFeltThemeId = 'emerald' | 'navy' | 'burgundy' | 'mahogany';
export type CardBackThemeId = 'classic-blue' | 'crimson-gold' | 'emerald-crown' | 'midnight-deco';

export interface TableFeltTheme {
  id: TableFeltThemeId;
  nameEn: string;
  nameFr: string;
  swatchBg: string;
  swatchBorder: string;
  canvasBgStart: string;
  canvasBgMid: string;
  canvasBgEnd: string;
  canvasAccent: string;
}

export interface CardBackTheme {
  id: CardBackThemeId;
  nameEn: string;
  nameFr: string;
  surfaceClass: string;
  borderClass: string;
  iconColorClass: string;
  labelColorClass: string;
  patternColor: string;
}

export const STORAGE_FELT_THEME_KEY = 'canasta_felt_theme_v1';
export const STORAGE_CARD_BACK_KEY = 'canasta_card_back_v1';
export const STORAGE_COACH_MODE_KEY = 'canasta_coach_mode_v1';

export const JG_FACEBOOK_GROUP_URL =
  'https://www.facebook.com/share/g/1AVpAoFn7k/?mibextid=wwXIfr';
export const JG_CONTACT_EMAIL = 'jginteractivegaming@gmail.com';

export const TABLE_FELT_THEMES: readonly TableFeltTheme[] = [
  {
    id: 'emerald',
    nameEn: 'Classic Emerald',
    nameFr: 'Émeraude Classique',
    swatchBg: 'radial-gradient(circle at 35% 30%, #16653e 0%, #0a2e1d 65%, #061d12 100%)',
    swatchBorder: '#34d399',
    canvasBgStart: '#145a36',
    canvasBgMid: '#0a2e1d',
    canvasBgEnd: '#051910',
    canvasAccent: '#34d399',
  },
  {
    id: 'navy',
    nameEn: 'Royal Navy',
    nameFr: 'Bleu Royal',
    swatchBg: 'radial-gradient(circle at 35% 30%, #1d4278 0%, #0d2142 65%, #071327 100%)',
    swatchBorder: '#60a5fa',
    canvasBgStart: '#193a6b',
    canvasBgMid: '#0d2142',
    canvasBgEnd: '#071226',
    canvasAccent: '#60a5fa',
  },
  {
    id: 'burgundy',
    nameEn: 'Burgundy Velvet',
    nameFr: 'Velours Bourgogne',
    swatchBg: 'radial-gradient(circle at 35% 30%, #6d1930 0%, #3b0d1a 65%, #22060e 100%)',
    swatchBorder: '#fb7185',
    canvasBgStart: '#63172c',
    canvasBgMid: '#3a0d1a',
    canvasBgEnd: '#20060e',
    canvasAccent: '#fb7185',
  },
  {
    id: 'mahogany',
    nameEn: 'Warm Mahogany',
    nameFr: 'Acajou Chaleureux',
    swatchBg: 'radial-gradient(circle at 35% 30%, #5c321d 0%, #311a0f 65%, #1c0e07 100%)',
    swatchBorder: '#fbbf24',
    canvasBgStart: '#542d1a',
    canvasBgMid: '#2e180d',
    canvasBgEnd: '#190c06',
    canvasAccent: '#fbbf24',
  },
] as const;

export const CARD_BACK_THEMES: readonly CardBackTheme[] = [
  {
    id: 'classic-blue',
    nameEn: 'Royal Filigree',
    nameFr: 'Filigrane Royal',
    surfaceClass: 'bg-gradient-to-br from-sky-900 via-blue-950 to-slate-950',
    borderClass: 'border-sky-300/60',
    iconColorClass: 'text-sky-200',
    labelColorClass: 'text-sky-200/90',
    patternColor: 'rgba(125, 211, 252, 0.16)',
  },
  {
    id: 'crimson-gold',
    nameEn: 'Crimson Gold',
    nameFr: 'Cramoisi & Or',
    surfaceClass: 'bg-gradient-to-br from-rose-900 via-red-950 to-slate-950',
    borderClass: 'border-amber-300/70',
    iconColorClass: 'text-amber-300',
    labelColorClass: 'text-amber-200/90',
    patternColor: 'rgba(252, 211, 77, 0.16)',
  },
  {
    id: 'emerald-crown',
    nameEn: 'Emerald Crest',
    nameFr: 'Blason Émeraude',
    surfaceClass: 'bg-gradient-to-br from-emerald-800 via-emerald-950 to-slate-950',
    borderClass: 'border-emerald-300/65',
    iconColorClass: 'text-emerald-200',
    labelColorClass: 'text-emerald-200/90',
    patternColor: 'rgba(110, 231, 183, 0.16)',
  },
  {
    id: 'midnight-deco',
    nameEn: 'Midnight Deco',
    nameFr: 'Déco Minuit',
    surfaceClass: 'bg-gradient-to-br from-slate-800 via-slate-900 to-black',
    borderClass: 'border-amber-400/65',
    iconColorClass: 'text-amber-300',
    labelColorClass: 'text-slate-200/90',
    patternColor: 'rgba(251, 191, 36, 0.15)',
  },
] as const;

export function getTableFeltTheme(id: TableFeltThemeId): TableFeltTheme {
  return TABLE_FELT_THEMES.find((t) => t.id === id) ?? TABLE_FELT_THEMES[0];
}

export function getCardBackTheme(id: CardBackThemeId): CardBackTheme {
  return CARD_BACK_THEMES.find((t) => t.id === id) ?? CARD_BACK_THEMES[0];
}

export function loadSavedFeltTheme(): TableFeltThemeId {
  if (typeof window === 'undefined') return 'emerald';
  try {
    const raw = window.localStorage.getItem(STORAGE_FELT_THEME_KEY);
    if (raw === 'emerald' || raw === 'navy' || raw === 'burgundy' || raw === 'mahogany') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'emerald';
}

export function saveFeltTheme(id: TableFeltThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_FELT_THEME_KEY, id);
  } catch {
    // ignore
  }
}

export function loadSavedCardBackTheme(): CardBackThemeId {
  if (typeof window === 'undefined') return 'classic-blue';
  try {
    const raw = window.localStorage.getItem(STORAGE_CARD_BACK_KEY);
    if (
      raw === 'classic-blue' ||
      raw === 'crimson-gold' ||
      raw === 'emerald-crown' ||
      raw === 'midnight-deco'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'classic-blue';
}

export function saveCardBackTheme(id: CardBackThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_CARD_BACK_KEY, id);
  } catch {
    // ignore
  }
}

export function loadSavedCoachMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_COACH_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveCoachMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_COACH_MODE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}
