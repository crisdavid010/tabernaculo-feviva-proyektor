import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ListPlus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BIBLE_FONT_STORAGE_KEY,
  DEFAULT_BIBLE_FONT,
  getProjectionFontMeta,
  loadSavedModuleFont,
} from '../config/projectionFonts';
import { PRESET_BACKGROUNDS } from '../data/presets';
import { parseBibleJson, RV1960_SAMPLE } from '../data/rv1960Sample';
import type {
  BibleDataset,
  CustomFontRecord,
  FontFamilyOption,
  NextPreviewInfo,
  Presentation,
  RundownItem,
  SlideItem,
} from '../types';
import { normalizeText, parseBibleReference } from '../utils/bibleSearch';
import { generateId } from '../utils/format';
import { ProjectionFontSelect } from './ProjectionFontSelect';

interface BibleViewProps {
  bible: BibleDataset | null;
  secondBible?: BibleDataset | null;
  activeSlideId?: string | null;
  customFonts?: CustomFontRecord[];
  isLoadingPublicBible: boolean;
  onImportBible: (dataset: BibleDataset) => Promise<void> | void;
  onImportSecondBible?: (dataset: BibleDataset) => Promise<void> | void;
  onClearSecondBible?: () => void;
  onReloadPublicBible: () => Promise<boolean>;
  onResetBible: () => void;
  onOpenDataManager: () => void;
  onLoadQuickSample: () => Promise<void>;
  onCreatePresentationFromBible: (presentation: Presentation, goLiveNow: boolean) => void;
  onProjectVerseLive: (slide: SlideItem, presentationTitle: string) => void;
  onAddRundownItem: (item: RundownItem) => void;
  onApplyGlobalFont?: (family: FontFamilyOption) => void;
  onUpdateNextPreview?: (next: NextPreviewInfo | null) => void;
}

interface SearchHit {
  bookAbbrev: string;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

type TestamentFilter = 'all' | 'AT' | 'NT';

export function BibleView(props: BibleViewProps) {
  if (!props.bible || props.bible.books.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#0c0d11]/40">
        <div className="max-w-lg w-full p-9 rounded-[2px] bg-[#13151b] border border-[#d4af37]/45 text-center space-y-5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
          <div className="w-14 h-14 mx-auto rounded-[2px] bg-[#191c24] border border-[#d4af37]/50 flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-[#d4af37]" />
          </div>
          <div className="space-y-2">
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
              Módulo Bíblico
            </p>
            <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[0.06em] text-[#f5f6f8]">
              No hay Biblia cargada
            </h2>
            <p className="text-[15px] text-[#828795] leading-relaxed">
              Importa tu archivo{' '}
              <span className="font-[family-name:var(--font-mono)] text-xs text-[#d4af37]">
                RV1960 (.json)
              </span>{' '}
              desde el gestor de datos para buscar por libro, capítulo, versículo, cita rápida o palabra clave.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={props.onOpenDataManager}
              className="inline-flex items-center gap-2 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.12em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar Biblia (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void props.onLoadQuickSample();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/60 hover:text-[#d4af37] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <span>Cargar muestra rápida</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <BibleViewContent {...props} bible={props.bible} />;
}

interface BibleViewContentProps extends Omit<BibleViewProps, 'bible'> {
  bible: BibleDataset;
}

function BibleViewContent({
  bible,
  secondBible = null,
  activeSlideId = null,
  customFonts = [],
  isLoadingPublicBible,
  onImportBible,
  onImportSecondBible,
  onClearSecondBible,
  onReloadPublicBible,
  onResetBible,
  onCreatePresentationFromBible,
  onProjectVerseLive,
  onAddRundownItem,
  onApplyGlobalFont,
  onUpdateNextPreview,
}: BibleViewContentProps) {
  const [testamentFilter, setTestamentFilter] = useState<TestamentFilter>('all');
  const [selectedBookAbbrev, setSelectedBookAbbrev] = useState(bible.books[0]?.abbrev ?? '');
  const [selectedChapterNum, setSelectedChapterNum] = useState(
    bible.books[0]?.chapters[0]?.chapter ?? 1
  );
  const [activeVerseNum, setActiveVerseNum] = useState(
    bible.books[0]?.chapters[0]?.verses[0]?.verse ?? 1
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVerses, setSelectedVerses] = useState<number[]>([]);
  const [versesPerSlide, setVersesPerSlide] = useState<1 | 2>(1);
  const [projectOnStep, setProjectOnStep] = useState(true);

  const [autoFitEnabled, setAutoFitEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('tfv_bible_autofit');
    return saved !== null ? saved === 'true' : true;
  });

  const [parallelBibleEnabled, setParallelBibleEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('tfv_parallel_bible_enabled');
    return saved === 'true';
  });

  const [bibleFontFamily, setBibleFontFamily] = useState<FontFamilyOption>(() =>
    loadSavedModuleFont(
      BIBLE_FONT_STORAGE_KEY,
      'tfv_bible_font_family',
      DEFAULT_BIBLE_FONT,
      customFonts
    )
  );
  const bibleFontMeta = useMemo(
    () => getProjectionFontMeta(bibleFontFamily, customFonts),
    [bibleFontFamily, customFonts]
  );

  const secondBibleInputRef = useRef<HTMLInputElement>(null);

  const [bibleFontSize, setBibleFontSize] = useState<number>(() => {
    const saved = localStorage.getItem('tfv_bible_font_size');
    const parsed = saved ? Number(saved) : NaN;
    return isNaN(parsed) ? 54 : Math.max(24, Math.min(96, parsed));
  });

  const getParallelVerseText = (
    bookAbbrev: string,
    bookName: string,
    chapterNum: number,
    verseNum: number,
    forceParallel?: boolean
  ): { text?: string; subtitle?: string } => {
    const useParallel = forceParallel ?? parallelBibleEnabled;
    if (!useParallel || !secondBible) return {};
    const secBook = secondBible.books.find(
      (b) =>
        b.abbrev.toLowerCase() === bookAbbrev.toLowerCase() ||
        normalizeText(b.name) === normalizeText(bookName)
    );
    const secCh = secBook?.chapters.find((c) => c.chapter === chapterNum);
    const secV = secCh?.verses.find((v) => v.verse === verseNum);
    if (!secV) return {};
    return {
      text: secV.text,
      subtitle: secondBible.abbreviation || secondBible.version,
    };
  };

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const jsonInputRef = useRef<HTMLInputElement>(null);

  // Asegurar que la selección siga siendo válida cuando cambia la fuente bíblica (ej. /rv1960.json cargado)
  useEffect(() => {
    const bookExists = bible.books.some((b) => b.abbrev === selectedBookAbbrev);
    if (!bookExists && bible.books[0]) {
      const firstBook = bible.books[0];
      const firstCh = firstBook.chapters[0];
      setSelectedBookAbbrev(firstBook.abbrev);
      setSelectedChapterNum(firstCh?.chapter ?? 1);
      setActiveVerseNum(firstCh?.verses[0]?.verse ?? 1);
      setSelectedVerses([]);
    }
  }, [bible.books, selectedBookAbbrev]);

  const filteredBooks = useMemo(() => {
    if (testamentFilter === 'all') return bible.books;
    return bible.books.filter((b) => b.testament === testamentFilter);
  }, [bible.books, testamentFilter]);

  const selectedBook = useMemo(
    () => bible.books.find((b) => b.abbrev === selectedBookAbbrev) ?? bible.books[0],
    [bible.books, selectedBookAbbrev]
  );

  const activeChapter = useMemo(
    () =>
      selectedBook?.chapters.find((c) => c.chapter === selectedChapterNum) ??
      selectedBook?.chapters[0],
    [selectedBook, selectedChapterNum]
  );

  const activeVerseIndex = useMemo(() => {
    if (!activeChapter) return -1;
    const idx = activeChapter.verses.findIndex((v) => v.verse === activeVerseNum);
    return idx >= 0 ? idx : 0;
  }, [activeChapter, activeVerseNum]);

  const activeVerse = activeChapter?.verses[activeVerseIndex] ?? null;

  // Cita rápida detectada (ej. "Juan 3:16", "Génesis 1:1", "Sal 23:1-3")
  const parsedReference = useMemo(
    () => parseBibleReference(searchQuery, bible),
    [searchQuery, bible]
  );

  // Búsqueda por palabra clave (insensible a tildes)
  const searchHits = useMemo<SearchHit[]>(() => {
    const normQuery = normalizeText(searchQuery);
    if (normQuery.length < 2 || parsedReference) return [];

    const results: SearchHit[] = [];
    for (const book of bible.books) {
      const normBook = normalizeText(book.name);
      for (const ch of book.chapters) {
        for (const v of ch.verses) {
          const normRef = `${normBook} ${ch.chapter}:${v.verse}`;
          if (normRef.includes(normQuery) || normalizeText(v.text).includes(normQuery)) {
            results.push({
              bookAbbrev: book.abbrev,
              bookName: book.name,
              chapter: ch.chapter,
              verse: v.verse,
              text: v.text,
            });
            if (results.length >= 80) return results;
          }
        }
      }
    }
    return results;
  }, [bible.books, searchQuery, parsedReference]);

  // Calcular posición global (anterior / siguiente versículo incluso entre capítulos/libros)
  const findAdjacentVerse = (
    direction: -1 | 1
  ): { bookAbbrev: string; chapter: number; verse: number; text: string; bookName: string } | null => {
    if (!selectedBook || !activeChapter || activeVerseIndex < 0) return null;

    const nextVerse = activeChapter.verses[activeVerseIndex + direction];
    if (nextVerse) {
      return {
        bookAbbrev: selectedBook.abbrev,
        bookName: selectedBook.name,
        chapter: activeChapter.chapter,
        verse: nextVerse.verse,
        text: nextVerse.text,
      };
    }

    const chIdx = selectedBook.chapters.findIndex((c) => c.chapter === activeChapter.chapter);
    const nextChapter = selectedBook.chapters[chIdx + direction];
    if (nextChapter && nextChapter.verses.length > 0) {
      const targetV =
        direction === 1
          ? nextChapter.verses[0]
          : nextChapter.verses[nextChapter.verses.length - 1];
      return {
        bookAbbrev: selectedBook.abbrev,
        bookName: selectedBook.name,
        chapter: nextChapter.chapter,
        verse: targetV.verse,
        text: targetV.text,
      };
    }

    const bookIdx = bible.books.findIndex((b) => b.abbrev === selectedBook.abbrev);
    const nextBook = bible.books[bookIdx + direction];
    if (nextBook && nextBook.chapters.length > 0) {
      const targetCh =
        direction === 1
          ? nextBook.chapters[0]
          : nextBook.chapters[nextBook.chapters.length - 1];
      if (targetCh.verses.length > 0) {
        const targetV =
          direction === 1
            ? targetCh.verses[0]
            : targetCh.verses[targetCh.verses.length - 1];
        return {
          bookAbbrev: nextBook.abbrev,
          bookName: nextBook.name,
          chapter: targetCh.chapter,
          verse: targetV.verse,
          text: targetV.text,
        };
      }
    }

    return null;
  };

  const prevTarget = findAdjacentVerse(-1);
  const nextTarget = findAdjacentVerse(1);

  useEffect(() => {
    if (!onUpdateNextPreview) return;
    if (nextTarget) {
      const refLabel = `${nextTarget.bookName} ${nextTarget.chapter}:${nextTarget.verse}`;
      onUpdateNextPreview({
        label: refLabel,
        text: nextTarget.text,
        kind: 'verse',
        subtitle: bible.abbreviation || bible.version,
      });
    } else {
      onUpdateNextPreview(null);
    }
  }, [
    onUpdateNextPreview,
    nextTarget?.bookAbbrev,
    nextTarget?.bookName,
    nextTarget?.chapter,
    nextTarget?.verse,
    nextTarget?.text,
    bible.abbreviation,
    bible.version,
  ]);

  const buildVerseSlide = (
    bookName: string,
    chapter: number,
    verse: number,
    text: string,
    overrides?: {
      fontSize?: number;
      autoFit?: boolean;
      fontFamily?: FontFamilyOption;
      parallel?: boolean;
      bookAbbrev?: string;
    }
  ): SlideItem => {
    const refLabel = `${bookName} ${chapter}:${verse}`;
    const safeBook = bookName.toLowerCase().replace(/\s+/g, '-');
    const resolvedAbbrev = overrides?.bookAbbrev ?? selectedBook?.abbrev ?? '';
    const parallelData = getParallelVerseText(
      resolvedAbbrev,
      bookName,
      chapter,
      verse,
      overrides?.parallel
    );
    const chosenFamily = overrides?.fontFamily ?? bibleFontFamily;
    const chosenFontMeta = getProjectionFontMeta(chosenFamily, customFonts);
    return {
      id: `verse:${safeBook}:${chapter}:${verse}`,
      label: refLabel,
      text,
      subtitle: `${refLabel} · ${bible.abbreviation || bible.version}`,
      fontFamily: chosenFamily,
      fontWeight: chosenFontMeta.recommendedWeight,
      fontSize: overrides?.fontSize ?? bibleFontSize,
      autoFit: overrides?.autoFit ?? autoFitEnabled,
      align: 'center',
      parallelText: parallelData.text,
      parallelSubtitle: parallelData.subtitle,
    };
  };

  // Re-proyectar instantáneamente si el operador ajusta tamaño, Auto-Fit, fuente o paralela mientras el versículo está en vivo
  const syncLiveVerseIfActive = (overrides: {
    fontSize?: number;
    autoFit?: boolean;
    fontFamily?: FontFamilyOption;
    parallel?: boolean;
  }) => {
    if (!selectedBook || !activeChapter || !activeVerse) return;
    const expectedId = `verse:${selectedBook.name
      .toLowerCase()
      .replace(/\s+/g, '-')}:${activeChapter.chapter}:${activeVerse.verse}`;
    if (activeSlideId === expectedId) {
      const updatedSlide = buildVerseSlide(
        selectedBook.name,
        activeChapter.chapter,
        activeVerse.verse,
        activeVerse.text,
        { ...overrides, bookAbbrev: selectedBook.abbrev }
      );
      onProjectVerseLive(
        updatedSlide,
        `${selectedBook.name} ${activeChapter.chapter}:${activeVerse.verse}`
      );
    }
  };

  const handleFontSizeChange = (val: number) => {
    const clamped = Math.max(24, Math.min(96, val));
    setBibleFontSize(clamped);
    localStorage.setItem('tfv_bible_font_size', String(clamped));
    setAutoFitEnabled(false);
    localStorage.setItem('tfv_bible_autofit', 'false');
    syncLiveVerseIfActive({ fontSize: clamped, autoFit: false });
  };

  const handleResetBibleSize = () => {
    setBibleFontSize(54);
    localStorage.setItem('tfv_bible_font_size', '54');
    setAutoFitEnabled(true);
    localStorage.setItem('tfv_bible_autofit', 'true');
    syncLiveVerseIfActive({ fontSize: 54, autoFit: true });
  };

  const handleToggleAutoFit = (checked: boolean) => {
    setAutoFitEnabled(checked);
    localStorage.setItem('tfv_bible_autofit', String(checked));
    syncLiveVerseIfActive({ autoFit: checked });
  };

  const handleToggleParallel = (checked: boolean) => {
    setParallelBibleEnabled(checked);
    localStorage.setItem('tfv_parallel_bible_enabled', String(checked));
    syncLiveVerseIfActive({ parallel: checked });
  };

  const handleFontFamilyChange = (family: FontFamilyOption) => {
    setBibleFontFamily(family);
    localStorage.setItem(BIBLE_FONT_STORAGE_KEY, family);
    syncLiveVerseIfActive({ fontFamily: family });
  };

  const handleResetBibleFont = () => {
    setBibleFontFamily(DEFAULT_BIBLE_FONT);
    localStorage.setItem(BIBLE_FONT_STORAGE_KEY, DEFAULT_BIBLE_FONT);
    syncLiveVerseIfActive({ fontFamily: DEFAULT_BIBLE_FONT });
  };

  const handleBookChange = (abbrev: string) => {
    setSelectedBookAbbrev(abbrev);
    const nextBook = bible.books.find((b) => b.abbrev === abbrev);
    const firstCh = nextBook?.chapters[0];
    setSelectedChapterNum(firstCh?.chapter ?? 1);
    setActiveVerseNum(firstCh?.verses[0]?.verse ?? 1);
    setSelectedVerses([]);
  };

  const handleChapterChange = (num: number) => {
    setSelectedChapterNum(num);
    const ch = selectedBook?.chapters.find((c) => c.chapter === num);
    setActiveVerseNum(ch?.verses[0]?.verse ?? 1);
    setSelectedVerses([]);
  };

  const handleVerseSelect = (verseNum: number, projectNow = false) => {
    setActiveVerseNum(verseNum);
    if (projectNow && selectedBook && activeChapter) {
      const found = activeChapter.verses.find((v) => v.verse === verseNum);
      if (found) {
        const slide = buildVerseSlide(selectedBook.name, activeChapter.chapter, found.verse, found.text);
        onProjectVerseLive(slide, `${selectedBook.name} ${activeChapter.chapter}:${found.verse}`);
      }
    }
  };

  const handleStepVerse = (direction: -1 | 1, forceProject = false) => {
    const target = direction === -1 ? prevTarget : nextTarget;
    if (!target) {
      setStatusMessage({
        type: 'success',
        text:
          direction === 1
            ? `Has llegado al último versículo disponible de ${selectedBook?.name ?? 'este libro'}.`
            : `Estás en el primer versículo disponible de ${selectedBook?.name ?? 'este libro'}.`,
      });
      return;
    }

    const changedBook = selectedBook && target.bookAbbrev !== selectedBook.abbrev;
    const changedChapter =
      !changedBook && activeChapter && target.chapter !== activeChapter.chapter;

    setSelectedBookAbbrev(target.bookAbbrev);
    setSelectedChapterNum(target.chapter);
    setActiveVerseNum(target.verse);
    setSelectedVerses([]);

    if (changedBook) {
      setStatusMessage({
        type: 'success',
        text: `Fin del libro anterior. Pasando automáticamente a ${target.bookName} ${target.chapter}:${target.verse}.`,
      });
    } else if (changedChapter) {
      setStatusMessage({
        type: 'success',
        text: `Pasando automáticamente al capítulo ${target.chapter}: ${target.bookName} ${target.chapter}:${target.verse}.`,
      });
    } else {
      setStatusMessage(null);
    }

    if (forceProject || projectOnStep) {
      const slide = buildVerseSlide(target.bookName, target.chapter, target.verse, target.text);
      onProjectVerseLive(slide, `${target.bookName} ${target.chapter}:${target.verse}`);
    }
  };

  const stepVerseRef = useRef(handleStepVerse);
  stepVerseRef.current = handleStepVerse;

  useEffect(() => {
    const onStep = (e: Event) => {
      const dir = (e as CustomEvent<number>).detail;
      if (dir === 1 || dir === -1) {
        stepVerseRef.current(dir);
      }
    };
    window.addEventListener('tfv-step', onStep);
    return () => window.removeEventListener('tfv-step', onStep);
  }, []);

  const jumpToReference = (projectNow: boolean) => {
    if (!parsedReference) return;
    const chObj = parsedReference.book.chapters.find((c) => c.chapter === parsedReference.chapter);
    if (!chObj) return;

    const targetStart = parsedReference.startVerse ?? chObj.verses[0]?.verse ?? 1;
    const targetEnd = parsedReference.endVerse ?? targetStart;

    setSelectedBookAbbrev(parsedReference.book.abbrev);
    setSelectedChapterNum(parsedReference.chapter);
    setActiveVerseNum(targetStart);
    setSearchQuery('');

    if (projectNow) {
      const chosenVerses = chObj.verses.filter(
        (v) => v.verse >= targetStart && v.verse <= targetEnd
      );
      if (chosenVerses.length === 1) {
        const v = chosenVerses[0];
        const slide = buildVerseSlide(parsedReference.book.name, parsedReference.chapter, v.verse, v.text);
        onProjectVerseLive(slide, `${parsedReference.book.name} ${parsedReference.chapter}:${v.verse}`);
      } else if (chosenVerses.length > 1) {
        const rangeTitle = `${parsedReference.book.name} ${parsedReference.chapter}:${targetStart}-${targetEnd}`;
        const slides = chosenVerses.map((v) =>
          buildVerseSlide(parsedReference.book.name, parsedReference.chapter, v.verse, v.text)
        );
        onCreatePresentationFromBible(
          {
            id: generateId('biblia'),
            title: `${rangeTitle} (${bible.abbreviation || bible.version})`,
            category: 'biblia',
            author: bible.name,
            defaultBackground: PRESET_BACKGROUNDS[1],
            slides,
            updatedAt: new Date().toISOString(),
          },
          true
        );
      }
    }
  };

  const handleAddReferenceToRundown = () => {
    if (!parsedReference) return;
    const chObj = parsedReference.book.chapters.find((c) => c.chapter === parsedReference.chapter);
    if (!chObj) return;
    const startV = parsedReference.startVerse ?? chObj.verses[0]?.verse ?? 1;
    const endV = parsedReference.endVerse ?? startV;
    const verses = chObj.verses.filter((v) => v.verse >= startV && v.verse <= endV);
    if (verses.length === 0) return;

    const title =
      startV === endV
        ? `${parsedReference.book.name} ${parsedReference.chapter}:${startV}`
        : `${parsedReference.book.name} ${parsedReference.chapter}:${startV}-${endV}`;

    onAddRundownItem({
      id: generateId('run'),
      type: 'bible',
      title,
      subtitle: `${bible.abbreviation || bible.version} · ${verses.length} ${verses.length === 1 ? 'vers.' : 'vers.'}`,
      slides: verses.map((v) =>
        buildVerseSlide(parsedReference.book.name, parsedReference.chapter, v.verse, v.text)
      ),
      background: PRESET_BACKGROUNDS[1],
      createdAt: new Date().toISOString(),
    });
    setStatusMessage({ type: 'success', text: `Agregado a la cola de servicio: ${title}.` });
  };

  const handleAddSingleVerseToRundown = (
    bookName: string,
    chapter: number,
    verse: number,
    text: string
  ) => {
    const title = `${bookName} ${chapter}:${verse}`;
    onAddRundownItem({
      id: generateId('run'),
      type: 'bible',
      title,
      subtitle: bible.abbreviation || bible.version,
      slides: [buildVerseSlide(bookName, chapter, verse, text)],
      background: PRESET_BACKGROUNDS[1],
      createdAt: new Date().toISOString(),
    });
    setStatusMessage({ type: 'success', text: `Agregado a la cola de servicio: ${title}.` });
  };

  const toggleVerse = (verseNum: number) => {
    setSelectedVerses((prev) =>
      prev.includes(verseNum)
        ? prev.filter((n) => n !== verseNum)
        : [...prev, verseNum].sort((a, b) => a - b)
    );
  };

  const selectAllChapter = () => {
    if (!activeChapter) return;
    if (selectedVerses.length === activeChapter.verses.length) {
      setSelectedVerses([]);
    } else {
      setSelectedVerses(activeChapter.verses.map((v) => v.verse));
    }
  };

  const buildSelectionSlides = (): { title: string; slides: SlideItem[] } | null => {
    if (!selectedBook || !activeChapter) return null;
    const chosen = activeChapter.verses.filter((v) =>
      selectedVerses.length > 0 ? selectedVerses.includes(v.verse) : true
    );
    if (chosen.length === 0) return null;

    const abbr = bible.abbreviation || bible.version;
    const slides: SlideItem[] = [];
    for (let i = 0; i < chosen.length; i += versesPerSlide) {
      const group = chosen.slice(i, i + versesPerSlide);
      const firstV = group[0].verse;
      const lastV = group[group.length - 1].verse;
      const rangeLabel =
        firstV === lastV
          ? `${selectedBook.name} ${activeChapter.chapter}:${firstV}`
          : `${selectedBook.name} ${activeChapter.chapter}:${firstV}-${lastV}`;

      const parallelParts = group
        .map((g) => getParallelVerseText(selectedBook.abbrev, selectedBook.name, activeChapter.chapter, g.verse))
        .filter((p) => Boolean(p.text));
      const parallelText =
        parallelParts.length > 0 ? parallelParts.map((p) => p.text).join('\n') : undefined;
      const parallelSubtitle = parallelParts[0]?.subtitle;

      slides.push({
        id: generateId('verse'),
        label: rangeLabel,
        text: group.map((g) => g.text).join('\n'),
        subtitle: `${rangeLabel} · ${abbr}`,
        fontFamily: bibleFontFamily,
        fontWeight: bibleFontMeta.recommendedWeight,
        fontSize: versesPerSlide === 2 ? Math.max(24, bibleFontSize - 4) : bibleFontSize,
        autoFit: autoFitEnabled,
        align: 'center',
        parallelText,
        parallelSubtitle,
      });
    }

    const firstNum = chosen[0].verse;
    const lastNum = chosen[chosen.length - 1].verse;
    const titleRange = firstNum === lastNum ? `${firstNum}` : `${firstNum}-${lastNum}`;
    return {
      title: `${selectedBook.name} ${activeChapter.chapter}:${titleRange} (${abbr})`,
      slides,
    };
  };

  const handleConvertSelected = (goLiveNow: boolean) => {
    const built = buildSelectionSlides();
    if (!built) return;

    const newPresentation: Presentation = {
      id: generateId('biblia'),
      title: built.title,
      category: 'biblia',
      author: bible.name,
      defaultBackground: PRESET_BACKGROUNDS[1],
      slides: built.slides,
      updatedAt: new Date().toISOString(),
    };

    onCreatePresentationFromBible(newPresentation, goLiveNow);
    setStatusMessage({
      type: 'success',
      text: `Se crearon ${built.slides.length} diapositivas de "${built.title}".`,
    });
  };

  const handleAddSelectionToRundown = () => {
    const built = buildSelectionSlides();
    if (!built) return;

    onAddRundownItem({
      id: generateId('run'),
      type: 'bible',
      title: built.title,
      subtitle: `${built.slides.length} ${built.slides.length === 1 ? 'diap.' : 'diaps.'}`,
      slides: built.slides,
      background: PRESET_BACKGROUNDS[1],
      createdAt: new Date().toISOString(),
    });
    setStatusMessage({
      type: 'success',
      text: `Pasaje agregado a la cola de servicio: "${built.title}".`,
    });
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const dataset = parseBibleJson(parsed, 'import', file.name);
      if (!dataset) {
        setStatusMessage({
          type: 'error',
          text: 'El JSON no tiene un formato bíblico válido. Usa { version, abreviatura, iglesia, total_versiculos, libros: { ... } }.',
        });
        return;
      }
      await onImportBible(dataset);
      const firstBook = dataset.books[0];
      const firstCh = firstBook?.chapters[0];
      setSelectedBookAbbrev(firstBook.abbrev);
      setSelectedChapterNum(firstCh?.chapter ?? 1);
      setActiveVerseNum(firstCh?.verses[0]?.verse ?? 1);
      setSelectedVerses([]);
      setTestamentFilter('all');
      setStatusMessage({
        type: 'success',
        text: `Biblia cargada: ${dataset.name} (${dataset.books.length} libros · ${dataset.totalVerses ?? 0} versículos).`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'No se pudo leer el archivo JSON. Confirma que sea un archivo JSON válido.',
      });
    }
  };

  const handleReloadPublic = async () => {
    const loaded = await onReloadPublicBible();
    if (loaded) {
      setStatusMessage({
        type: 'success',
        text: 'Se recargó correctamente /rv1960.json desde la carpeta public/.',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: 'No se encontró o no es válido el archivo /rv1960.json.',
      });
    }
  };

  const totalVersesLabel =
    typeof bible.totalVerses === 'number' && bible.totalVerses > 0
      ? bible.totalVerses.toLocaleString('es')
      : null;

  const sourceLabel =
    bible.source === 'fetch'
      ? '/rv1960.json'
      : bible.source === 'import'
        ? 'Archivo importado'
        : 'Muestra interna';

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-transparent">
      {/* Columna izquierda: 340px Sidebar Variation 3 */}
      <aside className="w-full lg:w-[340px] shrink-0 flex flex-col bg-[#13151b]/45 border-r border-[rgba(245,246,248,0.08)] overflow-hidden">
        <div className="p-6 border-b border-[rgba(245,246,248,0.08)] shrink-0">
          <div className="flex items-center justify-between font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[#d4af37] mb-2.5">
            <span>Módulo Bíblico</span>
            <span>{bible.abbreviation || bible.version}</span>
          </div>

          <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[0.05em] text-[#f5f6f8] font-semibold">
            {bible.name}
          </h2>

          <div className="mt-2 font-[family-name:var(--font-mono)] text-[10.5px] tracking-[0.08em] text-[#828795] leading-relaxed tabular-nums">
            <p>
              {sourceLabel} · {bible.books.length} {bible.books.length === 1 ? 'libro' : 'libros'}
              {totalVersesLabel ? ` · ${totalVersesLabel} vers.` : ''}
            </p>
            {bible.church && <p>{bible.church}</p>}
          </div>

          <div className="flex items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-3.5 bg-[#191c24] hover:border-[#d4af37]/60 hover:text-[#d4af37] border border-[rgba(245,246,248,0.08)] text-[#f5f6f8] font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.12em] rounded-[2px] cursor-pointer transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <span>Importar .json</span>
            </button>
            <button
              type="button"
              onClick={handleReloadPublic}
              disabled={isLoadingPublicBible}
              title="Recargar /rv1960.json desde public/"
              aria-label="Recargar /rv1960.json"
              className="w-10 h-[38px] inline-flex items-center justify-center text-[#828795] hover:text-[#d4af37] bg-[#191c24] border border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/50 rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPublicBible ? 'animate-spin' : ''}`} />
            </button>
            {!bible.isSample && (
              <button
                type="button"
                onClick={() => {
                  onResetBible();
                  setSelectedBookAbbrev(RV1960_SAMPLE.books[0].abbrev);
                  setSelectedChapterNum(RV1960_SAMPLE.books[0].chapters[0].chapter);
                  setActiveVerseNum(RV1960_SAMPLE.books[0].chapters[0].verses[0].verse);
                  setSelectedVerses([]);
                  setStatusMessage({
                    type: 'success',
                    text: 'Se restauró la muestra RV1960 de respaldo.',
                  });
                }}
                title="Usar muestra RV1960 integrada"
                aria-label="Usar muestra RV1960"
                className="w-10 h-[38px] inline-flex items-center justify-center text-[#828795] hover:text-[#f5f6f8] bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJsonFile}
            className="hidden"
          />

          {/* Filtro por testamento */}
          <div className="grid grid-cols-3 mt-3.5 p-[2px] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px]">
            {[
              { id: 'all' as const, label: 'Todos' },
              { id: 'AT' as const, label: 'AT' },
              { id: 'NT' as const, label: 'NT' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTestamentFilter(opt.id)}
                className={`py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] rounded-[2px] transition-colors cursor-pointer whitespace-nowrap ${
                  testamentFilter === opt.id
                    ? 'bg-[#191c24] text-[#d4af37] font-semibold'
                    : 'text-[#828795] hover:text-[#f5f6f8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de libros */}
        <div className="flex-1 overflow-y-auto">
          {filteredBooks.length === 0 ? (
            <div className="p-6 text-center font-[family-name:var(--font-mono)] text-[11px] text-[#828795]">
              No hay libros en este testamento dentro del archivo cargado.
            </div>
          ) : (
            filteredBooks.map((book) => {
              const active = book.abbrev === selectedBook?.abbrev;
              return (
                <button
                  key={book.abbrev}
                  type="button"
                  onClick={() => handleBookChange(book.abbrev)}
                  className={`w-full px-6 py-3.5 flex items-center justify-between text-left border-b border-[rgba(245,246,248,0.08)] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#191c24] text-[#d4af37] border-l-2 border-l-[#d4af37]'
                      : 'text-[#f5f6f8] hover:bg-[#191c24]/70 hover:text-[#d4af37]'
                  }`}
                >
                  <span className="font-[family-name:var(--font-display)] text-[14.5px] tracking-[0.04em]">
                    {book.name}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-[10.5px] tracking-[0.06em] text-[#828795] tabular-nums">
                    {book.chapters.length} {book.chapters.length === 1 ? 'cap.' : 'caps.'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Panel principal: Search shelf + Tools strip + Reading stage */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#0c0d11]/40">
        <div className="px-6 lg:px-9 py-5 border-b border-[rgba(245,246,248,0.08)] bg-[#13151b]/30 space-y-4 shrink-0">
          {/* Buscador rápido por cita o palabra clave */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (parsedReference) jumpToReference(true);
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#d4af37] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Buscar cita (ej. "Juan 3:16", "Génesis 1:1") o palabra clave...'
                className="w-full pl-11 pr-4 py-3 font-[family-name:var(--font-mono)] text-[13px] tracking-[0.03em] text-[#f5f6f8] placeholder:text-[#828795] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
              />
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3.5 py-3 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#828795] hover:text-[#f5f6f8] bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                Limpiar
              </button>
            )}
          </form>

          {/* Coincidencia directa por cita */}
          {parsedReference && (
            <div className="px-5 py-3.5 rounded-[2px] bg-[#191c24] border border-[#d4af37]/70 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-[family-name:var(--font-display)] text-sm font-semibold tracking-[0.05em] text-[#d4af37]">
                  Cita encontrada: {parsedReference.book.name} {parsedReference.chapter}
                  {parsedReference.startVerse
                    ? `:${parsedReference.startVerse}${
                        parsedReference.endVerse && parsedReference.endVerse > parsedReference.startVerse
                          ? `-${parsedReference.endVerse}`
                          : ''
                      }`
                    : ''}
                </p>
                <p className="text-[15px] italic text-[#f5f6f8]/90 mt-1 line-clamp-1">
                  {parsedReference.book.chapters
                    .find((c) => c.chapter === parsedReference.chapter)
                    ?.verses.find((v) => v.verse === (parsedReference.startVerse ?? 1))?.text ?? ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToReference(false)}
                  className="px-3 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#13151b] hover:border-[#d4af37]/50 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
                >
                  Ir al pasaje
                </button>
                <button
                  type="button"
                  onClick={handleAddReferenceToRundown}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#13151b] hover:border-[#d4af37]/50 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
                >
                  <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Cola</span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToReference(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Proyectar</span>
                </button>
              </div>
            </div>
          )}

          {/* Selectores directos: Libro · Capítulo · Versículo */}
          <div className="flex flex-wrap items-end gap-3.5">
            <label className="min-w-[180px] sm:w-[200px]">
              <span className="block font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.16em] text-[#828795] mb-1.5">
                Libro
              </span>
              <select
                value={selectedBook?.abbrev ?? ''}
                onChange={(e) => handleBookChange(e.target.value)}
                className="w-full px-3 py-2.5 font-[family-name:var(--font-mono)] text-xs text-[#f5f6f8] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37] focus:outline-none"
              >
                {bible.books.map((b) => (
                  <option key={b.abbrev} value={b.abbrev}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="w-[116px]">
              <span className="block font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.16em] text-[#828795] mb-1.5">
                Capítulo
              </span>
              <select
                value={activeChapter?.chapter ?? 1}
                onChange={(e) => handleChapterChange(Number(e.target.value))}
                className="w-full px-3 py-2.5 font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#f5f6f8] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37] focus:outline-none"
              >
                {(selectedBook?.chapters ?? []).map((ch) => (
                  <option key={ch.chapter} value={ch.chapter}>
                    {ch.chapter}
                  </option>
                ))}
              </select>
            </label>

            <label className="w-[116px]">
              <span className="block font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.16em] text-[#828795] mb-1.5">
                Versículo
              </span>
              <select
                value={activeVerse?.verse ?? 1}
                onChange={(e) => handleVerseSelect(Number(e.target.value), projectOnStep)}
                className="w-full px-3 py-2.5 font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#f5f6f8] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37] focus:outline-none"
              >
                {(activeChapter?.verses ?? []).map((v) => (
                  <option key={v.verse} value={v.verse}>
                    {v.verse}
                  </option>
                ))}
              </select>
            </label>

            {/* Navegación versículo a versículo */}
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={!prevTarget}
                onClick={() => handleStepVerse(-1, true)}
                title="Ir y proyectar el versículo anterior en vivo"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                disabled={!nextTarget}
                onClick={() => handleStepVerse(1, true)}
                title="Ir y proyectar el versículo siguiente en vivo"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.12em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 disabled:cursor-not-allowed border border-[#d4af37] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {statusMessage && (
            <div
              className={`px-4 py-2.5 rounded-[2px] font-[family-name:var(--font-mono)] text-[11px] border ${
                statusMessage.type === 'success'
                  ? 'bg-[#191c24] border-[#d4af37]/50 text-[#d4af37]'
                  : 'bg-red-950/50 border-red-500/40 text-red-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>

        {/* Control de tamaño de texto bíblico, tipografía, Auto-Fit y Versión Paralela */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 lg:px-9 py-2.5 border-b border-[rgba(245,246,248,0.08)] bg-[#13151b]/40">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.12em] text-[#d4af37]">
                Tamaño:
              </span>
              <button
                type="button"
                onClick={() => handleFontSizeChange(bibleFontSize - 4)}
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
                value={bibleFontSize}
                onChange={(e) => handleFontSizeChange(Number(e.target.value))}
                className="w-24 sm:w-28 accent-[#d4af37] cursor-pointer"
                aria-label="Ajustar tamaño de texto bíblico"
              />
              <button
                type="button"
                onClick={() => handleFontSizeChange(bibleFontSize + 4)}
                className="w-7 h-7 inline-flex items-center justify-center font-bold text-sm text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                title="Aumentar tamaño (desactiva Auto-Fit)"
              >
                +
              </button>
              <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[#d4af37] tabular-nums min-w-[40px] text-center">
                {autoFitEnabled ? 'Auto' : `${bibleFontSize}px`}
              </span>
              <button
                type="button"
                onClick={handleResetBibleSize}
                className="px-2 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[#828795] hover:text-[#f5f6f8] bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                title="Restablecer a Auto-Fit (54px base)"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            {/* Auto-Fit Toggle */}
            <label className="inline-flex items-center gap-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#f5f6f8] bg-[#191c24] px-2.5 py-1.5 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoFitEnabled}
                onChange={(e) => handleToggleAutoFit(e.target.checked)}
                className="accent-[#d4af37] cursor-pointer"
              />
              <span>Auto-Fit</span>
            </label>

            {/* Tipografía de Biblia (persistida en feviva_bible_font) */}
            <div className="inline-flex items-center gap-1 bg-[#0A192F]/80 border border-[#D4AF37]/30 rounded-[2px] p-0.5">
              <ProjectionFontSelect
                value={bibleFontFamily}
                onChange={handleFontFamilyChange}
                customFonts={customFonts}
                preferredCategory="biblia"
                ariaLabel="Tipografía de proyección bíblica"
                className="px-2 py-1 text-xs text-[#f5f6f8] bg-[#0A192F] rounded-[2px] cursor-pointer focus:outline-none max-w-[168px]"
              />
              {bibleFontFamily !== DEFAULT_BIBLE_FONT && (
                <button
                  type="button"
                  onClick={handleResetBibleFont}
                  title="Restablecer tipografía de Biblia por defecto (Lora)"
                  className="p-1.5 text-[#828795] hover:text-[#D4AF37] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              {onApplyGlobalFont && (
                <button
                  type="button"
                  onClick={() => onApplyGlobalFont(bibleFontFamily)}
                  title="Aplicar esta tipografía como Look global por defecto"
                  className="px-2 py-1 font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#D4AF37] hover:bg-[#D4AF37]/15 rounded-[2px] cursor-pointer whitespace-nowrap"
                >
                  Global
                </button>
              )}
            </div>

            {/* Parallel Bible Toggle / Import */}
            {secondBible ? (
              <div className="inline-flex items-center gap-1 bg-[#191c24] border border-sky-500/40 rounded-[2px] pr-1">
                <label className="inline-flex items-center gap-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#38bdf8] px-2.5 py-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={parallelBibleEnabled}
                    onChange={(e) => handleToggleParallel(e.target.checked)}
                    className="accent-sky-400 cursor-pointer"
                  />
                  <span>Paralela ({secondBible.abbreviation || secondBible.version})</span>
                </label>
                {onClearSecondBible && (
                  <button
                    type="button"
                    onClick={() => {
                      setParallelBibleEnabled(false);
                      localStorage.setItem('tfv_parallel_bible_enabled', 'false');
                      onClearSecondBible();
                      syncLiveVerseIfActive({ parallel: false });
                    }}
                    title="Quitar segunda versión bíblica"
                    className="p-1 text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => secondBibleInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#191c24] hover:border-sky-500/60 hover:text-sky-400 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                title="Importar segunda versión bíblica para modo paralelo"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" />
                <span>+ 2ª Versión</span>
              </button>
            )}
            <input
              ref={secondBibleInputRef}
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text);
                  const dataset = parseBibleJson(parsed, 'import', file.name);
                  if (dataset) {
                    await onImportSecondBible?.(dataset);
                    setParallelBibleEnabled(true);
                    localStorage.setItem('tfv_parallel_bible_enabled', 'true');
                    setStatusMessage({
                      type: 'success',
                      text: `2ª versión cargada: ${dataset.name} (${dataset.books.length} libros).`,
                    });
                  } else {
                    setStatusMessage({
                      type: 'error',
                      text: 'El JSON no tiene un formato bíblico compatible.',
                    });
                  }
                } catch {
                  setStatusMessage({
                    type: 'error',
                    text: 'No se pudo leer el archivo JSON de la segunda versión.',
                  });
                }
              }}
              className="hidden"
            />
          </div>
          <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#828795]">
            {autoFitEnabled ? 'Auto-Fit a pantalla completa' : `Manual · ${bibleFontSize}px`}
          </span>
        </div>

        {/* Tools strip: Auto-proyección + acciones de bloque */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 lg:px-9 py-3 border-b border-[rgba(245,246,248,0.08)] bg-[#13151b]/20">
          <label className="inline-flex items-center gap-2.5 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#828795] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={projectOnStep}
              onChange={(e) => setProjectOnStep(e.target.checked)}
              className="accent-[#d4af37] cursor-pointer"
            />
            <span>Proyectar automáticamente al navegar versículo a versículo</span>
          </label>

          {selectedBook && activeChapter && searchQuery.trim().length < 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={versesPerSlide}
                onChange={(e) => setVersesPerSlide(Number(e.target.value) as 1 | 2)}
                aria-label="Versículos por diapositiva"
                className="px-3 py-2 font-[family-name:var(--font-mono)] text-[10.5px] text-[#f5f6f8] bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37] focus:outline-none"
              >
                <option value={1}>1 vers. / diap.</option>
                <option value={2}>2 vers. / diap.</option>
              </select>
              <button
                type="button"
                onClick={handleAddSelectionToRundown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#13151b] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>
                  {selectedVerses.length > 0
                    ? `Cola (${selectedVerses.length})`
                    : 'Agregar cap. a cola'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleConvertSelected(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#13151b] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Guardar bloque</span>
              </button>
              <button
                type="button"
                onClick={() => handleConvertSelected(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] border border-[#d4af37] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Convertir y proyectar</span>
              </button>
            </div>
          )}
        </div>

        {/* Reading stage: Hero verse card + verse stack */}
        <div className="flex-1 overflow-y-auto px-6 lg:px-9 py-8">
          {searchQuery.trim().length >= 2 && !parsedReference ? (
            <div className="max-w-4xl space-y-3">
              <p className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#828795] tabular-nums pb-2 border-b border-[rgba(245,246,248,0.08)]">
                {searchHits.length} {searchHits.length === 1 ? 'resultado' : 'resultados'} para «
                {searchQuery.trim()}»
              </p>
              {searchHits.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-lg italic text-[#f5f6f8]">
                    No se encontraron versículos con esa palabra clave o cita.
                  </p>
                  <p className="font-[family-name:var(--font-mono)] text-[11px] text-[#828795]">
                    Reemplaza public/rv1960.json con tu Biblia completa o importa un archivo .json externo.
                  </p>
                </div>
              ) : (
                searchHits.map((hit) => {
                  const hitSlideId = `verse:${hit.bookName
                    .toLowerCase()
                    .replace(/\s+/g, '-')}:${hit.chapter}:${hit.verse}`;
                  const isLiveHit = Boolean(activeSlideId && activeSlideId === hitSlideId);
                  return (
                    <div
                      key={`${hit.bookAbbrev}-${hit.chapter}-${hit.verse}`}
                      className={`p-5 rounded-[2px] border flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                        isLiveHit
                          ? 'bg-[#191c24]/90 border-[#d4af37]'
                          : 'bg-[#13151b] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-[family-name:var(--font-display)] text-sm font-semibold tracking-[0.06em] text-[#d4af37] tabular-nums flex items-center gap-2">
                          <span>
                            {hit.bookName} {hit.chapter}:{hit.verse}
                          </span>
                          {isLiveHit && (
                            <span className="font-[family-name:var(--font-mono)] text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#0c0d11] bg-[#d4af37] px-2 py-0.5 rounded-[2px]">
                              En vivo
                            </span>
                          )}
                        </p>
                        <p className="mt-2 text-[17px] text-[#f5f6f8] leading-relaxed">{hit.text}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleAddSingleVerseToRundown(hit.bookName, hit.chapter, hit.verse, hit.text)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/50 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                        >
                          <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Cola</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBookAbbrev(hit.bookAbbrev);
                            setSelectedChapterNum(hit.chapter);
                            setActiveVerseNum(hit.verse);
                            const slide = buildVerseSlide(
                              hit.bookName,
                              hit.chapter,
                              hit.verse,
                              hit.text
                            );
                            onProjectVerseLive(slide, `${hit.bookName} ${hit.chapter}:${hit.verse}`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          <span>Proyectar</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : activeChapter && selectedBook ? (
            <div className="max-w-4xl space-y-7">
              {/* Hero active verse card (Variation 3) */}
              {activeVerse && (() => {
                const activeCardSlideId = `verse:${selectedBook.name
                  .toLowerCase()
                  .replace(/\s+/g, '-')}:${activeChapter.chapter}:${activeVerse.verse}`;
                const isCardLive = Boolean(activeSlideId && activeSlideId === activeCardSlideId);
                return (
                  <div
                    className={`relative p-7 lg:p-9 border shadow-[0_16px_40px_rgba(0,0,0,0.5)] rounded-[2px] bg-gradient-to-b from-[#191c24]/85 to-[#13151b]/95 ${
                      isCardLive
                        ? 'border-[#d4af37] tfv-hero-badge'
                        : 'border-[#d4af37]/65 tfv-hero-badge-standby'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <span className="font-[family-name:var(--font-display)] text-xl lg:text-[22px] font-extrabold tracking-[0.08em] text-[#d4af37] tabular-nums">
                        {selectedBook.name} {activeChapter.chapter}:{activeVerse.verse}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[11px] px-2.5 py-0.5 bg-[#0A192F]/85 border border-[#D4AF37]/35 text-[#e6e8ed] rounded-[2px]"
                          style={{
                            fontFamily: bibleFontMeta.cssFamily,
                            fontWeight: Math.min(700, bibleFontMeta.recommendedWeight),
                          }}
                          title="Vista previa en vivo de la tipografía activa de Biblia"
                        >
                          {bibleFontMeta.label}
                        </span>
                        <span className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.16em] px-2.5 py-1 border border-[#d4af37] text-[#d4af37]">
                          {bible.abbreviation || bible.version}
                        </span>
                      </div>
                    </div>

                    <p
                      className="text-[#f5f6f8] mb-4 break-words"
                      style={{
                        fontFamily: bibleFontMeta.cssFamily,
                        fontWeight: bibleFontMeta.recommendedWeight,
                        lineHeight: bibleFontMeta.lineHeight,
                        letterSpacing: bibleFontMeta.letterSpacing,
                        fontSize: autoFitEnabled
                          ? 'clamp(22px, 2.4vw, 32px)'
                          : `${Math.min(40, Math.max(18, Math.round(bibleFontSize * 0.56)))}px`,
                      }}
                    >
                      “{activeVerse.text}”
                    </p>

                    {(() => {
                      const pData = getParallelVerseText(
                        selectedBook.abbrev,
                        selectedBook.name,
                        activeChapter.chapter,
                        activeVerse.verse
                      );
                      if (!pData.text) return null;
                      return (
                        <div className="mb-5 pt-4 border-t border-sky-500/25">
                          <span className="inline-block font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-sky-400 mb-1.5">
                            {pData.subtitle || '2ª Versión'}
                          </span>
                          <p
                            className="text-lg lg:text-xl text-slate-200 break-words"
                            style={{
                              fontFamily: bibleFontMeta.cssFamily,
                              fontWeight: bibleFontMeta.recommendedWeight,
                              lineHeight: bibleFontMeta.lineHeight,
                            }}
                          >
                            “{pData.text}”
                          </p>
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[rgba(245,246,248,0.08)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!prevTarget}
                          onClick={() => handleStepVerse(-1, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[2px] cursor-pointer whitespace-nowrap"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Versículo Anterior</span>
                        </button>
                        <button
                          type="button"
                          disabled={!nextTarget}
                          onClick={() => handleStepVerse(1, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[2px] cursor-pointer whitespace-nowrap"
                        >
                          <span>Versículo Siguiente</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleAddSingleVerseToRundown(
                              selectedBook.name,
                              activeChapter.chapter,
                              activeVerse.verse,
                              activeVerse.text
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#f5f6f8] bg-[#13151b] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
                        >
                          <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Agregar a Cola</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const slide = buildVerseSlide(
                              selectedBook.name,
                              activeChapter.chapter,
                              activeVerse.verse,
                              activeVerse.text
                            );
                            onProjectVerseLive(
                              slide,
                              `${selectedBook.name} ${activeChapter.chapter}:${activeVerse.verse}`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 font-[family-name:var(--font-mono)] text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] border border-[#d4af37] rounded-[2px] cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Proyectar en Vivo</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Lista completa del capítulo */}
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[rgba(245,246,248,0.08)]">
                  <span className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#828795] tabular-nums">
                    {selectedBook.name} {activeChapter.chapter} · {activeChapter.verses.length}{' '}
                    {activeChapter.verses.length === 1 ? 'versículo' : 'versículos'}
                  </span>
                  <button
                    type="button"
                    onClick={selectAllChapter}
                    className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.1em] text-[#d4af37] hover:underline cursor-pointer"
                  >
                    {selectedVerses.length === activeChapter.verses.length
                      ? 'Deseleccionar todos'
                      : 'Seleccionar todos'}
                  </button>
                </div>

                {activeChapter.verses.map((v) => {
                  const checked = selectedVerses.includes(v.verse);
                  const isActiveVerse = v.verse === activeVerse?.verse;
                  const verseSlideId = `verse:${selectedBook.name
                    .toLowerCase()
                    .replace(/\s+/g, '-')}:${activeChapter.chapter}:${v.verse}`;
                  const isLiveVerse = Boolean(activeSlideId && activeSlideId === verseSlideId);
                  return (
                    <div
                      key={v.verse}
                      className={`group w-full mt-3 px-5 py-4 rounded-[2px] border transition-colors flex items-baseline gap-4 ${
                        isLiveVerse
                          ? 'bg-[#191c24]/90 border-[#d4af37]'
                          : isActiveVerse
                            ? 'bg-[#191c24]/70 border-[#d4af37]/60'
                            : checked
                              ? 'bg-[#191c24]/50 border-[#d4af37]/45'
                              : 'bg-[#13151b] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/45'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleVerse(v.verse)}
                        aria-label={`Seleccionar versículo ${v.verse}`}
                        className={`self-start mt-1 w-4 h-4 rounded-[2px] flex items-center justify-center shrink-0 border cursor-pointer ${
                          checked
                            ? 'bg-[#d4af37] border-[#d4af37] text-[#0c0d11]'
                            : 'border-[rgba(245,246,248,0.22)] bg-[#0c0d11]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </button>

                      <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-[#d4af37] w-11 shrink-0 tabular-nums">
                        v.{v.verse}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleVerseSelect(v.verse, true)}
                        className="flex-1 min-w-0 text-left font-[family-name:var(--font-body)] text-[18px] leading-[1.6] text-[#f5f6f8] cursor-pointer"
                      >
                        {v.text}
                        {isLiveVerse && (
                          <span className="ml-2.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#d4af37] whitespace-nowrap">
                            · En vivo
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0 self-start mt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleAddSingleVerseToRundown(
                              selectedBook.name,
                              activeChapter.chapter,
                              v.verse,
                              v.text
                            )
                          }
                          title="Agregar versículo a la cola"
                          aria-label={`Agregar ${selectedBook.name} ${activeChapter.chapter}:${v.verse} a la cola`}
                          className="p-2 text-[#828795] hover:text-[#d4af37] bg-[#13151b] hover:border-[#d4af37]/50 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveVerseNum(v.verse);
                            const slide = buildVerseSlide(
                              selectedBook.name,
                              activeChapter.chapter,
                              v.verse,
                              v.text
                            );
                            onProjectVerseLive(
                              slide,
                              `${selectedBook.name} ${activeChapter.chapter}:${v.verse}`
                            );
                          }}
                          title="Proyectar este versículo"
                          aria-label={`Proyectar ${selectedBook.name} ${activeChapter.chapter}:${v.verse}`}
                          className="p-2 text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] border border-[#d4af37] rounded-[2px] cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
