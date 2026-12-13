/**
 * Almacenamiento IndexedDB ligero para archivos locales de video e imágenes pesadas.
 * Permite que los videos y fondos cargados por el operador persistan entre recargas
 * y estén disponibles en la ventana secundaria de proyección (mismo origen).
 */

export const MEDIA_DB_NAME = 'tfv_media_store_v1';
export const MEDIA_STORE_NAME = 'media_blobs';
const DB_VERSION = 1;

interface StoredMediaRecord {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
const objectUrlCache = new Map<string, string>();
const dataUrlCache = new Map<string, string>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el recurso como data URL'));
    reader.readAsDataURL(blob);
  });
}

function openMediaDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este navegador'));
      return;
    }

    const request = indexedDB.open(MEDIA_DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Error abriendo IndexedDB'));
  });

  return dbPromise;
}

export async function saveMediaFile(id: string, file: File): Promise<string> {
  const db = await openMediaDb();
  const record: StoredMediaRecord = {
    id,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    blob: file,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el archivo multimedia'));
  });

  const existing = objectUrlCache.get(id);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  dataUrlCache.delete(id);
  const url = URL.createObjectURL(file);
  objectUrlCache.set(id, url);
  return url;
}

export async function getMediaObjectUrl(id: string): Promise<string | null> {
  const cached = objectUrlCache.get(id);
  if (cached) return cached;

  try {
    const db = await openMediaDb();
    const record = await new Promise<StoredMediaRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredMediaRecord | undefined);
      req.onerror = () => reject(req.error);
    });

    if (!record || !record.blob) return null;
    const url = URL.createObjectURL(record.blob);
    objectUrlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * Lee una imagen o página PDF desde IndexedDB como data URL para compartirla
 * de forma segura con la ventana externa del proyector sin depender de blob: URLs.
 */
export async function getMediaDataUrl(id: string): Promise<string | null> {
  const cached = dataUrlCache.get(id);
  if (cached) return cached;

  try {
    const blob = await getMediaBlob(id);
    if (!blob) return null;
    const dataUrl = await blobToDataUrl(blob);
    if (dataUrl) {
      dataUrlCache.set(id, dataUrl);
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveMediaBlob(
  id: string,
  blob: Blob,
  name: string,
  mimeType?: string
): Promise<string> {
  const db = await openMediaDb();
  const record: StoredMediaRecord = {
    id,
    name,
    mimeType: mimeType || blob.type || 'application/octet-stream',
    blob,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el recurso multimedia'));
  });

  const existing = objectUrlCache.get(id);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  dataUrlCache.delete(id);
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(id, url);
  return url;
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    const record = await new Promise<StoredMediaRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredMediaRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteMediaFile(id: string): Promise<void> {
  const cached = objectUrlCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(id);
  }
  dataUrlCache.delete(id);

  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      tx.objectStore(MEDIA_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Si falla el borrado en IndexedDB, no bloqueamos al usuario
  }
}
