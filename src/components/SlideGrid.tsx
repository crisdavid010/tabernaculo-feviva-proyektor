import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ListPlus,
  Pencil,
  Plus,
} from 'lucide-react';
import { getProjectionFontMeta } from '../config/projectionFonts';
import { CATEGORY_LABELS } from '../data/presets';
import type {
  AppSettings,
  CustomFontRecord,
  FontFamilyOption,
  OutputStyle,
  Presentation,
  SlideBackground,
  TextPosition,
} from '../types';
import { ProjectionFontSelect } from './ProjectionFontSelect';
import { ProjectionSurface } from './ProjectionSurface';

interface SlideGridProps {
  presentation: Presentation | null;
  activeLivePresentationId: string | null;
  activeSlideId: string | null;
  activeSlideIndex: number;
  liveMode: 'normal' | 'black' | 'clear-text' | 'logo';
  outputStyle?: OutputStyle;
  logoBackground: SlideBackground;
  settings: AppSettings;
  customFonts?: CustomFontRecord[];
  fontsVersion?: number;
  onSelectSlideLive: (presentationId: string, slideIndex: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onOpenEditor: () => void;
  onOpenBackgroundPicker: () => void;
  onUpdatePresentation?: (updated: Presentation) => void;
  onAddToRundown?: (presentation: Presentation) => void;
  onCreateNew: () => void;
}

export function SlideGrid({
  presentation,
  activeLivePresentationId,
  activeSlideId,
  activeSlideIndex,
  liveMode,
  outputStyle = 'standard',
  logoBackground,
  settings,
  customFonts = [],
  fontsVersion = 0,
  onSelectSlideLive,
  onPrevSlide,
  onNextSlide,
  onOpenEditor,
  onOpenBackgroundPicker,
  onUpdatePresentation,
  onAddToRundown,
  onCreateNew,
}: SlideGridProps) {
  if (!presentation) {
    return (
      <section className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0c0d11]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8]">
          Selecciona una presentación
        </h2>
        <p className="mt-2 text-sm text-[#c8ccd6] max-w-md">
          Elige una canción, pasaje bíblico o bloque de la librería izquierda, o crea una nueva
          presentación.
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Presentación</span>
        </button>
      </section>
    );
  }

  const isViewingLivePresentation = presentation.id === activeLivePresentationId;
  const activeIndexInView = presentation.slides.findIndex((s) => s.id === activeSlideId);
  const nextIndex =
    activeIndexInView >= 0
      ? activeIndexInView + 1
      : isViewingLivePresentation
        ? activeSlideIndex + 1
        : -1;

  const firstSlide = presentation.slides[0];
  const currentFont: FontFamilyOption = firstSlide?.fontFamily ?? settings.defaultFontFamily;
  const currentPosition: TextPosition = firstSlide?.textPosition ?? 'center';
  const currentAutoFit = firstSlide?.autoFit ?? settings.autoFitEnabled ?? true;
  const currentScrimPct = Math.round((presentation.defaultBackground.scrimOpacity ?? 0) * 100);

  const applyPresentationLook = (patch: {
    fontFamily?: FontFamilyOption;
    textPosition?: TextPosition;
    autoFit?: boolean;
    scrimOpacity?: number;
  }) => {
    if (!onUpdatePresentation) return;
    const nextWeight =
      patch.fontFamily !== undefined
        ? getProjectionFontMeta(patch.fontFamily, customFonts).recommendedWeight
        : undefined;
    const nextSlides =
      patch.fontFamily !== undefined ||
      patch.textPosition !== undefined ||
      patch.autoFit !== undefined
        ? presentation.slides.map((s) => ({
            ...s,
            ...(patch.fontFamily !== undefined
              ? { fontFamily: patch.fontFamily, fontWeight: nextWeight }
              : {}),
            ...(patch.textPosition !== undefined ? { textPosition: patch.textPosition } : {}),
            ...(patch.autoFit !== undefined ? { autoFit: patch.autoFit } : {}),
          }))
        : presentation.slides;

    const nextBg =
      patch.scrimOpacity !== undefined
        ? {
            ...presentation.defaultBackground,
            scrimOpacity: Math.max(0, Math.min(0.85, patch.scrimOpacity)),
          }
        : presentation.defaultBackground;

    onUpdatePresentation({
      ...presentation,
      defaultBackground: nextBg,
      slides: nextSlides,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <section className="flex-1 flex flex-col min-w-0 bg-[#0c0d11] overflow-hidden">
      {/* Barra superior del bloque seleccionado */}
      <div className="px-5 py-3.5 border-b border-[rgba(245,246,248,0.08)] bg-[#0c0d11] space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8] truncate">
              {presentation.title}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#828795] tabular-nums">
              <span>{CATEGORY_LABELS[presentation.category] ?? presentation.category}</span>
              {presentation.author && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{presentation.author}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {presentation.slides.length}{' '}
                {presentation.slides.length === 1 ? 'diapositiva' : 'diapositivas'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Atajos: ← / → · 1–9</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBackgroundPicker}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#e6e8ed] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Fondo</span>
            </button>

            {onAddToRundown && (
              <button
                type="button"
                onClick={() => onAddToRundown(presentation)}
                title="Agregar esta presentación a la cola de servicio"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#e6e8ed] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Cola</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenEditor}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#e6e8ed] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Editar</span>
            </button>

            <div className="flex items-center bg-[#090a0d] rounded-[2px] p-0.5 border border-[rgba(245,246,248,0.08)]">
              <button
                type="button"
                onClick={onPrevSlide}
                title="Diapositiva anterior (Flecha izquierda)"
                className="p-1.5 text-[#e6e8ed] hover:text-[#d4af37] rounded-[2px] transition-colors cursor-pointer"
                aria-label="Diapositiva anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNextSlide}
                title="Siguiente diapositiva (Flecha derecha)"
                className="p-1.5 text-[#e6e8ed] hover:text-[#d4af37] rounded-[2px] transition-colors cursor-pointer"
                aria-label="Siguiente diapositiva"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Look rápido en vivo: Tipografía, Posición, Auto-Fit y Oscurecimiento del fondo */}
        {onUpdatePresentation && presentation.slides.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[rgba(245,246,248,0.06)]">
            <ProjectionFontSelect
              value={currentFont}
              onChange={(family) => applyPresentationLook({ fontFamily: family })}
              customFonts={customFonts}
              preferredCategory={presentation.category === 'biblia' ? 'biblia' : 'cancion'}
              ariaLabel="Tipografía de la presentación"
              className="px-2 py-1 text-xs text-[#e6e8ed] bg-[#0A192F] border border-[#D4AF37]/30 rounded-[2px] cursor-pointer focus:border-[#D4AF37] focus:outline-none max-w-[178px]"
            />

            <button
              type="button"
              onClick={() =>
                applyPresentationLook({
                  textPosition: currentPosition === 'lower-third' ? 'center' : 'lower-third',
                })
              }
              className={`px-2.5 py-1 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] rounded-[2px] border cursor-pointer transition-colors ${
                currentPosition === 'lower-third'
                  ? 'bg-[#191c24] border-[#d4af37] text-[#d4af37]'
                  : 'bg-[#13151b] border-[rgba(245,246,248,0.08)] text-[#c8ccd6] hover:text-white'
              }`}
              title="Alternar posición entre Centrado y Tercio Inferior"
            >
              {currentPosition === 'lower-third' ? 'Tercio inf.' : 'Centrado'}
            </button>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#e6e8ed] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={currentAutoFit}
                onChange={(e) => applyPresentationLook({ autoFit: e.target.checked })}
                className="accent-[#d4af37] cursor-pointer"
              />
              <span>Auto-Fit</span>
            </label>

            <label className="inline-flex items-center gap-2 ml-auto text-[10.5px] font-[family-name:var(--font-mono)] text-[#828795]">
              <span>Fondo oscuro {currentScrimPct}%</span>
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={currentScrimPct}
                onChange={(e) =>
                  applyPresentationLook({ scrimOpacity: Number(e.target.value) / 100 })
                }
                className="w-20 accent-[#d4af37] cursor-pointer"
                aria-label="Oscurecimiento de fondo"
              />
            </label>
          </div>
        )}

        {/* Barra de salto rápido a secciones / Arrangements (Teclas 1–9) */}
        {presentation.slides.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[rgba(245,246,248,0.06)]">
            {presentation.slides.map((slide, idx) => {
              const isLive = Boolean(activeSlideId && slide.id === activeSlideId);
              const isChorus = /coro|estribillo/i.test(slide.label);
              const isBridge = /puente|final/i.test(slide.label);
              return (
                <button
                  key={`sec-${slide.id}`}
                  type="button"
                  onClick={() => onSelectSlideLive(presentation.id, idx)}
                  title={`Saltar a ${slide.label || `Diapositiva ${idx + 1}`}${idx < 9 ? ` (Tecla ${idx + 1})` : ''}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-[family-name:var(--font-mono)] text-[10.5px] rounded-[2px] border transition-colors cursor-pointer ${
                    isLive
                      ? 'bg-[#d4af37] border-[#d4af37] text-[#090a0d] font-bold'
                      : isChorus
                        ? 'bg-[#191c24] border-[#d4af37]/45 text-[#f3d06b] hover:border-[#d4af37]'
                        : isBridge
                          ? 'bg-[#191c24] border-sky-400/40 text-sky-300 hover:border-sky-400'
                          : 'bg-[#13151b] border-[rgba(245,246,248,0.08)] text-[#c8ccd6] hover:border-[#d4af37]/50 hover:text-white'
                  }`}
                >
                  {idx < 9 && (
                    <span
                      className={`text-[9.5px] ${
                        isLive ? 'text-[#090a0d]/80' : 'text-[#828795]'
                      }`}
                    >
                      [{idx + 1}]
                    </span>
                  )}
                  <span className="truncate max-w-[130px]">
                    {slide.label || `Diap. ${idx + 1}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Cuadrícula de diapositivas */}
      <div className="flex-1 overflow-y-auto p-5">
        {presentation.slides.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <p className="text-sm text-[#c8ccd6]">Esta presentación aún no tiene diapositivas.</p>
            <button
              type="button"
              onClick={onOpenEditor}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Diapositivas</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {presentation.slides.map((slide, index) => {
              const isLive = Boolean(activeSlideId && slide.id === activeSlideId);
              const isNext =
                !isLive &&
                nextIndex >= 0 &&
                index === nextIndex &&
                nextIndex < presentation.slides.length;
              const slideBg = slide.backgroundOverride ?? presentation.defaultBackground;

              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => onSelectSlideLive(presentation.id, index)}
                  className={`group flex flex-col text-left rounded-[2px] overflow-hidden transition-all duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#d4af37] ${
                    isLive
                      ? 'bg-[#191c24] ring-2 ring-[#d4af37] shadow-lg shadow-[#d4af37]/10'
                      : isNext
                        ? 'bg-[#13151b] ring-1 ring-[#d4af37]/45 hover:ring-[#d4af37]'
                        : 'bg-[#13151b] ring-1 ring-[rgba(245,246,248,0.08)] hover:ring-[#d4af37]/50'
                  }`}
                >
                  {/* Miniatura 16:9 fiel */}
                  <div className="relative w-full overflow-hidden">
                    <ProjectionSurface
                      slide={slide}
                      background={slideBg}
                      mode="normal"
                      outputStyle={outputStyle}
                      logoBackground={logoBackground}
                      settings={settings}
                      customFonts={customFonts}
                      fontsVersion={fontsVersion}
                      isThumbnail
                    />
                  </div>

                  {/* Pie limpio */}
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-medium truncate ${
                        isLive ? 'text-[#d4af37]' : 'text-[#e6e8ed]'
                      }`}
                    >
                      {index + 1}. {slide.label || `Diapositiva ${index + 1}`}
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px]">
                      {isLive ? (
                        <span className="font-semibold text-[#d4af37]">
                          {liveMode === 'normal' ? 'En vivo' : 'Activa'}
                        </span>
                      ) : isNext ? (
                        <span className="text-[#c8ccd6]">Siguiente</span>
                      ) : null}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
