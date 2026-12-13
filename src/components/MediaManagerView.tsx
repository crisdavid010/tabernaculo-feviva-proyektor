import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Image as ImageIcon,
  ListPlus,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResolvedBackgroundUrl } from '../hooks/useMediaUrl';
import {
  deleteMediaFile,
  getMediaDataUrl,
  getMediaObjectUrl,
  saveMediaFile,
} from '../services/mediaStore';
import type {
  AudioPlaybackState,
  MediaAsset,
  MediaAssetKind,
  NextPreviewInfo,
  RundownItem,
  SlideBackground,
  VideoPlaybackState,
} from '../types';
import { formatTimeMMSS, generateId } from '../utils/format';
import {
  createImageThumbnail,
  probeMediaDuration,
  renderPdfToIndexedDb,
} from '../utils/pdfRenderer';

interface MediaManagerViewProps {
  assets: MediaAsset[];
  activeSlideId: string | null;
  videoState: VideoPlaybackState | null;
  audioState: AudioPlaybackState;
  allMuted: boolean;
  onAddAsset: (asset: MediaAsset) => void;
  onDeleteAsset: (id: string) => void;
  onProjectImage: (asset: MediaAsset) => void;
  onUseImageAsBackground: (asset: MediaAsset) => void;
  onProjectVideo: (asset: MediaAsset) => void;
  onUpdateVideoState: (patch: Partial<VideoPlaybackState>) => void;
  onRestartVideo: () => void;
  onSelectAudio: (asset: MediaAsset, autoplay: boolean) => void;
  onUpdateAudioState: (patch: Partial<AudioPlaybackState>) => void;
  onSeekAudio: (timeSec: number) => void;
  onRestartAudio: () => void;
  onProjectPdfPage: (asset: MediaAsset, pageIndex: number) => void;
  onAddRundownItem: (item: RundownItem) => void;
  onUpdateNextPreview?: (next: NextPreviewInfo) => void;
  onToggleMuteAll: () => void;
}

type MediaFilter = 'all' | MediaAssetKind;

const FILTER_OPTIONS: { id: MediaFilter; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'image', label: 'Fotos' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'pdf', label: 'PDF' },
];

function detectAssetKind(file: File): MediaAssetKind | null {
  const lower = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(lower)) return 'image';
  if (type.startsWith('video/') || /\.(mp4|webm)$/i.test(lower)) return 'video';
  if (type.startsWith('audio/') || /\.(mp3|wav|ogg)$/i.test(lower)) return 'audio';
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PdfPageThumb({
  mediaId,
  pageNumber,
  isLive,
  isSelected,
  onClick,
}: {
  mediaId: string;
  pageNumber: number;
  isLive: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  const dummyBg: SlideBackground = useMemo(
    () => ({ id: mediaId, name: '', type: 'image', value: '', mediaId, scrimOpacity: 0 }),
    [mediaId]
  );
  const url = useResolvedBackgroundUrl(dummyBg);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col rounded-[2px] overflow-hidden border transition-all text-left cursor-pointer ${
        isLive
          ? 'bg-[#191c24] border-[#d4af37] ring-1 ring-[#d4af37]'
          : isSelected
            ? 'bg-[#191c24]/70 border-[#d4af37]/60'
            : 'bg-[#090a0d] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/45'
      }`}
    >
      <div className="aspect-video w-full bg-[#090a0d] overflow-hidden flex items-center justify-center">
        {url ? (
          <img
            src={url}
            alt={`Página ${pageNumber}`}
            className="w-full h-full object-contain bg-white"
            draggable={false}
          />
        ) : (
          <span className="text-[10px] text-[#828795]">Cargando…</span>
        )}
      </div>
      <div className="px-2 py-1.5 flex items-center justify-between text-[11px] tabular-nums">
        <span className={isLive ? 'text-[#d4af37] font-semibold' : 'text-[#e6e8ed]'}>
          Pág. {pageNumber}
        </span>
        {isLive && <span className="text-[10px] font-semibold text-[#d4af37]">En vivo</span>}
      </div>
    </button>
  );
}

function ImagePreview({ mediaId, fallback, alt }: { mediaId?: string; fallback?: string; alt: string }) {
  const [resolved, setResolved] = useState<string>(fallback ?? '');

  useEffect(() => {
    let active = true;
    if (!mediaId) {
      setResolved(fallback ?? '');
      return;
    }
    void getMediaDataUrl(mediaId).then((url) => {
      if (active && url) setResolved(url);
    });
    return () => {
      active = false;
    };
  }, [mediaId, fallback]);

  if (!resolved) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#090a0d]">
        <ImageIcon className="w-8 h-8 text-slate-500" />
      </div>
    );
  }
  return <img src={resolved} alt={alt} className="w-full h-full object-contain bg-[#090a0d]" />;
}

export function MediaManagerView({
  assets,
  activeSlideId,
  videoState,
  audioState,
  allMuted,
  onAddAsset,
  onDeleteAsset,
  onProjectImage,
  onUseImageAsBackground,
  onProjectVideo,
  onUpdateVideoState,
  onRestartVideo,
  onSelectAudio,
  onUpdateAudioState,
  onSeekAudio,
  onRestartAudio,
  onProjectPdfPage,
  onAddRundownItem,
  onUpdateNextPreview,
  onToggleMuteAll,
}: MediaManagerViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(assets[0]?.id ?? null);
  const [activePdfPageIndex, setActivePdfPageIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const filteredAssets = useMemo(
    () => (filter === 'all' ? assets : assets.filter((a) => a.kind === filter)),
    [assets, filter]
  );

  const selectedAsset = useMemo(
    () =>
      assets.find((a) => a.id === selectedAssetId) ??
      filteredAssets[0] ??
      assets[0] ??
      null,
    [assets, selectedAssetId, filteredAssets]
  );

  // Actualizar la vista previa de "Siguiente" cuando hay un PDF seleccionado
  useEffect(() => {
    if (!onUpdateNextPreview) return;
    if (
      selectedAsset?.kind === 'pdf' &&
      selectedAsset.pdfPageMediaIds &&
      activePdfPageIndex + 1 < selectedAsset.pdfPageMediaIds.length
    ) {
      const nextIdx = activePdfPageIndex + 1;
      onUpdateNextPreview({
        label: `${selectedAsset.name} — Pág. ${nextIdx + 1}`,
        text: `Página ${nextIdx + 1} de ${selectedAsset.pdfPageMediaIds.length}`,
        kind: 'pdf',
        subtitle: selectedAsset.name,
        background: {
          id: selectedAsset.pdfPageMediaIds[nextIdx],
          name: `${selectedAsset.name} pág. ${nextIdx + 1}`,
          type: 'image',
          value: '',
          mediaId: selectedAsset.pdfPageMediaIds[nextIdx],
          scrimOpacity: 0,
        },
        slide: null,
      });
    }
  }, [selectedAsset, activePdfPageIndex, onUpdateNextPreview]);

  // Reiniciar índice de página al cambiar de PDF
  useEffect(() => {
    setActivePdfPageIndex(0);
  }, [selectedAsset?.id]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const files = Array.from(fileList);
    let addedCount = 0;

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const kind = detectAssetKind(file);
      if (!kind) {
        setUploadError(`Formato no soportado: ${file.name}. Usa JPG, PNG, WEBP, MP4, WEBM, MP3, WAV, OGG o PDF.`);
        continue;
      }

      const id = generateId(`media-${kind}`);
      try {
        if (kind === 'pdf') {
          setUploadStatus(`Procesando PDF "${file.name}"…`);
          const rendered = await renderPdfToIndexedDb(id, file, (curr, total) => {
            setUploadStatus(`Renderizando "${file.name}" — página ${curr} de ${total}…`);
          });
          const asset: MediaAsset = {
            id,
            name: file.name,
            kind: 'pdf',
            mimeType: 'application/pdf',
            sizeBytes: file.size,
            pageCount: rendered.pageCount,
            pdfPageMediaIds: rendered.pdfPageMediaIds,
            thumbnailDataUrl: rendered.thumbnailDataUrl,
            createdAt: Date.now(),
          };
          onAddAsset(asset);
          setSelectedAssetId(asset.id);
          addedCount += 1;
        } else {
          setUploadStatus(`Guardando "${file.name}" en IndexedDB…`);
          const mediaId = `${id}-blob`;
          await saveMediaFile(mediaId, file);
          let thumbnailDataUrl: string | undefined;
          let duration: number | undefined;
          if (kind === 'image') {
            thumbnailDataUrl = await createImageThumbnail(file);
          } else if (kind === 'video' || kind === 'audio') {
            duration = await probeMediaDuration(file, kind);
          }
          const asset: MediaAsset = {
            id,
            name: file.name,
            kind,
            mimeType: file.type || `${kind}/*`,
            sizeBytes: file.size,
            mediaId,
            duration,
            thumbnailDataUrl,
            createdAt: Date.now(),
          };
          onAddAsset(asset);
          setSelectedAssetId(asset.id);
          addedCount += 1;
        }
      } catch (err) {
        console.error('[Multimedia] Error cargando archivo:', file.name, err);
        const msg = err instanceof Error ? err.message : 'Error procesando el archivo.';
        setUploadError(`No se pudo cargar "${file.name}": ${msg}`);
      }
    }

    setUploadStatus(
      addedCount > 0
        ? `${addedCount} ${addedCount === 1 ? 'archivo agregado' : 'archivos agregados'} correctamente.`
        : null
    );
    window.setTimeout(() => setUploadStatus(null), 3500);
  };

  const handleRemoveAsset = async (asset: MediaAsset) => {
    if (asset.mediaId) {
      await deleteMediaFile(asset.mediaId);
    }
    if (asset.pdfPageMediaIds) {
      await Promise.all(asset.pdfPageMediaIds.map((pid) => deleteMediaFile(pid)));
    }
    onDeleteAsset(asset.id);
    if (selectedAssetId === asset.id) {
      setSelectedAssetId(null);
    }
  };

  const handleAddMediaToRundown = (asset: MediaAsset, pdfPageIdx?: number) => {
    const isPdfSingle = asset.kind === 'pdf' && typeof pdfPageIdx === 'number';
    const item: RundownItem = {
      id: generateId('run'),
      type: 'media',
      title: isPdfSingle ? `${asset.name} (Pág. ${pdfPageIdx + 1})` : asset.name,
      subtitle:
        asset.kind === 'image'
          ? 'Foto'
          : asset.kind === 'video'
            ? 'Video'
            : asset.kind === 'audio'
              ? 'Audio'
              : isPdfSingle
                ? `PDF · Pág. ${pdfPageIdx + 1}/${asset.pageCount ?? 1}`
                : `PDF · ${asset.pageCount ?? 1} págs.`,
      mediaAssetId: asset.id,
      mediaKind: asset.kind,
      pdfPageIndex: isPdfSingle ? pdfPageIdx : 0,
      createdAt: new Date().toISOString(),
    };
    onAddRundownItem(item);
  };

  const renderKindIcon = (kind: MediaAssetKind) => {
    if (kind === 'image') return <ImageIcon className="w-4 h-4 text-[#d4af37]" />;
    if (kind === 'video') return <Film className="w-4 h-4 text-[#d4af37]" />;
    if (kind === 'audio') return <Music className="w-4 h-4 text-[#d4af37]" />;
    return <FileText className="w-4 h-4 text-[#d4af37]" />;
  };

  const pdfPages = selectedAsset?.pdfPageMediaIds ?? [];
  const safePdfPageIdx = pdfPages.length > 0 ? Math.min(activePdfPageIndex, pdfPages.length - 1) : 0;
  const currentVideoIsSelected = Boolean(
    selectedAsset?.kind === 'video' &&
      videoState?.mediaId &&
      videoState.mediaId === selectedAsset.mediaId
  );
  const currentAudioIsSelected = Boolean(
    selectedAsset?.kind === 'audio' &&
      audioState.mediaId &&
      audioState.mediaId === selectedAsset.mediaId
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0c0d11]">
      {/* Columna izquierda: Carga de archivos y biblioteca multimedia */}
      <aside className="w-full lg:w-[330px] shrink-0 flex flex-col bg-[#13151b]/80 border-r border-[rgba(245,246,248,0.08)] overflow-hidden">
        <div className="p-4 border-b border-[rgba(245,246,248,0.08)] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-[0.05em] text-[#f5f6f8]">Multimedia</h2>
            <button
              type="button"
              onClick={onToggleMuteAll}
              title="Silenciar o activar todo el audio y video (Atajo: M)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[2px] border cursor-pointer whitespace-nowrap transition-colors ${
                allMuted
                  ? 'bg-red-700/80 border-red-400 text-white'
                  : 'bg-[#0c0d11] border-[rgba(245,246,248,0.12)] text-[#e6e8ed] hover:border-[#d4af37]/60 hover:text-[#d4af37]'
              }`}
            >
              {allMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{allMuted ? 'Silenciado (M)' : 'Audio OK (M)'}</span>
            </button>
          </div>

          {/* Zona de carga múltiple */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`p-3.5 rounded-[2px] border border-dashed text-center cursor-pointer transition-colors ${
              isDragging
                ? 'bg-[#191c24] border-[#d4af37]'
                : 'bg-[#090a0d]/80 border-[#d4af37]/45 hover:bg-[#191c24]/55 hover:border-[#d4af37]'
            }`}
          >
            <Upload className="w-5 h-5 text-[#d4af37] mx-auto mb-1.5" />
            <p className="text-xs font-semibold text-white">Cargar fotos, videos, audio o PDF</p>
            <p className="text-[10px] text-[#828795] mt-0.5">
              JPG, PNG, WEBP, MP4, WEBM, MP3, WAV, OGG, PDF
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3,.wav,.ogg,.pdf,image/*,video/*,audio/*,application/pdf"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {uploadStatus && (
            <div className="px-3 py-2 rounded-[2px] text-[11px] bg-[#191c24] border border-[#d4af37]/45 text-[#d4af37]">
              {uploadStatus}
            </div>
          )}
          {uploadError && (
            <div className="px-3 py-2 rounded-[2px] text-[11px] bg-red-950/60 border border-red-500/40 text-red-200">
              {uploadError}
            </div>
          )}

          {/* Filtros por tipo */}
          <div className="grid grid-cols-5 gap-1 p-1 bg-[#090a0d] rounded-[2px]">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`py-1.5 text-[10px] font-medium rounded-[2px] transition-colors cursor-pointer whitespace-nowrap ${
                  filter === opt.id
                    ? 'bg-[#191c24] text-[#d4af37]'
                    : 'text-[#828795] hover:text-[#e6e8ed]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de archivos multimedia */}
        <div className="flex-1 overflow-y-auto divide-y divide-[rgba(245,246,248,0.08)]">
          {filteredAssets.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-[#c8ccd6]">No hay archivos en esta categoría.</p>
              <p className="text-[11px] text-[#828795]">
                Fotos, videos, audios y páginas PDF se guardan en IndexedDB (<span className="text-[#c8ccd6] font-mono">tfv_media_store_v1 / media_blobs</span>) y se envían al proyector sin llenar localStorage.
              </p>
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isSelected = asset.id === selectedAsset?.id;
              const isLiveAsset =
                Boolean(activeSlideId && activeSlideId.startsWith(`media:${asset.id}`)) ||
                Boolean(asset.kind === 'video' && videoState?.mediaId === asset.mediaId);
              const isPlayingAudio =
                asset.kind === 'audio' &&
                audioState.mediaId === asset.mediaId &&
                audioState.isPlaying;

              return (
                <div
                  key={asset.id}
                  className={`group px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                    isLiveAsset
                      ? 'bg-[#191c24] border-l-2 border-l-[#d4af37]'
                      : isSelected
                        ? 'bg-[#191c24]/70'
                        : 'hover:bg-[#13151b]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedAssetId(asset.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="w-11 h-8 rounded bg-[#090a0d] border border-[rgba(245,246,248,0.08)] overflow-hidden flex items-center justify-center shrink-0">
                      {asset.thumbnailDataUrl ? (
                        <img
                          src={asset.thumbnailDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        renderKindIcon(asset.kind)
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#f5f6f8] truncate">{asset.name}</p>
                      <p className="text-[10px] text-[#828795] tabular-nums truncate">
                        {asset.kind.toUpperCase()} · {formatFileSize(asset.sizeBytes)}
                        {asset.duration ? ` · ${formatTimeMMSS(asset.duration)}` : ''}
                        {asset.pageCount ? ` · ${asset.pageCount} págs.` : ''}
                        {isLiveAsset ? ' · En vivo' : ''}
                        {isPlayingAudio ? ' · Sonando' : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAddMediaToRundown(asset)}
                      title="Agregar a la cola de servicio"
                      className="p-1.5 text-[#c8ccd6] hover:text-[#d4af37] rounded cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleRemoveAsset(asset);
                      }}
                      title="Eliminar archivo"
                      className="p-1.5 text-[#828795] hover:text-red-400 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Panel principal: Detalle y controles de Foto, Video, Audio o PDF */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto p-6 space-y-5">
        {!selectedAsset ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="max-w-md text-center space-y-3 p-8 rounded-[2px] bg-[#13151b] border border-[#d4af37]/25">
              <Film className="w-8 h-8 text-[#d4af37] mx-auto" />
              <h1 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8]">Gestor Multimedia</h1>
              <p className="text-sm text-[#c8ccd6] leading-relaxed">
                Carga imágenes, videos MP4/WEBM, pistas de audio MP3/WAV/OGG o presentaciones en PDF para proyectarlas y controlarlas en vivo.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Seleccionar archivos</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl space-y-5">
            {/* Encabezado del recurso seleccionado */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[rgba(245,246,248,0.08)]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {renderKindIcon(selectedAsset.kind)}
                  <h1 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[0.05em] text-[#f5f6f8] truncate">{selectedAsset.name}</h1>
                </div>
                <p className="mt-1 text-xs text-[#828795] tabular-nums">
                  {selectedAsset.kind.toUpperCase()} · {formatFileSize(selectedAsset.sizeBytes)}
                  {selectedAsset.duration ? ` · ${formatTimeMMSS(selectedAsset.duration)}` : ''}
                  {selectedAsset.pageCount ? ` · ${selectedAsset.pageCount} páginas` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAddMediaToRundown(selectedAsset)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Agregar a cola</span>
                </button>
                {selectedAsset.kind === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onUseImageAsBackground(selectedAsset)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>Usar como fondo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onProjectImage(selectedAsset)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Proyectar foto</span>
                    </button>
                  </>
                )}
                {selectedAsset.kind === 'video' && (
                  <button
                    type="button"
                    onClick={() => onProjectVideo(selectedAsset)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Proyectar video</span>
                  </button>
                )}
                {selectedAsset.kind === 'audio' && (
                  <button
                    type="button"
                    onClick={() => onSelectAudio(selectedAsset, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Reproducir audio</span>
                  </button>
                )}
              </div>
            </div>

            {/* FOTO */}
            {selectedAsset.kind === 'image' && (
              <div className="aspect-video w-full rounded-[2px] overflow-hidden bg-[#090a0d] border border-[rgba(245,246,248,0.08)]">
                <ImagePreview
                  mediaId={selectedAsset.mediaId}
                  fallback={selectedAsset.thumbnailDataUrl}
                  alt={selectedAsset.name}
                />
              </div>
            )}

            {/* VIDEO */}
            {selectedAsset.kind === 'video' && (
              <div className="space-y-4">
                <VideoPreviewBox mediaId={selectedAsset.mediaId} />
                <div className="p-4 rounded-[2px] bg-[#13151b] border border-[rgba(245,246,248,0.08)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#d4af37]">
                      {currentVideoIsSelected
                        ? 'Controles del video en proyector (en vivo)'
                        : 'Proyecta este video para controlar la salida del proyector'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentVideoIsSelected) {
                            onProjectVideo(selectedAsset);
                          } else {
                            onUpdateVideoState({ isPlaying: !videoState?.isPlaying });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                      >
                        {currentVideoIsSelected && videoState?.isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>Reproducir</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!currentVideoIsSelected}
                        onClick={onRestartVideo}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] disabled:opacity-40 border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reiniciar</span>
                      </button>
                      <button
                        type="button"
                        disabled={!currentVideoIsSelected}
                        onClick={() => onUpdateVideoState({ isLooping: !videoState?.isLooping })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-[2px] border cursor-pointer disabled:opacity-40 ${
                          currentVideoIsSelected && videoState?.isLooping
                            ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37]'
                            : 'bg-[#0c0d11] border-[rgba(245,246,248,0.12)] text-[#e6e8ed] hover:bg-[#191c24]'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Bucle</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={!currentVideoIsSelected}
                      onClick={() => onUpdateVideoState({ isMuted: !videoState?.isMuted })}
                      className="p-1.5 text-[#e6e8ed] hover:text-[#d4af37] disabled:opacity-40 cursor-pointer"
                      aria-label="Silenciar video"
                    >
                      {allMuted || (currentVideoIsSelected && videoState?.isMuted) ? (
                        <VolumeX className="w-4 h-4 text-red-400" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      disabled={!currentVideoIsSelected}
                      value={currentVideoIsSelected ? (videoState?.volume ?? 0.8) : 0.8}
                      onChange={(e) =>
                        onUpdateVideoState({
                          volume: Number(e.target.value),
                          isMuted: Number(e.target.value) === 0,
                        })
                      }
                      className="flex-1 accent-[#d4af37] cursor-pointer disabled:opacity-40"
                    />
                    <span className="text-[11px] font-[family-name:var(--font-mono)] text-[#c8ccd6] tabular-nums w-10 text-right">
                      {Math.round((currentVideoIsSelected ? (videoState?.volume ?? 0.8) : 0.8) * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* AUDIO */}
            {selectedAsset.kind === 'audio' && (
              <div className="p-5 rounded-[2px] bg-[#13151b] border border-[#d4af37]/35 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#d4af37]">Reproductor de Audio en Paralelo</p>
                  <p className="text-xs text-[#c8ccd6]">
                    La pista sigue sonando en la consola mientras cambias de pestaña o proyectas diapositivas, versículos o páginas PDF.
                  </p>
                </div>

                {/* Barra de progreso */}
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, currentAudioIsSelected ? audioState.duration : (selectedAsset.duration ?? 1))}
                    step={0.1}
                    value={currentAudioIsSelected ? audioState.currentTime : 0}
                    onChange={(e) => {
                      if (!currentAudioIsSelected) {
                        onSelectAudio(selectedAsset, false);
                      }
                      onSeekAudio(Number(e.target.value));
                    }}
                    className="w-full accent-[#d4af37] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] font-[family-name:var(--font-mono)] text-[#828795] tabular-nums">
                    <span>{formatTimeMMSS(currentAudioIsSelected ? audioState.currentTime : 0)}</span>
                    <span>
                      {formatTimeMMSS(
                        currentAudioIsSelected ? audioState.duration : (selectedAsset.duration ?? 0)
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentAudioIsSelected) {
                          onSelectAudio(selectedAsset, true);
                        } else {
                          onUpdateAudioState({ isPlaying: !audioState.isPlaying });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                    >
                      {currentAudioIsSelected && audioState.isPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Reproducir</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={!currentAudioIsSelected}
                      onClick={onRestartAudio}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] disabled:opacity-40 border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentAudioIsSelected) {
                          onSelectAudio(selectedAsset, false);
                        }
                        onUpdateAudioState({ isLooping: !audioState.isLooping });
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 text-xs rounded-[2px] border cursor-pointer ${
                        audioState.isLooping
                          ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37]'
                          : 'bg-[#0c0d11] border-[rgba(245,246,248,0.12)] text-[#e6e8ed] hover:bg-[#191c24]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Bucle</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 min-w-[160px]">
                    <button
                      type="button"
                      onClick={() => onUpdateAudioState({ isMuted: !audioState.isMuted })}
                      className="p-1.5 text-[#e6e8ed] hover:text-[#d4af37] cursor-pointer"
                      aria-label="Silenciar audio"
                    >
                      {allMuted || audioState.isMuted ? (
                        <VolumeX className="w-4 h-4 text-red-400" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audioState.volume}
                      onChange={(e) =>
                        onUpdateAudioState({
                          volume: Number(e.target.value),
                          isMuted: Number(e.target.value) === 0,
                        })
                      }
                      className="flex-1 accent-[#d4af37] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PDF */}
            {selectedAsset.kind === 'pdf' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#e6e8ed] tabular-nums">
                    Página {safePdfPageIdx + 1} de {pdfPages.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddMediaToRundown(selectedAsset, safePdfPageIdx)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>Pág. a cola</span>
                    </button>
                    <button
                      type="button"
                      disabled={safePdfPageIdx <= 0}
                      onClick={() => {
                        const prev = Math.max(0, safePdfPageIdx - 1);
                        setActivePdfPageIndex(prev);
                        onProjectPdfPage(selectedAsset, prev);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-white bg-[#13151b] hover:bg-[#191c24] disabled:opacity-40 border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Anterior</span>
                    </button>
                    <button
                      type="button"
                      disabled={safePdfPageIdx >= pdfPages.length - 1}
                      onClick={() => {
                        const next = Math.min(pdfPages.length - 1, safePdfPageIdx + 1);
                        setActivePdfPageIndex(next);
                        onProjectPdfPage(selectedAsset, next);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 rounded-[2px] cursor-pointer"
                    >
                      <span>Siguiente</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Página activa en grande */}
                {pdfPages[safePdfPageIdx] && (
                  <div className="space-y-2">
                    <div className="aspect-video w-full rounded-[2px] overflow-hidden bg-white border-2 border-[#d4af37]/70">
                      <ImagePreview
                        mediaId={pdfPages[safePdfPageIdx]}
                        alt={`${selectedAsset.name} página ${safePdfPageIdx + 1}`}
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onProjectPdfPage(selectedAsset, safePdfPageIdx)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Proyectar página {safePdfPageIdx + 1}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Cuadrícula de páginas del PDF */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {pdfPages.map((pageMediaId, idx) => (
                    <PdfPageThumb
                      key={pageMediaId}
                      mediaId={pageMediaId}
                      pageNumber={idx + 1}
                      isSelected={idx === safePdfPageIdx}
                      isLive={activeSlideId === `media:${selectedAsset.id}:page:${idx}`}
                      onClick={() => {
                        setActivePdfPageIndex(idx);
                        onProjectPdfPage(selectedAsset, idx);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function VideoPreviewBox({ mediaId }: { mediaId?: string }) {
  const [url, setUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!mediaId) {
      setUrl('');
      return;
    }
    void getMediaObjectUrl(mediaId).then((resolved) => {
      if (active && resolved) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [mediaId]);

  if (!url) {
    return (
      <div className="aspect-video w-full rounded-[2px] bg-[#090a0d] border border-[rgba(245,246,248,0.08)] flex items-center justify-center">
        <Film className="w-8 h-8 text-slate-500" />
      </div>
    );
  }

  return (
    <div className="aspect-video w-full rounded-[2px] overflow-hidden bg-black border border-[rgba(245,246,248,0.08)]">
      <video src={url} controls muted playsInline className="w-full h-full object-contain" />
    </div>
  );
}
