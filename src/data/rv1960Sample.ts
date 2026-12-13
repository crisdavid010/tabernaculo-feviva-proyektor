import type { BibleBook, BibleChapter, BibleDataset } from '../types';
import { inferTestament, normalizeText } from '../utils/bibleSearch';

/**
 * Conjunto de muestra estructurado con formato compatible con RV1960 en JSON.
 * El módulo bíblico carga automáticamente `/rv1960.json` con esta estructura:
 * {
 *   "version": "Reina-Valera 1960",
 *   "abreviatura": "RV1960",
 *   "iglesia": "Tabernáculo Fe Viva",
 *   "total_versiculos": 2,
 *   "libros": {
 *     "Génesis": { "1": { "1": "En el principio..." } }
 *   }
 * }
 * También acepta archivos JSON externos con el formato interno o arreglos de libros.
 */
export const RV1960_SAMPLE: BibleDataset = {
  version: 'RV1960',
  abbreviation: 'RV1960',
  church: 'Tabernáculo Fe Viva',
  name: 'Reina-Valera 1960 (Muestra)',
  isSample: true,
  source: 'sample',
  books: [
    {
      abbrev: 'sal',
      name: 'Salmos',
      testament: 'AT',
      chapters: [
        {
          chapter: 23,
          verses: [
            { verse: 1, text: 'Jehová es mi pastor; nada me faltará.' },
            {
              verse: 2,
              text: 'En lugares de delicados pastos me hará descansar; junto a aguas de reposo me pastoreará.',
            },
            {
              verse: 3,
              text: 'Confortará mi alma; me guiará por sendas de justicia por amor de su nombre.',
            },
            {
              verse: 4,
              text: 'Aunque ande en valle de sombra de muerte, no temeré mal alguno, porque tú estarás conmigo; tu vara y tu cayado me infundirán aliento.',
            },
            {
              verse: 5,
              text: 'Aderezas mesa delante de mí en presencia de mis angustiadores; unges mi cabeza con aceite; mi copa está rebosando.',
            },
            {
              verse: 6,
              text: 'Ciertamente el bien y la misericordia me seguirán todos los días de mi vida, y en la casa de Jehová moraré por largos días.',
            },
          ],
        },
        {
          chapter: 91,
          verses: [
            {
              verse: 1,
              text: 'El que habita al abrigo del Altísimo morará bajo la sombra del Omnipotente.',
            },
            {
              verse: 2,
              text: 'Diré yo a Jehová: Esperanza mía, y castillo mío; mi Dios, en quien confiaré.',
            },
            {
              verse: 3,
              text: 'El te librará del lazo del cazador, de la peste destructora.',
            },
            {
              verse: 4,
              text: 'Con sus plumas te cubrirá, y debajo de sus alas estarás seguro; escudo y adarga es su verdad.',
            },
            {
              verse: 11,
              text: 'Pues a sus ángeles mandará acerca de ti, que te guarden en todos tus caminos.',
            },
          ],
        },
        {
          chapter: 121,
          verses: [
            {
              verse: 1,
              text: 'Alzaré mis ojos a los montes; ¿de dónde vendrá mi socorro?',
            },
            {
              verse: 2,
              text: 'Mi socorro viene de Jehová, que hizo los cielos y la tierra.',
            },
            {
              verse: 3,
              text: 'No dará tu pie al resbaladero, ni se dormirá el que te guarda.',
            },
            {
              verse: 7,
              text: 'Jehová te guardará de todo mal; él guardará tu alma.',
            },
            {
              verse: 8,
              text: 'Jehová guardará tu salida y tu entrada desde ahora y para siempre.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'jos',
      name: 'Josué',
      testament: 'AT',
      chapters: [
        {
          chapter: 1,
          verses: [
            {
              verse: 7,
              text: 'Solamente esfuérzate y sé muy valiente, para cuidar de hacer conforme a toda la ley que mi siervo Moisés te mandó; no te apartes de ella ni a diestra ni a siniestra, para que seas prosperado en todas las cosas que emprendas.',
            },
            {
              verse: 8,
              text: 'Nunca se apartará de tu boca este libro de la ley, sino que de día y de noche meditarás en él, para que guardes y hagas conforme a todo lo que en él está escrito; porque entonces harás prosperar tu camino, y todo te saldrá bien.',
            },
            {
              verse: 9,
              text: 'Mira que te mando que te esfuerces y seas valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo en dondequiera que vayas.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'pro',
      name: 'Proverbios',
      testament: 'AT',
      chapters: [
        {
          chapter: 3,
          verses: [
            {
              verse: 5,
              text: 'Fíate de Jehová de todo tu corazón, y no te apoyes en tu propia prudencia.',
            },
            {
              verse: 6,
              text: 'Reconócelo en todos tus caminos, y él enderezará tus veredas.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'isa',
      name: 'Isaías',
      testament: 'AT',
      chapters: [
        {
          chapter: 40,
          verses: [
            {
              verse: 29,
              text: 'El da esfuerzo al cansado, y multiplica las fuerzas al que no tiene ningunas.',
            },
            {
              verse: 30,
              text: 'Los muchachos se fatigan y se cansan, los jóvenes flaquean y caen;',
            },
            {
              verse: 31,
              text: 'pero los que esperan a Jehová tendrán nuevas fuerzas; levantarán alas como las águilas; correrán, y no se cansarán; caminarán, y no se fatigarán.',
            },
          ],
        },
        {
          chapter: 41,
          verses: [
            {
              verse: 10,
              text: 'No temas, porque yo estoy contigo; no desmayes, porque yo soy tu Dios que te esfuerzo; siempre te ayudaré, siempre te sustentaré con la diestra de mi justicia.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'mat',
      name: 'Mateo',
      testament: 'NT',
      chapters: [
        {
          chapter: 11,
          verses: [
            {
              verse: 28,
              text: 'Venid a mí todos los que estáis trabajados y cargados, y yo os haré descansar.',
            },
            {
              verse: 29,
              text: 'Llevad mi yugo sobre vosotros, y aprended de mí, que soy manso y humilde de corazón; y hallaréis descanso para vuestras almas;',
            },
            {
              verse: 30,
              text: 'porque mi yugo es fácil, y ligera mi carga.',
            },
          ],
        },
        {
          chapter: 28,
          verses: [
            {
              verse: 19,
              text: 'Por tanto, id, y haced discípulos a todas las naciones, bautizándolos en el nombre del Padre, y del Hijo, y del Espíritu Santo;',
            },
            {
              verse: 20,
              text: 'enseñándoles que guarden todas las cosas que os he mandado; y he aquí yo estoy con vosotros todos los días, hasta el fin del mundo. Amén.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'jua',
      name: 'Juan',
      testament: 'NT',
      chapters: [
        {
          chapter: 3,
          verses: [
            {
              verse: 16,
              text: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.',
            },
            {
              verse: 17,
              text: 'Porque no envió Dios a su Hijo al mundo para condenar al mundo, sino para que el mundo sea salvo por él.',
            },
          ],
        },
        {
          chapter: 14,
          verses: [
            {
              verse: 6,
              text: 'Jesús le dijo: Yo soy el camino, y la verdad, y la vida; nadie viene al Padre, sino por mí.',
            },
            {
              verse: 27,
              text: 'La paz os dejo, mi paz os doy; yo no os la doy como el mundo la da. No se turbe vuestro corazón, ni tenga miedo.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'rom',
      name: 'Romanos',
      testament: 'NT',
      chapters: [
        {
          chapter: 8,
          verses: [
            {
              verse: 28,
              text: 'Y sabemos que a los que aman a Dios, todas las cosas les ayudan a bien, esto es, a los que conforme a su propósito son llamados.',
            },
            {
              verse: 31,
              text: '¿Qué, pues, diremos a esto? Si Dios es por nosotros, ¿quién contra nosotros?',
            },
            {
              verse: 38,
              text: 'Por lo cual estoy seguro de que ni la muerte, ni la vida, ni ángeles, ni principados, ni potestades, ni lo presente, ni lo por venir,',
            },
            {
              verse: 39,
              text: 'ni lo alto, ni lo profundo, ni ninguna otra cosa creada nos podrá separar del amor de Dios, que es en Cristo Jesús Señor nuestro.',
            },
          ],
        },
      ],
    },
    {
      abbrev: '2co',
      name: '2 Corintios',
      testament: 'NT',
      chapters: [
        {
          chapter: 9,
          verses: [
            {
              verse: 7,
              text: 'Cada uno dé como propuso en su corazón: no con tristeza, ni por necesidad, porque Dios ama al dador alegre.',
            },
          ],
        },
        {
          chapter: 5,
          verses: [
            {
              verse: 17,
              text: 'De modo que si alguno está en Cristo, nueva criatura es; las cosas viejas pasaron; he aquí todas son hechas nuevas.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'fil',
      name: 'Filipenses',
      testament: 'NT',
      chapters: [
        {
          chapter: 4,
          verses: [
            {
              verse: 6,
              text: 'Por nada estéis afanosos, sino sean conocidas vuestras peticiones delante de Dios en toda oración y ruego, con acción de gracias.',
            },
            {
              verse: 7,
              text: 'Y la paz de Dios, que sobrepasa todo entendimiento, guardará vuestros corazones y vuestros pensamientos en Cristo Jesús.',
            },
            {
              verse: 13,
              text: 'Todo lo puedo en Cristo que me fortalece.',
            },
          ],
        },
      ],
    },
    {
      abbrev: 'apo',
      name: 'Apocalipsis',
      testament: 'NT',
      chapters: [
        {
          chapter: 21,
          verses: [
            {
              verse: 4,
              text: 'Enjugará Dios toda lágrima de los ojos de ellos; y ya no habrá muerte, ni habrá más llanto, ni clamor, ni dolor; porque las primeras cosas pasaron.',
            },
          ],
        },
      ],
    },
  ],
};

/**
 * Valida y normaliza un archivo JSON de Biblia cargado desde `/rv1960.json` o importado por el usuario.
 * Acepta:
 * 1. `{ version, abreviatura, iglesia, total_versiculos, libros: { "[Libro]": { "[Capítulo]": { "[Versículo]": "Texto" } } } }`
 * 2. Esquema interno `{ version, name, books: [...] }`
 * 3. Arreglo directo open-source `[{ abbrev, name, chapters: string[][] }]`
 */
interface RawSpanishBibleJson {
  version?: string;
  abreviatura?: string;
  iglesia?: string;
  total_versiculos?: number;
  libros?: Record<string, Record<string, Record<string, string>>>;
}

export function parseBibleJson(
  raw: unknown,
  source: BibleDataset['source'] = 'import',
  fileName?: string
): BibleDataset | null {
  if (!raw) return null;

  // Caso 1: Formato oficial solicitado { version, abreviatura, iglesia, total_versiculos, libros }
  if (
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    (raw as RawSpanishBibleJson).libros &&
    typeof (raw as RawSpanishBibleJson).libros === 'object' &&
    !Array.isArray((raw as RawSpanishBibleJson).libros)
  ) {
    const data = raw as RawSpanishBibleJson;
    const libroEntries = Object.entries(data.libros ?? {});
    if (libroEntries.length === 0) return null;

    let countedVerses = 0;
    const books: BibleBook[] = libroEntries
      .map(([bookName, chaptersObj], bookIdx) => {
        if (!chaptersObj || typeof chaptersObj !== 'object') return null;

        const chapters: BibleChapter[] = Object.entries(chaptersObj)
          .map(([chapterKey, versesObj]) => {
            const chapterNum = parseInt(chapterKey, 10);
            if (!Number.isFinite(chapterNum) || !versesObj || typeof versesObj !== 'object') {
              return null;
            }
            const verses = Object.entries(versesObj)
              .map(([verseKey, text]) => {
                const verseNum = parseInt(verseKey, 10);
                if (!Number.isFinite(verseNum)) return null;
                countedVerses += 1;
                return { verse: verseNum, text: String(text ?? '') };
              })
              .filter((v): v is { verse: number; text: string } => v !== null)
              .sort((a, b) => a.verse - b.verse);

            if (verses.length === 0) return null;
            return { chapter: chapterNum, verses };
          })
          .filter((c): c is BibleChapter => c !== null)
          .sort((a, b) => a.chapter - b.chapter);

        if (chapters.length === 0) return null;

        const cleanName = bookName.trim();
        return {
          abbrev: normalizeText(cleanName).replace(/\s+/g, '').slice(0, 4) || `b${bookIdx + 1}`,
          name: cleanName,
          testament: inferTestament(cleanName, bookIdx),
          chapters,
        };
      })
      .filter((b): b is BibleBook => b !== null);

    if (books.length === 0) return null;

    const abbreviation = data.abreviatura?.trim() || 'RV1960';
    const versionName = data.version?.trim() || 'Reina-Valera 1960';
    const totalVerses =
      typeof data.total_versiculos === 'number' && data.total_versiculos > 0
        ? data.total_versiculos
        : countedVerses;

    return {
      version: abbreviation,
      abbreviation,
      church: data.iglesia?.trim() || undefined,
      totalVerses,
      name: versionName,
      isSample: false,
      source,
      fileName,
      loadedAt: Date.now(),
      books,
    };
  }

  // Caso 2: Formato nativo BibleDataset
  if (
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    Array.isArray((raw as BibleDataset).books)
  ) {
    const candidate = raw as BibleDataset;
    const validBooks = candidate.books.filter(
      (b) => b && typeof b.name === 'string' && Array.isArray(b.chapters)
    );
    if (validBooks.length === 0) return null;

    let counted = 0;
    const normalizedBooks: BibleBook[] = validBooks.map((book, idx) => {
      const chapters = book.chapters.map((ch, chIdx) => {
        if (Array.isArray(ch)) {
          const verses = ch.map((v, vIdx) => {
            counted += 1;
            return { verse: vIdx + 1, text: String(v) };
          });
          return { chapter: chIdx + 1, verses };
        }
        counted += ch.verses?.length ?? 0;
        return ch;
      });

      return {
        abbrev: book.abbrev || normalizeText(book.name).replace(/\s+/g, '').slice(0, 4),
        name: book.name,
        testament:
          book.testament === 'AT' || book.testament === 'NT'
            ? book.testament
            : inferTestament(book.name, idx),
        chapters,
      };
    });

    return {
      version: candidate.version || 'RV1960',
      abbreviation: candidate.abbreviation || candidate.version || 'RV1960',
      church: candidate.church,
      totalVerses: candidate.totalVerses ?? counted,
      name: candidate.name || 'Biblia Importada (RV1960)',
      isSample: false,
      source,
      books: normalizedBooks,
    };
  }

  // Caso 3: Formato de arreglo directo estilo open-source RV1960 [{ abbrev, name, chapters: string[][] }]
  if (Array.isArray(raw)) {
    let counted = 0;
    const books: BibleBook[] = raw
      .filter(
        (b) =>
          b &&
          (typeof b.name === 'string' || typeof b.abbrev === 'string') &&
          Array.isArray(b.chapters)
      )
      .map((b, bookIdx) => ({
        abbrev: String(b.abbrev || `b${bookIdx + 1}`),
        name: String(b.name || b.abbrev || `Libro ${bookIdx + 1}`),
        testament: inferTestament(String(b.name || ''), bookIdx),
        chapters: b.chapters.map((ch: unknown, chIdx: number) => ({
          chapter: chIdx + 1,
          verses: Array.isArray(ch)
            ? ch.map((verseText, vIdx) => {
                counted += 1;
                return {
                  verse: vIdx + 1,
                  text:
                    typeof verseText === 'string'
                      ? verseText
                      : String((verseText as { text?: string })?.text ?? ''),
                };
              })
            : [],
        })),
      }));

    if (books.length === 0) return null;

    return {
      version: 'RV1960',
      abbreviation: 'RV1960',
      totalVerses: counted,
      name: `Biblia RV1960 (${books.length} libros)`,
      isSample: false,
      source,
      books,
    };
  }

  return null;
}

/** Carga `/rv1960.json` desde `public/` sin caché agresivo para detectar reemplazos del usuario */
export async function fetchPublicRv1960(): Promise<BibleDataset | null> {
  try {
    const response = await fetch('/rv1960.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    return parseBibleJson(json, 'fetch');
  } catch {
    return null;
  }
}
