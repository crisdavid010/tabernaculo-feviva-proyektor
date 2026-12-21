import { Maximize2, Minimize2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, PRESET_BACKGROUNDS } from '../data/presets';
import {
  CUSTOM_FONTS_STORAGE_KEY,
  hydrateAllCustomFonts,
  isCustomFontRegistered,
  loadCustomFontRecords,
  registerCustomFontFace,
} from '../services/customFonts';
import { getMediaDataUrl, getMediaObjectUrl } from '../services/mediaStore';
import {
  createNetworkSubscriber,
  type NetworkConnectionStatus,
} from '../services/networkSync';
import {
  hydrateLiveState,
  isLiveProjectionState,
  LIVE_STATE_STORAGE_KEY,
  loadLiveStateFromStorage,
  SYNC_CHANNEL_NAME,
} from '../services/syncChannel';
import type {
  CustomFontRecord,
  LiveProjectionState,
  OutputStyle,
  SlideBackground,
  SlideItem,
} from '../types';
import { getEffectiveRemainingSeconds } from '../utils/format';
import { ProjectionSurface } from './ProjectionSurface';

type LowerThirdBackdrop = 'transparent' | 'chroma-green' | 'chroma-blue';

function parseLowerThirdBackdrop(): LowerThirdBackdrop {
  if (typeof window === 'undefined') return 'transparent';
  const bg = new URLSearchParams(window.location.search).get('bg');
  if (bg === 'chroma-green' || bg === 'green') return 'chroma-green';
  if (bg === 'chroma-blue' || bg === 'blue') return 'chroma-blue';
  return 'transparent';
}

interface ProjectionWindowProps {
  /** Si se abre como overlay dentro de la misma pestaña (fallback cuando el navegador bloquea popups) */
  inlineMode?: boolean;
  onExitInline?: () => void;
  /** Estado directo cuando corre en modo inline dentro de la misma pestaña */
  directPayload?: LiveProjectionState | null;
  /** Ruta dedicada: pantalla limpia (/live) o franja inferior OBS (/lower-third) */
  routeMode?: 'live' | 'lower-third';
}

function resolveBgWithCache(
  bg: SlideBackground,
  mediaCache: Record<string, string>
): SlideBackground {
  if (bg.mediaId) {
    const cached = mediaCache[bg.mediaId];
    if (cached) {
      return { ...bg, value: cached };
    }
    if (bg.value && !bg.value.startsWith('blob:')) {
      return bg;
    }
    if (bg.thumbnail) {
      return { ...bg, value: bg.thumbnail };
    }
  }
  return bg;
}

function buildEffectiveBackground(
  state: LiveProjectionState,
  mediaCache: Record<string, string>
): SlideBackground {
  if (
    state.background &&
    (state.background.value || state.background.mediaId || state.background.thumbnail)
  ) {
    return resolveBgWithCache(state.background, mediaCache);
  }
  if (state.backgroundUrl && !state.backgroundUrl.startsWith('blob:')) {
    const isUrl =
      state.backgroundUrl.startsWith('http') ||
      state.backgroundUrl.startsWith('data:') ||
      state.backgroundUrl.startsWith('/');
    const isGradient = state.backgroundUrl.includes('gradient(');
    return {
      id: state.background?.id ?? 'live-bg',
      name: state.background?.name ?? 'Fondo en vivo',
      type: isGradient ? 'gradient' : isUrl ? 'image' : 'color',
      value: state.backgroundUrl,
      mediaId: state.background?.mediaId,
      thumbnail: state.background?.thumbnail,
      scrimOpacity: state.background?.scrimOpacity ?? 0.42,
    };
  }
  return PRESET_BACKGROUNDS[2];
}

function buildEffectiveSlide(state: LiveProjectionState): SlideItem | null {
  if (state.slide) return state.slide;
  if (!state.text && !state.title && !state.reference) return null;
  return {
    id: state.activeSlideId ?? 'live-slide',
    label: state.reference || state.title || 'En vivo',
    text: state.text || state.title,
    subtitle: state.subtitle || state.reference || undefined,
    fontFamily: state.fontFamily ?? state.settings?.defaultFontFamily ?? 'sans',
    fontWeight: state.fontWeight,
    fontSize: state.settings?.defaultFontSize ?? 54,
    align: 'center',
  };
}

/**
 * Vista limpia de proyección sin menús de operador, diseñada para arrastrarse
 * a un segundo monitor o proyector. Lee primero localStorage('feviva_live_state'),
 * nunca fuerza modo logo por defecto (solo si displayMode === 'logo') y se sincroniza
 * en tiempo real vía BroadcastChannel('feviva_projector'), storage event, postMessage
 * y polling de respaldo cada 250ms comparando JSON.stringify.
 */
export function ProjectionWindow({
  inlineMode = false,
  onExitInline,
  directPayload = null,
  routeMode = 'live',
}: ProjectionWindowProps) {
  const isLowerThirdRoute = routeMode === 'lower-third';
  const [lowerThirdBg, setLowerThirdBg] = useState<LowerThirdBackdrop>(() =>
    parseLowerThirdBackdrop()
  );
  const [, setNetStatus] = useState<NetworkConnectionStatus>('reconnecting');
  const [liveState, setLiveState] = useState<LiveProjectionState | null>(
    () => directPayload ?? loadLiveStateFromStorage()
  );
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>(() =>
    loadCustomFontRecords()
  );
  const [fontsVersion, setFontsVersion] = useState(0);
  const [mediaCache, setMediaCache] = useState<Record<string, string>>({});
  const mediaCacheRef = useRef<Record<string, string>>({});
  const createdBlobUrlsRef = useRef<string[]>([]);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hideTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastJsonRef = useRef<string>(liveState ? JSON.stringify(liveState) : '');
  const lastTimestampRef = useRef<number>(liveState?.timestamp ?? 0);

  // Asegurar fondo 100% transparente en html/body cuando /lower-third corre en modo transparente OBS
  useEffect(() => {
    if (!isLowerThirdRoute || lowerThirdBg !== 'transparent') return;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
    };
  }, [isLowerThirdRoute, lowerThirdBg]);

  // Hidratar fuentes locales de cabina (.ttf/.otf/.woff2) al montar la ventana de proyección
  useEffect(() => {
    let active = true;
    void hydrateAllCustomFonts().then((records) => {
      if (!active) return;
      setCustomFonts(records);
      setFontsVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  const ensureCustomFontLoaded = useCallback(
    (fontRecord: CustomFontRecord | null | undefined) => {
      if (!fontRecord) return;
      setCustomFonts((prev) =>
        prev.some((f) => f.id === fontRecord.id) ? prev : [...prev, fontRecord]
      );
      if (isCustomFontRegistered(fontRecord.id)) return;

      void registerCustomFontFace(fontRecord).then((ok) => {
        if (ok) {
          setFontsVersion((v) => v + 1);
          return;
        }
        // Si IndexedDB está particionado entre ventanas, pedir el buffer a la consola
        if (!inlineMode) {
          const req = {
            type: 'REQUEST_FONT',
            fontRecord,
            timestamp: Date.now(),
          };
          try {
            channelRef.current?.postMessage(req);
          } catch {
            // Ignorar
          }
          try {
            if (window.opener && !window.opener.closed) {
              window.opener.postMessage(req, window.location.origin);
            }
          } catch {
            // Ignorar
          }
        }
      });
    },
    [inlineMode]
  );

  const cacheMediaUrl = useCallback((mediaId: string, url: string) => {
    if (!mediaId || !url) return;
    if (mediaCacheRef.current[mediaId] === url) return;
    mediaCacheRef.current = { ...mediaCacheRef.current, [mediaId]: url };
    setMediaCache((prev) => (prev[mediaId] === url ? prev : { ...prev, [mediaId]: url }));
  }, []);

  const ensureMediaForBackground = useCallback(
    (bg: SlideBackground | undefined | null) => {
      if (!bg || !bg.mediaId) return;
      if (bg.type !== 'image' && bg.type !== 'video') return;
      const mediaId = bg.mediaId;

      // Si ya trae un data URL completo (no blob) y no es miniatura vacía, cachearlo
      if (bg.type === 'image' && bg.value && bg.value.startsWith('data:') && bg.value.length > 2000) {
        cacheMediaUrl(mediaId, bg.value);
        return;
      }
      if (mediaCacheRef.current[mediaId]) return;

      // 1. Intentar leer directamente desde IndexedDB del mismo origen
      const localLoader =
        bg.type === 'video' ? getMediaObjectUrl(mediaId) : getMediaDataUrl(mediaId);
      void localLoader.then((url) => {
        if (url) {
          cacheMediaUrl(mediaId, url);
        }
      });

      // 2. Pedir el recurso a la consola vía BroadcastChannel y window.opener.postMessage
      if (!inlineMode) {
        const req = {
          type: 'REQUEST_MEDIA',
          mediaId,
          mediaType: bg.type,
          timestamp: Date.now(),
        };
        try {
          channelRef.current?.postMessage(req);
        } catch {
          // Ignorar
        }
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(req, window.location.origin);
          }
        } catch {
          // Ignorar
        }
      }
    },
    [cacheMediaUrl, inlineMode]
  );

  const applyIncomingState = useCallback(
    (incoming: LiveProjectionState | null, source: 'channel' | 'storage' | 'direct' = 'channel') => {
      if (!incoming) return;
      const incomingTs = incoming.timestamp ?? 0;
      if (source === 'storage' && incomingTs > 0 && incomingTs < lastTimestampRef.current) {
        return;
      }

      const hydrated = hydrateLiveState(incoming);
      const serialized = JSON.stringify(hydrated);
      if (serialized !== lastJsonRef.current) {
        lastJsonRef.current = serialized;
        if (incomingTs > lastTimestampRef.current) {
          lastTimestampRef.current = incomingTs;
        }
        setLiveState(hydrated);
        ensureMediaForBackground(hydrated.background);
        ensureMediaForBackground(hydrated.logoBackground);
        ensureCustomFontLoaded(hydrated.customFont);
      }
    },
    [ensureMediaForBackground, ensureCustomFontLoaded]
  );

  // Limpiar cualquier ObjectURL creado localmente dentro del popup al cerrar
  useEffect(() => {
    return () => {
      createdBlobUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignorar
        }
      });
      createdBlobUrlsRef.current = [];
    };
  }, []);

  // Sincronización garantizada hacia la ventana externa (Local BroadcastChannel/storage + Red WS/SSE)
  useEffect(() => {
    if (inlineMode) return;

    document.title = isLowerThirdRoute
      ? 'Lower Third OBS — Tabernáculo Fe Viva'
      : 'Proyección En Vivo — Tabernáculo Fe Viva';

    // Diagnóstico inicial si ya había estado cargado en localStorage
    const initial = loadLiveStateFromStorage();
    if (initial) {
      lastJsonRef.current = JSON.stringify(initial);
      lastTimestampRef.current = initial.timestamp ?? 0;
      setLiveState(initial);
    }

    // Canal en red en tiempo real (Snapshot HTTP inicial + WebSocket /ws/live + SSE fallback)
    const netSub = createNetworkSubscriber({
      onState: (remoteState) => applyIncomingState(remoteState, 'channel'),
      onStatusChange: setNetStatus,
    });

    const channel: BroadcastChannel | null =
      typeof window.BroadcastChannel !== 'undefined'
        ? new window.BroadcastChannel(SYNC_CHANNEL_NAME)
        : null;
    channelRef.current = channel;

    const handleMediaPayload = (msg: {
      mediaId?: string;
      mediaType?: string;
      dataUrl?: string;
      buffer?: ArrayBuffer;
      mimeType?: string;
    }) => {
      if (!msg.mediaId) return;
      if (msg.dataUrl) {
        cacheMediaUrl(msg.mediaId, msg.dataUrl);
      } else if (msg.buffer instanceof ArrayBuffer) {
        try {
          const blob = new Blob([msg.buffer], {
            type: msg.mimeType || (msg.mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
          });
          const localUrl = URL.createObjectURL(blob);
          createdBlobUrlsRef.current.push(localUrl);
          cacheMediaUrl(msg.mediaId, localUrl);
        } catch {
          // Ignorar error creando blob local
        }
      }
    };

    const readFromLocalStorage = () => {
      try {
        const raw = window.localStorage.getItem(LIVE_STATE_STORAGE_KEY);
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (isLiveProjectionState(parsed)) {
          applyIncomingState(parsed, 'storage');
        }
      } catch {
        // Ignorar JSON malformado o acceso restringido
      }
    };

    const requestCurrentState = () => {
      if (channel) {
        try {
          channel.postMessage({ type: 'REQUEST_STATE', timestamp: Date.now() });
        } catch {
          // Ignorar
        }
      }
      // Puente directo iframe -> popup (funciona incluso con Storage Partitioning de Chrome)
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(
            { type: 'REQUEST_STATE', timestamp: Date.now() },
            window.location.origin
          );
        }
      } catch {
        // Ignorar
      }
    };

    const handleFontPayload = (msg: {
      fontRecord?: CustomFontRecord;
      buffer?: ArrayBuffer;
    }) => {
      if (!msg.fontRecord || !(msg.buffer instanceof ArrayBuffer)) return;
      const rec = msg.fontRecord;
      setCustomFonts((prev) =>
        prev.some((f) => f.id === rec.id) ? prev : [...prev, rec]
      );
      void registerCustomFontFace(rec, msg.buffer).then((ok) => {
        if (ok) setFontsVersion((v) => v + 1);
      });
    };

    const handleBroadcast = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (isLiveProjectionState(data)) {
        applyIncomingState(data);
        return;
      }
      const wrapped = data as {
        type?: string;
        payload?: unknown;
        mediaId?: string;
        mediaType?: string;
        fontRecord?: CustomFontRecord;
        dataUrl?: string;
        buffer?: ArrayBuffer;
        mimeType?: string;
      };
      if (wrapped.type === 'STATE_UPDATE' && isLiveProjectionState(wrapped.payload)) {
        applyIncomingState(wrapped.payload);
      } else if (wrapped.type === 'MEDIA_DATA') {
        handleMediaPayload(wrapped);
      } else if (wrapped.type === 'FONT_DATA') {
        handleFontPayload(wrapped);
      } else if (wrapped.type === 'PING' && channel) {
        try {
          channel.postMessage({ type: 'PONG', timestamp: Date.now() });
        } catch {
          // Ignorar
        }
      }
    };

    const handleWindowMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (isLiveProjectionState(data)) {
        applyIncomingState(data);
        return;
      }
      const wrapped = data as {
        type?: string;
        payload?: unknown;
        mediaId?: string;
        mediaType?: string;
        fontRecord?: CustomFontRecord;
        dataUrl?: string;
        buffer?: ArrayBuffer;
        mimeType?: string;
      };
      if (wrapped.type === 'STATE_UPDATE' && isLiveProjectionState(wrapped.payload)) {
        applyIncomingState(wrapped.payload);
      } else if (wrapped.type === 'MEDIA_DATA') {
        handleMediaPayload(wrapped);
      } else if (wrapped.type === 'FONT_DATA') {
        handleFontPayload(wrapped);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === CUSTOM_FONTS_STORAGE_KEY) {
        void hydrateAllCustomFonts().then((records) => {
          setCustomFonts(records);
          setFontsVersion((v) => v + 1);
        });
        return;
      }
      if (event.key === LIVE_STATE_STORAGE_KEY && event.newValue) {
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (isLiveProjectionState(parsed)) {
            applyIncomingState(parsed, 'storage');
          }
        } catch {
          readFromLocalStorage();
        }
      } else if (event.key === 'feviva_projector_event') {
        readFromLocalStorage();
      }
    };

    const handleFocus = () => {
      readFromLocalStorage();
      requestCurrentState();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        readFromLocalStorage();
        requestCurrentState();
      }
    };

    channel?.addEventListener('message', handleBroadcast);
    window.addEventListener('message', handleWindowMessage);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    // Respaldo continuo cada 250ms comparando JSON.stringify
    const pollId = window.setInterval(readFromLocalStorage, 250);

    // Solicitar el estado actual inmediatamente al abrir (y reintento rápido)
    requestCurrentState();
    const retry1 = window.setTimeout(() => {
      readFromLocalStorage();
      requestCurrentState();
    }, 200);
    const retry2 = window.setTimeout(() => {
      readFromLocalStorage();
      requestCurrentState();
    }, 600);

    return () => {
      netSub.destroy();
      window.clearInterval(pollId);
      window.clearTimeout(retry1);
      window.clearTimeout(retry2);
      channel?.removeEventListener('message', handleBroadcast);
      window.removeEventListener('message', handleWindowMessage);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      channelRef.current = null;
      try {
        channel?.close();
      } catch {
        // Ignorar
      }
    };
  }, [inlineMode, isLowerThirdRoute, applyIncomingState, cacheMediaUrl]);

  // Asegurar carga del medio o fuente local si el estado inicial ya traía referencias guardadas
  useEffect(() => {
    if (!liveState) return;
    ensureMediaForBackground(liveState.background);
    ensureMediaForBackground(liveState.logoBackground);
    ensureCustomFontLoaded(liveState.customFont);
  }, [
    liveState?.background?.mediaId,
    liveState?.logoBackground?.mediaId,
    liveState?.customFont?.id,
    ensureMediaForBackground,
    ensureCustomFontLoaded,
  ]);

  // Actualizar liveState directo si cambia en modo inline
  useEffect(() => {
    if (inlineMode && directPayload) {
      applyIncomingState(directPayload);
    }
  }, [inlineMode, directPayload, applyIncomingState]);

  // Reloj interno de alta precisión para la cuenta regresiva en proyección
  useEffect(() => {
    if (!liveState?.timer?.isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [liveState?.timer?.isRunning, liveState?.timer?.endsAt]);

  // Mantener la salida del proyector completamente limpia; solo mostrar controles al mover el mouse
  useEffect(() => {
    const scheduleHide = () => {
      setShowControls(true);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setShowControls(false);
      }, 2200);
    };

    window.addEventListener('mousemove', scheduleHide);
    window.addEventListener('touchstart', scheduleHide);

    return () => {
      window.removeEventListener('mousemove', scheduleHide);
      window.removeEventListener('touchstart', scheduleHide);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  // Escuchar cambios de fullscreen y teclas Esc / F en la vista de proyección
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        } else if (inlineMode && onExitInline) {
          onExitInline();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [inlineMode, onExitInline]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Algunos iframes restringen fullscreen; no mostramos error ruidoso
    }
  };

  // Solo mostrar el logo cuando displayMode === 'logo' de forma explícita.
  // Si aún no llega ningún estado, mostrar una pantalla de espera limpia (sin forzar logo).
  const activeState = liveState;
  const effectiveSlide = activeState ? buildEffectiveSlide(activeState) : null;
  const effectiveBackground = activeState
    ? buildEffectiveBackground(activeState, mediaCache)
    : PRESET_BACKGROUNDS[6];
  const effectiveLogoBackground = activeState?.logoBackground
    ? resolveBgWithCache(activeState.logoBackground, mediaCache)
    : PRESET_BACKGROUNDS[2];
  const effectiveTicker = activeState
    ? activeState.ticker ?? {
        enabled: Boolean(activeState.tickerText?.trim()),
        text: activeState.tickerText ?? '',
        position: 'bottom' as const,
        speed: 'normal' as const,
      }
    : undefined;
  const remaining = activeState ? getEffectiveRemainingSeconds(activeState.timer, nowMs) : 0;

  const effectiveOutputStyle: OutputStyle = isLowerThirdRoute
    ? lowerThirdBg === 'chroma-green'
      ? 'chroma-green'
      : lowerThirdBg === 'chroma-blue'
        ? 'chroma-blue'
        : 'lower-third'
    : (activeState?.outputStyle ?? 'standard');
  const useTransparentBackdrop = isLowerThirdRoute && lowerThirdBg === 'transparent';
  const containerBgClass = useTransparentBackdrop
    ? 'bg-transparent'
    : isLowerThirdRoute && lowerThirdBg === 'chroma-green'
      ? 'bg-[#00FF00]'
      : isLowerThirdRoute && lowerThirdBg === 'chroma-blue'
        ? 'bg-[#0000FF]'
        : 'bg-[#0A192F]';

  return (
    <div
      ref={containerRef}
      onDoubleClick={toggleFullscreen}
      className={`fixed inset-0 z-50 ${containerBgClass} overflow-hidden cursor-none`}
      style={{ cursor: showControls ? 'default' : 'none' }}
    >
      {activeState ? (
        <ProjectionSurface
          slide={effectiveSlide}
          background={effectiveBackground}
          mode={activeState.displayMode}
          outputStyle={effectiveOutputStyle}
          transparentBackdrop={useTransparentBackdrop}
          logoBackground={effectiveLogoBackground}
          settings={activeState.settings ?? DEFAULT_SETTINGS}
          ticker={effectiveTicker}
          countdown={activeState.timer}
          countdownRemaining={remaining}
          mediaKind={activeState.mediaKind ?? 'slide'}
          videoState={activeState.video ?? null}
          allMuted={Boolean(activeState.allMuted)}
          transitionEnabled={activeState.transitionEnabled}
          transitionDurationMs={activeState.transitionDurationMs}
          fontFamily={activeState.fontFamily}
          fontWeight={activeState.fontWeight}
          customFont={activeState.customFont ?? null}
          customFonts={customFonts}
          fontsVersion={fontsVersion}
          fillViewport
        />
      ) : useTransparentBackdrop ? (
        <div className="w-full h-full bg-transparent" />
      ) : (
        <div className={`w-full h-full flex flex-col items-center justify-center ${containerBgClass} text-center px-8`}>
          <p className="text-lg font-medium text-[#F3D06B]/85 tracking-wide drop-shadow">
            Esperando proyección en vivo…
          </p>
        </div>
      )}

      {/* Controles flotantes discretos que se ocultan solos */}
      <div
        className={`fixed top-4 right-4 z-50 flex flex-wrap items-center gap-2 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {isLowerThirdRoute && (
          <div className="inline-flex items-center rounded-lg overflow-hidden border border-[#D4AF37]/40 bg-[#071222]/90 backdrop-blur-sm">
            {(
              [
                { id: 'transparent', label: 'Transparente' },
                { id: 'chroma-green', label: 'Croma Verde' },
                { id: 'chroma-blue', label: 'Croma Azul' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLowerThirdBg(opt.id)}
                className={`px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  lowerThirdBg === opt.id
                    ? 'bg-[#D4AF37] text-[#071222] font-bold'
                    : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-white bg-[#071222]/85 hover:bg-[#112240] border border-[#D4AF37]/40 rounded-lg backdrop-blur-sm transition-colors cursor-pointer"
          title="Pantalla completa (F o doble clic)"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          <span>{isFullscreen ? 'Salir' : 'Pantalla completa'}</span>
        </button>

        {inlineMode && onExitInline && (
          <button
            type="button"
            onClick={onExitInline}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#071222]/85 hover:bg-red-900/80 border border-white/20 rounded-lg backdrop-blur-sm transition-colors cursor-pointer"
            title="Cerrar vista previa (Esc)"
          >
            <X className="w-4 h-4" />
            <span>Cerrar</span>
          </button>
        )}
      </div>
    </div>
  );
}
