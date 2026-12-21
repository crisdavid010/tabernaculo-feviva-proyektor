import { Clock, Maximize2, Minimize2, Radio, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import type { LiveProjectionState } from '../types';
import { formatTimeMMSS, getEffectiveRemainingSeconds } from '../utils/format';

function formatClock(nowMs: number): string {
  const date = new Date(nowMs);
  return date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

const MODE_LABELS: Record<LiveProjectionState['displayMode'], string> = {
  normal: 'EN VIVO',
  'clear-text': 'SIN TEXTO',
  black: 'NEGRO',
  logo: 'LOGO',
};

/**
 * Monitor de Retorno (/stage) diseñado para músicos, cantores, predicador y cabina.
 * Muestra en alto contraste:
 *  - Texto actual en pantalla + referencia / versión paralela
 *  - Siguiente bloque (próxima estrofa, versículo o elemento de la cola)
 *  - Cronómetro / cuenta regresiva grande con alertas visuales
 *  - Reloj en vivo y estado de conexión LAN (WebSocket / SSE + local)
 */
export function StageMonitorWindow() {
  const [liveState, setLiveState] = useState<LiveProjectionState | null>(() =>
    loadLiveStateFromStorage()
  );
  const [netStatus, setNetStatus] = useState<NetworkConnectionStatus>('reconnecting');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastJsonRef = useRef<string>(liveState ? JSON.stringify(liveState) : '');
  const lastTimestampRef = useRef<number>(liveState?.timestamp ?? 0);

  const applyIncomingState = useCallback(
    (incoming: LiveProjectionState | null, source: 'network' | 'local' = 'network') => {
      if (!incoming) return;
      const incomingTs = incoming.timestamp ?? 0;
      if (source === 'local' && incomingTs > 0 && incomingTs < lastTimestampRef.current) {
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
      }
    },
    []
  );

  useEffect(() => {
    document.title = 'Retorno / Stage — Tabernáculo Fe Viva';

    // 1. Canal en red (WebSocket + SSE fallback + Snapshot HTTP inicial)
    const netSub = createNetworkSubscriber({
      onState: (state) => applyIncomingState(state, 'network'),
      onStatusChange: setNetStatus,
    });

    // 2. Canal local mismo origen (BroadcastChannel + localStorage)
    const channel: BroadcastChannel | null =
      typeof window.BroadcastChannel !== 'undefined'
        ? new window.BroadcastChannel(SYNC_CHANNEL_NAME)
        : null;

    const handleBc = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (isLiveProjectionState(data)) {
        applyIncomingState(data, 'local');
        return;
      }
      const wrapped = data as { type?: string; payload?: unknown };
      if (wrapped.type === 'STATE_UPDATE' && isLiveProjectionState(wrapped.payload)) {
        applyIncomingState(wrapped.payload, 'local');
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LIVE_STATE_STORAGE_KEY && event.newValue) {
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (isLiveProjectionState(parsed)) {
            applyIncomingState(parsed, 'local');
          }
        } catch {
          // Ignorar
        }
      }
    };

    channel?.addEventListener('message', handleBc);
    window.addEventListener('storage', handleStorage);

    try {
      channel?.postMessage({ type: 'REQUEST_STATE', timestamp: Date.now() });
    } catch {
      // Ignorar
    }

    return () => {
      netSub.destroy();
      channel?.removeEventListener('message', handleBc);
      window.removeEventListener('storage', handleStorage);
      try {
        channel?.close();
      } catch {
        // Ignorar
      }
    };
  }, [applyIncomingState]);

  // Reloj y cronómetro cada 250ms
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignorar
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFullscreen]);

  const currentText = liveState?.slide?.text || liveState?.text || '';
  const currentRef = liveState?.slide?.label || liveState?.reference || liveState?.title || 'Sin proyección activa';
  const currentSubtitle = liveState?.slide?.subtitle || liveState?.subtitle || '';
  const parallelText = liveState?.slide?.parallelText || '';
  const parallelSubtitle = liveState?.slide?.parallelSubtitle || '';
  const nextItem = liveState?.nextItem ?? null;

  const timer = liveState?.timer;
  const remainingSec = timer ? getEffectiveRemainingSeconds(timer, nowMs) : 0;
  const hasTimer = Boolean(timer && (timer.isRunning || timer.showOnProjection || timer.durationSeconds > 0));
  const isTimerExpired = Boolean(timer && remainingSec <= 0 && timer.durationSeconds > 0);
  const isTimerWarning = Boolean(timer && remainingSec > 0 && remainingSec <= 60);

  const activeTicker = liveState?.ticker?.enabled && liveState.ticker.text.trim()
    ? liveState.ticker.text.trim()
    : '';

  const isConnected = netStatus === 'connected-ws' || netStatus === 'connected-sse';

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 flex flex-col bg-[#060911] text-[#f5f6f8] overflow-hidden select-none"
    >
      {/* Barra superior de estado del retorno */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#0c111d] border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#d4af37]/15 border border-[#d4af37]/50 text-[#f3d06b] font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.14em]">
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>Stage / Retorno</span>
          </div>

          {liveState && (
            <span
              className={`px-2.5 py-1 rounded-[2px] font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.12em] border ${
                liveState.displayMode === 'normal'
                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                  : liveState.displayMode === 'black'
                    ? 'bg-red-950/70 text-red-300 border-red-500/40'
                    : 'bg-amber-950/70 text-amber-200 border-amber-500/40'
              }`}
            >
              {MODE_LABELS[liveState.displayMode]}
            </span>
          )}

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-[family-name:var(--font-mono)] ${
              isConnected ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>
              {netStatus === 'connected-ws'
                ? 'Sincronizado (WS)'
                : netStatus === 'connected-sse'
                  ? 'Sincronizado (SSE)'
                  : 'Reconectando…'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-2 font-[family-name:var(--font-mono)] text-lg sm:text-2xl font-bold tracking-wider text-[#f5f6f8]">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-[#d4af37]" />
            <span>{formatClock(nowMs)}</span>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-xs font-[family-name:var(--font-mono)] uppercase tracking-[0.12em] bg-[#161c2c] hover:bg-[#1f283f] border border-white/15 text-[#f5f6f8] cursor-pointer transition-colors"
            title="Pantalla completa (F)"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Salir' : 'Completa'}</span>
          </button>
        </div>
      </header>

      {/* Cuerpo principal: Actual + Panel derecho (Cronómetro + Siguiente bloque) */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-6 overflow-hidden">
        {/* Bloque ACTUAL (mayor protagonismo para lectura a distancia) */}
        <section className="lg:col-span-8 flex flex-col min-h-0 rounded-[4px] bg-[#0b1220] border border-[#d4af37]/30 overflow-hidden">
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-[#10192b] border-b border-white/10">
            <span className="font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.16em] text-[#d4af37]">
              Actual en pantalla
            </span>
            <span className="font-[family-name:var(--font-mono)] text-xs sm:text-sm text-[#cbd5e1] truncate">
              {currentRef}
              {currentSubtitle && currentSubtitle !== currentRef ? ` · ${currentSubtitle}` : ''}
            </span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col justify-center px-5 sm:px-8 py-5 overflow-y-auto">
            {!liveState ? (
              <p className="text-center text-xl sm:text-2xl text-[#94a3b8] font-medium">
                Esperando conexión con la consola de Proyektor_FeViva…
              </p>
            ) : liveState.displayMode === 'black' ? (
              <div className="text-center space-y-2">
                <p className="font-[family-name:var(--font-mono)] text-sm uppercase tracking-[0.2em] text-red-400">
                  Salida en Negro (B)
                </p>
                {currentText && (
                  <p className="text-xl sm:text-3xl text-white/35 whitespace-pre-line leading-relaxed">
                    {currentText}
                  </p>
                )}
              </div>
            ) : liveState.displayMode === 'logo' ? (
              <div className="text-center space-y-2">
                <p className="font-[family-name:var(--font-mono)] text-sm uppercase tracking-[0.2em] text-[#d4af37]">
                  Modo Logo de Iglesia (L)
                </p>
                <p className="text-2xl sm:text-4xl font-semibold text-white/80">
                  {liveState.settings?.churchName || 'Tabernáculo Fe Viva'}
                </p>
              </div>
            ) : liveState.displayMode === 'clear-text' ? (
              <div className="text-center space-y-2">
                <p className="font-[family-name:var(--font-mono)] text-sm uppercase tracking-[0.2em] text-amber-300">
                  Texto Oculto (C) — Solo Fondo
                </p>
                {currentText && (
                  <p className="text-xl sm:text-3xl text-white/40 whitespace-pre-line leading-relaxed">
                    {currentText}
                  </p>
                )}
              </div>
            ) : currentText ? (
              <div className="space-y-4">
                <p className="text-2xl sm:text-4xl xl:text-5xl font-bold text-white leading-[1.28] whitespace-pre-line break-words">
                  {currentText}
                </p>
                {parallelText && (
                  <div className="pt-4 border-t border-white/15">
                    {parallelSubtitle && (
                      <p className="font-[family-name:var(--font-mono)] text-xs uppercase tracking-[0.14em] text-[#d4af37] mb-1">
                        {parallelSubtitle}
                      </p>
                    )}
                    <p className="text-lg sm:text-2xl text-[#cbd5e1] leading-relaxed whitespace-pre-line break-words">
                      {parallelText}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-center text-xl text-[#94a3b8]">
                {liveState.mediaKind && liveState.mediaKind !== 'slide'
                  ? `Proyectando multimedia (${liveState.mediaKind.toUpperCase()}): ${liveState.title}`
                  : 'Diapositiva sin texto activo'}
              </p>
            )}
          </div>
        </section>

        {/* Columna derecha: Cronómetro + Siguiente bloque */}
        <aside className="lg:col-span-4 flex flex-col gap-4 min-h-0">
          {/* Panel Cronómetro */}
          <div
            className={`shrink-0 rounded-[4px] border p-4 sm:p-5 flex flex-col justify-between ${
              isTimerExpired
                ? 'bg-red-950/60 border-red-500/70'
                : isTimerWarning
                  ? 'bg-amber-950/50 border-amber-400/70'
                  : 'bg-[#0b1220] border-white/12'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.16em] text-[#d4af37]">
                Cronómetro
              </span>
              <span className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-white/65 truncate">
                {timer?.label || (timer?.isRunning ? 'En marcha' : 'Detenido')}
              </span>
            </div>

            <div
              className={`font-[family-name:var(--font-mono)] text-5xl sm:text-6xl xl:text-7xl font-black tracking-tight text-center py-2 ${
                isTimerExpired
                  ? 'text-red-300 animate-pulse'
                  : isTimerWarning
                    ? 'text-amber-300'
                    : hasTimer
                      ? 'text-white'
                      : 'text-white/30'
              }`}
            >
              {hasTimer ? formatTimeMMSS(remainingSec) : '--:--'}
            </div>

            <div className="flex items-center justify-between text-[11px] font-[family-name:var(--font-mono)] text-white/55 pt-1">
              <span>{timer?.isRunning ? 'Corriendo en vivo' : 'En pausa'}</span>
              <span>{timer?.showOnProjection ? 'Visible en proyector' : 'Solo retorno'}</span>
            </div>
          </div>

          {/* Panel SIGUIENTE BLOQUE */}
          <div className="flex-1 min-h-0 flex flex-col rounded-[4px] bg-[#0b1220] border border-amber-400/35 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 bg-amber-950/35 border-b border-amber-400/25">
              <span className="font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                Siguiente bloque
              </span>
              {nextItem?.label && (
                <span className="font-[family-name:var(--font-mono)] text-xs text-amber-100/80 truncate">
                  {nextItem.label}
                </span>
              )}
            </div>

            <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto flex flex-col justify-center">
              {nextItem ? (
                <div className="space-y-2">
                  {nextItem.subtitle && (
                    <p className="font-[family-name:var(--font-mono)] text-xs uppercase tracking-[0.12em] text-[#d4af37]/90">
                      {nextItem.subtitle}
                    </p>
                  )}
                  <p className="text-xl sm:text-2xl font-semibold text-amber-100/95 leading-snug whitespace-pre-line break-words">
                    {nextItem.text}
                  </p>
                </div>
              ) : (
                <p className="text-sm sm:text-base text-white/45 text-center">
                  No hay un bloque siguiente en cola para esta presentación.
                </p>
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* Franja inferior de aviso activo (si el operador encendió el ticker) */}
      {activeTicker && (
        <footer className="shrink-0 px-4 sm:px-6 py-2.5 bg-[#1a1508] border-t border-[#d4af37]/50 flex items-center gap-3">
          <span className="shrink-0 px-2 py-0.5 rounded-[2px] bg-[#d4af37] text-[#0c0d11] font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-[0.14em]">
            Aviso
          </span>
          <p className="text-sm sm:text-base font-medium text-[#fef3c7] truncate">
            {activeTicker}
          </p>
        </footer>
      )}
    </div>
  );
}
