import { Database, ExternalLink, Lock, Search, Unlock, Upload, Volume2, VolumeX, Wifi } from 'lucide-react';
import { useRef } from 'react';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import type { AppSettings, AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  settings: AppSettings;
  hasAnyDatasetLoaded: boolean;
  allMuted?: boolean;
  liveSafeLock?: boolean;
  mirrorClientsCount?: number;
  onToggleLiveSafeLock?: () => void;
  onToggleMuteAll?: () => void;
  onUploadLogo: (file: File) => void;
  onOpenDataManager: () => void;
  onOpenProjectionWindow: () => void;
  onOpenNetworkMirror?: () => void;
  onOpenAvCabin?: () => void;
  onOpenCommandPalette?: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'live', label: 'En Vivo' },
  { id: 'bible', label: 'Biblia' },
  { id: 'songbooks', label: 'Cancioneros' },
  { id: 'media', label: 'Multimedia' },
  { id: 'editor', label: 'Editor' },
  { id: 'settings', label: 'Ajustes' },
];

export function Header({
  activeTab,
  onTabChange,
  settings,
  hasAnyDatasetLoaded,
  allMuted = false,
  liveSafeLock = false,
  mirrorClientsCount = 0,
  onToggleLiveSafeLock,
  onToggleMuteAll,
  onUploadLogo,
  onOpenDataManager,
  onOpenProjectionWindow,
  onOpenNetworkMirror,
  onOpenAvCabin,
  onOpenCommandPalette,
}: HeaderProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const clickCountRef = useRef<number>(0);
  const clickTimerRef = useRef<number | null>(null);

  const handleBrandClick = () => {
    clickCountRef.current += 1;
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    if (clickCountRef.current >= 5) {
      clickCountRef.current = 0;
      onOpenAvCabin?.();
      return;
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickCountRef.current = 0;
    }, 1500);
    onTabChange('live');
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadLogo(file);
    }
    e.target.value = '';
  };

  const logoSrc = settings.logoUrl || DEFAULT_EAGLE_LOGO_URL;

  return (
    <header className="h-[70px] shrink-0 flex items-center justify-between gap-4 px-4 lg:px-8 bg-[#0c0d11]/90 backdrop-blur-md border-b border-[rgba(245,246,248,0.08)] z-20">
      {/* Zona 1: Logo cuadrado + Marca en Cinzel */}
      <div className="flex items-center gap-3.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => logoInputRef.current?.click()}
          title="Haz clic para cargar o cambiar el logo del águila (5 clics rápidos para Modo AV)"
          className="group relative w-10 h-10 rounded-[2px] overflow-hidden border border-[#d4af37] bg-[#191c24] shrink-0 cursor-pointer transition-opacity hover:opacity-90 focus-visible:ring-1 focus-visible:ring-[#d4af37]"
        >
          <img
            src={logoSrc}
            alt={`Logo de ${settings.churchName}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-[#0c0d11]/80 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
          </span>
        </button>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/*"
          onChange={handleLogoFileChange}
          className="hidden"
          aria-label="Cargar logo del águila"
        />
        <button
          type="button"
          onClick={handleBrandClick}
          className="font-[family-name:var(--font-display)] text-sm lg:text-[15px] font-extrabold uppercase tracking-[0.14em] text-[#f5f6f8] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#d4af37] transition-colors truncate max-w-[170px] lg:max-w-[240px] xl:max-w-none text-left"
        >
          Tabernáculo Fe Viva
        </button>
      </div>

      {/* Zona 2: Navegación principal en Geist Mono con barra inferior dorada */}
      <nav
        className="hidden md:flex items-center gap-1 lg:gap-1.5 min-w-0 justify-center"
        aria-label="Navegación principal"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative px-3 lg:px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.16em] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'text-[#d4af37] font-semibold'
                  : 'text-[#828795] hover:text-[#f5f6f8]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-3 right-3 lg:left-4 lg:right-4 -bottom-[15px] h-[2px] bg-[#d4af37]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zona 3: Acciones sobrias + botón principal Proyector en dorado */}
      <div className="flex items-center gap-2.5 shrink-0">
        {onToggleLiveSafeLock && (
          <button
            type="button"
            onClick={onToggleLiveSafeLock}
            title={
              liveSafeLock
                ? 'Seguro en Vivo ACTIVO: bloquea borrados accidentales durante el culto'
                : 'Activar Seguro en Vivo para bloquear acciones destructivas'
            }
            aria-label={liveSafeLock ? 'Desactivar Seguro en Vivo' : 'Activar Seguro en Vivo'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] rounded-[2px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              liveSafeLock
                ? 'text-amber-200 bg-amber-950/70 border-amber-400/70 hover:bg-amber-900/70'
                : 'text-[#828795] bg-[#191c24] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60 hover:text-[#d4af37]'
            }`}
          >
            {liveSafeLock ? (
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Unlock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden 2xl:inline">{liveSafeLock ? 'Seguro' : 'Libre'}</span>
          </button>
        )}

        {onToggleMuteAll && (
          <button
            type="button"
            onClick={onToggleMuteAll}
            title="Silenciar o activar todo el audio y video (Atajo: M)"
            aria-label={allMuted ? 'Activar audio' : 'Silenciar todo'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] rounded-[2px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              allMuted
                ? 'text-[#f5f6f8] bg-red-800/85 border-red-400/70 hover:bg-red-700'
                : 'text-[#f5f6f8] bg-[#191c24] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60 hover:text-[#d4af37]'
            }`}
          >
            {allMuted ? (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
            )}
            <span className="hidden 2xl:inline">{allMuted ? 'Silenciado' : 'Audio'}</span>
          </button>
        )}

        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Búsqueda rápida / Quick-Jump (Ctrl + K)"
            className="inline-flex items-center gap-1.5 px-3 py-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] border border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60 hover:text-[#d4af37] rounded-[2px] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
            <span className="hidden lg:inline">Búsqueda (Ctrl+K)</span>
            <span className="lg:hidden">Buscar</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenDataManager}
          title="Importar o reemplazar Biblia RV1960 y Cancioneros (.json)"
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] rounded-[2px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            !hasAnyDatasetLoaded
              ? 'text-[#d4af37] bg-[#191c24] border-[#d4af37]/70 hover:bg-[#d4af37]/15'
              : 'text-[#f5f6f8] bg-[#191c24] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60 hover:text-[#d4af37]'
          }`}
        >
          <Database className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
          <span className="hidden sm:inline">Datos / JSON</span>
          <span className="sm:hidden">JSON</span>
        </button>

        {onOpenNetworkMirror && (
          <button
            type="button"
            onClick={onOpenNetworkMirror}
            title="Espejo web en red local (/live, /stage, /lower-third) y código QR"
            className={`inline-flex items-center gap-1.5 px-3 py-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] rounded-[2px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mirrorClientsCount > 0
                ? 'text-emerald-200 bg-emerald-950/60 border-emerald-500/50 hover:bg-emerald-900/60'
                : 'text-[#f5f6f8] bg-[#191c24] border-[rgba(245,246,248,0.08)] hover:border-[#d4af37]/60 hover:text-[#d4af37]'
            }`}
          >
            <Wifi
              className={`w-3.5 h-3.5 shrink-0 ${
                mirrorClientsCount > 0 ? 'text-emerald-400' : 'text-[#d4af37]'
              }`}
            />
            <span className="hidden lg:inline">Espejo Red</span>
            {mirrorClientsCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-[2px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                {mirrorClientsCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenProjectionWindow}
          className="inline-flex items-center gap-2 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.14em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] border border-[#d4af37] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Abrir Pantalla de Proyector</span>
          <span className="xl:hidden">Proyector</span>
        </button>
      </div>
    </header>
  );
}
