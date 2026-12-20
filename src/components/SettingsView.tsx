import { Download, Image as ImageIcon, RotateCcw, Trash2, Type, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  FONT_CATEGORY_LABELS,
  getProjectionFontMeta,
} from '../config/projectionFonts';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import type {
  AppSettings,
  CustomFontRecord,
  ProjectionFontCategory,
  SlideBackground,
} from '../types';
import { ProjectionFontSelect } from './ProjectionFontSelect';

interface SettingsViewProps {
  settings: AppSettings;
  logoBackground: SlideBackground;
  customFonts?: CustomFontRecord[];
  liveSafeLock?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportCustomFont?: (
    file: File,
    category: ProjectionFontCategory,
    recommendedWeight?: number
  ) => Promise<{ ok: boolean; message: string; record?: CustomFontRecord }>;
  onDeleteCustomFont?: (record: CustomFontRecord) => Promise<void> | void;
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
  customFonts = [],
  liveSafeLock = false,
  onUpdateSettings,
  onImportCustomFont,
  onDeleteCustomFont,
  onUploadLogo,
  onResetLogo,
  onOpenLogoBgPicker,
  onExportBackup,
  onImportBackup,
  onRestoreDefaults,
}: SettingsViewProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const customFontInputRef = useRef<HTMLInputElement>(null);
  const [fontCategory, setFontCategory] = useState<ProjectionFontCategory>('cancion');
  const [fontNotice, setFontNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const globalFontMeta = getProjectionFontMeta(settings.defaultFontFamily, customFonts);

  const handleCustomFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportCustomFont) return;
    const result = await onImportCustomFont(file, fontCategory, 600);
    setFontNotice({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
  };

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[0.06em] text-[#f5f6f8]">
              Configuración y Respaldo
            </h1>
            <p className="mt-1 text-sm text-[#828795]">
              Personaliza el logo del águila, la tipografía por defecto y gestiona copias de seguridad en JSON.
            </p>
          </div>
          <span className="px-2.5 py-1 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] bg-[#0A192F] border border-[#D4AF37]/45 rounded-[2px]">
            Proyektor_FeViva v4.0.2
          </span>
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
                Tipografía Global por Defecto (Look)
              </span>
              <ProjectionFontSelect
                value={settings.defaultFontFamily}
                onChange={(family) => onUpdateSettings({ defaultFontFamily: family })}
                customFonts={customFonts}
                ariaLabel="Tipografía global por defecto"
                className="w-full px-3 py-2 text-sm text-white bg-[#0A192F] border border-[#D4AF37]/40 rounded-[2px] focus:border-[#D4AF37] focus:outline-none cursor-pointer"
              />
            </label>
          </div>

          {/* Vista previa en vivo del Look tipográfico global */}
          <div className="p-4 rounded-[2px] bg-[#0A192F] border border-[#D4AF37]/40 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px] font-[family-name:var(--font-mono)] uppercase tracking-[0.14em] text-[#D4AF37]">
              <span>Vista previa · {globalFontMeta.label}</span>
              <span>
                {FONT_CATEGORY_LABELS[globalFontMeta.category]} · peso {globalFontMeta.recommendedWeight}
              </span>
            </div>
            <p
              className="text-lg sm:text-xl text-white tfv-slide-text"
              style={{
                fontFamily: globalFontMeta.cssFamily,
                fontWeight: globalFontMeta.recommendedWeight,
                lineHeight: globalFontMeta.lineHeight,
                letterSpacing: globalFontMeta.letterSpacing,
              }}
            >
              “Jehová es mi pastor; nada me faltará.” — Salmos 23:1
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[rgba(245,246,248,0.08)] items-center">
            <div className="space-y-2.5">
              <label className="inline-flex items-center gap-2.5 text-xs text-[#e6e8ed] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.autoFitEnabled ?? true}
                  onChange={(e) => onUpdateSettings({ autoFitEnabled: e.target.checked })}
                  className="accent-[#d4af37] rounded cursor-pointer"
                />
                <span>Auto-Fit real a toda la ventana por defecto</span>
              </label>
              <label className="inline-flex items-center gap-2.5 text-xs text-[#e6e8ed] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.fadeEnabled ?? true}
                  onChange={(e) => onUpdateSettings({ fadeEnabled: e.target.checked })}
                  className="accent-[#d4af37] rounded cursor-pointer"
                />
                <span>Transición suave (fade) al cambiar diapositiva o fondo</span>
              </label>
            </div>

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

        {/* Sección: Fuentes Locales de Cabina (.ttf, .otf, .woff2) */}
        {onImportCustomFont && (
          <section className="p-5 bg-[#0A192F]/70 border border-[#D4AF37]/35 rounded-[2px] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-[#D4AF37]" />
                <h2 className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.16em] font-semibold text-[#D4AF37]">
                  Fuentes Locales de Cabina (.ttf · .otf · .woff2)
                </h2>
              </div>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#c8ccd6]">
                {customFonts.length} {customFonts.length === 1 ? 'fuente cargada' : 'fuentes cargadas'}
              </span>
            </div>

            <p className="text-xs text-[#c8ccd6] leading-relaxed">
              Carga cualquier tipografía instalada en tu equipo de cabina. Se guarda en IndexedDB y se sincroniza automáticamente con la ventana externa del proyector vía FontFace API.
            </p>

            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[200px]">
                <span className="block text-[11px] font-medium text-[#c8ccd6] mb-1">
                  Categoría sugerida (ajusta interlineado y sombra)
                </span>
                <select
                  value={fontCategory}
                  onChange={(e) => setFontCategory(e.target.value as ProjectionFontCategory)}
                  className="w-full px-3 py-2 text-xs text-white bg-[#0c0d11] border border-[#D4AF37]/35 rounded-[2px] focus:border-[#D4AF37] focus:outline-none cursor-pointer"
                >
                  <option value="cancion">Canciones / Sans-serif</option>
                  <option value="biblia">Biblia / Serif editorial</option>
                  <option value="titulo">Títulos / Condensada</option>
                  <option value="mono">Monoespaciada / Referencias</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => customFontInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0A192F] bg-[#D4AF37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Cargar fuente local</span>
              </button>
              <input
                ref={customFontInputRef}
                type="file"
                accept=".ttf,.otf,.woff2,.woff,font/ttf,font/otf,font/woff2"
                onChange={handleCustomFontUpload}
                className="hidden"
              />
            </div>

            {fontNotice && (
              <div
                className={`px-3.5 py-2 rounded-[2px] text-xs border ${
                  fontNotice.type === 'success'
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/50 border-red-500/40 text-red-200'
                }`}
              >
                {fontNotice.text}
              </div>
            )}

            {customFonts.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[rgba(245,246,248,0.1)]">
                {customFonts.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#0c0d11]/85 border border-[rgba(245,246,248,0.1)] rounded-[2px]"
                  >
                    <div className="min-w-0">
                      <p
                        className="text-base text-white truncate"
                        style={{
                          fontFamily: `"${rec.familyName}", system-ui, sans-serif`,
                          fontWeight: rec.recommendedWeight,
                        }}
                      >
                        {rec.label} — Abcdefg 123
                      </p>
                      <p className="font-[family-name:var(--font-mono)] text-[10px] text-[#828795] truncate">
                        {rec.fileName} · {FONT_CATEGORY_LABELS[rec.category]}
                      </p>
                    </div>
                    {onDeleteCustomFont && (
                      <button
                        type="button"
                        disabled={liveSafeLock}
                        onClick={() => void onDeleteCustomFont(rec)}
                        title={
                          liveSafeLock
                            ? 'Bloqueado por Seguro en Vivo'
                            : 'Eliminar fuente local'
                        }
                        className="p-2 text-[#828795] hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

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
            {liveSafeLock ? (
              <span className="text-xs text-amber-300/80">
                Desactiva «Seguro en Vivo» para restaurar datos
              </span>
            ) : !confirmReset ? (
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
