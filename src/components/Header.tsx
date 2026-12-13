import { Database, ExternalLink, Upload, Volume2, VolumeX } from 'lucide-react';
import { useRef } from 'react';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import type { AppSettings, AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  settings: AppSettings;
  hasAnyDatasetLoaded: boolean;
  allMuted?: boolean;
  onToggleMuteAll?: () => void;
  onUploadLogo: (file: File) => void;
  onOpenDataManager: () => void;
  onOpenProjectionWindow: () => void;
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
  onToggleMuteAll,
  onUploadLogo,
  onOpenDataManager,
  onOpenProjectionWindow,
}: HeaderProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadLogo(file);
    }
    e.target.value = '';
  };

  const logoSrc = settings.logoUrl || DEFAULT_EAGLE_LOGO_URL;

  return (
    <header className="h-16 shrink-0 flex items-center justify-between gap-3 lg:gap-4 px-3 lg:px-5 bg-[#071222] border-b border-white/10">
      {/* Zona 1: Logo + Wordmark */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => logoInputRef.current?.click()}
          title="Haz clic para cargar o cambiar el logo del águila"
          className="group relative w-9 h-9 rounded-full overflow-hidden border border-[#D4AF37]/60 bg-[#0A192F] shrink-0 cursor-pointer transition-transform duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
        >
          <img
            src={logoSrc}
            alt={`Logo de ${settings.churchName}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-[#071222]/75 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Upload className="w-3.5 h-3.5 text-[#F3D06B]" />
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
          onClick={() => onTabChange('live')}
          className="font-[family-name:var(--font-display)] text-sm sm:text-base font-semibold tracking-wide text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#F3D06B] transition-colors truncate max-w-[160px] lg:max-w-[190px] xl:max-w-none"
        >
          Tabernáculo Fe Viva
        </button>
      </div>

      {/* Zona 2: Navegación principal limpia */}
      <nav className="hidden md:flex items-center gap-3.5 lg:gap-4 xl:gap-6 min-w-0" aria-label="Navegación principal">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative py-2 text-xs lg:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive ? 'text-[#F3D06B]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#D4AF37]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zona 3: Silenciar todo + Datos / Importar JSON + Ventana de proyección */}
      <div className="flex items-center gap-2 shrink-0">
        {onToggleMuteAll && (
          <button
            type="button"
            onClick={onToggleMuteAll}
            title="Silenciar o activar todo el audio y video (Atajo: M)"
            aria-label={allMuted ? 'Activar audio' : 'Silenciar todo'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              allMuted
                ? 'text-white bg-red-700/85 border-red-400/80 hover:bg-red-600'
                : 'text-slate-100 bg-[#112240] border-white/15 hover:border-[#D4AF37]/60 hover:text-[#F3D06B]'
            }`}
          >
            {allMuted ? (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#F3D06B] shrink-0" />
            )}
            <span className="hidden 2xl:inline">{allMuted ? 'Silenciado' : 'Audio'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenDataManager}
          title="Importar o reemplazar Biblia RV1960 y Cancioneros (.json)"
          className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            !hasAnyDatasetLoaded
              ? 'text-[#F3D06B] bg-[#112240] border-[#D4AF37]/70 hover:bg-[#1A3158]'
              : 'text-slate-100 bg-[#112240] border-white/15 hover:border-[#D4AF37]/60 hover:text-[#F3D06B]'
          }`}
        >
          <Database className="w-3.5 h-3.5 text-[#F3D06B] shrink-0" />
          <span className="hidden sm:inline">Datos / JSON</span>
          <span className="sm:hidden">JSON</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjectionWindow}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#F3D06B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Abrir Pantalla de Proyector</span>
          <span className="xl:hidden">Proyector</span>
        </button>
      </div>
    </header>
  );
}
