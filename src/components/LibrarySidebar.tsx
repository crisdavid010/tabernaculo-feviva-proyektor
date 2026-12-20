import { Copy, ListPlus, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORY_LABELS } from '../data/presets';
import type { Presentation, PresentationCategory, RundownItem, SidebarMode } from '../types';
import { RundownPanel } from './RundownPanel';

interface LibrarySidebarProps {
  presentations: Presentation[];
  selectedId: string | null;
  activeLiveId: string | null;
  /** Si se proveen, habilita el selector segmentado Librería / Cola de Servicio */
  sidebarMode?: SidebarMode;
  onSidebarModeChange?: (mode: SidebarMode) => void;
  rundown?: RundownItem[];
  liveSafeLock?: boolean;
  onAddPresentationToRundown?: (presentation: Presentation) => void;
  onLaunchRundownItem?: (item: RundownItem) => void;
  onMoveRundownItem?: (fromIndex: number, toIndex: number) => void;
  onDuplicateRundownItem?: (id: string) => void;
  onRemoveRundownItem?: (id: string) => void;
  onAddAnnouncementToRundown?: (title: string, text: string, goLiveNow: boolean) => void;
  onClearRundown?: () => void;
  onExportRundown?: () => void;
  onImportRundown?: (file: File) => void;
  onGoToBible?: () => void;
  onGoToSongbooks?: () => void;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

const FILTER_OPTIONS: { id: 'all' | PresentationCategory; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'cancion', label: 'Canciones' },
  { id: 'biblia', label: 'Biblia' },
  { id: 'anuncio', label: 'Otros' },
];

export function LibrarySidebar({
  presentations,
  selectedId,
  activeLiveId,
  sidebarMode = 'library',
  onSidebarModeChange,
  rundown = [],
  liveSafeLock = false,
  onAddPresentationToRundown,
  onLaunchRundownItem,
  onMoveRundownItem,
  onDuplicateRundownItem,
  onRemoveRundownItem,
  onAddAnnouncementToRundown,
  onClearRundown,
  onExportRundown,
  onImportRundown,
  onGoToBible,
  onGoToSongbooks,
  onSelect,
  onCreateNew,
  onDuplicate,
  onDelete,
}: LibrarySidebarProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | PresentationCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showRundownToggle = Boolean(onSidebarModeChange && onLaunchRundownItem);
  const currentMode: SidebarMode = showRundownToggle ? sidebarMode : 'library';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presentations.filter((p) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'anuncio'
            ? p.category === 'anuncio' || p.category === 'mensaje'
            : p.category === filter;

      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.author ?? '').toLowerCase().includes(q) ||
        p.slides.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [presentations, query, filter]);

  return (
    <aside className="w-full lg:w-[288px] shrink-0 flex flex-col bg-[#13151b]/70 border-r border-[rgba(245,246,248,0.08)] overflow-hidden">
      {/* Selector Librería / Cola de Servicio (en vista En Vivo) */}
      {showRundownToggle && (
        <div className="p-3 border-b border-[rgba(245,246,248,0.08)] bg-[#090a0d]/55 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#090a0d] rounded-[2px]">
            <button
              type="button"
              onClick={() => onSidebarModeChange?.('library')}
              className={`py-1.5 px-2 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer ${
                currentMode === 'library'
                  ? 'bg-[#191c24] text-[#d4af37]'
                  : 'text-[#828795] hover:text-[#e6e8ed]'
              }`}
            >
              Librería
            </button>
            <button
              type="button"
              onClick={() => onSidebarModeChange?.('rundown')}
              className={`py-1.5 px-2 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                currentMode === 'rundown'
                  ? 'bg-[#191c24] text-[#d4af37]'
                  : 'text-[#828795] hover:text-[#e6e8ed]'
              }`}
            >
              Cola ({rundown.length})
            </button>
          </div>
        </div>
      )}

      {currentMode === 'rundown' &&
      onLaunchRundownItem &&
      onMoveRundownItem &&
      onRemoveRundownItem &&
      onAddAnnouncementToRundown &&
      onClearRundown &&
      onGoToBible ? (
        <RundownPanel
          items={rundown}
          activeLivePresentationId={activeLiveId}
          liveSafeLock={liveSafeLock}
          onLaunchItem={onLaunchRundownItem}
          onMoveItem={onMoveRundownItem}
          onDuplicateItem={onDuplicateRundownItem}
          onRemoveItem={onRemoveRundownItem}
          onAddAnnouncement={onAddAnnouncementToRundown}
          onClearRundown={onClearRundown}
          onExportRundown={onExportRundown}
          onImportRundown={onImportRundown}
          onGoToBible={onGoToBible}
          onGoToSongbooks={onGoToSongbooks}
        />
      ) : (
        <>
          {/* Encabezado de librería */}
          <div className="p-4 border-b border-[rgba(245,246,248,0.08)] space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[#f5f6f8] tracking-[0.06em]">Librería</h2>
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] font-bold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva</span>
              </button>
            </div>

            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#828795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar canción, pasaje o letra..."
                className="w-full pl-8 pr-3 py-2 font-[family-name:var(--font-mono)] text-[11px] text-white placeholder:text-[#828795] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] focus:outline-none focus:border-[#d4af37]/70 transition-colors"
              />
            </div>

            {/* Filtro segmentado funcional */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#090a0d] rounded-[2px]">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`py-1.5 px-1 text-[11px] font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#13151b] text-[#d4af37]'
                        : 'text-[#828795] hover:text-[#e6e8ed]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lista de elementos */}
          <div className="flex-1 overflow-y-auto divide-y divide-[rgba(245,246,248,0.08)]">
            {filtered.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-[#c8ccd6]">No se encontraron elementos.</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                  className="text-xs font-medium text-[#d4af37] hover:underline cursor-pointer"
                >
                  Limpiar filtros
                </button>
              </div>
            ) : (
              filtered.map((item) => {
                const isSelected = item.id === selectedId;
                const isLiveItem = item.id === activeLiveId;
                const isConfirming = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`group relative px-4 py-3 transition-colors ${
                      isSelected ? 'bg-[#191c24]/90' : 'hover:bg-[#13151b]/90'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onSelect(item.id);
                      }}
                      className="w-full text-left cursor-pointer focus-visible:outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm font-medium leading-snug line-clamp-2 ${
                            isSelected ? 'text-[#f5f6f8]' : 'text-[#e6e8ed]'
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#828795] tabular-nums">
                        <span>{CATEGORY_LABELS[item.category] ?? item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.slides.length} {item.slides.length === 1 ? 'diap.' : 'diaps.'}
                        </span>
                        {isLiveItem && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#d4af37]">En vivo</span>
                          </>
                        )}
                      </div>
                    </button>

                    {/* Acciones rápidas */}
                    {!isConfirming ? (
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-[#0c0d11]/95 rounded-[2px] p-0.5">
                        {onAddPresentationToRundown && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddPresentationToRundown(item);
                            }}
                            title="Agregar a la cola de servicio"
                            aria-label="Agregar a la cola de servicio"
                            className="p-1.5 text-[#c8ccd6] hover:text-[#d4af37] rounded cursor-pointer"
                          >
                            <ListPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicate(item.id);
                          }}
                          title="Duplicar"
                          aria-label="Duplicar"
                          className="p-1.5 text-[#c8ccd6] hover:text-[#d4af37] rounded cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {presentations.length > 1 && !liveSafeLock && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(item.id);
                            }}
                            title="Eliminar"
                            aria-label="Eliminar"
                            className="p-1.5 text-[#c8ccd6] hover:text-red-400 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center justify-between gap-2 pt-2 border-t border-[rgba(245,246,248,0.08)]">
                        <span className="text-[11px] text-red-300">¿Eliminar?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] text-[#c8ccd6] hover:text-white cursor-pointer"
                          >
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-red-600/80 hover:bg-red-500 text-white rounded cursor-pointer"
                          >
                            Sí, borrar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Pie informativo simple */}
          <div className="px-4 py-2.5 border-t border-[rgba(245,246,248,0.08)] bg-[#090a0d]/50 text-[11px] text-[#828795] tabular-nums flex items-center justify-between shrink-0">
            <span>{presentations.length} elementos guardados</span>
            <span>Auto-guardado</span>
          </div>
        </>
      )}
    </aside>
  );
}
