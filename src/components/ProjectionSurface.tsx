import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import {
  getProjectionFontMeta,
  getProjectionTextClassByCategory,
} from '../config/projectionFonts';
import { DEFAULT_EAGLE_LOGO_URL } from '../data/presets';
import { useResolvedBackgroundUrl } from '../hooks/useMediaUrl';
import type {
  AppSettings,
  CountdownConfig,
  CustomFontRecord,
  FontFamilyOption,
  OutputStyle,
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
  outputStyle?: OutputStyle;
  /** Fondo 100% transparente para OBS Browser Source (/lower-third) */
  transparentBackdrop?: boolean;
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
  /** Tipografía y peso opcionales sincronizados a nivel de payload */
  fontFamily?: FontFamilyOption;
  fontWeight?: number;
  customFont?: CustomFontRecord | null;
  customFonts?: CustomFontRecord[];
  /** Incremento reactivo cuando una fuente local termina de cargarse */
  fontsVersion?: number;
  /** Modo miniatura desactiva video autoplay y efectos pesados para máximo rendimiento */
  isThumbnail?: boolean;
  /** Fuerza 16:9 (operador) o llena completamente la pantalla (ventana de proyección) */
  fillViewport?: boolean;
  className?: string;
}

/**
 * Calcula un tamaño proporcional rápido en cqw para miniaturas y estado inicial
 * antes del ajuste fino por medición real del contenedor.
 */
function estimateAutoFitPxAt1280(
  text: string,
  hasParallel: boolean,
  isLowerThird: boolean
): number {
  const len = text.trim().length;
  const lines = text ? text.split('\n').length : 1;
  if (isLowerThird) {
    if (len <= 60 && lines <= 2) return 46;
    if (len <= 130 && lines <= 3) return 38;
    if (len <= 220) return 32;
    return 26;
  }
  if (hasParallel) {
    if (len <= 80) return 54;
    if (len <= 160) return 44;
    if (len <= 260) return 36;
    return 28;
  }
  if (len <= 35 && lines <= 2) return 94;
  if (len <= 75 && lines <= 3) return 76;
  if (len <= 130 && lines <= 4) return 64;
  if (len <= 200 && lines <= 5) return 54;
  if (len <= 290 && lines <= 7) return 44;
  return 34;
}

/**
 * Lienzo de renderizado unificado usado por miniaturas, monitor en vivo,
 * vista siguiente y ventana secundaria de proyección.
 * Incorpora un motor de Auto-Fit real por medición DOM (ResizeObserver + búsqueda binaria)
 * para aprovechar al máximo la pantalla sin cortar ni desbordar textos largos.
 */
export function ProjectionSurface({
  slide,
  background,
  mode,
  outputStyle = 'standard',
  transparentBackdrop = false,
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
  fontFamily,
  fontWeight,
  customFont = null,
  customFonts = [],
  fontsVersion = 0,
  isThumbnail = false,
  fillViewport = false,
  className = '',
}: ProjectionSurfaceProps) {
  const effectiveBackground = mode === 'logo' ? logoBackground : background;
  const resolvedMediaUrl = useResolvedBackgroundUrl(effectiveBackground);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSeekNonceRef = useRef<number>(0);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const textAreaRef = useRef<HTMLDivElement>(null);
  const textBlockRef = useRef<HTMLDivElement>(null);

  const isBlack = mode === 'black';
  const isClearText = mode === 'clear-text';
  const isLogoMode = mode === 'logo';
  const isContainMedia = mediaKind === 'pdf' || mediaKind === 'image';
  const isProjectedVideo = mediaKind === 'video' && effectiveBackground.type === 'video';

  const isChromaGreen = !transparentBackdrop && outputStyle === 'chroma-green';
  const isChromaBlue = !transparentBackdrop && outputStyle === 'chroma-blue';
  const isChroma = isChromaGreen || isChromaBlue;
  const isLowerThird =
    !isLogoMode &&
    !isContainMedia &&
    !isProjectedVideo &&
    (transparentBackdrop ||
      isChroma ||
      outputStyle === 'lower-third' ||
      slide?.textPosition === 'lower-third');

  const isAutoFit = slide?.autoFit ?? settings.autoFitEnabled ?? true;
  const hasParallel = Boolean(slide?.parallelText?.trim());
  const activeFontOption =
    slide?.fontFamily ?? fontFamily ?? settings.defaultFontFamily ?? 'sans';
  const fontMeta = getProjectionFontMeta(activeFontOption, customFonts, customFont);
  const fontFamilyCss = fontMeta.cssFamily;
  const effectiveFontWeight = slide?.fontWeight ?? fontWeight ?? fontMeta.recommendedWeight;
  const effectiveLineHeight = isLowerThird
    ? Math.max(1.12, fontMeta.lineHeight - 0.06)
    : fontMeta.lineHeight;
  const effectiveLetterSpacing = fontMeta.letterSpacing;
  const textShadowClass = getProjectionTextClassByCategory(fontMeta.category);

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

  const showTicker = Boolean(
    !isThumbnail && !isBlack && ticker?.enabled && ticker.text.trim().length > 0
  );
  const showCountdown = Boolean(!isThumbnail && !isBlack && countdown?.showOnProjection);
  const showSlideText = Boolean(
    !isBlack && !isClearText && !isLogoMode && !isContainMedia && !isProjectedVideo && slide
  );

  // Motor real de Auto-Fit basado en medición DOM del contenedor disponible
  const runAutoFit = useCallback(() => {
    if (isThumbnail || !showSlideText) return;
    const areaEl = textAreaRef.current;
    const blockEl = textBlockRef.current;
    const surfaceEl = surfaceRef.current;
    if (!areaEl || !blockEl || !surfaceEl) return;

    const surfaceW = surfaceEl.clientWidth;
    if (surfaceW < 40) return;

    // Tamaño manual fijado por el operador: escalar fielmente desde referencia 1280px
    // pero reducir suavemente solo si desborda físicamente el contenedor para evitar cortes
    const manualBasePx = slide?.fontSize ?? settings.defaultFontSize ?? 54;
    const manualScaledPx = (manualBasePx / 1280) * surfaceW;

    const availH = areaEl.clientHeight;
    const availW = areaEl.clientWidth;
    if (availH < 20 || availW < 20) return;

    const applySize = (px: number) => {
      blockEl.style.setProperty('--tfv-fit-font', `${px.toFixed(2)}px`);
      const subPx = Math.max(px * 0.42, surfaceW * 0.0155);
      const maxSubPx = surfaceW * 0.028;
      blockEl.style.setProperty(
        '--tfv-fit-subtitle',
        `${Math.min(maxSubPx, subPx).toFixed(2)}px`
      );
    };

    const fits = () =>
      blockEl.scrollHeight <= availH + 1 && blockEl.scrollWidth <= availW + 2;

    if (!isAutoFit) {
      applySize(manualScaledPx);
      // Protección de desborde: si el tamaño manual se sale de la pantalla, bajar lo justo
      if (!fits()) {
        let low = Math.max(10, surfaceW * 0.016);
        let high = manualScaledPx;
        for (let i = 0; i < 8; i += 1) {
          const mid = (low + high) / 2;
          applySize(mid);
          if (fits()) {
            low = mid;
          } else {
            high = mid;
          }
        }
        applySize(low);
      }
      return;
    }

    // Auto-Fit real: busca el tamaño más grande que llena cómodamente el área útil
    const minRatio = isLowerThird ? 0.017 : hasParallel ? 0.017 : 0.021;
    const maxRatio = isLowerThird ? 0.044 : hasParallel ? 0.056 : 0.088;

    let low = Math.max(10, surfaceW * minRatio);
    let high = Math.max(low + 2, surfaceW * maxRatio);

    // Probar máximo primero (rápido para títulos o versículos breves)
    applySize(high);
    if (fits()) {
      return;
    }

    for (let i = 0; i < 9; i += 1) {
      const mid = (low + high) / 2;
      applySize(mid);
      if (fits()) {
        low = mid;
      } else {
        high = mid;
      }
    }
    applySize(low);
  }, [
    isThumbnail,
    showSlideText,
    isAutoFit,
    isLowerThird,
    hasParallel,
    slide?.fontSize,
    settings.defaultFontSize,
  ]);

  useLayoutEffect(() => {
    runAutoFit();
  }, [
    runAutoFit,
    slide?.id,
    slide?.text,
    slide?.subtitle,
    slide?.parallelText,
    slide?.parallelSubtitle,
    slide?.align,
    slide?.fontFamily,
    slide?.fontWeight,
    slide?.textPosition,
    fontFamily,
    fontWeight,
    customFont?.id,
    fontsVersion,
    settings.defaultFontFamily,
    outputStyle,
    showTicker,
    ticker?.position,
  ]);

  useEffect(() => {
    if (isThumbnail || !showSlideText) return;
    const areaEl = textAreaRef.current;
    if (!areaEl) return;

    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => runAutoFit());
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(areaEl);

    // Re-medir cuando la tipografía activa (Google Fonts o FontFace local) termine de cargar
    if (document.fonts?.load) {
      void document.fonts
        .load(`${effectiveFontWeight} 48px ${fontFamilyCss}`)
        .then(schedule)
        .catch(() => undefined);
    }
    const fontsReady = document.fonts?.ready;
    if (fontsReady) {
      void fontsReady.then(schedule).catch(() => undefined);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [isThumbnail, showSlideText, runAutoFit, fontFamilyCss, effectiveFontWeight, fontsVersion]);

  // Valores iniciales en cqw (usados directamente en miniaturas y como fallback instantáneo)
  const fallbackPx1280 = isAutoFit
    ? estimateAutoFitPxAt1280(slide?.text ?? '', hasParallel, isLowerThird)
    : Math.max(20, Math.min(110, slide?.fontSize ?? settings.defaultFontSize ?? 54));
  const fallbackFontCqw = `${((fallbackPx1280 / 1280) * 100).toFixed(2)}cqw`;
  const fallbackSubtitleCqw = `${((Math.max(18, Math.min(30, fallbackPx1280 * 0.44)) / 1280) * 100).toFixed(2)}cqw`;

  const alignmentClass =
    slide?.align === 'left'
      ? 'text-left items-start'
      : slide?.align === 'right'
        ? 'text-right items-end'
        : 'text-center items-center';

  const bgStyle: CSSProperties = transparentBackdrop
    ? { backgroundColor: 'transparent' }
    : isBlack
      ? { backgroundColor: '#000000' }
      : isChromaGreen
        ? { backgroundColor: '#00FF00' }
        : isChromaBlue
          ? { backgroundColor: '#0000FF' }
          : mediaKind === 'pdf'
            ? { backgroundColor: '#FFFFFF' }
            : effectiveBackground.type === 'color'
              ? { backgroundColor: effectiveBackground.value }
              : effectiveBackground.type === 'gradient'
                ? { backgroundImage: effectiveBackground.value }
                : { backgroundColor: '#0A192F' };

  const tickerDuration = ticker ? getTickerDurationSeconds(ticker.speed) : 22;
  const logoSrc = settings.logoUrl || DEFAULT_EAGLE_LOGO_URL;
  const contentKey = `${mode}:${outputStyle}:${slide?.id ?? 'none'}:${effectiveBackground.id}:${mediaKind}`;

  // Estados de alerta visual del cronómetro
  const isCountdownExpired = Boolean(
    countdown && countdownRemaining <= 0 && countdown.durationSeconds > 0
  );
  const isCountdownWarning = Boolean(
    countdown && countdownRemaining > 0 && countdownRemaining <= 60
  );

  // Márgenes seguros dinámicos para evitar colisión con ticker superior o inferior
  const topSafePadding = showTicker && ticker?.position === 'top' ? '7.5cqw' : '4.2cqw';
  const bottomSafePadding = showTicker && ticker?.position === 'bottom' ? '7.5cqw' : '4.2cqw';

  return (
    <div
      ref={surfaceRef}
      className={`relative overflow-hidden select-none ${
        fillViewport ? 'w-full h-full' : 'aspect-video w-full'
      } ${className}`}
      style={{
        ...bgStyle,
        containerType: 'inline-size',
      }}
    >
      {/* Fondo de imagen o página PDF / Foto a pantalla completa (omitido en croma o transparente OBS) */}
      {!transparentBackdrop && !isBlack && !isChroma && effectiveBackground.type === 'image' && resolvedMediaUrl && (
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

      {/* Fondo de video local o video proyectado en vivo (omitido en croma o transparente OBS) */}
      {!transparentBackdrop && !isBlack && !isChroma && effectiveBackground.type === 'video' && resolvedMediaUrl && (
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

      {/* Capa oscura para garantizar alto contraste de lectura (omitida en PDF/fotos/videos limpios, croma y transparente OBS) */}
      {!transparentBackdrop &&
        !isBlack &&
        !isChroma &&
        !isContainMedia &&
        !isProjectedVideo &&
        (effectiveBackground.scrimOpacity ?? 0) > 0 && (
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

      {/* Texto principal de la diapositiva con Auto-Fit real, 14 fuentes, modo paralelo y tercio inferior/croma */}
      {showSlideText && slide && (
        <div
          key={contentKey}
          style={{
            ...fadeStyle,
            paddingTop: isLowerThird ? '2cqw' : topSafePadding,
            paddingBottom: isLowerThird
              ? showTicker && ticker?.position === 'bottom'
                ? '6.2cqw'
                : '2.6cqw'
              : bottomSafePadding,
            paddingLeft: isLowerThird ? '3.2cqw' : '5.5cqw',
            paddingRight: isLowerThird ? '3.2cqw' : '5.5cqw',
          }}
          className={`relative z-10 w-full h-full flex flex-col ${
            isLowerThird ? 'justify-end' : 'justify-center'
          } ${fadeActive ? 'tfv-fade-layer' : ''}`}
        >
          <div
            ref={textAreaRef}
            className={`w-full overflow-hidden flex flex-col justify-center ${
              isLowerThird
                ? 'h-[31%] rounded-[0.8cqw] bg-[#060911]/88 border-t-2 border-[#D4AF37]/75 px-[3.2cqw] py-[1.6cqw] shadow-2xl backdrop-blur-sm'
                : 'h-full'
            } ${alignmentClass}`}
          >
            <div
              ref={textBlockRef}
              className={`w-full max-w-full flex flex-col ${alignmentClass}`}
              style={
                {
                  '--tfv-fit-font': fallbackFontCqw,
                  '--tfv-fit-subtitle': fallbackSubtitleCqw,
                  fontFamily: fontFamilyCss,
                } as CSSProperties
              }
            >
              {hasParallel ? (
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-[2.8cqw] items-center">
                  <div className="flex flex-col min-w-0">
                    <span
                      className="font-[family-name:var(--font-mono)] text-[#D4AF37] uppercase tracking-[0.14em] mb-[0.6cqw] tfv-slide-text"
                      style={{ fontSize: 'var(--tfv-fit-subtitle)' }}
                    >
                      {slide.subtitle || 'RV1960'}
                    </span>
                    <p
                      className={`${textShadowClass} whitespace-pre-line text-white break-words`}
                      style={{
                        fontSize: 'var(--tfv-fit-font)',
                        fontWeight: effectiveFontWeight,
                        lineHeight: effectiveLineHeight,
                        letterSpacing: effectiveLetterSpacing,
                      }}
                    >
                      {slide.text}
                    </p>
                  </div>
                  <div className="flex flex-col min-w-0 border-t md:border-t-0 md:border-l border-white/20 pt-[1.4cqw] md:pt-0 md:pl-[2.6cqw]">
                    <span
                      className="font-[family-name:var(--font-mono)] text-[#38bdf8] uppercase tracking-[0.14em] mb-[0.6cqw] tfv-slide-text"
                      style={{ fontSize: 'var(--tfv-fit-subtitle)' }}
                    >
                      {slide.parallelSubtitle || 'Versión Paralela'}
                    </span>
                    <p
                      className={`${textShadowClass} whitespace-pre-line text-slate-100 break-words`}
                      style={{
                        fontSize: 'var(--tfv-fit-font)',
                        fontWeight: effectiveFontWeight,
                        lineHeight: effectiveLineHeight,
                        letterSpacing: effectiveLetterSpacing,
                      }}
                    >
                      {slide.parallelText}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p
                    className={`${textShadowClass} whitespace-pre-line text-white max-w-full break-words`}
                    style={{
                      fontSize: 'var(--tfv-fit-font)',
                      fontWeight: effectiveFontWeight,
                      lineHeight: effectiveLineHeight,
                      letterSpacing: effectiveLetterSpacing,
                    }}
                  >
                    {slide.text}
                  </p>
                  {slide.subtitle && (
                    <p
                      className="tfv-slide-text font-medium text-[#F3D06B] tracking-[0.06em] mt-[1.5cqw]"
                      style={{ fontSize: 'var(--tfv-fit-subtitle)' }}
                    >
                      {slide.subtitle}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cuenta regresiva opcional en proyección */}
      {showCountdown &&
        countdown &&
        (countdown.displayMode === 'center' ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none p-[4cqw]">
            <div
              className={`flex flex-col items-center justify-center rounded-2xl transition-colors ${
                showSlideText
                  ? 'bg-[#071222]/88 backdrop-blur-md border px-[4.5cqw] py-[2.8cqw] shadow-2xl'
                  : 'px-[3cqw] py-[2cqw]'
              } ${
                isCountdownExpired
                  ? 'border-red-500/80 animate-tfv-countdown-alert'
                  : isCountdownWarning
                    ? 'border-amber-400/75'
                    : 'border-[#D4AF37]/50'
              }`}
            >
              {countdown.label && (
                <span
                  className={`font-medium tracking-[0.14em] uppercase tfv-slide-text ${
                    isCountdownExpired
                      ? 'text-red-300'
                      : isCountdownWarning
                        ? 'text-amber-300'
                        : 'text-[#E5C675]'
                  }`}
                  style={{ fontSize: '2.1cqw', marginBottom: '0.8cqw' }}
                >
                  {isCountdownExpired ? 'Tiempo cumplido' : countdown.label}
                </span>
              )}
              <span
                className={`font-[family-name:var(--font-mono)] font-semibold tabular-nums tfv-slide-text ${
                  isCountdownExpired
                    ? 'text-red-400'
                    : isCountdownWarning
                      ? 'text-amber-200'
                      : 'text-white'
                }`}
                style={{ fontSize: showSlideText ? '8.5cqw' : '11.5cqw', lineHeight: 1 }}
              >
                {formatTimeMMSS(countdownRemaining)}
              </span>
            </div>
          </div>
        ) : (
          <div
            className={`absolute z-20 right-[2.8cqw] ${
              showTicker && ticker?.position === 'top' ? 'top-[7.8cqw]' : 'top-[2.8cqw]'
            } flex items-center gap-[1cqw] bg-[#071222]/86 backdrop-blur-sm border rounded-lg px-[1.5cqw] py-[0.7cqw] shadow-lg ${
              isCountdownExpired
                ? 'border-red-500/85 animate-tfv-countdown-alert'
                : isCountdownWarning
                  ? 'border-amber-400/80'
                  : 'border-[#D4AF37]/45'
            }`}
          >
            {countdown.label && (
              <span
                className={`font-medium ${
                  isCountdownExpired
                    ? 'text-red-300'
                    : isCountdownWarning
                      ? 'text-amber-300'
                      : 'text-[#F3D06B]'
                }`}
                style={{ fontSize: '1.35cqw' }}
              >
                {isCountdownExpired ? 'Tiempo' : countdown.label}
              </span>
            )}
            <span
              className={`font-[family-name:var(--font-mono)] font-semibold tabular-nums ${
                isCountdownExpired
                  ? 'text-red-400'
                  : isCountdownWarning
                    ? 'text-amber-200'
                    : 'text-white'
              }`}
              style={{ fontSize: '2.1cqw', lineHeight: 1 }}
            >
              {formatTimeMMSS(countdownRemaining)}
            </span>
          </div>
        ))}

      {/* Barra de avisos en movimiento (Ticker) */}
      {showTicker && ticker && (
        <div
          className={`absolute left-0 right-0 z-30 overflow-hidden bg-[#071222]/92 border-[#D4AF37]/60 shadow-lg ${
            ticker.position === 'top' ? 'top-0 border-b' : 'bottom-0 border-t'
          }`}
          style={{ paddingTop: '0.85cqw', paddingBottom: '0.85cqw' }}
        >
          <div
            key={`${ticker.speed}:${ticker.position}`}
            className="animate-tfv-marquee font-medium text-[#F8FAFC] tracking-[0.02em]"
            style={
              {
                fontSize: '2.05cqw',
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
