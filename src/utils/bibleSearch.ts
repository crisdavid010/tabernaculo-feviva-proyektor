import type { BibleBook, BibleDataset } from '../types';

/** Normaliza texto para búsquedas sin distinguir mayúsculas ni tildes */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedBibleReference {
  book: BibleBook;
  chapter: number;
  startVerse?: number;
  endVerse?: number;
}

/**
 * Alias comunes en español para permitir búsquedas rápidas por cita
 * como "Gen 1:1", "Jn 3:16", "Sal 23:1-3", "1 Cor 13:4".
 */
const BOOK_ALIASES: Record<string, string[]> = {
  genesis: ['gen', 'gn', 'ge'],
  exodo: ['ex', 'exo'],
  levitico: ['lev', 'lv'],
  numeros: ['num', 'nm'],
  deuteronomio: ['deut', 'dt'],
  josue: ['jos'],
  jueces: ['jue', 'jc'],
  rut: ['rt'],
  '1 samuel': ['1sam', '1s', '1 sm', '1 sam'],
  '2 samuel': ['2sam', '2s', '2 sm', '2 sam'],
  '1 reyes': ['1rey', '1r', '1 re', '1 rey'],
  '2 reyes': ['2rey', '2r', '2 re', '2 rey'],
  '1 cronicas': ['1cro', '1cr', '1 cro'],
  '2 cronicas': ['2cro', '2cr', '2 cro'],
  esdras: ['esd'],
  nehemias: ['neh', 'ne'],
  ester: ['est'],
  job: ['jb'],
  salmos: ['sal', 'salmo', 'ps', 'sl'],
  proverbios: ['prov', 'pro', 'pr'],
  eclesiastes: ['ecl', 'ec'],
  cantares: ['cnt', 'cant', 'ct'],
  isaias: ['isa', 'is'],
  jeremias: ['jer', 'jr'],
  lamentaciones: ['lam', 'lm'],
  ezequiel: ['eze', 'ez'],
  daniel: ['dan', 'dn'],
  oseas: ['os', 'ose'],
  joel: ['jl'],
  amos: ['am'],
  abdias: ['abd'],
  jonas: ['jon'],
  miqueas: ['miq', 'mi'],
  nahum: ['nah', 'na'],
  habacuc: ['hab'],
  sofonias: ['sof'],
  hageo: ['hag'],
  zacarias: ['zac'],
  malaquias: ['mal'],
  mateo: ['mat', 'mt'],
  marcos: ['mar', 'mc', 'mr'],
  lucas: ['luc', 'lc', 'lu'],
  juan: ['jn', 'jua', 'ju'],
  hechos: ['hch', 'hec'],
  romanos: ['rom', 'rm', 'ro'],
  '1 corintios': ['1cor', '1co', '1 cor', '1 co'],
  '2 corintios': ['2cor', '2co', '2 cor', '2 co'],
  galatas: ['gal', 'ga'],
  efesios: ['efe', 'ef'],
  filipenses: ['fil', 'flp'],
  colosenses: ['col'],
  '1 tesalonicenses': ['1tes', '1ts', '1 tes', '1 ts'],
  '2 tesalonicenses': ['2tes', '2ts', '2 tes', '2 ts'],
  '1 timoteo': ['1tim', '1ti', '1 tim', '1 ti'],
  '2 timoteo': ['2tim', '2ti', '2 tim', '2 ti'],
  tito: ['tit'],
  filemon: ['flm', 'fil'],
  hebreos: ['heb', 'he'],
  santiago: ['stg', 'st', 'sant'],
  '1 pedro': ['1ped', '1pe', '1p', '1 ped', '1 pe'],
  '2 pedro': ['2ped', '2pe', '2p', '2 ped', '2 pe'],
  '1 juan': ['1jn', '1jua', '1 jn', '1 jua'],
  '2 juan': ['2jn', '2jua', '2 jn', '2 jua'],
  '3 juan': ['3jn', '3jua', '3 jn', '3 jua'],
  judas: ['jud'],
  apocalipsis: ['ap', 'apo', 'apoc'],
};

const NT_BOOKS = new Set([
  'mateo',
  'marcos',
  'lucas',
  'juan',
  'hechos',
  'romanos',
  '1 corintios',
  '2 corintios',
  'galatas',
  'efesios',
  'filipenses',
  'colosenses',
  '1 tesalonicenses',
  '2 tesalonicenses',
  '1 timoteo',
  '2 timoteo',
  'tito',
  'filemon',
  'hebreos',
  'santiago',
  '1 pedro',
  '2 pedro',
  '1 juan',
  '2 juan',
  '3 juan',
  'judas',
  'apocalipsis',
]);

export function inferTestament(bookName: string, fallbackIndex = 0): 'AT' | 'NT' {
  const norm = normalizeText(bookName);
  if (NT_BOOKS.has(norm)) return 'NT';
  for (const ntName of NT_BOOKS) {
    if (norm.includes(ntName)) return 'NT';
  }
  return fallbackIndex >= 39 ? 'NT' : 'AT';
}

function findBookByQuery(rawBook: string, books: BibleBook[]): BibleBook | null {
  const q = normalizeText(rawBook);
  if (!q) return null;

  // 1. Coincidencia exacta por nombre o abreviatura
  for (const book of books) {
    if (normalizeText(book.name) === q || normalizeText(book.abbrev) === q) {
      return book;
    }
  }

  // 2. Alias conocidos
  for (const book of books) {
    const normName = normalizeText(book.name);
    const aliases = BOOK_ALIASES[normName];
    if (aliases?.includes(q)) return book;
  }

  // 3. Coincidencia por prefijo (ej. "gen" -> "Génesis", "jua" -> "Juan")
  const prefixMatch = books.find((b) => normalizeText(b.name).startsWith(q));
  if (prefixMatch) return prefixMatch;

  // 4. Coincidencia parcial
  const partialMatch = books.find((b) => normalizeText(b.name).includes(q));
  return partialMatch ?? null;
}

/**
 * Interpreta una cita rápida como "Juan 3:16", "Génesis 1:1", "Sal 23:1-3" o "Juan 3".
 */
export function parseBibleReference(
  query: string,
  bible: BibleDataset
): ParsedBibleReference | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  // Formato: [Libro con número opcional] [Capítulo][:.,\s][Versículo](-[Fin])?
  const match = trimmed.match(/^([1-3]?\s*[a-zA-ZÁÉÍÓÚáéíóúÑñ.]+(?:\s+[a-zA-ZÁÉÍÓÚáéíóúÑñ]+)*)\s+(\d+)(?:\s*[:.,]?\s*(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!match) return null;

  const rawBook = match[1].replace(/\./g, '').trim();
  const chapter = parseInt(match[2], 10);
  const startVerse = match[3] ? parseInt(match[3], 10) : undefined;
  const endVerse = match[4] ? parseInt(match[4], 10) : startVerse;

  if (!Number.isFinite(chapter) || chapter <= 0) return null;

  const book = findBookByQuery(rawBook, bible.books);
  if (!book) return null;

  const foundChapter = book.chapters.find((c) => c.chapter === chapter);
  if (!foundChapter) return null;

  if (startVerse !== undefined) {
    const validStart = foundChapter.verses.some((v) => v.verse === startVerse);
    if (!validStart) return null;
  }

  return {
    book,
    chapter,
    startVerse,
    endVerse: endVerse && startVerse && endVerse >= startVerse ? endVerse : startVerse,
  };
}
