import { ArrowDown, ArrowUp, BookOpen, GripVertical, Megaphone, Music, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { RundownItem, RundownItemType } from '../types';

interface RundownPanelProps {
  items: RundownItem[];
  activeLivePresentationId: string | null;
  onLaunchItem: (item: RundownItem) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRemoveItem: (id: string) => void;
  onAddAnnouncement: (title: string, text: string, goLiveNow: boolean) => void;
  onClearRundown: () => void;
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
  onLaunchItem,
  onMoveItem,
  onRemoveItem,
  onAddAnnouncement,
  onClearRundown,
  onGoToBible,
  onGoToSongbooks,
}: RundownPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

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
      <div className="px-4 py-3 border-b border-white/10 space-y-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Aviso</span>
          </button>
          <button
            type="button"
            onClick={onGoToBible}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium text-slate-200 bg-[#0A192F] hover:bg-[#1A3158] border border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            title="Ir al módulo bíblico para agregar pasajes"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#F3D06B]" />
            <span>Biblia</span>
          </button>
          {onGoToSongbooks && (
            <button
              type="button"
              onClick={onGoToSongbooks}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium text-slate-200 bg-[#0A192F] hover:bg-[#1A3158] border border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="Ir al módulo de cancioneros"
            >
              <Music className="w-3.5 h-3.5 text-[#F3D06B]" />
              <span>Canto</span>
            </button>
          )}
        </div>

        {showAddForm && (
          <div className="p-3 bg-[#071222] border border-[#D4AF37]/35 rounded-xl space-y-2">
            <input
              type="text"
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Título (ej. Bienvenida, Ofrendas)"
              className="w-full px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 bg-[#0A192F] border border-white/15 rounded-md focus:border-[#D4AF37] focus:outline-none"
            />
            <textarea
              rows={3}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="Texto del aviso para proyectar..."
              className="w-full px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 bg-[#0A192F] border border-white/15 rounded-md resize-none focus:border-[#D4AF37] focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSubmitAnnouncement(false)}
                disabled={!noticeText.trim()}
                className="flex-1 py-1.5 text-[11px] font-medium text-slate-100 bg-[#112240] hover:bg-[#1A3158] disabled:opacity-40 rounded-md cursor-pointer"
              >
                Agregar
              </button>
              <button
                type="button"
                onClick={() => handleSubmitAnnouncement(true)}
                disabled={!noticeText.trim()}
                className="flex-1 py-1.5 text-[11px] font-semibold text-[#071222] bg-[#D4AF37] hover:bg-[#F3D06B] disabled:opacity-40 rounded-md cursor-pointer"
              >
                Agregar y lanzar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lista ordenable de la cola de servicio */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {items.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <Megaphone className="w-6 h-6 text-[#D4AF37]/60 mx-auto" />
            <p className="text-xs font-medium text-slate-200">Cola de servicio vacía</p>
            <p className="text-[11px] text-[#8BA0C2] leading-relaxed">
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
                  isDropTarget ? 'border-t-2 border-t-[#D4AF37] bg-[#1A3158]/70' : ''
                } ${isDragging ? 'opacity-50' : ''} ${
                  isLive ? 'bg-[#1A3158]/85' : 'hover:bg-[#112240]/90'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span
                    title="Arrastra para reordenar"
                    className="mt-1 text-slate-500 hover:text-[#F3D06B] cursor-grab active:cursor-grabbing shrink-0"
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
                      <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#8BA0C2] tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <p
                        className={`text-xs font-medium leading-snug line-clamp-2 ${
                          isLive ? 'text-[#F3D06B]' : 'text-slate-100'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#8BA0C2] pl-4">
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
                          <span className="font-semibold text-[#F3D06B]">En vivo</span>
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchItem(item)}
                    title="Lanzar en vivo"
                    aria-label={`Lanzar ${item.title}`}
                    className="p-1.5 rounded-md text-[#071222] bg-[#D4AF37] hover:bg-[#F3D06B] shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                  </button>
                </div>

                {/* Controles de orden y eliminar */}
                <div className="mt-1.5 pl-5 flex items-center justify-end gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, idx - 1)}
                    title="Subir en la cola"
                    aria-label="Subir elemento"
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, idx + 1)}
                    title="Bajar en la cola"
                    aria-label="Bajar elemento"
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    title="Quitar de la cola"
                    aria-label="Quitar de la cola"
                    className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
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
      <div className="px-4 py-2.5 border-t border-white/10 bg-[#071222]/50 text-[11px] text-[#8BA0C2] tabular-nums flex items-center justify-between gap-2 shrink-0">
        <span>
          {items.length} {items.length === 1 ? 'ítem en cola' : 'ítems en cola'}
        </span>
        {items.length > 0 &&
          (!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-[11px] text-slate-400 hover:text-red-300 cursor-pointer"
            >
              Vaciar
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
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
