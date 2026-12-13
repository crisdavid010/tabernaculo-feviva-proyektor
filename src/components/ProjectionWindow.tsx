import { Maximize2, Minimize2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, PRESET_BACKGROUNDS } from '../data/presets';
import {
  hydrateLiveState,
  isLiveProjectionState,
  LIVE_STATE_STORAGE_KEY,
  loadLiveStateFromStorage,
  SYNC_CHANNEL_NAME,
} from '../services/syncChannel';
import type { LiveProjectionState, SlideBackground, SlideItem } from '../types';
import { getEffectiveRemainingSeconds } from '../utils/format';
import { ProjectionSurface } from './ProjectionSurface';

interface ProjectionWindowProps {
  /** Si se abre como overlay dentro de la misma pestaña (fallback cuando el navegador bloquea popups) */
  inlineMode?: boolean;
  onExitInline?: () => void;
  /** Estado directo cuando corre en modo inline dentro de la misma pestaña */
  directPayload?: LiveProjectionState | null;
}

function buildEffectiveBackground(state: LiveProjectionState): SlideBackground {
  if (state.background && state.background.value) return state.background;
  if (state.backgroundUrl) {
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
    fontFamily: state.settings?.defaultFontFamily ?? 'sans',
    fontSize: state.settings?.defaultFontSize ?? 46,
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
}: ProjectionWindowProps) {
  const [liveState, setLiveState] = useState<LiveProjectionState | null>(
    () => directPayload ?? loadLiveStateFromStorage()
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hideTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastJsonRef = useRef<string>(liveState ? JSON.stringify(liveState) : '');
  const lastTimestampRef = useRef<number>(liveState?.timestamp ?? 0);

  const applyIncomingState = useCallback(
    (incoming: LiveProjectionState | null, source: 'channel' | 'storage' | 'direct' = 'channel') => {
      if (!incoming) return;
      const incomingTs = incoming.timestamp ?? 0;
      if (source === 'storage' && incomingTs > 0 && incomingTs <= lastTimestampRef.current) {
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
        console.log('[Proyector]', hydrated);
      }
    },
    []
  );

  // Sincronización garantizada hacia la ventana externa
  useEffect(() => {
    if (inlineMode) return;

    document.title = 'Proyección — Tabernáculo Fe Viva';

    // Diagnóstico inicial si ya había estado cargado en localStorage
    const initial = loadLiveStateFromStorage();
    if (initial) {
      lastJsonRef.current = JSON.stringify(initial);
      lastTimestampRef.current = initial.timestamp ?? 0;
      setLiveState(initial);
      console.log('[Proyector]', initial);
    }

    const channel: BroadcastChannel | null =
      typeof window.BroadcastChannel !== 'undefined'
        ? new window.BroadcastChannel(SYNC_CHANNEL_NAME)
        : null;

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

    const handleBroadcast = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (isLiveProjectionState(data)) {
        applyIncomingState(data);
        return;
      }
      const wrapped = data as { type?: string; payload?: unknown };
      if (wrapped.type === 'STATE_UPDATE' && isLiveProjectionState(wrapped.payload)) {
        applyIncomingState(wrapped.payload);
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
      const wrapped = data as { type?: string; payload?: unknown };
      if (wrapped.type === 'STATE_UPDATE' && isLiveProjectionState(wrapped.payload)) {
        applyIncomingState(wrapped.payload);
      }
    };

    const handleStorage = (event: StorageEvent) => {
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
      window.clearInterval(pollId);
      window.clearTimeout(retry1);
      window.clearTimeout(retry2);
      channel?.removeEventListener('message', handleBroadcast);
      window.removeEventListener('message', handleWindowMessage);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      try {
        channel?.close();
      } catch {
        // Ignorar
      }
    };
  }, [inlineMode, applyIncomingState]);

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
    ? buildEffectiveBackground(activeState)
    : PRESET_BACKGROUNDS[6];
  const effectiveTicker = activeState
    ? activeState.ticker ?? {
        enabled: Boolean(activeState.tickerText?.trim()),
        text: activeState.tickerText ?? '',
        position: 'bottom' as const,
        speed: 'normal' as const,
      }
    : undefined;
  const remaining = activeState ? getEffectiveRemainingSeconds(activeState.timer, nowMs) : 0;

  return (
    <div
      ref={containerRef}
      onDoubleClick={toggleFullscreen}
      className="fixed inset-0 z-50 bg-[#0A192F] overflow-hidden cursor-none"
      style={{ cursor: showControls ? 'default' : 'none' }}
    >
      {activeState ? (
        <ProjectionSurface
          slide={effectiveSlide}
          background={effectiveBackground}
          mode={activeState.displayMode}
          logoBackground={activeState.logoBackground ?? PRESET_BACKGROUNDS[2]}
          settings={activeState.settings ?? DEFAULT_SETTINGS}
          ticker={effectiveTicker}
          countdown={activeState.timer}
          countdownRemaining={remaining}
          mediaKind={activeState.mediaKind ?? 'slide'}
          videoState={activeState.video ?? null}
          allMuted={Boolean(activeState.allMuted)}
          transitionEnabled={activeState.transitionEnabled}
          transitionDurationMs={activeState.transitionDurationMs}
          fillViewport
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#0A192F] text-center px-8">
          <p className="text-lg font-medium text-[#F3D06B]/85 tracking-wide">
            Esperando proyección en vivo…
          </p>
        </div>
      )}

      {/* Controles flotantes discretos que se ocultan solos */}
      <div
        className={`fixed top-4 right-4 z-50 flex items-center gap-2 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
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
