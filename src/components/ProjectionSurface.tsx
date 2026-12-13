import { useEffect, useRef, type CSSProperties } from 'react';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import { useResolvedBackgroundUrl } from '../hooks/useMediaUrl';
import type {
  AppSettings,
  CountdownConfig,
  ProjectionMode,
  SlideBackground,
  SlideItem,
  TickerConfig,
  VideoPlaybackState,
} from '../types';
import { formatTimeMMSS, getTickerDurationSeconds } from '../utils/format';

interface ProjectionSurfaceProps {
  slide: SlideItem | null;
  background: SlideBackground;
  mode: ProjectionMode;
  logoBackground: SlideBackground;
  settings: AppSettings;
  ticker?: TickerConfig;
  countdown?: CountdownConfig;
  /** Segundos restantes ya calculados por el reloj maestro */
  countdownRemaining?: number;
  /** Tipo de contenido proyectado (permite ajustar encuadre de fotos/PDF/video) */
  mediaKind?: 'slide' | 'image' | 'video' | 'pdf';
  /** Estado sincronizado de reproducción para videos proyectados */
  videoState?: VideoPlaybackState | null;
  /** Silencio global (M) */
  allMuted?: boolean;
  /** Transición suave fade al cambiar diapositiva o fondo */
  transitionEnabled?: boolean;
  transitionDurationMs?: number;
  /** Modo miniatura desactiva video autoplay y efectos pesados para máximo rendimiento */
  isThumbnail?: boolean;
  /** Fuerza 16:9 (operador) o llena completamente la pantalla (ventana de proyección) */
  fillViewport?: boolean;
  className?: string;
}

/**
 * Lienzo de renderizado unificado usado por miniaturas, monitor en vivo,
 * vista siguiente y ventana secundaria de proyección.
 * Usa Container Queries (cqw) para que el tamaño y salto de línea del texto
 * sean exactamente proporcionales en cualquier pantalla o proyector.
 */
export function ProjectionSurface({
  slide,
  background,
  mode,
  logoBackground,
  settings,
  ticker,
  countdown,
  countdownRemaining = 0,
  mediaKind = 'slide',
  videoState = null,
  allMuted = false,
  transitionEnabled,
  transitionDurationMs,
  isThumbnail = false,
  fillViewport = false,
  className = '',
}: ProjectionSurfaceProps) {
  const effectiveBackground = mode === 'logo' ? logoBackground : background;
  const resolvedMediaUrl = useResolvedBackgroundUrl(effectiveBackground);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSeekNonceRef = useRef<number>(0);

  const isBlack = mode === 'black';
  const isClearText = mode === 'clear-text';
  const isLogoMode = mode === 'logo';
  const isContainMedia = mediaKind === 'pdf' || mediaKind === 'image';
  const isProjectedVideo = mediaKind === 'video' && effectiveBackground.type === 'video';

  const fadeActive =
    !isThumbnail && (transitionEnabled ?? settings.fadeEnabled ?? true);
  const fadeMs = transitionDurationMs ?? settings.fadeDurationMs ?? 320;
  const fadeStyle: CSSProperties | undefined = fadeActive
    ? ({ '--tfv-fade-duration': `${fadeMs}ms` } as CSSProperties)
    : undefined;

  // Sincronizar controles de reproducción, volumen, bucle y reinicio del video proyectado
  useEffect(() => {
    const el = videoRef.current;
    if (!el || isThumbnail || !isProjectedVideo) return;

    const shouldMute = Boolean(allMuted || videoState?.isMuted || isBlack);
    el.muted = shouldMute;
    el.loop = videoState?.isLooping ?? true;
    el.volume = Math.max(0, Math.min(1, videoState?.volume ?? 0.8));

    if (
      videoState &&
      videoState.seekNonce > 0 &&
      videoState.seekNonce !== lastSeekNonceRef.current &&
      typeof videoState.seekTarget === 'number'
    ) {
      lastSeekNonceRef.current = videoState.seekNonce;
      try {
        el.currentTime = Math.max(0, videoState.seekTarget);
      } catch {
        // Ignorar si aún no cargaron los metadatos
      }
    }

    if (isBlack) {
      el.pause();
    } else if (videoState?.isPlaying) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [
    isThumbnail,
    isProjectedVideo,
    isBlack,
    allMuted,
    videoState?.isPlaying,
    videoState?.isLooping,
    videoState?.volume,
    videoState?.isMuted,
    videoState?.seekNonce,
    videoState?.seekTarget,
    resolvedMediaUrl,
  ]);

  const baseFontPx = slide?.fontSize ?? settings.defaultFontSize ?? 46;
  const textLen = slide?.text?.length ?? 0;
  const lineCount = slide?.text ? slide.text.split('\n').length : 1;

  // Ajuste automático para lectura a distancia: evita desbordes en versículos largos
  let autoScale = 1;
  if (textLen > 320 || lineCount >= 8) {
    autoScale = 0.62;
  } else if (textLen > 230 || lineCount >= 7) {
    autoScale = 0.72;
  } else if (textLen > 165 || lineCount >= 6) {
    autoScale = 0.82;
  } else if (textLen > 115 || lineCount >= 5) {
    autoScale = 0.9;
  }

  const effectiveFontPx = Math.max(24, Math.round(baseFontPx * autoScale));
  const fontSizeCqw = `${((effectiveFontPx / 1280) * 100).toFixed(2)}cqw`;
  const subtitleSizeCqw = `${((Math.max(19, Math.min(28, baseFontPx * 0.46)) / 1280) * 100).toFixed(2)}cqw`;

  const alignmentClass =
    slide?.align === 'left'
      ? 'text-left items-start'
      : slide?.align === 'right'
        ? 'text-right items-end'
        : 'text-center items-center';

  const fontFamilyClass =
    (slide?.fontFamily ?? settings.defaultFontFamily) === 'display'
      ? 'font-[family-name:var(--font-display)] tracking-wide'
      : 'font-[family-name:var(--font-sans)]';

  const bgStyle: CSSProperties = isBlack
    ? { backgroundColor: '#000000' }
    : mediaKind === 'pdf'
      ? { backgroundColor: '#FFFFFF' }
      : effectiveBackground.type === 'color'
        ? { backgroundColor: effectiveBackground.value }
        : effectiveBackground.type === 'gradient'
          ? { backgroundImage: effectiveBackground.value }
          : { backgroundColor: '#0A192F' };

  const showTicker = Boolean(
    !isThumbnail && !isBlack && ticker?.enabled && ticker.text.trim().length > 0
  );
  const showCountdown = Boolean(!isThumbnail && !isBlack && countdown?.showOnProjection);
  const tickerDuration = ticker ? getTickerDurationSeconds(ticker.speed) : 22;
  const logoSrc = settings.logoUrl || DEFAULT_EAGLE_LOGO_URL;

  const contentKey = `${mode}:${slide?.id ?? 'none'}:${effectiveBackground.id}:${mediaKind}`;

  return (
    <div
      className={`relative overflow-hidden select-none ${
        fillViewport ? 'w-full h-full' : 'aspect-video w-full'
      } ${className}`}
      style={{
        ...bgStyle,
        containerType: 'inline-size',
      }}
    >
      {/* Fondo de imagen o página PDF / Foto a pantalla completa */}
      {!isBlack && effectiveBackground.type === 'image' && resolvedMediaUrl && (
        <img
          key={`img-${effectiveBackground.id}-${effectiveBackground.mediaId ?? resolvedMediaUrl.slice(-18)}`}
          src={resolvedMediaUrl}
          alt={effectiveBackground.name}
          referrerPolicy="no-referrer"
          style={fadeStyle}
          className={`absolute inset-0 w-full h-full ${
            isContainMedia ? 'object-contain' : 'object-cover'
          } ${fadeActive ? 'tfv-fade-layer' : ''}`}
          draggable={false}
        />
      )}

      {/* Fondo de video local o video proyectado en vivo */}
      {!isBlack && effectiveBackground.type === 'video' && resolvedMediaUrl && (
        <video
          ref={videoRef}
          key={`vid-${effectiveBackground.mediaId ?? effectiveBackground.id}`}
          src={resolvedMediaUrl}
          className={`absolute inset-0 w-full h-full ${
            isProjectedVideo ? 'object-contain bg-black' : 'object-cover'
          }`}
          autoPlay={!isThumbnail && (!isProjectedVideo || Boolean(videoState?.isPlaying))}
          loop={isProjectedVideo ? (videoState?.isLooping ?? true) : true}
          muted={isThumbnail || allMuted || (isProjectedVideo ? Boolean(videoState?.isMuted) : true)}
          playsInline
          preload={isThumbnail ? 'metadata' : 'auto'}
        />
      )}

      {/* Capa oscura para garantizar alto contraste de lectura (omitida en PDF/fotos/videos limpios) */}
      {!isBlack && !isContainMedia && !isProjectedVideo && (effectiveBackground.scrimOpacity ?? 0) > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, rgba(7, 13, 25, ${Math.min(
              0.92,
              effectiveBackground.scrimOpacity * 0.9
            )}) 0%, rgba(7, 13, 25, ${effectiveBackground.scrimOpacity}) 50%, rgba(7, 13, 25, ${Math.min(
              0.94,
              effectiveBackground.scrimOpacity * 1.08
            )}) 100%)`,
          }}
        />
      )}

      {/* Modo Logo / Fondo de la Iglesia */}
      {!isBlack && isLogoMode && (
        <div
          key="mode-logo"
          style={fadeStyle}
          className={`relative z-10 w-full h-full flex flex-col items-center justify-center p-[6cqw] ${
            fadeActive ? 'tfv-fade-layer' : ''
          }`}
        >
          <div
            className="rounded-full overflow-hidden border border-[#D4AF37]/55 shadow-2xl bg-[#0A192F]"
            style={{ width: '19cqw', height: '19cqw' }}
          >
            <img
              src={logoSrc}
              alt={`Logo ${settings.churchName}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <h1
            className="tfv-slide-text font-[family-name:var(--font-display)] font-semibold text-[#F8FAFC] tracking-[0.06em] mt-[2.6cqw] text-center"
            style={{ fontSize: '4.2cqw', lineHeight: 1.15 }}
          >
            {settings.churchName}
          </h1>
          <div
            className="bg-[#D4AF37] mt-[1.5cqw]"
            style={{ width: '8cqw', height: '0.22cqw', opacity: 0.85 }}
          />
        </div>
      )}

      {/* Texto principal de la diapositiva con soporte de versión paralela opcional */}
      {!isBlack && !isClearText && !isLogoMode && !isContainMedia && !isProjectedVideo && slide && (
        <div
          key={contentKey}
          style={fadeStyle}
          className={`relative z-10 w-full h-full flex flex-col justify-center px-[7cqw] py-[6cqw] ${alignmentClass} ${
            fadeActive ? 'tfv-fade-layer' : ''
          }`}
        >
          {slide.parallelText ? (
            <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="flex flex-col">
                <span className="font-[family-name:var(--font-mono)] text-[1.4cqw] text-[#D4AF37] uppercase tracking-[0.14em] mb-1">
                  {slide.subtitle?.split('·')[1]?.trim() || 'RV1960'}
                </span>
                <p
                  className={`tfv-slide-text whitespace-pre-line font-semibold text-white leading-[1.28] break-words overflow-hidden ${fontFamilyClass}`}
                  style={{ fontSize: `max(22px, calc(${fontSizeCqw} * 0.88))` }}
                >
                  {slide.text}
                </p>
              </div>
              <div className="flex flex-col border-t md:border-t-0 md:border-l border-white/15 pt-4 md:pt-0 md:pl-6">
                <span className="font-[family-name:var(--font-mono)] text-[1.4cqw] text-[#38bdf8] uppercase tracking-[0.14em] mb-1">
                  {slide.parallelSubtitle || 'Paralela'}
                </span>
                <p
                  className={`tfv-slide-text whitespace-pre-line font-semibold text-slate-100 leading-[1.28] break-words overflow-hidden ${fontFamilyClass}`}
                  style={{ fontSize: `max(22px, calc(${fontSizeCqw} * 0.88))` }}
                >
                  {slide.parallelText}
                </p>
              </div>
            </div>
          ) : (
            <>
              <p
                className={`tfv-slide-text whitespace-pre-line font-semibold text-white leading-[1.28] max-w-full break-words overflow-hidden ${fontFamilyClass}`}
                style={{ fontSize: fontSizeCqw }}
              >
                {slide.text}
              </p>
              {slide.subtitle && (
                <p
                  className="tfv-slide-text font-medium text-[#E5C675] tracking-[0.04em] mt-[2.1cqw]"
                  style={{ fontSize: subtitleSizeCqw }}
                >
                  {slide.subtitle}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Cuenta regresiva opcional en proyección */}
      {showCountdown &&
        countdown &&
        (countdown.displayMode === 'center' && (isClearText || isLogoMode || !slide) ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
            {countdown.label && (
              <span
                className="text-[#E5C675] font-medium tracking-[0.12em] uppercase tfv-slide-text"
                style={{ fontSize: '2.1cqw', marginBottom: '0.8cqw' }}
              >
                {countdown.label}
              </span>
            )}
            <span
              className="font-[family-name:var(--font-mono)] font-semibold tabular-nums text-white tfv-slide-text"
              style={{ fontSize: '11cqw', lineHeight: 1 }}
            >
              {formatTimeMMSS(countdownRemaining)}
            </span>
          </div>
        ) : (
          <div
            className={`absolute z-20 right-[2.8cqw] ${
              ticker?.enabled && ticker.position === 'top' ? 'top-[7.8cqw]' : 'top-[2.8cqw]'
            } flex items-center gap-[1cqw] bg-[#071222]/82 backdrop-blur-sm border border-[#D4AF37]/45 rounded-lg px-[1.5cqw] py-[0.7cqw]`}
          >
            {countdown.label && (
              <span
                className="text-[#F3D06B] font-medium"
                style={{ fontSize: '1.35cqw' }}
              >
                {countdown.label}
              </span>
            )}
            <span
              className="font-[family-name:var(--font-mono)] font-semibold tabular-nums text-white"
              style={{ fontSize: '2.1cqw', lineHeight: 1 }}
            >
              {formatTimeMMSS(countdownRemaining)}
            </span>
          </div>
        ))}

      {/* Barra de avisos en movimiento (Ticker) */}
      {showTicker && ticker && (
        <div
          className={`absolute left-0 right-0 z-30 overflow-hidden bg-[#071222]/90 border-[#D4AF37]/55 ${
            ticker.position === 'top' ? 'top-0 border-b' : 'bottom-0 border-t'
          }`}
          style={{ paddingTop: '0.85cqw', paddingBottom: '0.85cqw' }}
        >
          <div
            className="animate-tfv-marquee font-medium text-[#F8FAFC] tracking-[0.02em]"
            style={
              {
                fontSize: '1.95cqw',
                lineHeight: 1.2,
                '--tfv-marquee-duration': `${tickerDuration}s`,
              } as CSSProperties
            }
          >
            {ticker.text}
          </div>
        </div>
      )}

      {/* Marca visual sutil para modo Pantalla Negra solo en miniatura/monitor */}
      {isBlack && isThumbnail && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[11px] font-medium text-slate-500">Pantalla Negra</span>
        </div>
      )}
    </div>
  );
}
