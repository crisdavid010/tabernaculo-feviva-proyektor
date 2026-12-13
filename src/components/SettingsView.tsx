import { Download, Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import type { AppSettings, FontFamilyOption, SlideBackground } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  logoBackground: SlideBackground;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUploadLogo: (file: File) => void;
  onResetLogo: () => void;
  onOpenLogoBgPicker: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<{ ok: boolean; message: string }>;
  onRestoreDefaults: () => void;
}

export function SettingsView({
  settings,
  logoBackground,
  onUpdateSettings,
  onUploadLogo,
  onResetLogo,
  onOpenLogoBgPicker,
  onExportBackup,
  onImportBackup,
  onRestoreDefaults,
}: SettingsViewProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleBackupImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const result = await onImportBackup(file);
    setBackupNotice({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#0c0d11]">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[0.06em] text-[#f5f6f8]">Configuración y Respaldo</h1>
          <p className="mt-1 text-sm text-[#828795]">
            Personaliza el logo del águila, la tipografía por defecto y gestiona copias de seguridad en JSON.
          </p>
        </div>

        {/* Sección: Identidad y Logo del Águila */}
        <section className="p-5 bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-5">
          <h2 className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.16em] font-semibold text-[#d4af37]">Logo del Águila y Marca</h2>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#d4af37]/60 bg-[#0c0d11] shrink-0">
              <img
                src={settings.logoUrl || DEFAULT_EAGLE_LOGO_URL}
                alt={`Logo ${settings.churchName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-3 flex-1">
              <p className="text-xs text-[#c8ccd6] leading-relaxed">
                Sube el archivo local del logo oficial de la iglesia (PNG, JPG o SVG). Se mostrará en el encabezado y en el modo «Logo / Fondo» de la proyección.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Cargar logo local</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLogoBgPicker}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Fondo de logo: {logoBackground.name}</span>
                </button>
                {settings.isCustomLogo && (
                  <button
                    type="button"
                    onClick={onResetLogo}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#c8ccd6] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar águila inicial</span>
                  </button>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadLogo(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[rgba(245,246,248,0.08)]">
            <label className="block">
              <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                Nombre mostrado en modo Logo
              </span>
              <input
                type="text"
                value={settings.churchName}
                onChange={(e) => onUpdateSettings({ churchName: e.target.value })}
                className="w-full px-3 py-2 text-sm text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                Tipografía por defecto
              </span>
              <select
                value={settings.defaultFontFamily}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultFontFamily: e.target.value as FontFamilyOption,
                  })
                }
                className="w-full px-3 py-2 text-sm text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none cursor-pointer"
              >
                <option value="sans">Moderna legible (Plus Jakarta)</option>
                <option value="display">Solemne serif (Cinzel)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[rgba(245,246,248,0.08)] items-center">
            <label className="inline-flex items-center gap-2.5 text-xs text-[#e6e8ed] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.fadeEnabled ?? true}
                onChange={(e) => onUpdateSettings({ fadeEnabled: e.target.checked })}
                className="accent-[#d4af37] rounded cursor-pointer"
              />
              <span>Transición suave (fade) al cambiar diapositiva o fondo</span>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#c8ccd6] mb-1.5">
                Duración del fade
              </span>
              <select
                disabled={!(settings.fadeEnabled ?? true)}
                value={settings.fadeDurationMs ?? 320}
                onChange={(e) =>
                  onUpdateSettings({ fadeDurationMs: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37] focus:outline-none cursor-pointer disabled:opacity-40"
              >
                <option value={150}>Rápida (150 ms)</option>
                <option value={320}>Suave (320 ms)</option>
                <option value={500}>Media (500 ms)</option>
                <option value={750}>Solemne (750 ms)</option>
              </select>
            </label>
          </div>
        </section>

        {/* Sección: Persistencia y Respaldo JSON */}
        <section className="p-5 bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-4">
          <h2 className="text-sm font-semibold text-[#d4af37]">
            Persistencia Local y Respaldo JSON
          </h2>
          <p className="text-xs text-[#c8ccd6] leading-relaxed">
            Toda tu librería, avisos, cuenta regresiva y configuraciones se guardan automáticamente en este navegador mediante localStorage. Exporta un archivo JSON para respaldar o trasladar tu servicio a otra computadora.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#d4af37]" />
              <span>Importar backup JSON</span>
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleBackupImport}
              className="hidden"
            />
          </div>

          {backupNotice && (
            <div
              className={`px-3.5 py-2.5 rounded-[2px] text-xs border ${
                backupNotice.type === 'success'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/50 border-red-500/40 text-red-200'
              }`}
            >
              {backupNotice.text}
            </div>
          )}

          <div className="pt-4 border-t border-[rgba(245,246,248,0.08)] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#828795]">
              ¿Necesitas reiniciar la librería a los cantos de ejemplo?
            </span>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-xs font-medium text-red-300 hover:text-red-200 cursor-pointer"
              >
                Restaurar datos iniciales
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-300">Se reemplazará tu librería actual:</span>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 text-xs text-[#c8ccd6] hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreDefaults();
                    setConfirmReset(false);
                    setBackupNotice({
                      type: 'success',
                      text: 'Datos iniciales restaurados correctamente.',
                    });
                  }}
                  className="px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-[2px] cursor-pointer"
                >
                  Confirmar
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Sección: Atajos de teclado */}
        <section className="p-5 bg-[#13151b] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-3">
          <h2 className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.16em] font-semibold text-[#d4af37]">Atajos de Teclado en Vivo</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-6 text-xs">
            {[
              ['→ / ↓ / Espacio', 'Siguiente estrofa o versículo'],
              ['← / ↑', 'Estrofa o versículo anterior'],
              ['N', 'Mostrar texto (salida normal)'],
              ['C', 'Solo fondo (pantalla limpia)'],
              ['B', 'Alternar pantalla negra'],
              ['L', 'Alternar logo de la iglesia'],
              ['M', 'Silenciar / activar audio y video'],
              ['F / Esc', 'Entrar o salir de pantalla completa'],
            ].map(([keyLabel, desc]) => (
              <div
                key={keyLabel}
                className="flex items-center justify-between gap-3 py-1.5 border-b border-[rgba(245,246,248,0.08)]"
              >
                <span className="text-[#e6e8ed]">{desc}</span>
                <kbd className="px-2 py-0.5 text-[11px] font-[family-name:var(--font-mono)] text-[#d4af37] bg-[#090a0d] border border-[rgba(245,246,248,0.12)] rounded shrink-0">
                  {keyLabel}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
