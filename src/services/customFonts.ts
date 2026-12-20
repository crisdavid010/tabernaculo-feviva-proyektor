import type { CustomFontRecord, ProjectionFontCategory } from '../types';
import { deleteMediaFile, getMediaBlob, saveMediaBlob } from './mediaStore';

export const CUSTOM_FONTS_STORAGE_KEY = 'feviva_custom_fonts';

const loadedFontIds = new Set<string>();

function sanitizeFontLabel(fileName: string): string {
  const withoutExt = fileName.replace(/\.(ttf|otf|woff2?)$/i, '');
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Fuente Local';
}

function sanitizeFamilyName(id: string): string {
  return `TFVCustom_${id.replace(/[^a-zA-Z0-9]/g, '_')}`;
}

export function loadCustomFontRecords(): CustomFontRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_FONTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomFontRecord =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as CustomFontRecord).id === 'string' &&
            (item as CustomFontRecord).id.startsWith('custom:') &&
            typeof (item as CustomFontRecord).familyName === 'string' &&
            typeof (item as CustomFontRecord).mediaId === 'string'
        )
    );
  } catch {
    return [];
  }
}

export function saveCustomFontRecords(records: CustomFontRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignorar si localStorage no está disponible
  }
}

/**
 * Registra una fuente local en document.fonts usando la API nativa FontFace.
 * Funciona tanto en la consola del operador como en la ventana secundaria.
 */
export async function registerCustomFontFace(
  record: CustomFontRecord,
  sourceBuffer?: ArrayBuffer
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined') return false;
  if (loadedFontIds.has(record.id)) return true;

  try {
    let buffer = sourceBuffer;
    if (!buffer) {
      const blob = await getMediaBlob(record.mediaId);
      if (!blob) return false;
      buffer = await blob.arrayBuffer();
    }

    const face = new FontFace(record.familyName, buffer, {
      weight: '100 900',
      style: 'normal',
      display: 'swap',
    });
    const loaded = await face.load();
    document.fonts.add(loaded);
    loadedFontIds.add(record.id);
    return true;
  } catch {
    return false;
  }
}

export function isCustomFontRegistered(id: string): boolean {
  return loadedFontIds.has(id);
}

/**
 * Hidrata todas las fuentes locales almacenadas en IndexedDB al iniciar la app
 * o la ventana secundaria de proyección.
 */
export async function hydrateAllCustomFonts(): Promise<CustomFontRecord[]> {
  const records = loadCustomFontRecords();
  await Promise.all(records.map((rec) => registerCustomFontFace(rec)));
  return records;
}

/**
 * Importa un archivo de fuente (.ttf, .otf, .woff2), lo guarda en IndexedDB,
 * lo registra inmediatamente con FontFace y actualiza el catálogo local.
 */
export async function importLocalFontFile(
  file: File,
  category: ProjectionFontCategory = 'cancion',
  recommendedWeight = 600
): Promise<{ ok: true; record: CustomFontRecord; buffer: ArrayBuffer } | { ok: false; error: string }> {
  const lower = file.name.toLowerCase();
  if (!/\.(ttf|otf|woff2|woff)$/.test(lower)) {
    return {
      ok: false,
      error: 'Formato no soportado. Usa archivos .ttf, .otf o .woff2.',
    };
  }

  try {
    const buffer = await file.arrayBuffer();
    const uid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const id = `custom:${uid}` as const;
    const mediaId = `font:${uid}`;
    const record: CustomFontRecord = {
      id,
      label: sanitizeFontLabel(file.name),
      familyName: sanitizeFamilyName(uid),
      category,
      recommendedWeight,
      fileName: file.name,
      mediaId,
      createdAt: Date.now(),
    };

    // Validar que el navegador pueda decodificar el archivo antes de guardarlo
    const loadedOk = await registerCustomFontFace(record, buffer.slice(0));
    if (!loadedOk) {
      return {
        ok: false,
        error: 'El archivo de fuente no pudo cargarse. Verifica que no esté dañado.',
      };
    }

    await saveMediaBlob(mediaId, file, file.name, file.type || 'font/ttf');
    const existing = loadCustomFontRecords();
    saveCustomFontRecords([...existing, record]);

    return { ok: true, record, buffer };
  } catch {
    return {
      ok: false,
      error: 'Ocurrió un error al importar la fuente local.',
    };
  }
}

export async function removeCustomFontRecord(record: CustomFontRecord): Promise<CustomFontRecord[]> {
  const next = loadCustomFontRecords().filter((r) => r.id !== record.id);
  saveCustomFontRecords(next);
  loadedFontIds.delete(record.id);
  await deleteMediaFile(record.mediaId);
  return next;
}

export async function getCustomFontBuffer(mediaId: string): Promise<ArrayBuffer | null> {
  const blob = await getMediaBlob(mediaId);
  if (!blob) return null;
  try {
    return await blob.arrayBuffer();
  } catch {
    return null;
  }
}
