import {
  ChevronLeft,
  ChevronRight,
  Database,
  ListPlus,
  Music,
  Play,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PRESET_BACKGROUNDS } from '../data/presets';
import type { NextPreviewInfo, Presentation, RundownItem, SlideItem, SongbookDataset, SongItem } from '../types';
import { normalizeText } from '../utils/bibleSearch';
import { generateId } from '../utils/format';

interface SongbooksViewProps {
  songbooks: SongbookDataset | null;
  activeSlideId?: string | null;
  onOpenDataManager: () => void;
  onLoadQuickSample: () => Promise<void>;
  onProjectSongSlideLive: (slide: SlideItem, presentationTitle: string, subtitle?: string) => void;
  onAddRundownItem: (item: RundownItem) => void;
  onSaveSongAsPresentation: (presentation: Presentation, goLiveNow: boolean) => void;
  onUpdateNextPreview?: (next: NextPreviewInfo | null) => void;
}

export function SongbooksView({
  songbooks,
  activeSlideId = null,
  onOpenDataManager,
  onLoadQuickSample,
  onProjectSongSlideLive,
  onAddRundownItem,
  onSaveSongAsPresentation,
  onUpdateNextPreview,
}: SongbooksViewProps) {
  const [selectedBookId, setSelectedBookId] = useState(
    songbooks?.cancioneros[0]?.id ?? ''
  );
  const [selectedSongId, setSelectedSongId] = useState(
    songbooks?.cancioneros[0]?.canciones[0]?.id ?? ''
  );
  const [activeStanzaIndex, setActiveStanzaIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [projectOnStep, setProjectOnStep] = useState(true);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const stepStanzaRef = useRef<((direction: -1 | 1) => void) | null>(null);

  useEffect(() => {
    const onStep = (e: Event) => {
      const dir = (e as CustomEvent<number>).detail;
      if (dir === 1 || dir === -1) {
        stepStanzaRef.current?.(dir);
      }
    };
    window.addEventListener('tfv-step', onStep);
    return () => window.removeEventListener('tfv-step', onStep);
  }, []);

  useEffect(() => {
    if (!songbooks || songbooks.cancioneros.length === 0) {
      setSelectedBookId('');
      setSelectedSongId('');
      setActiveStanzaIndex(0);
      return;
    }

    const foundBook = songbooks.cancioneros.find((b) => b.id === selectedBookId);
    const activeBook = foundBook ?? songbooks.cancioneros[0];
    if (activeBook.id !== selectedBookId) {
      setSelectedBookId(activeBook.id);
    }

    const foundSong = activeBook.canciones.find((s) => s.id === selectedSongId);
    if (!foundSong) {
      setSelectedSongId(activeBook.canciones[0]?.id ?? '');
      setActiveStanzaIndex(0);
    }
  }, [songbooks, selectedBookId, selectedSongId]);

  const activeSongbook = useMemo(
    () =>
      songbooks?.cancioneros.find((b) => b.id === selectedBookId) ??
      songbooks?.cancioneros[0] ??
      null,
    [songbooks, selectedBookId]
  );

  const filteredSongs = useMemo<SongItem[]>(() => {
    if (!activeSongbook) return [];
    const q = normalizeText(searchQuery);
    if (!q) return activeSongbook.canciones;

    return activeSongbook.canciones.filter((song) => {
      const numStr = normalizeText(String(song.numero));
      const titleStr = normalizeText(song.titulo);
      const authorStr = normalizeText(song.autor ?? '');
      return numStr === q || numStr.includes(q) || titleStr.includes(q) || authorStr.includes(q);
    });
  }, [activeSongbook, searchQuery]);

  const activeSong = useMemo<SongItem | null>(() => {
    if (!activeSongbook) return null;
    return (
      activeSongbook.canciones.find((s) => s.id === selectedSongId) ??
      filteredSongs[0] ??
      null
    );
  }, [activeSongbook, selectedSongId, filteredSongs]);

  // Estado vacío claro cuando no se ha importado un JSON de cancioneros
  if (!songbooks || songbooks.cancioneros.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#0A192F]">
        <div className="max-w-lg w-full p-8 rounded-2xl bg-[#112240] border border-[#D4AF37]/30 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#0A192F] border border-[#D4AF37]/40 flex items-center justify-center">
            <Music className="w-7 h-7 text-[#F3D06B]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-white">No hay cancioneros cargados</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Importa tu archivo <span className="font-[family-name:var(--font-mono)] text-[#F3D06B]">.json</span> de cancioneros desde el gestor de datos para buscar por número o título y proyectar estrofa a estrofa.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenDataManager}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Cancioneros (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void onLoadQuickSample();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#F3D06B] bg-[#0A192F] hover:bg-[#1A3158] border border-[#D4AF37]/40 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <span>Cargar muestra rápida</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stanzas = activeSong?.estrofas ?? [];
  const hasStanzas = stanzas.length > 0;
  const safeStanzaIndex = hasStanzas ? Math.min(activeStanzaIndex, stanzas.length - 1) : 0;

  useEffect(() => {
    if (!onUpdateNextPreview) return;
    if (activeSong && hasStanzas && safeStanzaIndex + 1 < stanzas.length) {
      onUpdateNextPreview({
        label: `Estrofa ${safeStanzaIndex + 2}`,
        text: stanzas[safeStanzaIndex + 1],
        kind: 'stanza',
        subtitle: `#${activeSong.numero} ${activeSong.titulo}`,
      });
    } else {
      onUpdateNextPreview(null);
    }
  }, [
    onUpdateNextPreview,
    activeSong?.id,
    activeSong?.numero,
    activeSong?.titulo,
    hasStanzas,
    safeStanzaIndex,
    stanzas,
  ]);

  const buildTitleSlide = (song: SongItem): SlideItem => ({
    id: `song:${activeSongbook?.id ?? 'book'}:${song.id}:title`,
    label: `#${song.numero} · Portada`,
    text: song.titulo,
    subtitle: [activeSongbook?.nombre, song.autor].filter(Boolean).join(' · ') || undefined,
    fontFamily: 'display',
    fontSize: 52,
    align: 'center',
  });

  const buildStanzaSlide = (song: SongItem, idx: number): SlideItem => ({
    id: `song:${activeSongbook?.id ?? 'book'}:${song.id}:stanza:${idx}`,
    label: `Estrofa ${idx + 1}`,
    text: song.estrofas[idx],
    subtitle: `#${song.numero} ${song.titulo}${activeSongbook ? ` · ${activeSongbook.nombre}` : ''}`,
    fontFamily: 'sans',
    fontSize: 44,
    align: 'center',
  });

  const buildAllSlidesForSong = (song: SongItem): SlideItem[] => {
    if (song.estrofas.length === 0) {
      return [buildTitleSlide(song)];
    }
    return song.estrofas.map((_, idx) => buildStanzaSlide(song, idx));
  };

  const handleSelectSong = (song: SongItem) => {
    setSelectedSongId(song.id);
    setActiveStanzaIndex(0);
    setStatusNotice(null);
  };

  const handleStepStanza = (direction: -1 | 1, forceProject = false) => {
    if (!activeSong || !hasStanzas) return;
    const nextIdx = safeStanzaIndex + direction;
    if (nextIdx < 0) {
      setStatusNotice('Estás en la primera estrofa de la canción.');
      return;
    }
    if (nextIdx >= stanzas.length) {
      setStatusNotice('Llegaste a la última estrofa de la canción.');
      return;
    }
    setStatusNotice(null);
    setActiveStanzaIndex(nextIdx);
    if (forceProject || projectOnStep) {
      const slide = buildStanzaSlide(activeSong, nextIdx);
      onProjectSongSlideLive(
        slide,
        `#${activeSong.numero} ${activeSong.titulo}`,
        activeSong.autor
      );
    }
  };
  stepStanzaRef.current = handleStepStanza;

  const handleAddSongToRundown = (song: SongItem) => {
    const slides = buildAllSlidesForSong(song);
    onAddRundownItem({
      id: generateId('run'),
      type: 'song',
      title: `#${song.numero} ${song.titulo}`,
      subtitle:
        song.estrofas.length === 0
          ? 'Solo título · Sin estrofas'
          : `${song.estrofas.length} ${song.estrofas.length === 1 ? 'estrofa' : 'estrofas'}`,
      slides,
      background: PRESET_BACKGROUNDS[0],
      createdAt: new Date().toISOString(),
    });
    setStatusNotice(`Canción agregada a la cola de servicio: #${song.numero} ${song.titulo}`);
  };

  const handleSaveSong = (song: SongItem, goLiveNow: boolean) => {
    const pres: Presentation = {
      id: generateId('cancion'),
      title: `#${song.numero} ${song.titulo}`,
      category: 'cancion',
      author: song.autor || activeSongbook?.nombre,
      defaultBackground: PRESET_BACKGROUNDS[0],
      slides: buildAllSlidesForSong(song),
      updatedAt: new Date().toISOString(),
    };
    onSaveSongAsPresentation(pres, goLiveNow);
    if (!goLiveNow) {
      setStatusNotice(`Guardada en tu librería: #${song.numero} ${song.titulo}`);
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0A192F]">
      {/* Columna izquierda: Selector de cancionero y lista buscable */}
      <aside className="w-full lg:w-[320px] shrink-0 flex flex-col bg-[#112240]/80 border-r border-white/10 overflow-hidden">
        <div className="p-4 border-b border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Cancioneros</h2>
            <button
              type="button"
              onClick={onOpenDataManager}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#F3D06B] bg-[#0A192F] hover:bg-[#1A3158] border border-[#D4AF37]/35 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3 h-3" />
              <span>Cambiar JSON</span>
            </button>
          </div>

          <label className="block">
            <span className="block text-[10px] text-slate-400 mb-1">Cancionero activo</span>
            <select
              value={activeSongbook?.id ?? ''}
              onChange={(e) => {
                const next = songbooks.cancioneros.find((b) => b.id === e.target.value);
                setSelectedBookId(e.target.value);
                setSelectedSongId(next?.canciones[0]?.id ?? '');
                setActiveStanzaIndex(0);
                setSearchQuery('');
              }}
              className="w-full px-3 py-2 text-xs text-white bg-[#0A192F] border border-white/15 rounded-lg cursor-pointer focus:border-[#D4AF37] focus:outline-none"
            >
              {songbooks.cancioneros.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.nombre} ({book.canciones.length})
                </option>
              ))}
            </select>
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por número o título..."
              className="w-full pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-400 bg-[#0A192F] border border-white/15 rounded-lg focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="text-[11px] text-slate-400 tabular-nums">
            {filteredSongs.length} {filteredSongs.length === 1 ? 'canción' : 'canciones'}
            {songbooks.iglesia ? ` · ${songbooks.iglesia}` : ''}
          </div>
        </div>

        {/* Lista de canciones */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {filteredSongs.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-slate-300">No se encontraron canciones.</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#F3D06B] hover:underline cursor-pointer"
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            filteredSongs.map((song) => {
              const isSelected = song.id === activeSong?.id;
              const empty = song.estrofas.length === 0;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => handleSelectSong(song)}
                  className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#1A3158]' : 'hover:bg-[#112240]'
                  }`}
                >
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[#F3D06B] tabular-nums shrink-0">
                      #{song.numero}
                    </span>
                    <span
                      className={`text-sm font-medium truncate ${
                        isSelected ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      {song.titulo}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                    {song.autor && (
                      <>
                        <span className="truncate">{song.autor}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className={empty ? 'text-amber-300' : ''}>
                      {empty
                        ? 'Sin estrofas'
                        : `${song.estrofas.length} ${song.estrofas.length === 1 ? 'estrofa' : 'estrofas'}`}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Panel derecho: Vista y control estrofa a estrofa */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {!activeSong ? (
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-400">
            Selecciona una canción de la lista.
          </div>
        ) : (
          <>
            {/* Encabezado de la canción activa */}
            <div className="p-5 border-b border-white/10 space-y-3 shrink-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-semibold text-white">
                    <span className="font-[family-name:var(--font-mono)] text-[#F3D06B] mr-2 tabular-nums">
                      #{activeSong.numero}
                    </span>
                    {activeSong.titulo}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                    {activeSongbook && <span>{activeSongbook.nombre}</span>}
                    {activeSong.autor && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeSong.autor}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {hasStanzas
                        ? `Estrofa ${safeStanzaIndex + 1} de ${stanzas.length}`
                        : 'Sin estrofas registradas'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasStanzas && (
                    <button
                      type="button"
                      onClick={() =>
                        onProjectSongSlideLive(
                          buildStanzaSlide(activeSong, safeStanzaIndex),
                          `#${activeSong.numero} ${activeSong.titulo}`,
                          activeSong.autor
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg cursor-pointer whitespace-nowrap shadow-sm"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Proyectar Estrofa en Vivo</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onProjectSongSlideLive(
                        buildTitleSlide(activeSong),
                        `#${activeSong.numero} ${activeSong.titulo}`,
                        activeSong.autor
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-100 bg-[#112240] hover:bg-[#1A3158] border border-white/15 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 text-[#F3D06B]" />
                    <span>Proyectar título</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSongToRundown(activeSong)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-100 bg-[#112240] hover:bg-[#1A3158] border border-white/15 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-[#F3D06B]" />
                    <span>Agregar a cola</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveSong(activeSong, false)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-100 bg-[#112240] hover:bg-[#1A3158] border border-white/15 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#F3D06B]" />
                    <span>Librería</span>
                  </button>
                </div>
              </div>

              {/* Controles de navegación estrofa a estrofa */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={projectOnStep}
                    disabled={!hasStanzas}
                    onChange={(e) => setProjectOnStep(e.target.checked)}
                    className="accent-[#D4AF37] rounded cursor-pointer disabled:opacity-40"
                  />
                  <span>Proyectar automáticamente al usar flechas de teclado</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasStanzas || safeStanzaIndex <= 0}
                    onClick={() => handleStepStanza(-1, true)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-[#112240] hover:bg-[#1A3158] disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Estrofa Anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasStanzas || safeStanzaIndex >= stanzas.length - 1}
                    onClick={() => handleStepStanza(1, true)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <span>Estrofa Siguiente</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {statusNotice && (
                <div className="px-3.5 py-2 rounded-lg text-xs bg-emerald-950/50 border border-emerald-500/40 text-emerald-200">
                  {statusNotice}
                </div>
              )}
            </div>

            {/* Contenido de estrofas o estado vacío seguro */}
            <div className="flex-1 overflow-y-auto p-5">
              {!hasStanzas ? (
                <div className="max-w-2xl p-6 rounded-xl bg-[#112240] border border-amber-400/35 space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold text-amber-200">
                      Esta canción no tiene estrofas cargadas
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      El campo <span className="font-[family-name:var(--font-mono)] text-[#F3D06B]">estrofas</span> está vacío en el archivo JSON para «{activeSong.titulo}». La proyección no está bloqueada: puedes proyectar la diapositiva con el título y autor, o editarla desde la librería.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onProjectSongSlideLive(
                          buildTitleSlide(activeSong),
                          `#${activeSong.numero} ${activeSong.titulo}`,
                          activeSong.autor
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Proyectar título ahora</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveSong(activeSong, true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 bg-[#0A192F] hover:bg-[#1A3158] border border-white/15 rounded-lg cursor-pointer"
                    >
                      <span>Abrir en vista En Vivo</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl space-y-3">
                  {stanzas.map((stanzaText, idx) => {
                    const isActive = idx === safeStanzaIndex;
                    const stanzaSlideId = `song:${activeSongbook?.id ?? 'book'}:${activeSong.id}:stanza:${idx}`;
                    const isLiveStanza = Boolean(activeSlideId && activeSlideId === stanzaSlideId);
                    return (
                      <div
                        key={`${activeSong.id}-stanza-${idx}`}
                        className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                          isLiveStanza
                            ? 'bg-[#1A3158] border-[#D4AF37] ring-1 ring-[#D4AF37]'
                            : isActive
                              ? 'bg-[#1A3158]/75 border-[#D4AF37]/50'
                              : 'bg-[#112240]/75 border-white/10 hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveStanzaIndex(idx);
                            onProjectSongSlideLive(
                              buildStanzaSlide(activeSong, idx),
                              `#${activeSong.numero} ${activeSong.titulo}`,
                              activeSong.autor
                            );
                          }}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <p className="text-xs font-semibold text-[#F3D06B] tabular-nums">
                              Estrofa {idx + 1}
                            </p>
                            {isLiveStanza && (
                              <span className="text-[11px] font-semibold text-[#F3D06B]">
                                En vivo
                              </span>
                            )}
                          </div>
                          <p className="text-sm sm:text-base text-slate-100 whitespace-pre-line leading-relaxed">
                            {stanzaText}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveStanzaIndex(idx);
                            onProjectSongSlideLive(
                              buildStanzaSlide(activeSong, idx),
                              `#${activeSong.numero} ${activeSong.titulo}`,
                              activeSong.autor
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg shrink-0 cursor-pointer self-start"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{isLiveStanza ? 'En vivo' : 'Proyectar'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
