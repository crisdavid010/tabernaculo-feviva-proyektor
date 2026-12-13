import { Archive, BookOpen, Database, Download, Music, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { parseBibleJson } from '../data/rv1960Sample';
import { parseSongbooksJson } from '../data/songbookSample';
import type { BibleDataset, SongbookDataset } from '../types';

interface DataManagerModalProps {
  bible: BibleDataset | null;
  songbooks: SongbookDataset | null;
  rundownCount?: number;
  presentationsCount?: number;
  customBackgroundsCount?: number;
  onImportBible: (dataset: BibleDataset) => Promise<void>;
  onClearBible: () => Promise<void>;
  onImportSongbooks: (dataset: SongbookDataset) => Promise<void>;
  onClearSongbooks: () => Promise<void>;
  onLoadQuickSample: () => Promise<void>;
  onExportFullBackup?: () => void;
  onRestoreFullBackup?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

const STORAGE_LABELS: Record<string, string> = {
  localStorage: 'Guardado en localStorage',
  indexedDB: 'Guardado en IndexedDB (archivo grande)',
  memory: 'Solo en esta sesión',
};

function formatLoadedTime(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('es', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DataManagerModal({
  bible,
  songbooks,
  rundownCount = 0,
  presentationsCount = 0,
  customBackgroundsCount = 0,
  onImportBible,
  onClearBible,
  onImportSongbooks,
  onClearSongbooks,
  onLoadQuickSample,
  onExportFullBackup,
  onRestoreFullBackup,
  onClose,
}: DataManagerModalProps) {
  const bibleInputRef = useRef<HTMLInputElement>(null);
  const songbookInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [busySlot, setBusySlot] = useState<'bible' | 'songbooks' | 'sample' | 'backup' | null>(null);
  const [bibleFeedback, setBibleFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [songbookFeedback, setSongbookFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleBibleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusySlot('bible');
    setBibleFeedback(null);
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const parsed = parseBibleJson(raw, 'import', file.name);
      if (!parsed) {
        setBibleFeedback({
          type: 'error',
          text: 'Formato no válido. Usa { version, abreviatura, iglesia, total_versiculos, libros: { [Libro]: { [Capítulo]: { [Versículo]: "Texto" } } } }.',
        });
        return;
      }
      await onImportBible(parsed);
      setBibleFeedback({
        type: 'success',
        text: `Importada: ${file.name} (${parsed.books.length} libros · ${(parsed.totalVerses ?? 0).toLocaleString('es')} versículos).`,
      });
    } catch {
      setBibleFeedback({
        type: 'error',
        text: 'No se pudo leer el archivo JSON de la Biblia. Verifica que esté bien formado.',
      });
    } finally {
      setBusySlot(null);
    }
  };

  const handleSongbookFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusySlot('songbooks');
    setSongbookFeedback(null);
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const parsed = parseSongbooksJson(raw, file.name);
      if (!parsed) {
        setSongbookFeedback({
          type: 'error',
          text: 'Formato no válido. Usa { iglesia, version, cancioneros: [{ id, nombre, archivo_origen, total_canciones, canciones: [{ id, numero, titulo, autor, estrofas: [] }] }] }.',
        });
        return;
      }
      await onImportSongbooks(parsed);
      setSongbookFeedback({
        type: 'success',
        text: `Importados: ${file.name} (${parsed.cancioneros.length} cancioneros · ${parsed.totalSongs.toLocaleString('es')} canciones).`,
      });
    } catch {
      setSongbookFeedback({
        type: 'error',
        text: 'No se pudo leer el archivo JSON de cancioneros. Verifica que esté bien formado.',
      });
    } finally {
      setBusySlot(null);
    }
  };

  const handleLoadSample = async () => {
    setBusySlot('sample');
    setBibleFeedback(null);
    setSongbookFeedback(null);
    try {
      await onLoadQuickSample();
      setBibleFeedback({
        type: 'success',
        text: 'Muestra rápida RV1960 cargada para pruebas.',
      });
      setSongbookFeedback({
        type: 'success',
        text: 'Muestra rápida de cancioneros cargada para pruebas.',
      });
    } finally {
      setBusySlot(null);
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onRestoreFullBackup) return;

    setBusySlot('backup');
    setBackupFeedback(null);
    try {
      const result = await onRestoreFullBackup(file);
      setBackupFeedback({
        type: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } finally {
      setBusySlot(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-manager-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#13151b] border border-[#d4af37]/30 rounded-[2px] shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-6 py-4 bg-[#0c0d11] border-b border-[rgba(245,246,248,0.08)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Database className="w-5 h-5 text-[#d4af37] shrink-0" />
            <div className="min-w-0">
              <h2 id="data-manager-title" className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-[0.06em] text-[#f5f6f8]">
                Datos / Importar JSON
              </h2>
              <p className="text-xs text-[#c8ccd6]">
                Gestiona la Biblia RV1960 y tus Cancioneros directamente desde el navegador (con soporte para archivos grandes en IndexedDB).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestor de datos"
            className="p-2 text-[#c8ccd6] hover:text-white rounded-[2px] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Tarjeta 1: Biblia RV1960 */}
          <section className="p-5 rounded-[2px] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#d4af37]">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Biblia RV1960 (.json)</span>
                </div>
                {bible ? (
                  <div className="text-xs text-[#e6e8ed] space-y-0.5 tabular-nums">
                    <p className="font-medium text-white">
                      {bible.fileName || bible.name}
                      {bible.isSample ? ' (muestra)' : ''}
                    </p>
                    <p className="text-[#c8ccd6]">
                      {bible.books.length} {bible.books.length === 1 ? 'libro' : 'libros'}
                      {typeof bible.totalVerses === 'number' && bible.totalVerses > 0
                        ? ` · ${bible.totalVerses.toLocaleString('es')} versículos`
                        : ''}
                      {bible.church ? ` · ${bible.church}` : ''}
                    </p>
                    <p className="text-[11px] text-[#828795]">
                      {STORAGE_LABELS[bible.storageBackend ?? 'memory']}
                      {bible.loadedAt ? ` · ${formatLoadedTime(bible.loadedAt)}` : ''}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#828795]">
                    Sin Biblia cargada. Selecciona tu archivo RV1960 (.json) para habilitar búsquedas y proyección bíblica.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busySlot !== null}
                  onClick={() => bibleInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {busySlot === 'bible'
                      ? 'Cargando...'
                      : bible
                        ? 'Reemplazar .json'
                        : 'Importar .json'}
                  </span>
                </button>
                {bible && (
                  <button
                    type="button"
                    disabled={busySlot !== null}
                    onClick={async () => {
                      await onClearBible();
                      setBibleFeedback({ type: 'success', text: 'Datos bíblicos eliminados.' });
                    }}
                    title="Limpiar Biblia cargada"
                    aria-label="Limpiar Biblia cargada"
                    className="p-2 text-[#c8ccd6] hover:text-red-400 bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <input
                ref={bibleInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleBibleFile}
                className="hidden"
              />
            </div>

            {bibleFeedback && (
              <div
                className={`px-3.5 py-2 rounded-[2px] text-xs border ${
                  bibleFeedback.type === 'success'
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/50 border-red-500/40 text-red-200'
                }`}
              >
                {bibleFeedback.text}
              </div>
            )}

            <p className="text-[11px] font-[family-name:var(--font-mono)] text-[#828795] bg-[#13151b]/70 px-3 py-2 rounded-[2px] overflow-x-auto whitespace-nowrap">
              {`{ version, abreviatura, iglesia, total_versiculos, libros: { [Libro]: { [Cap]: { [Vers]: "Texto" } } } }`}
            </p>
          </section>

          {/* Tarjeta 2: Cancioneros */}
          <section className="p-5 rounded-[2px] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#d4af37]">
                  <Music className="w-4 h-4 shrink-0" />
                  <span>Cancioneros (.json)</span>
                </div>
                {songbooks ? (
                  <div className="text-xs text-[#e6e8ed] space-y-0.5 tabular-nums">
                    <p className="font-medium text-white">
                      {songbooks.fileName || 'Cancioneros importados'}
                      {songbooks.isSample ? ' (muestra)' : ''}
                    </p>
                    <p className="text-[#c8ccd6]">
                      {songbooks.cancioneros.length}{' '}
                      {songbooks.cancioneros.length === 1 ? 'cancionero' : 'cancioneros'} ·{' '}
                      {songbooks.totalSongs.toLocaleString('es')} canciones
                      {songbooks.iglesia ? ` · ${songbooks.iglesia}` : ''}
                    </p>
                    <p className="text-[11px] text-[#828795]">
                      {STORAGE_LABELS[songbooks.storageBackend ?? 'memory']}
                      {songbooks.loadedAt ? ` · ${formatLoadedTime(songbooks.loadedAt)}` : ''}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#828795]">
                    Sin cancioneros cargados. Importa tu archivo de himnarios y coros (.json) para navegar estrofa a estrofa.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busySlot !== null}
                  onClick={() => songbookInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {busySlot === 'songbooks'
                      ? 'Cargando...'
                      : songbooks
                        ? 'Reemplazar .json'
                        : 'Importar .json'}
                  </span>
                </button>
                {songbooks && (
                  <button
                    type="button"
                    disabled={busySlot !== null}
                    onClick={async () => {
                      await onClearSongbooks();
                      setSongbookFeedback({
                        type: 'success',
                        text: 'Cancioneros eliminados.',
                      });
                    }}
                    title="Limpiar cancioneros cargados"
                    aria-label="Limpiar cancioneros cargados"
                    className="p-2 text-[#c8ccd6] hover:text-red-400 bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <input
                ref={songbookInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleSongbookFile}
                className="hidden"
              />
            </div>

            {songbookFeedback && (
              <div
                className={`px-3.5 py-2 rounded-[2px] text-xs border ${
                  songbookFeedback.type === 'success'
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/50 border-red-500/40 text-red-200'
                }`}
              >
                {songbookFeedback.text}
              </div>
            )}

            <p className="text-[11px] font-[family-name:var(--font-mono)] text-[#828795] bg-[#13151b]/70 px-3 py-2 rounded-[2px] overflow-x-auto whitespace-nowrap">
              {`{ iglesia, version, cancioneros: [{ id, nombre, archivo_origen, total_canciones, canciones: [{ id, numero, titulo, autor, estrofas: [] }] }] }`}
            </p>
          </section>

          {/* Tarjeta 3: Respaldo y Restauración Completa */}
          {(onExportFullBackup || onRestoreFullBackup) && (
            <section className="p-5 rounded-[2px] bg-[#0c0d11] border border-[#d4af37]/35 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#d4af37]">
                    <Archive className="w-4 h-4 shrink-0" />
                    <span>Respaldo Completo de la App (.json)</span>
                  </div>
                  <p className="text-xs text-[#c8ccd6] leading-relaxed max-w-md">
                    Descarga o restaura en otro computador de la iglesia tu cola de servicio, ajustes visuales, avisos, presentaciones y referencias cargadas.
                  </p>
                  <p className="text-[11px] text-[#828795] tabular-nums pt-0.5">
                    {presentationsCount} presentaciones · {rundownCount} en cola · {customBackgroundsCount} fondos propios
                    {bible ? ' · Biblia incluida' : ''}
                    {songbooks ? ' · Cancioneros incluidos' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onExportFullBackup && (
                    <button
                      type="button"
                      disabled={busySlot !== null}
                      onClick={() => {
                        onExportFullBackup();
                        setBackupFeedback({
                          type: 'success',
                          text: 'Respaldo completo descargado correctamente (.json).',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exportar Respaldo Completo (.json)</span>
                    </button>
                  )}
                  {onRestoreFullBackup && (
                    <button
                      type="button"
                      disabled={busySlot !== null}
                      onClick={() => backupInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] disabled:opacity-50 rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>
                        {busySlot === 'backup' ? 'Restaurando...' : 'Restaurar Respaldo'}
                      </span>
                    </button>
                  )}
                </div>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreBackupFile}
                  className="hidden"
                />
              </div>

              {backupFeedback && (
                <div
                  className={`px-3.5 py-2 rounded-[2px] text-xs border ${
                    backupFeedback.type === 'success'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                      : 'bg-red-950/50 border-red-500/40 text-red-200'
                  }`}
                >
                  {backupFeedback.text}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Pie */}
        <div className="px-6 py-4 bg-[#0c0d11] border-t border-[rgba(245,246,248,0.08)] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busySlot !== null}
            onClick={handleLoadSample}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#d4af37] bg-[#13151b] hover:bg-[#191c24] border border-[#d4af37]/40 rounded-[2px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <span>
              {busySlot === 'sample' ? 'Cargando muestra...' : 'Cargar muestra rápida'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
