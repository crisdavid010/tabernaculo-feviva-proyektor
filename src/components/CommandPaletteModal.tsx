import { BookOpen, ListPlus, Music, Play, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BIBLE_FONT_STORAGE_KEY,
  DEFAULT_BIBLE_FONT,
  DEFAULT_SONG_FONT,
  SONG_FONT_STORAGE_KEY,
  getProjectionFontMeta,
  loadSavedModuleFont,
} from '../config/projectionFonts';
import { loadCustomFontRecords } from '../services/customFonts';
import type { BibleDataset, RundownItem, SlideItem, SongbookDataset } from '../types';
import { normalizeText, parseBibleReference } from '../utils/bibleSearch';
import { generateId } from '../utils/format';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  bible: BibleDataset | null;
  secondBible?: BibleDataset | null;
  songbooks: SongbookDataset | null;
  onProjectSlide: (slide: SlideItem, title: string) => void;
  onAddRundownItem: (item: RundownItem) => void;
}

interface SearchResultItem {
  id: string;
  type: 'bible' | 'song';
  title: string;
  subtitle: string;
  text: string;
  slide: SlideItem;
}

export function CommandPaletteModal({
  isOpen,
  onClose,
  bible,
  secondBible,
  songbooks,
  onProjectSlide,
  onAddRundownItem,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Resultados de búsqueda unificados (Biblia + Cancioneros)
  const results = useMemo<SearchResultItem[]>(() => {
    const customFonts = loadCustomFontRecords();
    const bibleFont = loadSavedModuleFont(
      BIBLE_FONT_STORAGE_KEY,
      'tfv_bible_font_family',
      DEFAULT_BIBLE_FONT,
      customFonts
    );
    const bibleWeight = getProjectionFontMeta(bibleFont, customFonts).recommendedWeight;
    const songFont = loadSavedModuleFont(
      SONG_FONT_STORAGE_KEY,
      'tfv_song_font_family',
      DEFAULT_SONG_FONT,
      customFonts
    );
    const songWeight = getProjectionFontMeta(songFont, customFonts).recommendedWeight;

    const trimmed = query.trim();
    if (!trimmed) {
      // Sugerencias iniciales si no hay texto
      const list: SearchResultItem[] = [];
      if (bible && bible.books[0]) {
        const b0 = bible.books[0];
        const v0 = b0.chapters[0]?.verses[0];
        if (v0) {
          const title = `${b0.name} ${b0.chapters[0].chapter}:${v0.verse}`;
          list.push({
            id: 'suggest-1',
            type: 'bible',
            title,
            subtitle: bible.abbreviation || bible.version,
            text: v0.text,
            slide: {
              id: `cmd-v-${b0.abbrev}-${b0.chapters[0].chapter}-${v0.verse}`,
              label: title,
              text: v0.text,
              subtitle: `${title} · ${bible.abbreviation || bible.version}`,
              fontFamily: bibleFont,
              fontWeight: bibleWeight,
              fontSize: 54,
              autoFit: true,
              align: 'center',
            },
          });
        }
      }
      if (songbooks && songbooks.cancioneros[0]?.canciones[0]) {
        const s0 = songbooks.cancioneros[0].canciones[0];
        list.push({
          id: 'suggest-song',
          type: 'song',
          title: `${s0.numero}. ${s0.titulo}`,
          subtitle: songbooks.cancioneros[0].nombre,
          text: s0.estrofas[0] ?? '',
          slide: {
            id: `cmd-s-${s0.id}`,
            label: `${s0.numero}. ${s0.titulo}`,
            text: s0.estrofas[0] ?? '',
            subtitle: s0.autor || songbooks.cancioneros[0].nombre,
            fontFamily: songFont,
            fontWeight: songWeight,
            fontSize: 54,
            autoFit: true,
            align: 'center',
          },
        });
      }
      return list;
    }

    const hits: SearchResultItem[] = [];

    // 1. Probar parser de cita bíblica si hay Biblia cargada
    if (bible) {
      const parsedRef = parseBibleReference(trimmed, bible);
      if (parsedRef) {
        const chObj = parsedRef.book.chapters.find((c) => c.chapter === parsedRef.chapter);
        if (chObj) {
          const startV = parsedRef.startVerse ?? chObj.verses[0]?.verse ?? 1;
          const endV = parsedRef.endVerse ?? startV;
          const chosenVerses = chObj.verses.filter((v) => v.verse >= startV && v.verse <= endV);

          for (const v of chosenVerses) {
            const title = `${parsedRef.book.name} ${parsedRef.chapter}:${v.verse}`;
            let parallelText: string | undefined = undefined;
            if (secondBible) {
              const secBook = secondBible.books.find((b) => normalizeText(b.name) === normalizeText(parsedRef.book.name) || b.abbrev === parsedRef.book.abbrev);
              const secCh = secBook?.chapters.find((c) => c.chapter === parsedRef.chapter);
              const secV = secCh?.verses.find((ve) => ve.verse === v.verse);
              if (secV) {
                parallelText = `[${secondBible.abbreviation || secondBible.version}] ${secV.text}`;
              }
            }

            hits.push({
              id: `bib-${parsedRef.book.abbrev}-${parsedRef.chapter}-${v.verse}`,
              type: 'bible',
              title,
              subtitle: `${bible.abbreviation || bible.version}${secondBible ? ` + ${secondBible.abbreviation || secondBible.version}` : ''}`,
              text: v.text,
              slide: {
                id: `cmd-v-${parsedRef.book.abbrev}-${parsedRef.chapter}-${v.verse}`,
                label: title,
                text: v.text,
                subtitle: `${title} · ${bible.abbreviation || bible.version}`,
                fontFamily: bibleFont,
                fontWeight: bibleWeight,
                fontSize: 54,
                autoFit: true,
                align: 'center',
                parallelText,
                parallelSubtitle: secondBible ? secondBible.abbreviation || secondBible.version : undefined,
              },
            });
            if (hits.length >= 40) return hits;
          }
        }
      }
    }

    // 2. Búsqueda por palabra clave en Biblia
    if (bible && trimmed.length >= 2) {
      const qNorm = normalizeText(trimmed);
      for (const book of bible.books) {
        for (const ch of book.chapters) {
          for (const v of ch.verses) {
            if (normalizeText(v.text).includes(qNorm) || normalizeText(`${book.name} ${ch.chapter}:${v.verse}`).includes(qNorm)) {
              const title = `${book.name} ${ch.chapter}:${v.verse}`;
              hits.push({
                id: `bkword-${book.abbrev}-${ch.chapter}-${v.verse}`,
                type: 'bible',
                title,
                subtitle: bible.abbreviation || bible.version,
                text: v.text,
                slide: {
                  id: `cmd-kw-${book.abbrev}-${ch.chapter}-${v.verse}`,
                  label: title,
                  text: v.text,
                  subtitle: `${title} · ${bible.abbreviation || bible.version}`,
                  fontFamily: bibleFont,
                  fontWeight: bibleWeight,
                  fontSize: 54,
                  autoFit: true,
                  align: 'center',
                },
              });
              if (hits.length >= 35) return hits;
            }
          }
        }
      }
    }

    // 3. Búsqueda en Cancioneros
    if (songbooks) {
      const qNorm = normalizeText(trimmed);
      for (const cb of songbooks.cancioneros) {
        for (const s of cb.canciones) {
          const matchTitle = normalizeText(s.titulo).includes(qNorm);
          const matchNum = String(s.numero) === trimmed;
          const matchAuthor = s.autor && normalizeText(s.autor).includes(qNorm);
          const matchLyrics = s.estrofas.some((est) => normalizeText(est).includes(qNorm));

          if (matchTitle || matchNum || matchAuthor || matchLyrics) {
            const title = `${s.numero}. ${s.titulo}`;
            hits.push({
              id: `song-${s.id}`,
              type: 'song',
              title,
              subtitle: `${cb.nombre}${s.autor ? ` · ${s.autor}` : ''}`,
              text: s.estrofas[0] ?? '',
              slide: {
                id: `cmd-song-${s.id}`,
                label: title,
                text: s.estrofas[0] ?? '',
                subtitle: s.autor || cb.nombre,
                fontFamily: songFont,
                fontWeight: songWeight,
                fontSize: 54,
                autoFit: true,
                align: 'center',
              },
            });
            if (hits.length >= 40) return hits;
          }
        }
      }
    }

    return hits;
  }, [query, bible, secondBible, songbooks]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[selectedIndex];
      if (!chosen) return;

      if (e.shiftKey) {
        // Shift + Enter: Agregar a la cola de servicio (Rundown)
        onAddRundownItem({
          id: generateId('run'),
          type: chosen.type === 'bible' ? 'bible' : 'announcement',
          title: chosen.title,
          subtitle: chosen.subtitle,
          slides: [chosen.slide],
          createdAt: new Date().toISOString(),
        });
        onClose();
      } else {
        // Enter: Proyectar inmediatamente en vivo
        onProjectSlide(chosen.slide, chosen.title);
        onClose();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 md:pt-24 bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="max-w-2xl w-full bg-[#13151b] border border-[#d4af37] rounded-[2px] shadow-[0_24px_64px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[80vh]">
        {/* Search input header */}
        <div className="relative p-4 border-b border-[rgba(245,246,248,0.08)] bg-[#191c24] flex items-center gap-3">
          <Search className="w-5 h-5 text-[#d4af37] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Escribe cita bíblica (ej. "jn 3 16", "sal 23") o título/letra de canto...'
            className="w-full bg-transparent font-[family-name:var(--font-mono)] text-sm tracking-[0.03em] text-[#f5f6f8] placeholder:text-[#828795] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-2.5 py-1 font-[family-name:var(--font-mono)] text-[10px] uppercase text-[#828795] hover:text-[#f5f6f8] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
            >
              Borrar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center text-[#828795] hover:text-[#f5f6f8] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-[220px]">
          {results.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm italic text-[#828795]">
                No se encontraron coincidencias para «{query}».
              </p>
              <p className="font-[family-name:var(--font-mono)] text-[11px] text-[#d4af37]">
                Prueba con formato de cita (ej. &quot;juan 3 16&quot;, &quot;1co 13 4&quot;) o número de canto.
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedIndex(idx);
                    onProjectSlide(item.slide, item.title);
                    onClose();
                  }}
                  className={`p-3.5 rounded-[2px] border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    active
                      ? 'bg-[#191c24] border-[#d4af37]'
                      : 'bg-[#0c0d11]/60 border-[rgba(245,246,248,0.08)] hover:bg-[#191c24]/60 hover:border-[#d4af37]/50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-[2px] flex items-center justify-center shrink-0 border ${
                      item.type === 'bible' ? 'bg-[#13151b] border-[#d4af37]/60 text-[#d4af37]' : 'bg-[#13151b] border-blue-500/50 text-blue-400'
                    }`}>
                      {item.type === 'bible' ? <BookOpen className="w-4 h-4" /> : <Music className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-[#f5f6f8] tracking-[0.04em]">
                          {item.title}
                        </p>
                        <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-[2px] bg-[#191c24] text-[#828795] border border-[rgba(245,246,248,0.08)]">
                          {item.subtitle}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#828795] italic mt-1 line-clamp-1">
                        &ldquo;{item.text}&rdquo;
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddRundownItem({
                          id: generateId('run'),
                          type: item.type === 'bible' ? 'bible' : 'announcement',
                          title: item.title,
                          subtitle: item.subtitle,
                          slides: [item.slide],
                          createdAt: new Date().toISOString(),
                        });
                        onClose();
                      }}
                      title="Agregar a la cola de servicio (Shift + Enter)"
                      className="p-2 text-[#828795] hover:text-[#d4af37] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onProjectSlide(item.slide, item.title);
                        onClose();
                      }}
                      title="Proyectar en vivo (Enter)"
                      className="p-2 text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer hints */}
        <div className="px-5 py-3 bg-[#191c24] border-t border-[rgba(245,246,248,0.08)] flex flex-wrap items-center justify-between gap-3 font-[family-name:var(--font-mono)] text-[10px] text-[#828795]">
          <div className="flex items-center gap-3">
            <span><strong className="text-[#f5f6f8]">↑↓</strong> Navegar</span>
            <span><strong className="text-[#f5f6f8]">Enter</strong> Proyectar</span>
            <span><strong className="text-[#f5f6f8]">Shift + Enter</strong> Cola</span>
            <span><strong className="text-[#f5f6f8]">Esc</strong> Cerrar</span>
          </div>
          <span className="text-[#d4af37]">Búsqueda Rápida / Quick-Jump</span>
        </div>
      </div>
    </div>
  );
}
