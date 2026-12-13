import type { Songbook, SongbookDataset, SongItem } from '../types';
import { generateId } from '../utils/format';

interface RawSong {
  id?: string | number;
  numero?: number | string;
  titulo?: string;
  autor?: string;
  estrofas?: unknown;
}

interface RawSongbook {
  id?: string | number;
  nombre?: string;
  archivo_origen?: string;
  total_canciones?: number;
  canciones?: RawSong[];
}

interface RawSongbookDataset {
  iglesia?: string;
  version?: string;
  cancioneros?: RawSongbook[];
}

/**
 * Valida y normaliza un archivo JSON de cancioneros con la estructura:
 * {
 *   "iglesia": "...",
 *   "version": "...",
 *   "cancioneros": [
 *     {
 *       "id": "...",
 *       "nombre": "...",
 *       "archivo_origen": "...",
 *       "total_canciones": 120,
 *       "canciones": [
 *         { "id": "...", "numero": 1, "titulo": "...", "autor": "...", "estrofas": ["..."] }
 *       ]
 *     }
 *   ]
 * }
 */
export function parseSongbooksJson(raw: unknown, fileName?: string): SongbookDataset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const candidate = raw as RawSongbookDataset;
  if (!Array.isArray(candidate.cancioneros) || candidate.cancioneros.length === 0) {
    return null;
  }

  let totalSongs = 0;

  const cancioneros: Songbook[] = candidate.cancioneros
    .map((rawBook, bookIdx): Songbook | null => {
      if (!rawBook || typeof rawBook !== 'object') return null;

      const rawSongs = Array.isArray(rawBook.canciones) ? rawBook.canciones : [];
      const canciones: SongItem[] = rawSongs
        .filter((s): s is RawSong => Boolean(s && typeof s === 'object'))
        .map((s, songIdx) => {
          const estrofas = Array.isArray(s.estrofas)
            ? s.estrofas
                .map((e) => (typeof e === 'string' ? e.trim() : String(e ?? '').trim()))
                .filter(Boolean)
            : [];

          return {
            id: s.id !== undefined ? String(s.id) : generateId(`song-${bookIdx}-${songIdx}`),
            numero: s.numero !== undefined && s.numero !== null ? s.numero : songIdx + 1,
            titulo: typeof s.titulo === 'string' && s.titulo.trim() ? s.titulo.trim() : `Canción ${songIdx + 1}`,
            autor: typeof s.autor === 'string' && s.autor.trim() ? s.autor.trim() : undefined,
            estrofas,
          };
        });

      totalSongs += canciones.length;

      return {
        id: rawBook.id !== undefined ? String(rawBook.id) : `cb-${bookIdx + 1}`,
        nombre:
          typeof rawBook.nombre === 'string' && rawBook.nombre.trim()
            ? rawBook.nombre.trim()
            : `Cancionero ${bookIdx + 1}`,
        archivo_origen:
          typeof rawBook.archivo_origen === 'string' ? rawBook.archivo_origen : undefined,
        total_canciones:
          typeof rawBook.total_canciones === 'number' ? rawBook.total_canciones : canciones.length,
        canciones,
      };
    })
    .filter((b): b is Songbook => b !== null);

  if (cancioneros.length === 0) return null;

  return {
    iglesia: typeof candidate.iglesia === 'string' ? candidate.iglesia.trim() : undefined,
    version: typeof candidate.version === 'string' ? candidate.version.trim() : undefined,
    cancioneros,
    totalSongs,
    fileName,
    loadedAt: Date.now(),
    isSample: false,
  };
}

/** Muestra rápida opcional (solo se carga cuando el usuario pulsa "Cargar muestra rápida") */
export const SONGBOOKS_SAMPLE: SongbookDataset = {
  iglesia: 'Tabernáculo Fe Viva',
  version: 'Muestra rápida',
  fileName: 'muestra-cancioneros.json',
  loadedAt: Date.now(),
  isSample: true,
  totalSongs: 3,
  cancioneros: [
    {
      id: 'himnario-muestra',
      nombre: 'Himnario de Fe',
      archivo_origen: 'muestra-himnario.json',
      total_canciones: 2,
      canciones: [
        {
          id: 'himno-1',
          numero: 1,
          titulo: 'Grande es Tu Fidelidad',
          autor: 'Thomas Chisholm',
          estrofas: [
            'Oh Dios eterno, Tu misericordia\nni una sombra de duda tendrá;\nTu compasión y bondad nunca fallan\ny por los siglos el mismo serás.',
            '¡Oh, Tu fidelidad! ¡Oh, Tu fidelidad!\nCada momento la veo en mí.\nNada me falta, pues todo provees,\n¡grande, Señor, es Tu fidelidad!',
            'La noche oscura, el sol y la luna,\nlas estaciones del año también,\nunen su canto cual fieles criaturas,\nporque eres bueno, por siempre eres fiel.',
          ],
        },
        {
          id: 'himno-2',
          numero: 2,
          titulo: 'Cuán Grande es Él',
          autor: 'Carl Boberg',
          estrofas: [
            'Señor, mi Dios, al contemplar los cielos,\nel firmamento y las estrellas mil,\nal oír Tu voz en los potentes truenos\ny ver brillar el sol en su cenit:',
            'Mi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!\nMi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!',
          ],
        },
      ],
    },
    {
      id: 'corario-muestra',
      nombre: 'Coros de Adoración',
      archivo_origen: 'muestra-coros.json',
      total_canciones: 1,
      canciones: [
        {
          id: 'coro-1',
          numero: 12,
          titulo: 'Renuévame',
          autor: 'Marcos Witt',
          estrofas: [
            'Renuévame, Señor Jesús,\nya no quiero ser igual.\nRenuévame, Señor Jesús,\npon en mí Tu corazón.',
            'Porque todo lo que hay dentro de mí\nnecesita ser cambiado, Señor;\nporque todo lo que hay dentro de mi corazón\nnecesita más de Ti.',
          ],
        },
      ],
    },
  ],
};
