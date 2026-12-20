import type {
  CustomFontRecord,
  FontFamilyOption,
  ProjectionFontCategory,
} from '../types';

export interface ProjectionFontOption {
  id: FontFamilyOption;
  label: string;
  cssFamily: string;
  category: ProjectionFontCategory;
  recommendedWeight: number;
  lineHeight: number;
  letterSpacing: string;
  isCustom?: boolean;
  fileName?: string;
}

export const BIBLE_FONT_STORAGE_KEY = 'feviva_bible_font';
export const SONG_FONT_STORAGE_KEY = 'feviva_song_font';
export const DEFAULT_BIBLE_FONT: FontFamilyOption = 'lora';
export const DEFAULT_SONG_FONT: FontFamilyOption = 'sans';

export const FONT_CATEGORY_LABELS: Record<ProjectionFontCategory, string> = {
  biblia: 'Biblia · Serif editorial',
  cancion: 'Canciones · Sans alta legibilidad',
  titulo: 'Títulos · Condensadas e impacto',
  mono: 'Monoespaciada · Referencias',
};

export const FONT_CATEGORY_ORDER: ProjectionFontCategory[] = [
  'cancion',
  'biblia',
  'titulo',
  'mono',
];

export const PROJECTION_FONTS: ProjectionFontOption[] = [
  // Sans-serif limpias / alta legibilidad (ideales para canciones y avisos)
  {
    id: 'sans',
    label: 'Plus Jakarta Sans',
    cssFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 700,
    lineHeight: 1.2,
    letterSpacing: '0em',
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    cssFamily: '"Montserrat", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 700,
    lineHeight: 1.2,
    letterSpacing: '0.01em',
  },
  {
    id: 'inter',
    label: 'Inter',
    cssFamily: '"Inter", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 700,
    lineHeight: 1.2,
    letterSpacing: '-0.005em',
  },
  {
    id: 'poppins',
    label: 'Poppins',
    cssFamily: '"Poppins", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 600,
    lineHeight: 1.22,
    letterSpacing: '0em',
  },
  {
    id: 'nunito',
    label: 'Nunito',
    cssFamily: '"Nunito", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 700,
    lineHeight: 1.22,
    letterSpacing: '0em',
  },
  {
    id: 'raleway',
    label: 'Raleway',
    cssFamily: '"Raleway", system-ui, sans-serif',
    category: 'cancion',
    recommendedWeight: 700,
    lineHeight: 1.22,
    letterSpacing: '0.015em',
  },

  // Serif editoriales / litúrgicas (ideales para pasajes bíblicos RV1960)
  {
    id: 'lora',
    label: 'Lora',
    cssFamily: '"Lora", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 600,
    lineHeight: 1.28,
    letterSpacing: '0.005em',
  },
  {
    id: 'merriweather',
    label: 'Merriweather',
    cssFamily: '"Merriweather", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 700,
    lineHeight: 1.3,
    letterSpacing: '0.005em',
  },
  {
    id: 'eb-garamond',
    label: 'EB Garamond',
    cssFamily: '"EB Garamond", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 600,
    lineHeight: 1.28,
    letterSpacing: '0.01em',
  },
  {
    id: 'newsreader',
    label: 'Newsreader',
    cssFamily: '"Newsreader", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 600,
    lineHeight: 1.28,
    letterSpacing: '0.005em',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    cssFamily: '"Playfair Display", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 700,
    lineHeight: 1.25,
    letterSpacing: '0.01em',
  },
  {
    id: 'roboto-slab',
    label: 'Roboto Slab',
    cssFamily: '"Roboto Slab", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 600,
    lineHeight: 1.26,
    letterSpacing: '0.005em',
  },
  {
    id: 'bitter',
    label: 'Bitter',
    cssFamily: '"Bitter", Georgia, serif',
    category: 'biblia',
    recommendedWeight: 600,
    lineHeight: 1.26,
    letterSpacing: '0.005em',
  },

  // Condensadas / alto impacto / titulares
  {
    id: 'display',
    label: 'Cinzel',
    cssFamily: '"Cinzel", Georgia, serif',
    category: 'titulo',
    recommendedWeight: 700,
    lineHeight: 1.22,
    letterSpacing: '0.045em',
  },
  {
    id: 'bebas',
    label: 'Bebas Neue',
    cssFamily: '"Bebas Neue", system-ui, sans-serif',
    category: 'titulo',
    recommendedWeight: 400,
    lineHeight: 1.12,
    letterSpacing: '0.055em',
  },
  {
    id: 'oswald',
    label: 'Oswald',
    cssFamily: '"Oswald", system-ui, sans-serif',
    category: 'titulo',
    recommendedWeight: 600,
    lineHeight: 1.16,
    letterSpacing: '0.03em',
  },
  {
    id: 'barlow-condensed',
    label: 'Barlow Condensed',
    cssFamily: '"Barlow Condensed", system-ui, sans-serif',
    category: 'titulo',
    recommendedWeight: 700,
    lineHeight: 1.16,
    letterSpacing: '0.025em',
  },

  // Monoespaciada (referencias / cabina / avisos estructurados)
  {
    id: 'geist-mono',
    label: 'Geist Mono',
    cssFamily: '"Geist Mono", ui-monospace, monospace',
    category: 'mono',
    recommendedWeight: 600,
    lineHeight: 1.26,
    letterSpacing: '0.01em',
  },
];

const BUILTIN_FONT_MAP: Record<string, ProjectionFontOption> = Object.fromEntries(
  PROJECTION_FONTS.map((f) => [f.id, f])
);

export function customRecordToOption(record: CustomFontRecord): ProjectionFontOption {
  const category = record.category || 'cancion';
  const defaultsByCategory: Record<
    ProjectionFontCategory,
    { lineHeight: number; letterSpacing: string }
  > = {
    biblia: { lineHeight: 1.28, letterSpacing: '0.008em' },
    cancion: { lineHeight: 1.2, letterSpacing: '0em' },
    titulo: { lineHeight: 1.16, letterSpacing: '0.03em' },
    mono: { lineHeight: 1.26, letterSpacing: '0.01em' },
  };
  const spacing = defaultsByCategory[category];
  return {
    id: record.id,
    label: `${record.label} (Local)`,
    cssFamily: `"${record.familyName}", system-ui, sans-serif`,
    category,
    recommendedWeight: record.recommendedWeight || 600,
    lineHeight: spacing.lineHeight,
    letterSpacing: spacing.letterSpacing,
    isCustom: true,
    fileName: record.fileName,
  };
}

export function getAllProjectionFonts(
  customFonts: CustomFontRecord[] = []
): ProjectionFontOption[] {
  if (!customFonts.length) return PROJECTION_FONTS;
  return [...PROJECTION_FONTS, ...customFonts.map(customRecordToOption)];
}

export function getProjectionFontMeta(
  option: FontFamilyOption | undefined,
  customFonts: CustomFontRecord[] = [],
  inlineCustomRecord?: CustomFontRecord | null
): ProjectionFontOption {
  if (!option) return BUILTIN_FONT_MAP.sans;
  const builtin = BUILTIN_FONT_MAP[option];
  if (builtin) return builtin;

  if (inlineCustomRecord && inlineCustomRecord.id === option) {
    return customRecordToOption(inlineCustomRecord);
  }
  const customMatch = customFonts.find((f) => f.id === option);
  if (customMatch) {
    return customRecordToOption(customMatch);
  }
  return BUILTIN_FONT_MAP.sans;
}

export function getProjectionFontFamilyCss(
  option: FontFamilyOption | undefined,
  customFonts: CustomFontRecord[] = [],
  inlineCustomRecord?: CustomFontRecord | null
): string {
  return getProjectionFontMeta(option, customFonts, inlineCustomRecord).cssFamily;
}

export function getProjectionTextClassByCategory(category: ProjectionFontCategory): string {
  switch (category) {
    case 'biblia':
      return 'tfv-slide-text tfv-slide-text-biblia';
    case 'titulo':
      return 'tfv-slide-text tfv-slide-text-titulo';
    case 'mono':
      return 'tfv-slide-text tfv-slide-text-mono';
    case 'cancion':
    default:
      return 'tfv-slide-text tfv-slide-text-cancion';
  }
}

export function isValidFontOption(
  value: string | null | undefined,
  customFonts: CustomFontRecord[] = []
): value is FontFamilyOption {
  if (!value) return false;
  if (value in BUILTIN_FONT_MAP) return true;
  if (value.startsWith('custom:')) {
    return customFonts.length === 0 || customFonts.some((f) => f.id === value);
  }
  return false;
}

export function loadSavedModuleFont(
  storageKey: string,
  legacyKey: string,
  fallback: FontFamilyOption,
  customFonts: CustomFontRecord[] = []
): FontFamilyOption {
  try {
    const primary = localStorage.getItem(storageKey);
    if (isValidFontOption(primary, customFonts)) return primary;
    const legacy = localStorage.getItem(legacyKey);
    if (isValidFontOption(legacy, customFonts)) {
      localStorage.setItem(storageKey, legacy);
      return legacy;
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
  return fallback;
}
