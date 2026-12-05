export type ThemeEffect = 'none' | 'snow' | 'neon';

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  isDark: boolean;
  defaultAccent: string;
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceAlt: string;
  textPrimary: string;
  textMuted: string;
  borderSubtle: string;
  sidebarBg: string;
  sidebarSurface: string;
  sidebarText: string;
  sidebarTextMuted: string;
  headerBg: string;
  effect: ThemeEffect;
  previewSwatches: [string, string, string];
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'hmd',
    name: 'HMD Clair',
    tagline: 'Vert forêt et or, aux couleurs du logo',
    isDark: false,
    defaultAccent: '#0B7A40',
    bgCanvas: '#EBF0EA',
    bgSurface: '#FFFFFF',
    bgSurfaceAlt: '#F4F7F3',
    textPrimary: '#0E1F17',
    textMuted: '#4A5D52',
    borderSubtle: '#D3DDD2',
    sidebarBg: '#062A1B',
    sidebarSurface: '#0C3A27',
    sidebarText: '#F3F7F2',
    sidebarTextMuted: 'rgba(243, 247, 242, 0.72)',
    headerBg: '#FFFFFF',
    effect: 'none',
    previewSwatches: ['#0B7A40', '#E9AE0A', '#EBF0EA'],
  },
  {
    id: 'hmd-nuit',
    name: 'HMD Nuit',
    tagline: 'Fond vert très sombre, accents or',
    isDark: true,
    defaultAccent: '#2FCB74',
    bgCanvas: '#06120C',
    bgSurface: '#0D1D14',
    bgSurfaceAlt: '#14291D',
    textPrimary: '#EAF3EC',
    textMuted: '#8FA698',
    borderSubtle: '#1F3A2A',
    sidebarBg: '#040E08',
    sidebarSurface: '#0D1D14',
    sidebarText: '#EAF3EC',
    sidebarTextMuted: '#8FA698',
    headerBg: '#0D1D14',
    effect: 'none',
    previewSwatches: ['#2FCB74', '#F5C518', '#06120C'],
  },
  {
    id: 'classique',
    name: 'Pronote Classique',
    tagline: 'Interface officielle Index-Éducation claire et lisible',
    isDark: false,
    defaultAccent: '#0E8A5D',
    bgCanvas: '#F3F6F9',
    bgSurface: '#FFFFFF',
    bgSurfaceAlt: '#F8FAFC',
    textPrimary: '#0F172A',
    textMuted: '#526071',
    borderSubtle: '#E2E8F0',
    sidebarBg: '#0E8A5D',
    sidebarSurface: '#0A6E4A',
    sidebarText: '#FFFFFF',
    sidebarTextMuted: 'rgba(255, 255, 255, 0.80)',
    headerBg: '#FFFFFF',
    effect: 'none',
    previewSwatches: ['#0E8A5D', '#F3F6F9', '#FFFFFF'],
  },
  {
    id: 'sombre',
    name: 'Sombre Élégant',
    tagline: 'Reposant pour les yeux le soir avec ardoise contrastée',
    isDark: true,
    defaultAccent: '#10B981',
    bgCanvas: '#0B1120',
    bgSurface: '#131C31',
    bgSurfaceAlt: '#1B263E',
    textPrimary: '#F1F5F9',
    textMuted: '#94A3B8',
    borderSubtle: '#26334D',
    sidebarBg: '#0F172A',
    sidebarSurface: '#1E293B',
    sidebarText: '#F8FAFC',
    sidebarTextMuted: '#94A3B8',
    headerBg: '#131C31',
    effect: 'none',
    previewSwatches: ['#10B981', '#0B1120', '#131C31'],
  },
  {
    id: 'noel',
    name: 'Noël d’Hiver',
    tagline: 'Sapin profond, rouge festif et flocons de neige discrets',
    isDark: true,
    defaultAccent: '#E11D48',
    bgCanvas: '#0A1A16',
    bgSurface: '#102822',
    bgSurfaceAlt: '#16352D',
    textPrimary: '#F8FAF9',
    textMuted: '#A7C4BA',
    borderSubtle: '#214A3F',
    sidebarBg: '#7F1D1D',
    sidebarSurface: '#991B1B',
    sidebarText: '#FFF8F8',
    sidebarTextMuted: 'rgba(255, 240, 240, 0.80)',
    headerBg: '#102822',
    effect: 'snow',
    previewSwatches: ['#E11D48', '#0A1A16', '#7F1D1D'],
  },
  {
    id: 'noel-clair',
    name: 'Noël Neige',
    tagline: 'Ambiance hivernale lumineuse rouge et houx sur fond neige',
    isDark: false,
    defaultAccent: '#C81E37',
    bgCanvas: '#FAF7F5',
    bgSurface: '#FFFFFF',
    bgSurfaceAlt: '#F4EFEA',
    textPrimary: '#1F1716',
    textMuted: '#6B5B58',
    borderSubtle: '#E7DDD8',
    sidebarBg: '#14532D',
    sidebarSurface: '#166534',
    sidebarText: '#FFFFFF',
    sidebarTextMuted: 'rgba(255, 255, 255, 0.80)',
    headerBg: '#FFFFFF',
    effect: 'snow',
    previewSwatches: ['#C81E37', '#FAF7F5', '#14532D'],
  },
  {
    id: 'neon',
    name: 'Néon Cyber',
    tagline: 'Obsidienne nocturne et lueurs électriques haute précision',
    isDark: true,
    defaultAccent: '#00E5FF',
    bgCanvas: '#070811',
    bgSurface: '#0E1122',
    bgSurfaceAlt: '#151933',
    textPrimary: '#F4F7FF',
    textMuted: '#8B96B8',
    borderSubtle: '#22284D',
    sidebarBg: '#090B17',
    sidebarSurface: '#141831',
    sidebarText: '#F4F7FF',
    sidebarTextMuted: '#8B96B8',
    headerBg: '#0E1122',
    effect: 'neon',
    previewSwatches: ['#00E5FF', '#070811', '#0E1122'],
  },
  {
    id: 'ocean',
    name: 'Océan Boréal',
    tagline: 'Bleu abysse apaisant et reflets turquoise',
    isDark: true,
    defaultAccent: '#14B8A6',
    bgCanvas: '#071722',
    bgSurface: '#0D2434',
    bgSurfaceAlt: '#133146',
    textPrimary: '#ECF8FF',
    textMuted: '#8BB2C9',
    borderSubtle: '#1D425A',
    sidebarBg: '#0A1E2C',
    sidebarSurface: '#113045',
    sidebarText: '#ECF8FF',
    sidebarTextMuted: '#8BB2C9',
    headerBg: '#0D2434',
    effect: 'none',
    previewSwatches: ['#14B8A6', '#071722', '#0D2434'],
  },
  {
    id: 'sakura',
    name: 'Cerisier Sakura',
    tagline: 'Papier clair doux avec accents rose pétale',
    isDark: false,
    defaultAccent: '#DB2777',
    bgCanvas: '#FDF6F8',
    bgSurface: '#FFFFFF',
    bgSurfaceAlt: '#F9ECEF',
    textPrimary: '#24141B',
    textMuted: '#6D525E',
    borderSubtle: '#F0DCE2',
    sidebarBg: '#9D174D',
    sidebarSurface: '#BE185D',
    sidebarText: '#FFFFFF',
    sidebarTextMuted: 'rgba(255, 255, 255, 0.80)',
    headerBg: '#FFFFFF',
    effect: 'none',
    previewSwatches: ['#DB2777', '#FDF6F8', '#9D174D'],
  },
  {
    id: 'automne',
    name: 'Automne Ambre',
    tagline: 'Espresso chaleureux avec reflets or et cuivre',
    isDark: true,
    defaultAccent: '#F59E0B',
    bgCanvas: '#17110E',
    bgSurface: '#221914',
    bgSurfaceAlt: '#2D211B',
    textPrimary: '#FBF7F4',
    textMuted: '#B8A69C',
    borderSubtle: '#3D2E26',
    sidebarBg: '#1D1511',
    sidebarSurface: '#2C201A',
    sidebarText: '#FBF7F4',
    sidebarTextMuted: '#B8A69C',
    headerBg: '#221914',
    effect: 'none',
    previewSwatches: ['#F59E0B', '#17110E', '#221914'],
  },
  {
    id: 'lavande',
    name: 'Lavande Douce',
    tagline: 'Clarté moderne avec violet indigo minimaliste',
    isDark: false,
    defaultAccent: '#6D28D9',
    bgCanvas: '#F6F5FB',
    bgSurface: '#FFFFFF',
    bgSurfaceAlt: '#EFEDF8',
    textPrimary: '#19142B',
    textMuted: '#5F577A',
    borderSubtle: '#E2DDF2',
    sidebarBg: '#4C1D95',
    sidebarSurface: '#5B21B6',
    sidebarText: '#FFFFFF',
    sidebarTextMuted: 'rgba(255, 255, 255, 0.82)',
    headerBg: '#FFFFFF',
    effect: 'none',
    previewSwatches: ['#6D28D9', '#F6F5FB', '#4C1D95'],
  },
];

export const ACCENT_SWATCHES = [
  { name: 'Vert Pronote', hex: '#0E8A5D' },
  { name: 'Émeraude', hex: '#10B981' },
  { name: 'Bleu Cobalt', hex: '#2563EB' },
  { name: 'Cyan Néon', hex: '#00E5FF' },
  { name: 'Rouge Noël', hex: '#E11D48' },
  { name: 'Violet', hex: '#7C3AED' },
  { name: 'Rose Sakura', hex: '#DB2777' },
  { name: 'Ambre Or', hex: '#F59E0B' },
  { name: 'Turquoise', hex: '#14B8A6' },
  { name: 'Corail', hex: '#EA580C' },
];

export interface ThemePreferences {
  themeId: string;
  customAccent: string | null;
  effectsEnabled: boolean;
}

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  themeId: 'hmd',
  customAccent: null,
  effectsEnabled: true,
};

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: Number.parseInt(clean.slice(0, 2), 16),
      g: Number.parseInt(clean.slice(2, 4), 16),
      b: Number.parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function darkenHex(hex: string, amount = 0.14): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const f = 1 - amount;
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r * f)}${toHex(rgb.g * f)}${toHex(rgb.b * f)}`;
}

export function getThemePreset(themeId: string): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0];
}

export function applyThemeToDocument(prefs: ThemePreferences): ThemePreset {
  const preset = getThemePreset(prefs.themeId);
  const accent = prefs.customAccent && parseHex(prefs.customAccent) ? prefs.customAccent : preset.defaultAccent;
  const rgb = parseHex(accent) || { r: 14, g: 138, b: 93 };
  const lum = getRelativeLuminance(rgb.r, rgb.g, rgb.b);
  const contrastColor = lum > 0.42 ? '#0F172A' : '#FFFFFF';
  const accentHover = darkenHex(accent, 0.14);
  const accentSoft = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${preset.isDark ? 0.18 : 0.11})`;

  const root = document.documentElement;
  root.classList.toggle('dark', preset.isDark);
  root.style.setProperty('--bg-canvas', preset.bgCanvas);
  root.style.setProperty('--bg-surface', preset.bgSurface);
  root.style.setProperty('--bg-surface-alt', preset.bgSurfaceAlt);
  root.style.setProperty('--text-primary', preset.textPrimary);
  root.style.setProperty('--text-muted', preset.textMuted);
  root.style.setProperty('--border-subtle', preset.borderSubtle);
  root.style.setProperty('--sidebar-bg', preset.id === 'classique' && prefs.customAccent ? accent : preset.sidebarBg);
  root.style.setProperty(
    '--sidebar-surface',
    preset.id === 'classique' && prefs.customAccent ? accentHover : preset.sidebarSurface
  );
  root.style.setProperty(
    '--sidebar-text',
    preset.id === 'classique' && prefs.customAccent ? contrastColor : preset.sidebarText
  );
  root.style.setProperty(
    '--sidebar-text-muted',
    preset.id === 'classique' && prefs.customAccent
      ? lum > 0.42
        ? 'rgba(15, 23, 42, 0.72)'
        : 'rgba(255, 255, 255, 0.80)'
      : preset.sidebarTextMuted
  );
  root.style.setProperty('--header-bg', preset.headerBg);
  root.style.setProperty('--gold', preset.isDark ? '#F5C518' : '#E9AE0A');
  root.style.setProperty('--gold-contrast', '#1A1400');
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-hover', accentHover);
  root.style.setProperty('--accent-soft', accentSoft);
  root.style.setProperty('--accent-contrast', contrastColor);

  if (preset.effect === 'neon' && prefs.effectsEnabled) {
    root.style.setProperty('--neon-glow', `0 0 0 1px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22), 0 8px 24px -10px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`);
  } else {
    root.style.setProperty('--neon-glow', 'none');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', preset.isDark ? preset.bgSurface : accent);
  }

  return preset;
}

const PREFS_STORAGE_KEY = 'pronote_plus_theme_prefs_v2';

export function loadThemePreferences(): ThemePreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    return {
      themeId: typeof parsed.themeId === 'string' ? parsed.themeId : DEFAULT_THEME_PREFS.themeId,
      customAccent: typeof parsed.customAccent === 'string' ? parsed.customAccent : null,
      effectsEnabled: typeof parsed.effectsEnabled === 'boolean' ? parsed.effectsEnabled : true,
    };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
