import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minus,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  Type,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AppSettings,
  CountdownConfig,
  CountdownDisplayMode,
  CustomFontRecord,
  NextPreviewInfo,
  OutputStyle,
  ProjectionMode,
  SlideBackground,
  SlideItem,
  TickerConfig,
  TickerPosition,
  TickerSpeed,
  VideoPlaybackState,
} from '../types';
import { formatTimeMMSS } from '../utils/format';
import { ProjectionSurface } from './ProjectionSurface';

interface ControlPanelProps {
  liveSlide: SlideItem | null;
  liveBackground: SlideBackground;
  nextSlide: SlideItem | null;
  nextBackground: SlideBackground;
  nextItem?: NextPreviewInfo | null;
  mediaKind?: 'slide' | 'image' | 'video' | 'pdf';
  videoState?: VideoPlaybackState | null;
  allMuted?: boolean;
  mode: ProjectionMode;
  outputStyle: OutputStyle;
  logoBackground: SlideBackground;
  settings: AppSettings;
  customFonts?: CustomFontRecord[];
  fontsVersion?: number;
  ticker: TickerConfig;
  countdown: CountdownConfig;
  countdownRemaining: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSetMode: (mode: ProjectionMode) => void;
  onSetOutputStyle: (style: OutputStyle) => void;
  onOpenFullscreen: () => void;
  onOpenProjectorWindow?: () => void;
  onOpenBackgroundManager: () => void;
  onUpdateTicker: (patch: Partial<TickerConfig>) => void;
  onUpdateCountdown: (patch: Partial<CountdownConfig>) => void;
  onStartCountdown: () => void;
  onPauseCountdown: () => void;
  onResetCountdown: (newDurationSeconds?: number) => void;
  onAdjustCountdown: (deltaSeconds: number) => void;
}

const TIMER_PRESETS = [
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '15m', seconds: 900 },
];

const OUTPUT_STYLES: Array<{ id: OutputStyle; label: string; hint: string }> = [
  { id: 'standard', label: 'Estándar', hint: 'Pantalla completa tradicional' },
  { id: 'lower-third', label: 'Tercio inf.', hint: 'Franja inferior elegante sobre fondo' },
  { id: 'chroma-green', label: 'Croma Verde', hint: 'Fondo verde #00FF00 para OBS/stream' },
  { id: 'chroma-blue', label: 'Croma Azul', hint: 'Fondo azul #0000FF para OBS/stream' },
];

export function ControlPanel({
  liveSlide,
  liveBackground,
  nextSlide,
  nextBackground,
  nextItem = null,
  mediaKind = 'slide',
  videoState = null,
  allMuted = false,
  mode,
  outputStyle,
  logoBackground,
  settings,
  customFonts = [],
  fontsVersion = 0,
  ticker,
  countdown,
  countdownRemaining,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onSetMode,
  onSetOutputStyle,
  onOpenFullscreen,
  onOpenProjectorWindow,
  onOpenBackgroundManager,
  onUpdateTicker,
  onUpdateCountdown,
  onStartCountdown,
  onPauseCountdown,
  onResetCountdown,
  onAdjustCountdown,
}: ControlPanelProps) {
  const [inputMinutes, setInputMinutes] = useState(
    String(Math.floor(countdown.durationSeconds / 60))
  );
  const [inputSeconds, setInputSeconds] = useState(
    String(countdown.durationSeconds % 60)
  );

  // Mantener sincronizados los campos cuando cambia la duración externamente
  useEffect(() => {
    setInputMinutes(String(Math.floor(countdown.durationSeconds / 60)));
    setInputSeconds(String(countdown.durationSeconds % 60));
  }, [countdown.durationSeconds]);

  const applyCustomTimer = () => {
    const m = Math.max(0, Math.min(180, parseInt(inputMinutes, 10) || 0));
    const s = Math.max(0, Math.min(59, parseInt(inputSeconds, 10) || 0));
    const total = Math.max(1, m * 60 + s);
    setInputMinutes(String(Math.floor(total / 60)));
    setInputSeconds(String(total % 60));
    onResetCountdown(total);
  };

  const applyPresetTimer = (seconds: number) => {
    setInputMinutes(String(Math.floor(seconds / 60)));
    setInputSeconds(String(seconds % 60));
    onResetCountdown(seconds);
  };

  const modeLabel =
    mode === 'black'
      ? 'Pantalla Negra'
      : mode === 'clear-text'
        ? 'Solo Fondo'
        : mode === 'logo'
          ? 'Logo'
          : outputStyle === 'chroma-green'
            ? 'Croma Verde'
            : outputStyle === 'chroma-blue'
              ? 'Croma Azul'
              : outputStyle === 'lower-third'
                ? 'Tercio Inferior'
                : 'Mostrar Texto';

  const isTimerExpired = countdownRemaining <= 0 && countdown.durationSeconds > 0;
  const isTimerWarning = countdownRemaining > 0 && countdownRemaining <= 60;

  return (
    <aside className="w-full lg:w-[372px] xl:w-[400px] shrink-0 bg-[#13151b]/70 border-l border-[rgba(245,246,248,0.08)] overflow-y-auto">
      <div className="p-4 space-y-5">
        {/* MONITOR PRINCIPAL: DIAPOSITIVA EN VIVO */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-[family-name:var(--font-mono)] text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#d4af37]">
              Diapositiva en Vivo
            </h2>
            <span className="text-[11px] text-[#c8ccd6]">{modeLabel}</span>
          </div>
          <div className="rounded-[2px] overflow-hidden ring-2 ring-[#d4af37]/80 bg-black shadow-lg">
            <ProjectionSurface
              slide={liveSlide}
              background={liveBackground}
              mode={mode}
              outputStyle={outputStyle}
              logoBackground={logoBackground}
              settings={settings}
              ticker={ticker}
              countdown={countdown}
              countdownRemaining={countdownRemaining}
              mediaKind={mediaKind}
              videoState={videoState}
              allMuted={allMuted}
              transitionEnabled={settings.fadeEnabled}
              transitionDurationMs={settings.fadeDurationMs}
              customFonts={customFonts}
              fontsVersion={fontsVersion}
            />
          </div>
          <div className="mt-2 space-y-2">
            {onOpenProjectorWindow && (
              <button
                type="button"
                onClick={onOpenProjectorWindow}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Abrir Pantalla de Proyector</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenFullscreen}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-medium text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Pantalla completa</span>
              </button>
              <button
                type="button"
                onClick={onOpenBackgroundManager}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-medium text-[#f5f6f8] bg-[#0c0d11] hover:bg-[#191c24] border border-[rgba(245,246,248,0.12)] rounded-[2px] transition-colors whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Gestor de fondos</span>
              </button>
            </div>
          </div>
        </div>

        {/* CONTROLES PRINCIPALES DE SALIDA */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-white bg-[#0c0d11] hover:bg-[#191c24] disabled:opacity-40 disabled:cursor-not-allowed border border-[rgba(245,246,248,0.12)] rounded-[2px] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 disabled:cursor-not-allowed rounded-[2px] transition-colors cursor-pointer"
            >
              <span>Siguiente</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 4 Botones de pantalla limpia estilo ProPresenter */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSetMode('normal')}
              title="Mostrar texto y fondo normalmente (Atajo: N)"
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                mode === 'normal'
                  ? 'bg-[#d4af37] border-[#d4af37] text-[#090a0d] font-semibold'
                  : 'bg-[#0c0d11] hover:bg-[#191c24] border-[rgba(245,246,248,0.08)] text-[#e6e8ed]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Mostrar texto (N)</span>
            </button>

            <button
              type="button"
              onClick={() => onSetMode(mode === 'clear-text' ? 'normal' : 'clear-text')}
              title="Ocultar solo el texto y mantener el fondo (Atajo: C)"
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                mode === 'clear-text'
                  ? 'bg-[#d4af37] border-[#d4af37] text-[#090a0d] font-semibold'
                  : 'bg-[#0c0d11] hover:bg-[#191c24] border-[rgba(245,246,248,0.08)] text-[#e6e8ed]'
              }`}
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Solo fondo (C)</span>
            </button>

            <button
              type="button"
              onClick={() => onSetMode(mode === 'black' ? 'normal' : 'black')}
              title="Pantalla completamente negra (Atajo: B)"
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                mode === 'black'
                  ? 'bg-red-700/90 border-red-400 text-white font-semibold'
                  : 'bg-[#0c0d11] hover:bg-[#191c24] border-[rgba(245,246,248,0.08)] text-[#e6e8ed]'
              }`}
            >
              <MonitorOff className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Negra (B)</span>
            </button>

            <button
              type="button"
              onClick={() => onSetMode(mode === 'logo' ? 'normal' : 'logo')}
              title="Mostrar el logo de la iglesia (Atajo: L)"
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                mode === 'logo'
                  ? 'bg-[#d4af37] border-[#d4af37] text-[#090a0d] font-semibold'
                  : 'bg-[#0c0d11] hover:bg-[#191c24] border-[rgba(245,246,248,0.08)] text-[#e6e8ed]'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Logo (L)</span>
            </button>
          </div>

          {/* ESTILO DE SALIDA (ESTÁNDAR / TERCIO INFERIOR / CROMA OBS) */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-[#828795]">
                <Layers className="w-3 h-3 text-[#d4af37]" />
                <span>Formato de Salida / OBS</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {OUTPUT_STYLES.map((opt) => {
                const active = outputStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetOutputStyle(opt.id)}
                    title={opt.hint}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer truncate ${
                      active
                        ? opt.id === 'chroma-green'
                          ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200 font-semibold'
                          : opt.id === 'chroma-blue'
                            ? 'bg-blue-600/25 border-blue-400 text-blue-200 font-semibold'
                            : 'bg-[#191c24] border-[#d4af37] text-[#d4af37] font-semibold'
                        : 'bg-[#0c0d11] border-[rgba(245,246,248,0.08)] text-[#c8ccd6] hover:border-[rgba(245,246,248,0.2)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* MONITOR SECUNDARIO: A CONTINUACIÓN / SIGUIENTE */}
        <div className="pt-4 border-t border-[rgba(245,246,248,0.08)]">
          <div className="flex items-center justify-between mb-2 gap-2">
            <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#e6e8ed] whitespace-nowrap">
              A continuación / Siguiente
            </h3>
            <span className="text-[11px] text-[#d4af37]/85 truncate max-w-[180px]">
              {nextItem?.label ?? (nextSlide ? nextSlide.label : 'Fin del bloque')}
            </span>
          </div>
          {nextSlide ? (
            <button
              type="button"
              onClick={onNext}
              title="Haz clic para proyectar la siguiente diapositiva"
              className="w-full rounded-[2px] overflow-hidden ring-1 ring-[rgba(245,246,248,0.12)] hover:ring-[#d4af37] transition-all cursor-pointer block"
            >
              <ProjectionSurface
                slide={nextSlide}
                background={nextBackground}
                mode="normal"
                outputStyle={outputStyle}
                logoBackground={logoBackground}
                settings={settings}
                customFonts={customFonts}
                fontsVersion={fontsVersion}
                isThumbnail
              />
            </button>
          ) : nextItem ? (
            <div className="w-full rounded-[2px] bg-[#090a0d] border border-[#d4af37]/30 overflow-hidden">
              {nextItem.background?.mediaId ? (
                <div className="aspect-video w-full">
                  <ProjectionSurface
                    slide={null}
                    background={nextItem.background}
                    mode="normal"
                    logoBackground={logoBackground}
                    settings={settings}
                    mediaKind={nextItem.kind === 'pdf' ? 'pdf' : 'image'}
                    isThumbnail
                  />
                </div>
              ) : (
                <div className="p-3 space-y-1">
                  <p className="text-[10px] font-semibold text-[#d4af37] uppercase tracking-wide">
                    {nextItem.kind === 'verse'
                      ? 'Próximo versículo'
                      : nextItem.kind === 'stanza'
                        ? 'Próxima estrofa'
                        : nextItem.kind === 'pdf'
                          ? 'Próxima página PDF'
                          : nextItem.kind === 'rundown'
                            ? 'Siguiente en cola'
                            : 'Siguiente'}
                  </p>
                  <p className="text-xs font-medium text-white line-clamp-2">{nextItem.text}</p>
                  {nextItem.subtitle && (
                    <p className="text-[11px] text-[#828795] truncate">{nextItem.subtitle}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="aspect-video w-full rounded-[2px] bg-[#090a0d] border border-dashed border-[rgba(245,246,248,0.12)] flex items-center justify-center">
              <span className="text-xs text-[#828795]">No hay más elementos a continuación</span>
            </div>
          )}
        </div>

        {/* CUENTA REGRESIVA / CRONÓMETRO */}
        <div className="pt-4 border-t border-[rgba(245,246,248,0.08)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#e6e8ed]">
              Cuenta Regresiva
            </h3>
            <button
              type="button"
              onClick={() =>
                onUpdateCountdown({ showOnProjection: !countdown.showOnProjection })
              }
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                countdown.showOnProjection
                  ? 'text-[#d4af37]'
                  : 'text-[#828795] hover:text-[#e6e8ed]'
              }`}
              title="Alternar entre proyectar al público o dejar solo en consola de retorno"
            >
              {countdown.showOnProjection ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>En proyección</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Solo retorno</span>
                </>
              )}
            </button>
          </div>

          <div
            className={`bg-[#090a0d] rounded-[2px] p-3.5 border space-y-3 transition-colors ${
              isTimerExpired
                ? 'border-red-500/75'
                : isTimerWarning
                  ? 'border-amber-400/60'
                  : 'border-[rgba(245,246,248,0.08)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`font-[family-name:var(--font-mono)] text-3xl font-semibold tabular-nums tracking-wider ${
                    isTimerExpired
                      ? 'text-red-400 animate-tfv-countdown-alert'
                      : isTimerWarning
                        ? 'text-amber-300'
                        : 'text-white'
                  }`}
                >
                  {formatTimeMMSS(countdownRemaining)}
                </span>
                {isTimerExpired && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-red-500/20 text-red-300 border border-red-500/40 rounded-[2px]">
                    <AlertTriangle className="w-3 h-3" />
                    Fin
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!countdown.isRunning ? (
                  <button
                    type="button"
                    onClick={onStartCountdown}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#090a0d] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Iniciar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPauseCountdown}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-[2px] transition-colors cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onResetCountdown()}
                  title="Reiniciar cuenta regresiva"
                  className="p-2 text-[#c8ccd6] hover:text-white bg-[#13151b] hover:bg-[#191c24] rounded-[2px] transition-colors cursor-pointer"
                  aria-label="Reiniciar cuenta regresiva"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Ajuste rápido en vivo (-1m / +1m) y presets */}
            <div className="grid grid-cols-6 gap-1">
              <button
                type="button"
                onClick={() => onAdjustCountdown(-60)}
                title="Restar 1 minuto en vivo"
                className="inline-flex items-center justify-center gap-0.5 py-1 text-[11px] font-[family-name:var(--font-mono)] text-[#c8ccd6] bg-[#13151b] hover:bg-[#191c24] hover:text-white border border-[rgba(245,246,248,0.1)] rounded-[2px] cursor-pointer"
              >
                <Minus className="w-2.5 h-2.5" />
                <span>1m</span>
              </button>
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPresetTimer(preset.seconds)}
                  className={`py-1 text-[11px] font-[family-name:var(--font-mono)] tabular-nums rounded-[2px] border transition-colors cursor-pointer ${
                    countdown.durationSeconds === preset.seconds && !countdown.isRunning
                      ? 'bg-[#191c24] border-[#d4af37]/70 text-[#d4af37]'
                      : 'bg-[#0c0d11] border-[rgba(245,246,248,0.08)] text-[#c8ccd6] hover:border-[#d4af37]/45 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onAdjustCountdown(60)}
                title="Sumar 1 minuto en vivo"
                className="inline-flex items-center justify-center gap-0.5 py-1 text-[11px] font-[family-name:var(--font-mono)] text-[#d4af37] bg-[#13151b] hover:bg-[#191c24] border border-[#d4af37]/30 rounded-[2px] cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>1m</span>
              </button>
            </div>

            {/* Configurar minutos / segundos */}
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
              <label className="block">
                <span className="block text-[10px] text-[#828795] mb-1">Minutos</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={inputMinutes}
                  onChange={(e) => setInputMinutes(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-[family-name:var(--font-mono)] tabular-nums text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37]/70 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] text-[#828795] mb-1">Segundos</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={inputSeconds}
                  onChange={(e) => setInputSeconds(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-[family-name:var(--font-mono)] tabular-nums text-white bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded-[2px] focus:border-[#d4af37]/70 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={applyCustomTimer}
                className="px-3 py-1.5 text-xs font-medium text-[#e6e8ed] bg-[#13151b] hover:bg-[#191c24] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                Fijar
              </button>
            </div>

            {/* Etiqueta y posición */}
            <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
              <input
                type="text"
                value={countdown.label}
                onChange={(e) => onUpdateCountdown({ label: e.target.value })}
                placeholder="Etiqueta (ej. Iniciamos en)"
                className="px-2.5 py-1.5 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] focus:border-[#d4af37]/70 focus:outline-none"
              />
              <select
                value={countdown.displayMode}
                onChange={(e) =>
                  onUpdateCountdown({ displayMode: e.target.value as CountdownDisplayMode })
                }
                aria-label="Posición de la cuenta regresiva"
                className="px-2 py-1.5 text-xs text-[#e6e8ed] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] focus:border-[#d4af37]/70 focus:outline-none cursor-pointer"
              >
                <option value="corner">Esquina</option>
                <option value="center">Centro</option>
              </select>
            </div>
          </div>
        </div>

        {/* AVISOS EN MOVIMIENTO (TICKER) */}
        <div className="pt-4 border-t border-[rgba(245,246,248,0.08)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#e6e8ed]">
              Avisos Deslizantes (Ticker)
            </h3>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-[family-name:var(--font-mono)] uppercase tracking-wider ${
                ticker.enabled ? 'text-emerald-400' : 'text-[#828795]'
              }`}
            >
              <Radio className="w-3 h-3" />
              {ticker.enabled ? 'En aire' : 'Inactivo'}
            </span>
          </div>

          <div className="bg-[#090a0d] rounded-[2px] p-3.5 border border-[rgba(245,246,248,0.08)] space-y-2.5">
            <textarea
              rows={2}
              value={ticker.text}
              onChange={(e) => onUpdateTicker({ text: e.target.value })}
              placeholder="Escribe el aviso que correrá en la proyección sin cortar el versículo ni la canción..."
              className="w-full px-2.5 py-2 text-xs text-white placeholder:text-[#636875] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] resize-none focus:border-[#d4af37]/70 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-[10px] text-[#828795] mb-1">Posición</span>
                <select
                  value={ticker.position}
                  onChange={(e) =>
                    onUpdateTicker({ position: e.target.value as TickerPosition })
                  }
                  className="w-full px-2 py-1.5 text-xs text-[#e6e8ed] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37]/70 focus:outline-none"
                >
                  <option value="bottom">Barra inferior</option>
                  <option value="top">Barra superior</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-[10px] text-[#828795] mb-1">Velocidad</span>
                <select
                  value={ticker.speed}
                  onChange={(e) => onUpdateTicker({ speed: e.target.value as TickerSpeed })}
                  className="w-full px-2 py-1.5 text-xs text-[#e6e8ed] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer focus:border-[#d4af37]/70 focus:outline-none"
                >
                  <option value="slow">Lenta</option>
                  <option value="normal">Normal</option>
                  <option value="fast">Rápida</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={!ticker.text.trim() && !ticker.enabled}
              onClick={() => onUpdateTicker({ enabled: !ticker.enabled })}
              className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-[2px] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                ticker.enabled
                  ? 'bg-red-600/20 hover:bg-red-600/30 border-red-500/60 text-red-200'
                  : 'bg-[#d4af37] hover:bg-[#e5c458] border-[#d4af37] text-[#090a0d]'
              }`}
            >
              {ticker.enabled ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Retirar aviso de proyección</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Enviar aviso a proyección</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* GUÍA COMPACTA DE ATAJOS DE TECLADO */}
        <div className="pt-4 border-t border-[rgba(245,246,248,0.08)] space-y-2.5">
          <h3 className="font-[family-name:var(--font-mono)] text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#e6e8ed]">
            Atajos Rápidos en Vivo
          </h3>
          <div className="bg-[#090a0d] rounded-[2px] p-3 border border-[rgba(245,246,248,0.08)] grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
            {[
              ['→ / ↓ / Esp', 'Siguiente'],
              ['← / ↑', 'Anterior'],
              ['1 – 9', 'Ir a sección'],
              ['Ctrl + K', 'Buscar rápido'],
              ['B', 'Pantalla negra'],
              ['L', 'Logo iglesia'],
              ['C', 'Solo fondo'],
              ['N', 'Mostrar texto'],
              ['M', 'Silenciar todo'],
              ['F', 'Pantalla completa'],
            ].map(([keyLabel, action]) => (
              <div key={keyLabel} className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-[#c8ccd6] truncate">{action}</span>
                <kbd className="px-1.5 py-0.5 text-[10px] font-[family-name:var(--font-mono)] text-[#d4af37] bg-[#0c0d11] border border-[rgba(245,246,248,0.12)] rounded shrink-0 whitespace-nowrap">
                  {keyLabel}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
