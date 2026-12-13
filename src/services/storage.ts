import {
  DEFAULT_COUNTDOWN,
  DEFAULT_SETTINGS,
  DEFAULT_TICKER,
  INITIAL_PRESENTATIONS,
  INITIAL_RUNDOWN,
  PRESET_BACKGROUNDS,
} from '../data/presets';
import type { BibleDataset, PersistedAppState, SongbookDataset } from '../types';

export const STORAGE_KEY = 'tfv_propresenter_state_v1';
export const BIBLE_STORAGE_KEY = 'tfv_propresenter_bible_v1';
export const CURRENT_STATE_VERSION = 1;

export function createInitialState(): PersistedAppState {
  const firstPres = INITIAL_PRESENTATIONS[0];
  return {
    version: CURRENT_STATE_VERSION,
    presentations: INITIAL_PRESENTATIONS,
    rundown: INITIAL_RUNDOWN,
    customBackgrounds: [],
    mediaAssets: [],
    settings: { ...DEFAULT_SETTINGS },
    ticker: { ...DEFAULT_TICKER },
    countdown: { ...DEFAULT_COUNTDOWN },
    live: {
      activePresentationId: firstPres.id,
      activeSlideIndex: 0,
      mode: 'normal',
      logoBackground: PRESET_BACKGROUNDS[2],
    },
    selectedPresentationId: firstPres.id,
    updatedAt: Date.now(),
  };
}

export function loadPersistedState(): PersistedAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const fallback = createInitialState();

    const presentations =
      Array.isArray(parsed.presentations) && parsed.presentations.length > 0
        ? parsed.presentations
        : fallback.presentations;

    const activePresId =
      parsed.live?.activePresentationId &&
      presentations.some((p) => p.id === parsed.live?.activePresentationId)
        ? parsed.live.activePresentationId
        : presentations[0].id;

    const selectedPresId =
      parsed.selectedPresentationId &&
      presentations.some((p) => p.id === parsed.selectedPresentationId)
        ? parsed.selectedPresentationId
        : activePresId;

    return {
      version: CURRENT_STATE_VERSION,
      presentations,
      rundown: Array.isArray(parsed.rundown) ? parsed.rundown : fallback.rundown,
      customBackgrounds: Array.isArray(parsed.customBackgrounds)
        ? parsed.customBackgrounds
        : [],
      mediaAssets: Array.isArray(parsed.mediaAssets) ? parsed.mediaAssets : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      ticker: {
        ...DEFAULT_TICKER,
        ...(parsed.ticker ?? {}),
      },
      countdown: {
        ...DEFAULT_COUNTDOWN,
        ...(parsed.countdown ?? {}),
      },
      live: {
        activePresentationId: activePresId,
        activeSlideIndex:
          typeof parsed.live?.activeSlideIndex === 'number' && parsed.live.activeSlideIndex >= 0
            ? parsed.live.activeSlideIndex
            : 0,
        mode: parsed.live?.mode ?? 'normal',
        logoBackground: parsed.live?.logoBackground ?? PRESET_BACKGROUNDS[2],
      },
      selectedPresentationId: selectedPresId,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createInitialState();
  }
}

export interface SaveResult {
  ok: boolean;
  quotaExceeded?: boolean;
}

export function savePersistedState(state: PersistedAppState): SaveResult {
  try {
    const serialized = JSON.stringify({
      ...state,
      updatedAt: Date.now(),
    });
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return { ok: false, quotaExceeded: isQuota };
  }
}

export function loadSavedBible(): BibleDataset | null {
  try {
    const raw = window.localStorage.getItem(BIBLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BibleDataset;
    if (!parsed || !Array.isArray(parsed.books)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBibleDataset(dataset: BibleDataset): SaveResult {
  try {
    window.localStorage.setItem(BIBLE_STORAGE_KEY, JSON.stringify(dataset));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return { ok: false, quotaExceeded: isQuota };
  }
}

export function clearSavedBible(): void {
  try {
    window.localStorage.removeItem(BIBLE_STORAGE_KEY);
  } catch {
    // Ignorar error de acceso a storage
  }
}

export interface FullBackupExtras {
  bible?: BibleDataset | null;
  songbooks?: SongbookDataset | null;
}

export interface ParsedFullBackup {
  state: PersistedAppState;
  bible: BibleDataset | null;
  songbooks: SongbookDataset | null;
  exportedAt?: string;
}

/** Genera y descarga un archivo JSON de respaldo completo (cola, ajustes, avisos, fondos y referencias cargadas) */
export function exportBackupJson(state: PersistedAppState, extras?: FullBackupExtras): void {
  const backup = {
    app: 'Tabernáculo Fe Viva - ProPresenter Web',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    data: state,
    references: {
      bible: extras?.bible
        ? {
            name: extras.bible.name,
            fileName: extras.bible.fileName,
            version: extras.bible.version,
            totalBooks: extras.bible.books.length,
            totalVerses: extras.bible.totalVerses ?? 0,
          }
        : null,
      songbooks: extras?.songbooks
        ? {
            fileName: extras.songbooks.fileName,
            iglesia: extras.songbooks.iglesia,
            version: extras.songbooks.version,
            totalSongbooks: extras.songbooks.cancioneros.length,
            totalSongs: extras.songbooks.totalSongs,
          }
        : null,
    },
    ...(extras?.bible ? { bibleDataset: extras.bible } : {}),
    ...(extras?.songbooks ? { songbookDataset: extras.songbooks } : {}),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `tabernaculo-fe-viva-respaldo-${dateStr}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Valida un respaldo JSON completo y devuelve estado + Biblia/Cancioneros si vienen incluidos */
export function parseFullBackupJson(rawText: string): ParsedFullBackup | null {
  try {
    const parsed = JSON.parse(rawText) as {
      data?: Partial<PersistedAppState>;
      exportedAt?: string;
      bibleDataset?: BibleDataset;
      songbookDataset?: SongbookDataset;
    } & Partial<PersistedAppState>;
    const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

    if (!Array.isArray(candidate.presentations) || candidate.presentations.length === 0) {
      return null;
    }

    const fallback = createInitialState();
    const firstId = candidate.presentations[0].id;

    const normalizedState: PersistedAppState = {
      version: CURRENT_STATE_VERSION,
      presentations: candidate.presentations,
      rundown: Array.isArray(candidate.rundown) ? candidate.rundown : fallback.rundown,
      customBackgrounds: Array.isArray(candidate.customBackgrounds)
        ? candidate.customBackgrounds
        : [],
      mediaAssets: Array.isArray(candidate.mediaAssets) ? candidate.mediaAssets : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(candidate.settings ?? {}),
      },
      ticker: {
        ...DEFAULT_TICKER,
        ...(candidate.ticker ?? {}),
      },
      countdown: {
        ...DEFAULT_COUNTDOWN,
        ...(candidate.countdown ?? {}),
      },
      live: {
        activePresentationId: candidate.live?.activePresentationId ?? firstId,
        activeSlideIndex: candidate.live?.activeSlideIndex ?? 0,
        mode: candidate.live?.mode ?? 'normal',
        logoBackground: candidate.live?.logoBackground ?? PRESET_BACKGROUNDS[2],
      },
      selectedPresentationId: candidate.selectedPresentationId ?? firstId,
      updatedAt: Date.now(),
    };

    const bible =
      parsed.bibleDataset && Array.isArray(parsed.bibleDataset.books)
        ? parsed.bibleDataset
        : null;
    const songbooks =
      parsed.songbookDataset && Array.isArray(parsed.songbookDataset.cancioneros)
        ? parsed.songbookDataset
        : null;

    return {
      state: normalizedState,
      bible,
      songbooks,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
    };
  } catch {
    return null;
  }
}

/** Valida un respaldo JSON importado y devuelve el estado normalizado */
export function parseBackupJson(rawText: string): PersistedAppState | null {
  return parseFullBackupJson(rawText)?.state ?? null;
}

/** Comprime un archivo de imagen local a Data URL razonable para poder guardarlo en localStorage */
export function readImageAsDataUrl(file: File, maxDimension = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const result = String(reader.result);
      // Si es SVG o ya es pequeño, lo usamos directo
      if (file.type === 'image/svg+xml' || result.length < 220_000) {
        resolve(result);
        return;
      }

      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outputMime, quality));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
