import {
  ChevronLeft,
  ChevronRight,
  Database,
  ListPlus,
  Music,
  Play,
  Plus,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SONG_FONT,
  SONG_FONT_STORAGE_KEY,
  getProjectionFontMeta,
  loadSavedModuleFont,
} from '../config/projectionFonts';
import { PRESET_BACKGROUNDS } from '../data/presets';
import type {
  CustomFontRecord,
  FontFamilyOption,
  NextPreviewInfo,
  Presentation,
  RundownItem,
  SlideItem,
  SongbookDataset,
  SongItem,
} from '../types';
import { normalizeText } from '../utils/bibleSearch';
import { generateId } from '../utils/format';
import { ProjectionFontSelect } from './ProjectionFontSelect';

interface SongbooksViewProps {
  songbooks: SongbookDataset | null;
  activeSlideId?: string | null;
  customFonts?: CustomFontRecord[];
  onOpenDataManager: () => void;
  onLoadQuickSample: () => Promise<void>;
  onProjectSongSlideLive: (slide: SlideItem, presentationTitle: string, subtitle?: string) => void;
  onAddRundownItem: (item: RundownItem) => void;
  onSaveSongAsPresentation: (presentation: Presentation, goLiveNow: boolean) => void;
  onApplyGlobalFont?: (family: FontFamilyOption) => void;
  onUpdateNextPreview?: (next: NextPreviewInfo | null) => void;
}

/** Detecta etiquetas explícitas como [Coro] o CORO: al inicio de una estrofa */
function inferStanzaLabel(stanzaText: string, idx: number): string {
  const firstLine = stanzaText.trim().split('\n')[0]?.trim() ?? '';
  const bracketMatch = firstLine.match(/^\[(.{2,24})\]$/);
  if (bracketMatch) return bracketMatch[1];
  if (/^(coro|estribillo|puente|pre-coro|final|intro|verso\s*\d+|estrofa\s*\d+)[:.]?$/i.test(firstLine)) {
    return firstLine.replace(/[:.]$/, '');
  }
  return `Estrofa ${idx + 1}`;
}

export function SongbooksView({
  songbooks,
  activeSlideId = null,
  customFonts = [],
  onOpenDataManager,
  onLoadQuickSample,
  onProjectSongSlideLive,
  onAddRundownItem,
  onSaveSongAsPresentation,
  onApplyGlobalFont,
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

  // Control directo de tamaño, Auto-Fit y tipografía para Cancioneros (persistido en localStorage)
  const [songAutoFit, setSongAutoFit] = useState<boolean>(() => {
    const saved = localStorage.getItem('tfv_song_autofit');
    return saved !== null ? saved === 'true' : true;
  });
  const [songFontSize, setSongFontSize] = useState<number>(() => {
    const saved = localStorage.getItem('tfv_song_font_size');
    const parsed = saved ? Number(saved) : NaN;
    return isNaN(parsed) ? 54 : Math.max(24, Math.min(96, parsed));
  });
  const [songFontFamily, setSongFontFamily] = useState<FontFamilyOption>(() =>
    loadSavedModuleFont(
      SONG_FONT_STORAGE_KEY,
      'tfv_song_font_family',
      DEFAULT_SONG_FONT,
      customFonts
    )
  );
  const songFontMeta = useMemo(
    () => getProjectionFontMeta(songFontFamily, customFonts),
    [songFontFamily, customFonts]
  );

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

  const stanzas = activeSong?.estrofas ?? [];
  const hasStanzas = stanzas.length > 0;
  const safeStanzaIndex = hasStanzas ? Math.min(activeStanzaIndex, stanzas.length - 1) : 0;

  useEffect(() => {
    if (!onUpdateNextPreview) return;
    if (activeSong && hasStanzas && safeStanzaIndex + 1 < stanzas.length) {
      onUpdateNextPreview({
        label: inferStanzaLabel(stanzas[safeStanzaIndex + 1], safeStanzaIndex + 1),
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

  // Estado vacío claro cuando no se ha importado un JSON de cancioneros
  if (!songbooks || songbooks.cancioneros.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#0c0d11]">
        <div className="max-w-lg w-full p-8 rounded-[2px] bg-[#13151b] border border-[#d4af37]/30 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#0c0d11] border border-[#d4af37]/40 flex items-center justify-center">
            <Music className="w-7 h-7 text-[#d4af37]" />
          </div>
          <div className="space-y-2">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.06em] text-[#f5f6f8]">
              No hay cancioneros cargados
            </h2>
            <p className="text-sm text-[#c8ccd6] leading-relaxed">
              Importa tu archivo{' '}
              <span className="font-[family-name:var(--font-mono)] text-[#d4af37]">.json</span> de
              cancioneros desde el gestor de datos para buscar por número o título y proyectar estrofa
              a estrofa.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenDataManager}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Cancioneros (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void onLoadQuickSample();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#d4af37] bg-[#0c0d11] hover:bg-[#191c24] border border-[#d4af37]/40 rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <span>Cargar muestra rápida</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const buildTitleSlide = (song: SongItem): SlideItem => ({
    id: `song:${activeSongbook?.id ?? 'book'}:${song.id}:title`,
    label: `#${song.numero} · Portada`,
    text: song.titulo,
    subtitle: [activeSongbook?.nombre, song.autor].filter(Boolean).join(' · ') || undefined,
    fontFamily: 'display',
    fontWeight: 700,
    fontSize: 64,
    autoFit: songAutoFit,
    align: 'center',
  });

  const buildStanzaSlide = (
    song: SongItem,
    idx: number,
    overrides?: { fontSize?: number; autoFit?: boolean; fontFamily?: FontFamilyOption }
  ): SlideItem => {
    const chosenFamily = overrides?.fontFamily ?? songFontFamily;
    const chosenMeta = getProjectionFontMeta(chosenFamily, customFonts);
    return {
      id: `song:${activeSongbook?.id ?? 'book'}:${song.id}:stanza:${idx}`,
      label: inferStanzaLabel(song.estrofas[idx], idx),
      text: song.estrofas[idx],
      subtitle: `#${song.numero} ${song.titulo}${activeSongbook ? ` · ${activeSongbook.nombre}` : ''}`,
      fontFamily: chosenFamily,
      fontWeight: chosenMeta.recommendedWeight,
      fontSize: overrides?.fontSize ?? songFontSize,
      autoFit: overrides?.autoFit ?? songAutoFit,
      align: 'center',
    };
  };

  const syncLiveStanzaIfActive = (overrides: {
    fontSize?: number;
    autoFit?: boolean;
    fontFamily?: FontFamilyOption;
  }) => {
    if (!activeSong || !hasStanzas) return;
    const expectedId = `song:${activeSongbook?.id ?? 'book'}:${activeSong.id}:stanza:${safeStanzaIndex}`;
    if (activeSlideId === expectedId) {
      onProjectSongSlideLive(
        buildStanzaSlide(activeSong, safeStanzaIndex, overrides),
        `#${activeSong.numero} ${activeSong.titulo}`,
        activeSong.autor
      );
    }
  };

  const handleSongFontSizeChange = (val: number) => {
    const clamped = Math.max(24, Math.min(96, val));
    setSongFontSize(clamped);
    localStorage.setItem('tfv_song_font_size', String(clamped));
    setSongAutoFit(false);
    localStorage.setItem('tfv_song_autofit', 'false');
    syncLiveStanzaIfActive({ fontSize: clamped, autoFit: false });
  };

  const handleToggleSongAutoFit = (checked: boolean) => {
    setSongAutoFit(checked);
    localStorage.setItem('tfv_song_autofit', String(checked));
    syncLiveStanzaIfActive({ autoFit: checked });
  };

  const handleResetSongSize = () => {
    setSongFontSize(54);
    localStorage.setItem('tfv_song_font_size', '54');
    setSongAutoFit(true);
    localStorage.setItem('tfv_song_autofit', 'true');
    syncLiveStanzaIfActive({ fontSize: 54, autoFit: true });
  };

  const handleSongFontFamilyChange = (family: FontFamilyOption) => {
    setSongFontFamily(family);
    localStorage.setItem(SONG_FONT_STORAGE_KEY, family);
    syncLiveStanzaIfActive({ fontFamily: family });
  };

  const handleResetSongFont = () => {
    setSongFontFamily(DEFAULT_SONG_FONT);
    localStorage.setItem(SONG_FONT_STORAGE_KEY, DEFAULT_SONG_FONT);
    syncLiveStanzaIfActive({ fontFamily: DEFAULT_SONG_FONT });
  };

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
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0c0d11]">
      {/* Columna izquierda: Selector de cancionero y lista buscable */}
      <aside className="w-full lg:w-[320px] shrink-0 flex flex-col bg-[#13151b]/80 border-r border-[rgba(245,246,248,0.08)] overflow-hidden">
        <div className="p-4 border-b border-[rgba(245,246,248,0.08)] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-[0.05em] text-[#f5f6f8]">
              Cancioneros
            </h2>
            <button
              type="button"
              onClick={onOpenDataManager}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#d4af37] bg-[#0c0d11] hover:bg-[#191c24] border border-[#d4af37]/35 rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3 h-3" />
              <span>Cambiar JSON</span>
            </button>
          </div>

          <label className="block">
            <span className="block text-[10px] text-[#828795] mb-1">Cancionero activo</span>
            <select
              value={activeSongbook?.id ?? ''}
              onChange={(e) => {
                const next = songbooks.cancioneros.find((b) => b.id === e.target.value);
                setSelectedBookId(e.target.value);
                setSelectedSongId(next?.canciones[0]?.id ?? '');
                setActiveStanzaIndex(0);
                setSearchQuery('');
              }}
              className="w-full px-3 py-2 text-xs text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer focus:border-[#d4af37] focus:outline-none"
            >
              {songbooks.cancioneros.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.nombre} ({book.canciones.length})
                </option>
              ))}
            </select>
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#828795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por número o título..."
              className="w-full pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#828795] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
            />
          </div>

          <div className="text-[11px] text-[#828795] tabular-nums">
            {filteredSongs.length} {filteredSongs.length === 1 ? 'canción' : 'canciones'}
            {songbooks.iglesia ? ` · ${songbooks.iglesia}` : ''}
          </div>
        </div>

        {/* Lista de canciones */}
        <div className="flex-1 overflow-y-auto divide-y divide-[rgba(245,246,248,0.08)]">
          {filteredSongs.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-[#c8ccd6]">No se encontraron canciones.</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#d4af37] hover:underline cursor-pointer"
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
                    isSelected ? 'bg-[#191c24]' : 'hover:bg-[#13151b]'
                  }`}
                >
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[#d4af37] tabular-nums shrink-0">
                      #{song.numero}
                    </span>
                    <span
                      className={`text-sm font-medium truncate ${
                        isSelected ? 'text-white' : 'text-[#e6e8ed]'
                      }`}
                    >
                      {song.titulo}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#828795] tabular-nums">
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
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#828795]">
            Selecciona una canción de la lista.
          </div>
        ) : (
          <>
            {/* Encabezado de la canción activa */}
            <div className="p-5 border-b border-[rgba(245,246,248,0.08)] space-y-3 shrink-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-semibold tracking-[0.05em] text-[#f5f6f8]">
                    <span className="font-[family-name:var(--font-mono)] text-[#d4af37] mr-2 tabular-nums">
                      #{activeSong.numero}
                    </span>
                    {activeSong.titulo}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#828795] tabular-nums">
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap shadow-sm"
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
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Proyectar título</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSongToRundown(activeSong)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Agregar a cola</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveSong(activeSong, false)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Librería</span>
                  </button>
                </div>
              </div>

              {/* Barra directa de tamaño, Auto-Fit y tipografía para canciones */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[rgba(245,246,248,0.08)]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#d4af37]">
                    Letra:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSongFontSizeChange(songFontSize - 4)}
                    className="w-7 h-7 inline-flex items-center justify-center font-bold text-sm text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                    title="Reducir tamaño (desactiva Auto-Fit)"
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={24}
                    max={96}
                    step={2}
                    value={songFontSize}
                    onChange={(e) => handleSongFontSizeChange(Number(e.target.value))}
                    className="w-24 sm:w-28 accent-[#d4af37] cursor-pointer"
                    aria-label="Ajustar tamaño de letra de canción"
                  />
                  <button
                    type="button"
                    onClick={() => handleSongFontSizeChange(songFontSize + 4)}
                    className="w-7 h-7 inline-flex items-center justify-center font-bold text-sm text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                    title="Aumentar tamaño (desactiva Auto-Fit)"
                  >
                    +
                  </button>
                  <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[#d4af37] tabular-nums min-w-[40px] text-center">
                    {songAutoFit ? 'Auto' : `${songFontSize}px`}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetSongSize}
                    className="px-2 py-1.5 text-[#828795] hover:text-[#f5f6f8] bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                    title="Restablecer a Auto-Fit"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>

                  <label className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#f5f6f8] bg-[#191c24] px-2.5 py-1.5 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={songAutoFit}
                      onChange={(e) => handleToggleSongAutoFit(e.target.checked)}
                      className="accent-[#d4af37] cursor-pointer"
                    />
                    <span>Auto-Fit</span>
                  </label>

                  <div className="inline-flex items-center gap-1 bg-[#0A192F]/80 border border-[#D4AF37]/30 rounded-[2px] p-0.5">
                    <ProjectionFontSelect
                      value={songFontFamily}
                      onChange={handleSongFontFamilyChange}
                      customFonts={customFonts}
                      preferredCategory="cancion"
                      ariaLabel="Tipografía para canciones"
                      className="px-2 py-1 text-xs text-[#f5f6f8] bg-[#0A192F] rounded-[2px] cursor-pointer focus:outline-none max-w-[168px]"
                    />
                    {songFontFamily !== DEFAULT_SONG_FONT && (
                      <button
                        type="button"
                        onClick={handleResetSongFont}
                        title="Restablecer tipografía de canciones (Plus Jakarta Sans)"
                        className="p-1.5 text-[#828795] hover:text-[#D4AF37] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                    {onApplyGlobalFont && (
                      <button
                        type="button"
                        onClick={() => onApplyGlobalFont(songFontFamily)}
                        title="Aplicar esta tipografía como Look global por defecto"
                        className="px-2 py-1 font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#D4AF37] hover:bg-[#D4AF37]/15 rounded-[2px] cursor-pointer whitespace-nowrap"
                      >
                        Global
                      </button>
                    )}
                  </div>
                </div>

                {/* Navegación anterior/siguiente */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasStanzas || safeStanzaIndex <= 0}
                    onClick={() => handleStepStanza(-1, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#13151b] hover:bg-[#191c24] disabled:opacity-40 disabled:cursor-not-allowed border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasStanzas || safeStanzaIndex >= stanzas.length - 1}
                    onClick={() => handleStepStanza(1, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 disabled:cursor-not-allowed rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Barra rápida de salto directo a secciones / estrofas (Arrangements) */}
              {hasStanzas && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(245,246,248,0.06)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stanzas.map((stText, idx) => {
                      const label = inferStanzaLabel(stText, idx);
                      const stanzaSlideId = `song:${activeSongbook?.id ?? 'book'}:${activeSong.id}:stanza:${idx}`;
                      const isLiveChip = Boolean(activeSlideId && activeSlideId === stanzaSlideId);
                      return (
                        <button
                          key={`jump-${activeSong.id}-${idx}`}
                          type="button"
                          onClick={() => {
                            setActiveStanzaIndex(idx);
                            onProjectSongSlideLive(
                              buildStanzaSlide(activeSong, idx),
                              `#${activeSong.numero} ${activeSong.titulo}`,
                              activeSong.autor
                            );
                          }}
                          className={`px-2.5 py-1 font-[family-name:var(--font-mono)] text-[10.5px] rounded-[2px] border transition-colors cursor-pointer ${
                            isLiveChip
                              ? 'bg-[#d4af37] border-[#d4af37] text-[#0c0d11] font-bold'
                              : idx === safeStanzaIndex
                                ? 'bg-[#191c24] border-[#d4af37]/60 text-[#d4af37]'
                                : 'bg-[#13151b] border-[rgba(245,246,248,0.08)] text-[#c8ccd6] hover:border-[#d4af37]/50 hover:text-white'
                          }`}
                        >
                          {idx + 1}. {label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-2 text-[11px] text-[#828795] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={projectOnStep}
                      onChange={(e) => setProjectOnStep(e.target.checked)}
                      className="accent-[#d4af37] rounded cursor-pointer"
                    />
                    <span>Auto-proyectar con flechas</span>
                  </label>
                </div>
              )}

              {statusNotice && (
                <div className="px-3.5 py-2 rounded-[2px] text-xs bg-emerald-950/50 border border-emerald-500/40 text-emerald-200">
                  {statusNotice}
                </div>
              )}
            </div>

            {/* Contenido de estrofas o estado vacío seguro */}
            <div className="flex-1 overflow-y-auto p-5">
              {!hasStanzas ? (
                <div className="max-w-2xl p-6 rounded-[2px] bg-[#13151b] border border-amber-400/35 space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold text-amber-200">
                      Esta canción no tiene estrofas cargadas
                    </h2>
                    <p className="text-xs text-[#c8ccd6] leading-relaxed">
                      El campo{' '}
                      <span className="font-[family-name:var(--font-mono)] text-[#d4af37]">
                        estrofas
                      </span>{' '}
                      está vacío en el archivo JSON para «{activeSong.titulo}». La proyección no está
                      bloqueada: puedes proyectar la diapositiva con el título y autor, o editarla
                      desde la librería.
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Proyectar título ahora</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveSong(activeSong, true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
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
                    const sectionLabel = inferStanzaLabel(stanzaText, idx);
                    return (
                      <div
                        key={`${activeSong.id}-stanza-${idx}`}
                        className={`p-4 rounded-[2px] border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                          isLiveStanza
                            ? 'bg-[#191c24] border-[#d4af37] ring-1 ring-[#d4af37]'
                            : isActive
                              ? 'bg-[#191c24]/75 border-[#d4af37]/50'
                              : 'bg-[#13151b]/75 border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/50'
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
                            <p className="text-xs font-semibold text-[#d4af37] tabular-nums">
                              {sectionLabel}
                            </p>
                            {isLiveStanza && (
                              <span className="text-[11px] font-semibold text-[#d4af37]">
                                En vivo
                              </span>
                            )}
                          </div>
                          <p
                            className="text-sm sm:text-base text-[#f5f6f8] whitespace-pre-line"
                            style={{
                              fontFamily: songFontMeta.cssFamily,
                              fontWeight: Math.min(700, songFontMeta.recommendedWeight),
                              lineHeight: Math.max(1.35, songFontMeta.lineHeight + 0.1),
                              letterSpacing: songFontMeta.letterSpacing,
                            }}
                          >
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] shrink-0 cursor-pointer self-start"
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
