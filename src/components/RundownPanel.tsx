import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  Download,
  GripVertical,
  Megaphone,
  Music,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { RundownItem, RundownItemType } from '../types';

interface RundownPanelProps {
  items: RundownItem[];
  activeLivePresentationId: string | null;
  liveSafeLock?: boolean;
  onLaunchItem: (item: RundownItem) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onDuplicateItem?: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onAddAnnouncement: (title: string, text: string, goLiveNow: boolean) => void;
  onClearRundown: () => void;
  onExportRundown?: () => void;
  onImportRundown?: (file: File) => void;
  onGoToBible: () => void;
  onGoToSongbooks?: () => void;
}

const TYPE_LABELS: Record<RundownItemType, string> = {
  presentation: 'Presentación',
  bible: 'Biblia',
  song: 'Canción',
  announcement: 'Aviso',
  media: 'Multimedia',
};

export function RundownPanel({
  items,
  activeLivePresentationId,
  liveSafeLock = false,
  onLaunchItem,
  onMoveItem,
  onDuplicateItem,
  onRemoveItem,
  onAddAnnouncement,
  onClearRundown,
  onExportRundown,
  onImportRundown,
  onGoToBible,
  onGoToSongbooks,
}: RundownPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleSubmitAnnouncement = (goLiveNow: boolean) => {
    const cleanText = noticeText.trim();
    if (!cleanText) return;
    const cleanTitle = noticeTitle.trim() || 'Aviso Rápido';
    onAddAnnouncement(cleanTitle, cleanText, goLiveNow);
    setNoticeTitle('');
    setNoticeText('');
    setShowAddForm(false);
  };

  const handleDrop = (targetIdx: number) => {
    if (dragIndex !== null && dragIndex !== targetIdx) {
      onMoveItem(dragIndex, targetIdx);
    }
    setDragIndex(null);
    setDropTargetIndex(null);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Acciones rápidas de la cola */}
      <div className="px-4 py-3 border-b border-[rgba(245,246,248,0.08)] space-y-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Aviso</span>
          </button>
          <button
            type="button"
            onClick={onGoToBible}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium text-[#e6e8ed] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
            title="Ir al módulo bíblico para agregar pasajes"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Biblia</span>
          </button>
          {onGoToSongbooks && (
            <button
              type="button"
              onClick={onGoToSongbooks}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium text-[#e6e8ed] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
              title="Ir al módulo de cancioneros"
            >
              <Music className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Canto</span>
            </button>
          )}
        </div>

        {/* Exportar / Importar Orden de Servicio (JSON) */}
        {(onExportRundown || onImportRundown) && (
          <div className="grid grid-cols-2 gap-1.5">
            {onExportRundown && (
              <button
                type="button"
                disabled={items.length === 0}
                onClick={onExportRundown}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium text-[#c8ccd6] hover:text-[#d4af37] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer disabled:opacity-40"
                title="Exportar orden del servicio en archivo JSON"
              >
                <Download className="w-3 h-3 text-[#d4af37]" />
                <span>Exportar JSON</span>
              </button>
            )}
            {onImportRundown && (
              <>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium text-[#c8ccd6] hover:text-[#d4af37] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
                  title="Importar orden del servicio desde archivo JSON"
                >
                  <Upload className="w-3 h-3 text-[#d4af37]" />
                  <span>Importar JSON</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportRundown(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </>
            )}
          </div>
        )}

        {showAddForm && (
          <div className="p-3 bg-[#090a0d] border border-[#d4af37]/35 rounded-[2px] space-y-2">
            <input
              type="text"
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Título (ej. Bienvenida, Ofrendas)"
              className="w-full px-2.5 py-1.5 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
            />
            <textarea
              rows={3}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="Texto del aviso para proyectar..."
              className="w-full px-2.5 py-1.5 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] resize-none focus:border-[#d4af37] focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSubmitAnnouncement(false)}
                disabled={!noticeText.trim()}
                className="flex-1 py-1.5 text-[11px] font-medium text-[#f5f6f8] bg-[#13151b] hover:bg-[#191c24] disabled:opacity-40 rounded-[2px] cursor-pointer"
              >
                Agregar
              </button>
              <button
                type="button"
                onClick={() => handleSubmitAnnouncement(true)}
                disabled={!noticeText.trim()}
                className="flex-1 py-1.5 text-[11px] font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 rounded-[2px] cursor-pointer"
              >
                Agregar y lanzar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lista ordenable de la cola de servicio */}
      <div className="flex-1 overflow-y-auto divide-y divide-[rgba(245,246,248,0.08)]">
        {items.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <Megaphone className="w-6 h-6 text-[#d4af37]/60 mx-auto" />
            <p className="text-xs font-medium text-[#e6e8ed]">Cola de servicio vacía</p>
            <p className="text-[11px] text-[#828795] leading-relaxed">
              Agrega canciones desde Librería, versículos desde Biblia o crea un aviso rápido arriba.
            </p>
          </div>
        ) : (
          items.map((item, idx) => {
            const isLive = Boolean(
              item.presentationId && item.presentationId === activeLivePresentationId
            );
            const isDragging = dragIndex === idx;
            const isDropTarget = dropTargetIndex === idx && dragIndex !== idx;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dropTargetIndex !== idx) setDropTargetIndex(idx);
                }}
                onDragLeave={() => {
                  if (dropTargetIndex === idx) setDropTargetIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(idx);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDropTargetIndex(null);
                }}
                className={`group px-3 py-2.5 transition-colors ${
                  isDropTarget ? 'border-t-2 border-t-[#d4af37] bg-[#191c24]/70' : ''
                } ${isDragging ? 'opacity-50' : ''} ${
                  isLive ? 'bg-[#191c24]/85' : 'hover:bg-[#13151b]/90'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span
                    title="Arrastra para reordenar"
                    className="mt-1 text-slate-500 hover:text-[#d4af37] cursor-grab active:cursor-grabbing shrink-0"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>

                  <button
                    type="button"
                    onClick={() => onLaunchItem(item)}
                    className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                    title="Haz clic para lanzar en vivo"
                  >
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#828795] tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <p
                        className={`text-xs font-medium leading-snug line-clamp-2 ${
                          isLive ? 'text-[#d4af37]' : 'text-[#f5f6f8]'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#828795] pl-4">
                      <span>{TYPE_LABELS[item.type]}</span>
                      {item.subtitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{item.subtitle}</span>
                        </>
                      )}
                      {isLive && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#d4af37]">En vivo</span>
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchItem(item)}
                    title="Lanzar en vivo"
                    aria-label={`Lanzar ${item.title}`}
                    className="p-1.5 rounded-[2px] text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                  </button>
                </div>

                {/* Controles de orden, duplicar y eliminar */}
                <div className="mt-1.5 pl-5 flex items-center justify-end gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, idx - 1)}
                    title="Subir en la cola"
                    aria-label="Subir elemento"
                    className="p-1 text-[#828795] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, idx + 1)}
                    title="Bajar en la cola"
                    aria-label="Bajar elemento"
                    className="p-1 text-[#828795] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  {onDuplicateItem && (
                    <button
                      type="button"
                      onClick={() => onDuplicateItem(item.id)}
                      title="Duplicar en la cola"
                      aria-label="Duplicar en la cola"
                      className="p-1 text-[#828795] hover:text-[#d4af37] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={liveSafeLock}
                    onClick={() => onRemoveItem(item.id)}
                    title={liveSafeLock ? 'Bloqueado por Seguro en Vivo' : 'Quitar de la cola'}
                    aria-label="Quitar de la cola"
                    className="p-1 text-[#828795] hover:text-red-400 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pie de cola */}
      <div className="px-4 py-2.5 border-t border-[rgba(245,246,248,0.08)] bg-[#090a0d]/50 text-[11px] text-[#828795] tabular-nums flex items-center justify-between gap-2 shrink-0">
        <span>
          {items.length} {items.length === 1 ? 'ítem en cola' : 'ítems en cola'}
        </span>
        {items.length > 0 &&
          (liveSafeLock ? (
            <span className="text-[10px] text-amber-300/80">Bloqueado</span>
          ) : !confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-[11px] text-[#828795] hover:text-red-300 cursor-pointer"
            >
              Vaciar
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="text-[11px] text-[#828795] hover:text-white cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearRundown();
                  setConfirmClear(false);
                }}
                className="text-[11px] font-semibold text-red-300 hover:text-red-200 cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
