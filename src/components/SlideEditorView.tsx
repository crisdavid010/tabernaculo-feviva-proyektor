import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  FileText,
  Image as ImageIcon,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getProjectionFontMeta } from '../config/projectionFonts';
import type {
  AppSettings,
  CustomFontRecord,
  Presentation,
  PresentationCategory,
  SlideBackground,
  SlideItem,
  TextAlignment,
  TextPosition,
} from '../types';
import { generateId, splitLyricsIntoSlides } from '../utils/format';
import { ProjectionFontSelect } from './ProjectionFontSelect';
import { ProjectionSurface } from './ProjectionSurface';

interface SlideEditorViewProps {
  presentation: Presentation | null;
  logoBackground: SlideBackground;
  settings: AppSettings;
  customFonts?: CustomFontRecord[];
  fontsVersion?: number;
  liveSafeLock?: boolean;
  onSavePresentation: (updated: Presentation) => void;
  onOpenBackgroundPicker: (target: 'presentation' | 'slide', slideId?: string) => void;
  onGoLive: (presentationId: string, slideIndex: number) => void;
  onCreateNew: () => void;
}

const SECTION_PRESETS = ['Estrofa 1', 'Estrofa 2', 'Pre-Coro', 'Coro', 'Puente', 'Final'];

export function SlideEditorView({
  presentation,
  logoBackground,
  settings,
  customFonts = [],
  fontsVersion = 0,
  liveSafeLock = false,
  onSavePresentation,
  onOpenBackgroundPicker,
  onGoLive,
  onCreateNew,
}: SlideEditorViewProps) {
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(
    presentation?.slides[0]?.id ?? null
  );
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);

  useEffect(() => {
    if (!presentation) {
      setSelectedSlideId(null);
      return;
    }
    const stillExists = presentation.slides.some((s) => s.id === selectedSlideId);
    if (!stillExists) {
      setSelectedSlideId(presentation.slides[0]?.id ?? null);
    }
  }, [presentation?.id, presentation?.slides, selectedSlideId]);

  if (!presentation) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-sm text-[#c8ccd6]">Selecciona o crea una presentación para editarla.</p>
        <button
          type="button"
          onClick={onCreateNew}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Crear Presentación</span>
        </button>
      </div>
    );
  }

  const activeSlideIndex = presentation.slides.findIndex((s) => s.id === selectedSlideId);
  const activeSlide = activeSlideIndex >= 0 ? presentation.slides[activeSlideIndex] : null;
  const activeBg = activeSlide?.backgroundOverride ?? presentation.defaultBackground;

  const updatePresentation = (patch: Partial<Presentation>) => {
    onSavePresentation({
      ...presentation,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateSlide = (slideId: string, patch: Partial<SlideItem>) => {
    updatePresentation({
      slides: presentation.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
    });
  };

  const updateActiveScrim = (scrimOpacity: number) => {
    if (!activeSlide) return;
    const clamped = Math.max(0, Math.min(0.85, scrimOpacity));
    if (activeSlide.backgroundOverride) {
      updateSlide(activeSlide.id, {
        backgroundOverride: { ...activeSlide.backgroundOverride, scrimOpacity: clamped },
      });
    } else {
      updatePresentation({
        defaultBackground: { ...presentation.defaultBackground, scrimOpacity: clamped },
      });
    }
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: generateId('slide'),
      label: `Diapositiva ${presentation.slides.length + 1}`,
      text: '',
      fontSize: settings.defaultFontSize,
      autoFit: settings.autoFitEnabled ?? true,
      fontFamily: settings.defaultFontFamily,
      align: 'center',
      textPosition: 'center',
    };
    updatePresentation({
      slides: [...presentation.slides, newSlide],
    });
    setSelectedSlideId(newSlide.id);
  };

  const duplicateSlide = (index: number) => {
    const source = presentation.slides[index];
    if (!source) return;
    const copy: SlideItem = {
      ...source,
      id: generateId('slide'),
      label: `${source.label || `Diapositiva ${index + 1}`}`,
    };
    const nextSlides = [...presentation.slides];
    nextSlides.splice(index + 1, 0, copy);
    updatePresentation({ slides: nextSlides });
    setSelectedSlideId(copy.id);
  };

  const deleteSlide = (slideId: string) => {
    if (liveSafeLock) return;
    const nextSlides = presentation.slides.filter((s) => s.id !== slideId);
    updatePresentation({ slides: nextSlides });
    if (selectedSlideId === slideId) {
      setSelectedSlideId(nextSlides[0]?.id ?? null);
    }
  };

  const moveSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= presentation.slides.length) return;
    const copy = [...presentation.slides];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updatePresentation({ slides: copy });
  };

  const handleApplyBulkPaste = () => {
    const generated = splitLyricsIntoSlides(
      bulkText,
      presentation.category === 'cancion' ? 'Estrofa' : 'Bloque'
    );
    if (generated.length === 0) return;

    const merged = replaceExisting ? generated : [...presentation.slides, ...generated];
    updatePresentation({ slides: merged });
    setSelectedSlideId(generated[0].id);
    setBulkText('');
    setShowBulkPaste(false);
  };

  const isSlideAutoFit = activeSlide?.autoFit ?? settings.autoFitEnabled ?? true;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0c0d11]">
      {/* Columna izquierda: Metadatos de presentación y lista ordenada de diapositivas */}
      <div className="w-full lg:w-[320px] shrink-0 flex flex-col border-r border-[rgba(245,246,248,0.08)] bg-[#13151b]/60 overflow-hidden">
        <div className="p-4 border-b border-[rgba(245,246,248,0.08)] space-y-3">
          <label className="block">
            <span className="block text-[11px] font-medium text-[#828795] mb-1">
              Título de la canción o bloque
            </span>
            <input
              type="text"
              value={presentation.title}
              onChange={(e) => updatePresentation({ title: e.target.value })}
              className="w-full px-3 py-2 text-sm font-medium text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] font-medium text-[#828795] mb-1">Categoría</span>
              <select
                value={presentation.category}
                onChange={(e) =>
                  updatePresentation({ category: e.target.value as PresentationCategory })
                }
                className="w-full px-2.5 py-1.5 text-xs text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none cursor-pointer"
              >
                <option value="cancion">Canción</option>
                <option value="biblia">Biblia</option>
                <option value="mensaje">Mensaje</option>
                <option value="anuncio">Anuncio</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-[#828795] mb-1">
                Autor / Fuente
              </span>
              <input
                type="text"
                value={presentation.author ?? ''}
                onChange={(e) => updatePresentation({ author: e.target.value })}
                placeholder="Opcional"
                className="w-full px-2.5 py-1.5 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => onOpenBackgroundPicker('presentation')}
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-[#e6e8ed] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] transition-colors cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
            <span className="truncate">Fondo general: {presentation.defaultBackground.name}</span>
          </button>
        </div>

        {/* Botones para agregar diapositivas */}
        <div className="px-4 py-3 border-b border-[rgba(245,246,248,0.08)] flex items-center gap-2">
          <button
            type="button"
            onClick={addSlide}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Diapositiva</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulkPaste((prev) => !prev)}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-[#d4af37] bg-[#0c0d11] hover:bg-[#191c24] border border-[#d4af37]/40 rounded-[2px] cursor-pointer"
            title="Pegar letra completa y dividir por estrofas"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Pegar letra</span>
          </button>
        </div>

        {/* Importador rápido de letra */}
        {showBulkPaste && (
          <div className="p-4 border-b border-[rgba(245,246,248,0.08)] bg-[#090a0d] space-y-2.5">
            <p className="text-[11px] text-[#c8ccd6] leading-relaxed">
              Pega la letra separando cada estrofa con una línea en blanco. Opcional: usa
              <span className="text-[#d4af37]"> [Coro]</span> en la primera línea de un bloque.
            </p>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'[Estrofa 1]\nLínea 1...\nLínea 2...\n\n[Coro]\nLínea 1...'}
              className="w-full px-2.5 py-2 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
            />
            <label className="flex items-center gap-2 text-[11px] text-[#c8ccd6] cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="accent-[#d4af37]"
              />
              <span>Reemplazar las diapositivas actuales</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkPaste(false)}
                className="px-3 py-1.5 text-xs text-[#c8ccd6] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleApplyBulkPaste}
                className="px-3 py-1.5 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
              >
                Dividir y agregar
              </button>
            </div>
          </div>
        )}

        {/* Lista de diapositivas (Arrangements / Reordenamiento / Duplicado) */}
        <div className="flex-1 overflow-y-auto divide-y divide-[rgba(245,246,248,0.08)]">
          {presentation.slides.map((slide, idx) => {
            const isSelected = slide.id === selectedSlideId;
            return (
              <div
                key={slide.id}
                className={`px-3.5 py-2.5 flex items-center gap-2 transition-colors ${
                  isSelected ? 'bg-[#191c24]' : 'hover:bg-[#13151b]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedSlideId(slide.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p
                    className={`text-xs font-semibold truncate ${
                      isSelected ? 'text-[#d4af37]' : 'text-[#f5f6f8]'
                    }`}
                  >
                    {idx + 1}. {slide.label || `Diapositiva ${idx + 1}`}
                  </p>
                  <p className="text-[11px] text-[#828795] truncate mt-0.5">
                    {slide.text.replace(/\n/g, ' / ') || '(Sin texto)'}
                  </p>
                </button>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 text-[#828795] hover:text-white disabled:opacity-25 cursor-pointer"
                    title="Subir"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, 1)}
                    disabled={idx === presentation.slides.length - 1}
                    className="p-1 text-[#828795] hover:text-white disabled:opacity-25 cursor-pointer"
                    title="Bajar"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateSlide(idx)}
                    className="p-1 text-[#828795] hover:text-[#d4af37] cursor-pointer"
                    title="Duplicar sección (ideal para repetir Coro)"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={liveSafeLock}
                    onClick={() => deleteSlide(slide.id)}
                    className="p-1 text-[#828795] hover:text-red-400 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                    title={liveSafeLock ? 'Bloqueado por Seguro en Vivo' : 'Eliminar diapositiva'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Área derecha: Vista previa en grande + Looks / Propiedades de diapositiva */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeSlide ? (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-[0.05em] text-[#f5f6f8]">
                  Editando diapositiva {activeSlideIndex + 1}
                </h2>
                <p className="text-xs text-[#828795]">
                  Los cambios se guardan y sincronizan en vivo automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onGoLive(presentation.id, activeSlideIndex)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Proyectar esta diapositiva</span>
              </button>
            </div>

            {/* Vista previa real 16:9 */}
            <div className="rounded-[2px] overflow-hidden ring-1 ring-[#d4af37]/45 shadow-xl bg-black">
              <ProjectionSurface
                slide={activeSlide}
                background={activeBg}
                mode="normal"
                logoBackground={logoBackground}
                settings={settings}
                customFonts={customFonts}
                fontsVersion={fontsVersion}
              />
            </div>

            {/* Etiqueta y subtítulo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block">
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                    Etiqueta de sección (atajos rápidos 1–9)
                  </span>
                  <input
                    type="text"
                    value={activeSlide.label}
                    onChange={(e) => updateSlide(activeSlide.id, { label: e.target.value })}
                    className="w-full px-3 py-2 text-sm text-white bg-[#13151b] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
                  />
                </label>
                <div className="flex flex-wrap gap-1">
                  {SECTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateSlide(activeSlide.id, { label: preset })}
                      className="px-2 py-0.5 text-[10px] font-[family-name:var(--font-mono)] text-[#c8ccd6] hover:text-[#d4af37] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                  Subtítulo o referencia bíblica (opcional)
                </span>
                <input
                  type="text"
                  value={activeSlide.subtitle ?? ''}
                  onChange={(e) => updateSlide(activeSlide.id, { subtitle: e.target.value })}
                  placeholder="Ej. Isaías 40:31 · RV1960"
                  className="w-full px-3 py-2 text-sm text-white placeholder:text-[#636875] bg-[#13151b] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                Texto proyectado
              </span>
              <textarea
                rows={5}
                value={activeSlide.text}
                onChange={(e) => updateSlide(activeSlide.id, { text: e.target.value })}
                placeholder="Escribe la letra o versículo que aparecerá en pantalla..."
                className="w-full px-3.5 py-3 text-sm leading-relaxed text-white placeholder:text-[#636875] bg-[#13151b] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
              />
            </label>

            {/* Propiedades de diapositiva (Looks / Tema por ítem) */}
            <div className="p-4 rounded-[2px] bg-[#13151b]/70 border border-[rgba(245,246,248,0.08)] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#d4af37]">
                  Propiedades de Diapositiva (Look)
                </h3>
                <label className="inline-flex items-center gap-2 text-xs text-[#e6e8ed] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isSlideAutoFit}
                    onChange={(e) => updateSlide(activeSlide.id, { autoFit: e.target.checked })}
                    className="accent-[#d4af37] cursor-pointer"
                  />
                  <span>Auto-Fit a ventana completa</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block">
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                    Tamaño {isSlideAutoFit ? '(Auto-Fit activo)' : `(${activeSlide.fontSize ?? settings.defaultFontSize}px)`}
                  </span>
                  <input
                    type="range"
                    min={24}
                    max={96}
                    step={2}
                    value={activeSlide.fontSize ?? settings.defaultFontSize}
                    onChange={(e) =>
                      updateSlide(activeSlide.id, {
                        fontSize: Number(e.target.value),
                        autoFit: false,
                      })
                    }
                    className="w-full accent-[#d4af37] cursor-pointer mt-2"
                  />
                </label>

                <div>
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">Alineación</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#090a0d] rounded-[2px] border border-[rgba(245,246,248,0.08)]">
                    {(['left', 'center', 'right'] as TextAlignment[]).map((al) => {
                      const active = (activeSlide.align ?? 'center') === al;
                      return (
                        <button
                          key={al}
                          type="button"
                          onClick={() => updateSlide(activeSlide.id, { align: al })}
                          className={`py-1.5 flex items-center justify-center rounded-[2px] cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#13151b] text-[#d4af37]'
                              : 'text-[#828795] hover:text-white'
                          }`}
                          title={
                            al === 'left' ? 'Izquierda' : al === 'right' ? 'Derecha' : 'Centrado'
                          }
                        >
                          {al === 'left' ? (
                            <AlignLeft className="w-4 h-4" />
                          ) : al === 'right' ? (
                            <AlignRight className="w-4 h-4" />
                          ) : (
                            <AlignCenter className="w-4 h-4" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block">
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                    Tipografía de proyección
                  </span>
                  <ProjectionFontSelect
                    value={activeSlide.fontFamily ?? settings.defaultFontFamily}
                    onChange={(family) =>
                      updateSlide(activeSlide.id, {
                        fontFamily: family,
                        fontWeight: getProjectionFontMeta(family, customFonts).recommendedWeight,
                      })
                    }
                    customFonts={customFonts}
                    preferredCategory={presentation.category === 'biblia' ? 'biblia' : 'cancion'}
                    ariaLabel="Tipografía de la diapositiva"
                    className="w-full px-3 py-2 text-xs text-white bg-[#0A192F] border border-[#D4AF37]/35 rounded-[2px] focus:border-[#D4AF37] focus:outline-none cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[rgba(245,246,248,0.08)]">
                <div>
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                    Posición en pantalla
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#090a0d] rounded-[2px] border border-[rgba(245,246,248,0.08)]">
                    {(
                      [
                        { id: 'center', label: 'Centrado' },
                        { id: 'lower-third', label: 'Tercio inferior' },
                      ] as Array<{ id: TextPosition; label: string }>
                    ).map((pos) => {
                      const active = (activeSlide.textPosition ?? 'center') === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => updateSlide(activeSlide.id, { textPosition: pos.id })}
                          className={`py-1.5 text-xs font-medium rounded-[2px] cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#13151b] text-[#d4af37]'
                              : 'text-[#828795] hover:text-white'
                          }`}
                        >
                          {pos.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block">
                  <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                    Oscurecer fondo ({Math.round((activeBg.scrimOpacity ?? 0) * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    step={5}
                    value={Math.round((activeBg.scrimOpacity ?? 0) * 100)}
                    onChange={(e) => updateActiveScrim(Number(e.target.value) / 100)}
                    className="w-full accent-[#d4af37] cursor-pointer mt-2"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[rgba(245,246,248,0.08)]">
              <span className="text-xs text-[#828795]">
                Fondo de esta diapositiva:{' '}
                <strong className="text-[#e6e8ed] font-medium">
                  {activeSlide.backgroundOverride
                    ? activeSlide.backgroundOverride.name
                    : 'Usa el fondo general'}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                {activeSlide.backgroundOverride && (
                  <button
                    type="button"
                    onClick={() => updateSlide(activeSlide.id, { backgroundOverride: null })}
                    className="px-3 py-1.5 text-xs text-[#c8ccd6] hover:text-white cursor-pointer"
                  >
                    Quitar fondo propio
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenBackgroundPicker('slide', activeSlide.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Cambiar fondo individual</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <p className="text-sm text-[#c8ccd6]">
              Selecciona una diapositiva de la izquierda o crea una nueva.
            </p>
            <button
              type="button"
              onClick={addSlide}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar primera diapositiva</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
