import type { BibleDataset, SongbookDataset, StorageBackend } from '../types';

/**
 * Almacenamiento híbrido localStorage + IndexedDB para datos JSON grandes
 * (como la Biblia RV1960 completa o cancioneros extensos).
 * - Si el JSON cabe cómodamente (<= 1.8 MB), usa localStorage.
 * - Si supera el límite o localStorage lanza QuotaExceededError, usa IndexedDB automáticamente.
 */

const DB_NAME = 'tfv_json_datasets_v1';
const STORE_NAME = 'datasets';
const DB_VERSION = 1;

const LOCAL_STORAGE_THRESHOLD_CHARS = 1_800_000;

export const DATASET_KEYS = {
  bible: 'tfv_dataset_bible_rv1960_v2',
  secondBible: 'tfv_dataset_second_bible_v2',
  songbooks: 'tfv_dataset_songbooks_v2',
} as const;

type DatasetKey = keyof typeof DATASET_KEYS;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatasetsDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir IndexedDB'));
  });

  return dbPromise;
}

async function idbPut<T>(key: string, value: T): Promise<void> {
  const db = await openDatasetsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ key, value, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error guardando en IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatasetsDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const record = req.result as { key: string; value: T } | undefined;
        resolve(record?.value ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDatasetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignorar errores al limpiar
  }
}

async function saveDatasetInternal<T extends { storageBackend?: StorageBackend }>(
  slot: DatasetKey,
  data: T
): Promise<StorageBackend> {
  const storageKey = DATASET_KEYS[slot];
  let serialized = '';

  try {
    serialized = JSON.stringify(data);
  } catch {
    return 'memory';
  }

  // Si es pequeño, intentamos localStorage primero
  if (serialized.length <= LOCAL_STORAGE_THRESHOLD_CHARS) {
    try {
      const withBackend = { ...data, storageBackend: 'localStorage' as const };
      window.localStorage.setItem(storageKey, JSON.stringify(withBackend));
      // Limpiamos posible copia antigua en IndexedDB
      await idbDelete(storageKey);
      return 'localStorage';
    } catch {
      // Si falla por cuota, caemos a IndexedDB abajo
    }
  }

  // Guardar en IndexedDB para archivos grandes
  try {
    const withBackend = { ...data, storageBackend: 'indexedDB' as const };
    await idbPut(storageKey, withBackend);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignorar
    }
    return 'indexedDB';
  } catch {
    return 'memory';
  }
}

async function loadDatasetInternal<T>(slot: DatasetKey): Promise<T | null> {
  const storageKey = DATASET_KEYS[slot];

  // 1. Revisar localStorage primero
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      if (parsed) return parsed;
    }
  } catch {
    // Continuar a IndexedDB
  }

  // 2. Revisar IndexedDB (archivos grandes)
  const fromIdb = await idbGet<T>(storageKey);
  return fromIdb;
}

export async function saveBibleDatasetHybrid(dataset: BibleDataset): Promise<BibleDataset> {
  const backend = await saveDatasetInternal('bible', dataset);
  return { ...dataset, storageBackend: backend };
}

export async function loadBibleDatasetHybrid(): Promise<BibleDataset | null> {
  const loaded = await loadDatasetInternal<BibleDataset>('bible');
  if (!loaded || !Array.isArray(loaded.books) || loaded.books.length === 0) {
    return null;
  }
  return loaded;
}

export async function clearBibleDatasetHybrid(): Promise<void> {
  try {
    window.localStorage.removeItem(DATASET_KEYS.bible);
  } catch {
    // Ignorar
  }
  await idbDelete(DATASET_KEYS.bible);
}

export async function saveSongbookDatasetHybrid(
  dataset: SongbookDataset
): Promise<SongbookDataset> {
  const backend = await saveDatasetInternal('songbooks', dataset);
  return { ...dataset, storageBackend: backend };
}

export async function loadSongbookDatasetHybrid(): Promise<SongbookDataset | null> {
  const loaded = await loadDatasetInternal<SongbookDataset>('songbooks');
  if (!loaded || !Array.isArray(loaded.cancioneros) || loaded.cancioneros.length === 0) {
    return null;
  }
  return loaded;
}

export async function clearSongbookDatasetHybrid(): Promise<void> {
  try {
    window.localStorage.removeItem(DATASET_KEYS.songbooks);
  } catch {
    // Ignorar
  }
  await idbDelete(DATASET_KEYS.songbooks);
}

export async function saveSecondBibleDatasetHybrid(dataset: BibleDataset): Promise<BibleDataset> {
  const backend = await saveDatasetInternal('secondBible', dataset);
  return { ...dataset, storageBackend: backend };
}

export async function loadSecondBibleDatasetHybrid(): Promise<BibleDataset | null> {
  const loaded = await loadDatasetInternal<BibleDataset>('secondBible');
  if (!loaded || !Array.isArray(loaded.books) || loaded.books.length === 0) {
    return null;
  }
  return loaded;
}

export async function clearSecondBibleDatasetHybrid(): Promise<void> {
  try {
    window.localStorage.removeItem(DATASET_KEYS.secondBible);
  } catch {
    // Ignorar
  }
  await idbDelete(DATASET_KEYS.secondBible);
}

