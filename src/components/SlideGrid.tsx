import { ChevronLeft, ChevronRight, Image as ImageIcon, ListPlus, Pencil, Plus } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/presets';
import type { AppSettings, Presentation, SlideBackground } from '../types';
import { ProjectionSurface } from './ProjectionSurface';

interface SlideGridProps {
  presentation: Presentation | null;
  activeLivePresentationId: string | null;
  activeSlideId: string | null;
  activeSlideIndex: number;
  liveMode: 'normal' | 'black' | 'clear-text' | 'logo';
  logoBackground: SlideBackground;
  settings: AppSettings;
  onSelectSlideLive: (presentationId: string, slideIndex: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onOpenEditor: () => void;
  onOpenBackgroundPicker: () => void;
  onAddToRundown?: (presentation: Presentation) => void;
  onCreateNew: () => void;
}

export function SlideGrid({
  presentation,
  activeLivePresentationId,
  activeSlideId,
  activeSlideIndex,
  liveMode,
  logoBackground,
  settings,
  onSelectSlideLive,
  onPrevSlide,
  onNextSlide,
  onOpenEditor,
  onOpenBackgroundPicker,
  onAddToRundown,
  onCreateNew,
}: SlideGridProps) {
  if (!presentation) {
    return (
      <section className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0c0d11]">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8]">Selecciona una presentación</h2>
        <p className="mt-2 text-sm text-[#c8ccd6] max-w-md">
          Elige una canción, pasaje bíblico o bloque de la librería izquierda, o crea una nueva presentación.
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

  return (
    <section className="flex-1 flex flex-col min-w-0 bg-[#0c0d11] overflow-hidden">
      {/* Barra superior del bloque seleccionado */}
      <div className="px-5 py-4 border-b border-[rgba(245,246,248,0.08)] bg-[#0c0d11] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8] truncate">{presentation.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#828795] tabular-nums">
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
            <span>Atajos: ← / →</span>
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
                      logoBackground={logoBackground}
                      settings={settings}
                      isThumbnail
                    />
                  </div>

                  {/* Pie limpio sin pills */}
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
