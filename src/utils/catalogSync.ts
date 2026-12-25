import { parseBibleJson } from '../data/rv1960Sample';
import { parseSongbooksJson } from '../data/songbookSample';
import type { BibleDataset, SongbookDataset } from '../types';

export interface CatalogMeta {
  bibleVersion: string | null;
  songsVersion: string | null;
  bibleSize: number;
  songsSize: number;
  bibleAvailable: boolean;
  songsAvailable: boolean;
  updatedAt: number;
}

export interface CachedCatalogEntry<T> {
  key: 'biblia' | 'cancioneros';
  version: string;
  size: number;
  updatedAt: number;
  dataset: T;
}

export interface CatalogSyncResult {
  meta: CatalogMeta | null;
  bible: BibleDataset | null;
  songbooks: SongbookDataset | null;
  bibleVersion: string | null;
  songsVersion: string | null;
  bibleDownloaded: boolean;
  songsDownloaded: boolean;
  fromCache: boolean;
}

const CATALOG_DB_NAME = 'tfv_lan_catalog_cache_v1';
const CATALOG_STORE_NAME = 'catalogs';
const CATALOG_DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openCatalogDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(CATALOG_DB_NAME, CATALOG_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CATALOG_STORE_NAME)) {
        db.createObjectStore(CATALOG_STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error abriendo caché IndexedDB'));
  });
  return dbPromise;
}

async function readCachedEntry<T>(
  key: 'biblia' | 'cancioneros'
): Promise<CachedCatalogEntry<T> | null> {
  try {
    const db = await openCatalogDb();
    return await new Promise<CachedCatalogEntry<T> | null>((resolve, reject) => {
      const tx = db.transaction(CATALOG_STORE_NAME, 'readonly');
      const req = tx.objectStore(CATALOG_STORE_NAME).get(key);
      req.onsuccess = () =>
        resolve((req.result as CachedCatalogEntry<T> | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeCachedEntry<T>(entry: CachedCatalogEntry<T>): Promise<void> {
  try {
    const db = await openCatalogDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CATALOG_STORE_NAME, 'readwrite');
      tx.objectStore(CATALOG_STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Si IndexedDB está bloqueado en modo privado, continúa en memoria
  }
}

export async function fetchCatalogMeta(): Promise<CatalogMeta | null> {
  try {
    const res = await fetch('/api/catalog/meta', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as CatalogMeta;
  } catch {
    return null;
  }
}

/**
 * Carga inmediatamente la Biblia y los Cancioneros desde IndexedDB local del dispositivo
 * sin realizar peticiones de red.
 */
export async function loadCachedCatalogs(): Promise<{
  bible: BibleDataset | null;
  songbooks: SongbookDataset | null;
  bibleVersion: string | null;
  songsVersion: string | null;
}> {
  const [cachedBible, cachedSongs] = await Promise.all([
    readCachedEntry<BibleDataset>('biblia'),
    readCachedEntry<SongbookDataset>('cancioneros'),
  ]);
  return {
    bible: cachedBible?.dataset ?? null,
    songbooks: cachedSongs?.dataset ?? null,
    bibleVersion: cachedBible?.version ?? null,
    songsVersion: cachedSongs?.version ?? null,
  };
}

/**
 * Sincronización inteligente con caché IndexedDB:
 * 1. Consulta GET /api/catalog/meta
 * 2. Compara bibleVersion y songsVersion contra lo guardado localmente en IndexedDB
 * 3. Solo descarga /api/catalog/biblia o /api/catalog/cancioneros si no existe o si cambió la versión.
 */
export async function syncCatalogsFromServer(options?: {
  force?: boolean;
  only?: 'biblia' | 'cancioneros';
}): Promise<CatalogSyncResult> {
  const force = Boolean(options?.force);
  const only = options?.only;

  const [cachedBible, cachedSongs, meta] = await Promise.all([
    readCachedEntry<BibleDataset>('biblia'),
    readCachedEntry<SongbookDataset>('cancioneros'),
    fetchCatalogMeta(),
  ]);

  let bible: BibleDataset | null = cachedBible?.dataset ?? null;
  let songbooks: SongbookDataset | null = cachedSongs?.dataset ?? null;
  let bibleVersion: string | null = cachedBible?.version ?? null;
  let songsVersion: string | null = cachedSongs?.version ?? null;
  let bibleDownloaded = false;
  let songsDownloaded = false;

  if (!meta) {
    return {
      meta: null,
      bible,
      songbooks,
      bibleVersion,
      songsVersion,
      bibleDownloaded: false,
      songsDownloaded: false,
      fromCache: Boolean(bible || songbooks),
    };
  }

  const shouldFetchBible =
    (!only || only === 'biblia') &&
    meta.bibleAvailable &&
    Boolean(meta.bibleVersion) &&
    (force || !bible || bibleVersion !== meta.bibleVersion);

  const shouldFetchSongs =
    (!only || only === 'cancioneros') &&
    meta.songsAvailable &&
    Boolean(meta.songsVersion) &&
    (force || !songbooks || songsVersion !== meta.songsVersion);

  await Promise.all([
    shouldFetchBible
      ? (async () => {
          try {
            const res = await fetch('/api/catalog/biblia', { cache: 'no-store' });
            if (!res.ok) return;
            const raw: unknown = await res.json();
            const parsed = parseBibleJson(raw, 'fetch', 'rv1960.json');
            if (parsed) {
              bible = parsed;
              bibleVersion = meta.bibleVersion;
              bibleDownloaded = true;
              await writeCachedEntry<BibleDataset>({
                key: 'biblia',
                version: meta.bibleVersion || String(Date.now()),
                size: meta.bibleSize,
                updatedAt: Date.now(),
                dataset: parsed,
              });
            }
          } catch {
            // Conservar copia en caché si falla la red
          }
        })()
      : Promise.resolve(),

    shouldFetchSongs
      ? (async () => {
          try {
            const res = await fetch('/api/catalog/cancioneros', { cache: 'no-store' });
            if (!res.ok) return;
            const raw: unknown = await res.json();
            const parsed = parseSongbooksJson(raw, 'cancioneros_fe_viva.json');
            if (parsed) {
              songbooks = parsed;
              songsVersion = meta.songsVersion;
              songsDownloaded = true;
              await writeCachedEntry<SongbookDataset>({
                key: 'cancioneros',
                version: meta.songsVersion || String(Date.now()),
                size: meta.songsSize,
                updatedAt: Date.now(),
                dataset: parsed,
              });
            }
          } catch {
            // Conservar copia en caché si falla la red
          }
        })()
      : Promise.resolve(),
  ]);

  return {
    meta,
    bible,
    songbooks,
    bibleVersion,
    songsVersion,
    bibleDownloaded,
    songsDownloaded,
    fromCache: !bibleDownloaded && !songsDownloaded && Boolean(bible || songbooks),
  };
}

/**
 * Serializa BibleDataset al formato canónico compatible con datos_maestros/rv1960.json
 */
export function serializeBibleDatasetForServer(dataset: BibleDataset): Record<string, unknown> {
  const libros: Record<string, Record<string, Record<string, string>>> = {};
  let totalVerses = 0;

  for (const book of dataset.books) {
    const chMap: Record<string, Record<string, string>> = {};
    for (const ch of book.chapters) {
      const vMap: Record<string, string> = {};
      for (const v of ch.verses) {
        vMap[String(v.verse)] = v.text;
        totalVerses += 1;
      }
      chMap[String(ch.chapter)] = vMap;
    }
    libros[book.name] = chMap;
  }

  return {
    version: dataset.name || 'Reina-Valera 1960',
    abreviatura: dataset.abbreviation || dataset.version || 'RV1960',
    iglesia: dataset.church || 'Tabernáculo Fe Viva',
    total_versiculos: dataset.totalVerses ?? totalVerses,
    libros,
  };
}

/**
 * Serializa SongbookDataset al formato canónico compatible con datos_maestros/cancioneros_fe_viva.json
 */
export function serializeSongbookDatasetForServer(dataset: SongbookDataset): Record<string, unknown> {
  return {
    iglesia: dataset.iglesia || 'Tabernáculo Fe Viva',
    version: dataset.version || '4.0.2',
    cancioneros: dataset.cancioneros.map((book) => ({
      id: book.id,
      nombre: book.nombre,
      archivo_origen: book.archivo_origen,
      total_canciones: book.canciones.length,
      canciones: book.canciones.map((s) => ({
        id: s.id,
        numero: s.numero,
        titulo: s.titulo,
        autor: s.autor,
        estrofas: s.estrofas,
      })),
    })),
  };
}

/**
 * Sube un catálogo importado en el PC al servidor central (datos_maestros/)
 * para que celulares y tablets reciban el evento CATALOG_UPDATED y se actualicen solos.
 */
export async function uploadCatalogToServer(
  kind: 'biblia' | 'cancioneros',
  dataset: BibleDataset | SongbookDataset
): Promise<{ ok: boolean; meta?: CatalogMeta; error?: string }> {
  try {
    const body =
      kind === 'biblia'
        ? serializeBibleDatasetForServer(dataset as BibleDataset)
        : serializeSongbookDatasetForServer(dataset as SongbookDataset);

    const res = await fetch(`/api/catalog/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; meta?: CatalogMeta; error?: string }
      | null;

    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP_${res.status}` };
    }

    // Guardar también en el caché local del PC con la versión oficial devuelta por el servidor
    if (data.meta) {
      const version =
        kind === 'biblia' ? data.meta.bibleVersion : data.meta.songsVersion;
      const size = kind === 'biblia' ? data.meta.bibleSize : data.meta.songsSize;
      if (version) {
        await writeCachedEntry({
          key: kind,
          version,
          size,
          updatedAt: Date.now(),
          dataset,
        });
      }
    }

    return { ok: true, meta: data.meta };
  } catch {
    return { ok: false, error: 'NETWORK_ERROR' };
  }
}
