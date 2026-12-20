import {
  FONT_CATEGORY_LABELS,
  FONT_CATEGORY_ORDER,
  PROJECTION_FONTS,
  customRecordToOption,
  getProjectionFontMeta,
} from '../config/projectionFonts';
import type {
  CustomFontRecord,
  FontFamilyOption,
  ProjectionFontCategory,
} from '../types';

interface ProjectionFontSelectProps {
  value: FontFamilyOption;
  onChange: (family: FontFamilyOption) => void;
  customFonts?: CustomFontRecord[];
  preferredCategory?: ProjectionFontCategory;
  ariaLabel?: string;
  className?: string;
}

export function ProjectionFontSelect({
  value,
  onChange,
  customFonts = [],
  preferredCategory,
  ariaLabel = 'Seleccionar tipografía de proyección',
  className = '',
}: ProjectionFontSelectProps) {
  const activeMeta = getProjectionFontMeta(value, customFonts);
  const orderedCategories: ProjectionFontCategory[] = preferredCategory
    ? [
        preferredCategory,
        ...FONT_CATEGORY_ORDER.filter((c) => c !== preferredCategory),
      ]
    : FONT_CATEGORY_ORDER;

  const customOptions = customFonts.map(customRecordToOption);

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as FontFamilyOption)}
      aria-label={ariaLabel}
      style={{
        fontFamily: activeMeta.cssFamily,
        fontWeight: Math.min(700, activeMeta.recommendedWeight),
      }}
      className={
        className ||
        'px-2.5 py-1.5 text-xs text-[#f5f6f8] bg-[#0A192F] border border-[#D4AF37]/35 rounded-[2px] cursor-pointer focus:border-[#D4AF37] focus:outline-none'
      }
    >
      {customOptions.length > 0 && (
        <optgroup label="Fuentes Locales (Cabina)">
          {customOptions.map((font) => (
            <option key={font.id} value={font.id}>
              {font.label}
            </option>
          ))}
        </optgroup>
      )}
      {orderedCategories.map((cat) => {
        const items = PROJECTION_FONTS.filter((f) => f.category === cat);
        if (items.length === 0) return null;
        return (
          <optgroup key={cat} label={FONT_CATEGORY_LABELS[cat]}>
            {items.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}
