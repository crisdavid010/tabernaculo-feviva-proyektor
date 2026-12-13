import { Film, FolderOpen, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { CLASSIC_GRADIENT_BACKGROUNDS, PRESET_BACKGROUNDS } from '../data/presets';
import { useResolvedBackgroundUrl } from '../hooks/useMediaUrl';
import { MEDIA_DB_NAME, MEDIA_STORE_NAME, saveMediaFile } from '../services/mediaStore';
import type { SlideBackground } from '../types';
import { generateId } from '../utils/format';
import { createImageThumbnail } from '../utils/pdfRenderer';

interface BackgroundPickerModalProps {
  title: string;
  currentBackground: SlideBackground;
  customBackgrounds: SlideBackground[];
  onSelect: (bg: SlideBackground) => void;
  onAddCustomBackground: (bg: SlideBackground) => void;
  onDeleteCustomBackground: (id: string) => void;
  onClose: () => void;
}

const SOLID_COLOR_OPTIONS = [
  { name: 'Marino Profundo', value: '#0c0d11' },
  { name: 'Azul Noche', value: '#13151b' },
  { name: 'Negro Proyector', value: '#000000' },
  { name: 'Grafito', value: '#111827' },
  { name: 'Vino', value: '#2B0E1D' },
  { name: 'Verde Olivo Oscuro', value: '#0F241D' },
];

function CustomBackgroundThumb({ bg }: { bg: SlideBackground }) {
  const resolved = useResolvedBackgroundUrl(
    bg.type === 'image' && !bg.thumbnail && !bg.value ? bg : null
  );
  const imgSrc = bg.thumbnail || bg.value || resolved;

  if (bg.type === 'image' && imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={bg.name}
        className="w-full h-full object-cover"
      />
    );
  }
  return (
    <div className="flex flex-col items-center gap-1 text-[#d4af37]">
      {bg.type === 'video' ? (
        <Film className="w-6 h-6" />
      ) : (
        <ImageIcon className="w-6 h-6" />
      )}
      <span className="text-[10px] font-medium">
        {bg.type === 'video' ? 'Video local' : 'Imagen local'}
      </span>
    </div>
  );
}

export function BackgroundPickerModal({
  title,
  currentBackground,
  customBackgrounds,
  onSelect,
  onAddCustomBackground,
  onDeleteCustomBackground,
  onClose,
}: BackgroundPickerModalProps) {
  const [scrimOpacity, setScrimOpacity] = useState(
    Math.min(0.8, Math.max(0, currentBackground.scrimOpacity ?? 0.35))
  );
  const [customColor, setCustomColor] = useState('#0c0d11');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewResolvedUrl = useResolvedBackgroundUrl(currentBackground);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setUploading(true);
    setErrorMsg(null);
    setUploadStatus(null);
    try {
      let lastAdded: SlideBackground | null = null;
      let addedCount = 0;

      for (const file of fileList) {
        const isVideo = file.type.startsWith('video/');
        const isImage =
          file.type.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp)$/i.test(file.name);
        if (!isVideo && !isImage) continue;

        const id = generateId(isVideo ? 'vid' : 'img');
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Fondo local';

        // Persistimos siempre el archivo original completo en IndexedDB para no llenar localStorage
        await saveMediaFile(id, file);

        if (isVideo) {
          const newBg: SlideBackground = {
            id,
            name: cleanName,
            type: 'video',
            value: '',
            mediaId: id,
            scrimOpacity,
            isCustom: true,
          };
          onAddCustomBackground(newBg);
          lastAdded = newBg;
          addedCount += 1;
        } else {
          const thumbnail = await createImageThumbnail(file, 280);
          const newBg: SlideBackground = {
            id,
            name: cleanName,
            type: 'image',
            value: '',
            mediaId: id,
            thumbnail: thumbnail || undefined,
            scrimOpacity,
            isCustom: true,
          };
          onAddCustomBackground(newBg);
          lastAdded = newBg;
          addedCount += 1;
        }
      }

      if (addedCount === 0) {
        setErrorMsg('Solo se permiten imágenes (.jpg, .png, .webp) o videos (.mp4, .webm).');
      } else {
        if (lastAdded) {
          onSelect(lastAdded);
        }
        setUploadStatus(
          addedCount === 1
            ? 'Fondo guardado en IndexedDB y aplicado en vivo.'
            : `${addedCount} fondos guardados en IndexedDB.`
        );
      }
    } catch {
      setErrorMsg('No se pudieron cargar los archivos seleccionados.');
    } finally {
      setUploading(false);
    }
  };

  const applyWithScrim = (bg: SlideBackground) => {
    onSelect({ ...bg, scrimOpacity });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bg-picker-title"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#13151b] border border-[rgba(245,246,248,0.12)] rounded-[2px] shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-[rgba(245,246,248,0.08)] flex items-center justify-between gap-3">
          <div>
            <h2 id="bg-picker-title" className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-[0.06em] text-[#f5f6f8]">
              {title}
            </h2>
            <p className="text-xs text-[#828795]">
              Elige una imagen, degradado, color sólido o sube tu propio archivo local (imagen o video).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#c8ccd6] hover:text-white rounded-[2px] hover:bg-white/10 cursor-pointer"
            aria-label="Cerrar selector de fondos"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Subida múltiple local a IndexedDB */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-center p-4 bg-[#0c0d11] rounded-[2px] border border-[rgba(245,246,248,0.08)]">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">Subir imágenes o videos propios</p>
              <p className="text-[11px] text-[#828795]">
                Selecciona uno o varios archivos JPG, PNG, WebP, MP4 o WebM. Se guardan en IndexedDB con miniaturas ligeras para no llenar localStorage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Guardando...' : 'Subir fondos'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,image/*,video/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          {/* Información de carpetas y rutas de almacenamiento */}
          <div className="p-3.5 rounded-[2px] bg-[#090a0d]/85 border border-[#d4af37]/25 space-y-1.5 text-[11px] text-[#c8ccd6]">
            <div className="flex items-center gap-1.5 font-semibold text-[#d4af37]">
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Carpetas y rutas donde se guardan los fondos</span>
            </div>
            <p className="leading-relaxed">
              <span className="text-[#f5f6f8] font-medium">Fondos integrados del proyecto:</span>{' '}
              <code className="font-[family-name:var(--font-mono)] text-[#d4af37]">src/assets/images/</code>
            </p>
            <p className="leading-relaxed">
              <span className="text-[#f5f6f8] font-medium">Fondos que subes desde tu equipo:</span>{' '}
              IndexedDB del navegador →{' '}
              <code className="font-[family-name:var(--font-mono)] text-[#d4af37]">
                {MEDIA_DB_NAME} / {MEDIA_STORE_NAME}
              </code>{' '}
              (los navegadores no escriben directo a carpetas del disco; las miniaturas y ajustes se guardan en{' '}
              <code className="font-[family-name:var(--font-mono)] text-[#e6e8ed]">localStorage</code>:{' '}
              <code className="font-[family-name:var(--font-mono)] text-[#e6e8ed]">tfv_propresenter_state_v1</code> y{' '}
              <code className="font-[family-name:var(--font-mono)] text-[#e6e8ed]">feviva_live_state</code>).
            </p>
          </div>

          {uploadStatus && (
            <div className="px-3.5 py-2 text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/40 rounded-[2px]">
              {uploadStatus}
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-[2px]">
              {errorMsg}
            </div>
          )}

          {/* Control deslizante de contraste en vivo (0% a 80%) + vista previa rápida */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_176px] gap-4 items-center p-3.5 bg-[#0c0d11]/80 rounded-[2px] border border-[rgba(245,246,248,0.08)]">
            <label className="min-w-[200px]">
              <span className="flex items-center justify-between text-xs text-[#e6e8ed] mb-2">
                <span className="font-medium">Oscurecer fondo (Contraste de lectura)</span>
                <span className="font-[family-name:var(--font-mono)] tabular-nums font-semibold text-[#d4af37]">
                  {Math.round(scrimOpacity * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={scrimOpacity}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setScrimOpacity(val);
                  onSelect({ ...currentBackground, scrimOpacity: val });
                }}
                className="w-full accent-[#d4af37] cursor-pointer"
              />
              <span className="mt-1 flex justify-between text-[10px] text-[#828795] tabular-nums">
                <span>0% (Original)</span>
                <span>40%</span>
                <span>80% (Máx. contraste)</span>
              </span>
            </label>

            <div
              className="relative aspect-video w-full rounded-[2px] overflow-hidden border border-[#d4af37]/40 bg-[#090a0d] flex items-center justify-center"
              style={
                currentBackground.type === 'color'
                  ? { backgroundColor: currentBackground.value }
                  : currentBackground.type === 'gradient'
                    ? { backgroundImage: currentBackground.value }
                    : undefined
              }
            >
              {currentBackground.type === 'image' && (previewResolvedUrl || currentBackground.thumbnail) && (
                <img
                  src={previewResolvedUrl || currentBackground.thumbnail}
                  alt="Vista previa de contraste"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: `rgba(7, 13, 25, ${scrimOpacity})` }}
              />
              <span className="relative z-10 text-[10px] font-semibold text-white text-center px-2 drop-shadow">
                Ejemplo de versículo
              </span>
            </div>
          </div>

          {/* Fondos personalizados cargados por el usuario */}
          {customBackgrounds.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.14em] font-semibold text-[#e6e8ed]">Tus archivos locales</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {customBackgrounds.map((bg) => {
                  const isActive = bg.id === currentBackground.id;
                  return (
                    <div
                      key={bg.id}
                      className={`group relative rounded-[2px] overflow-hidden border transition-all ${
                        isActive ? 'border-[#d4af37] ring-2 ring-[#d4af37]/60' : 'border-[rgba(245,246,248,0.08)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => applyWithScrim(bg)}
                        className="w-full text-left cursor-pointer block"
                      >
                        <div className="aspect-video w-full bg-[#090a0d] relative flex items-center justify-center overflow-hidden">
                          <CustomBackgroundThumb bg={bg} />
                        </div>
                        <div className="px-2.5 py-2 bg-[#0c0d11] flex items-center gap-1.5 text-[11px] text-[#e6e8ed] truncate">
                          {bg.type === 'video' ? (
                            <Film className="w-3 h-3 text-[#d4af37] shrink-0" />
                          ) : (
                            <ImageIcon className="w-3 h-3 text-[#d4af37] shrink-0" />
                          )}
                          <span className="truncate">{bg.name}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomBackground(bg.id)}
                        title="Eliminar archivo"
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-[2px] bg-black/70 text-[#e6e8ed] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Galería integrada de 10 fondos con temática religiosa */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#d4af37]">
                Galería religiosa integrada ({PRESET_BACKGROUNDS.length})
              </h3>
              <span className="text-[10px] text-[#828795]">Optimizados con velo oscuro suave</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PRESET_BACKGROUNDS.map((bg) => {
                const isActive = bg.id === currentBackground.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => applyWithScrim(bg)}
                    className={`rounded-[2px] overflow-hidden border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#d4af37] ring-2 ring-[#d4af37]/60'
                        : 'border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60'
                    }`}
                  >
                    <div
                      className="relative aspect-video w-full overflow-hidden"
                      style={
                        bg.type === 'color'
                          ? { backgroundColor: bg.value }
                          : bg.type === 'gradient'
                            ? { backgroundImage: bg.value }
                            : { backgroundColor: '#0c0d11' }
                      }
                    >
                      {bg.type === 'image' && (
                        <img
                          src={bg.value}
                          alt={bg.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ backgroundColor: `rgba(7, 13, 25, ${bg.scrimOpacity * 0.65})` }}
                      />
                    </div>
                    <div className="px-2 py-1.5 bg-[#0c0d11] text-[10px] font-medium text-[#e6e8ed] truncate">
                      {bg.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gradientes clásicos y tonos sobrios */}
          <div className="space-y-2.5">
            <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.14em] font-semibold text-[#e6e8ed]">Gradientes y sobrios</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {CLASSIC_GRADIENT_BACKGROUNDS.map((bg) => {
                const isActive = bg.id === currentBackground.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => applyWithScrim(bg)}
                    className={`rounded-[2px] overflow-hidden border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#d4af37] ring-2 ring-[#d4af37]/60'
                        : 'border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60'
                    }`}
                  >
                    <div
                      className="aspect-video w-full"
                      style={
                        bg.type === 'color'
                          ? { backgroundColor: bg.value }
                          : { backgroundImage: bg.value }
                      }
                    />
                    <div className="px-2 py-1.5 bg-[#0c0d11] text-[10px] font-medium text-[#e6e8ed] truncate">
                      {bg.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color sólido personalizado */}
          <div className="space-y-2.5">
            <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.14em] font-semibold text-[#e6e8ed]">Color sólido</h3>
            <div className="flex flex-wrap items-center gap-2">
              {SOLID_COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() =>
                    applyWithScrim({
                      id: `solid-${c.value}`,
                      name: c.name,
                      type: 'color',
                      value: c.value,
                      scrimOpacity: 0,
                    })
                  }
                  title={c.name}
                  className="w-9 h-9 rounded-[2px] border border-white/25 hover:scale-105 transition-transform cursor-pointer"
                  style={{ backgroundColor: c.value }}
                />
              ))}
              <label className="inline-flex items-center gap-2 ml-2 px-3 py-1.5 bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer">
                <input
                  type="color"
                  value={customColor}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setCustomColor(hex);
                    applyWithScrim({
                      id: `solid-custom-${hex}`,
                      name: `Color ${hex.toUpperCase()}`,
                      type: 'color',
                      value: hex,
                      scrimOpacity: 0,
                    });
                  }}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
                <span className="text-xs text-[#e6e8ed] font-[family-name:var(--font-mono)]">
                  {customColor.toUpperCase()}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Pie */}
        <div className="px-5 py-3.5 border-t border-[rgba(245,246,248,0.08)] bg-[#090a0d]/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
