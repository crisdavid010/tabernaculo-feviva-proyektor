import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListMusic,
  Lock,
  Megaphone,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sliders,
  Sparkles,
  Type,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PROJECTION_FONTS } from '../config/projectionFonts';
import {
  createRemoteClient,
  type NetworkConnectionStatus,
  type RemoteClient,
  type RemoteCommand,
  type RundownSummaryItem,
} from '../services/networkSync';
import type {
  BibleDataset,
  FontFamilyOption,
  LiveProjectionState,
  ProjectionMode,
  SongbookDataset,
  SongItem,
} from '../types';
import { normalizeText, parseBibleReference } from '../utils/bibleSearch';
import {
  loadCachedCatalogs,
  syncCatalogsFromServer,
} from '../utils/catalogSync';
import { formatTimeMMSS, getEffectiveRemainingSeconds } from '../utils/format';

type RemoteTab = 'control' | 'search' | 'rundown';

const MODE_BUTTONS: { key: 'N' | 'C' | 'B' | 'L'; mode: ProjectionMode; label: string }[] = [
  { key: 'N', mode: 'normal', label: 'Normal' },
  { key: 'C', mode: 'clear-text', label: 'Sin Texto' },
  { key: 'B', mode: 'black', label: 'Negro' },
  { key: 'L', mode: 'logo', label: 'Logo' },
];

export function RemoteControlView() {
  const [liveState, setLiveState] = useState<LiveProjectionState | null>(null);
  const [netStatus, setNetStatus] = useState<NetworkConnectionStatus>('reconnecting');
  const [remoteEnabled, setRemoteEnabled] = useState(true);
  const [rundown, setRundown] = useState<RundownSummaryItem[]>([]);
  const [activeTab, setActiveTab] = useState<RemoteTab>('control');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<string | null>(null);

  // Catálogos cacheados localmente en IndexedDB
  const [bible, setBible] = useState<BibleDataset | null>(null);
  const [songbooks, setSongbooks] = useState<SongbookDataset | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<string>('Verificando catálogos…');
  const [isSyncingCatalogs, setIsSyncingCatalogs] = useState(false);

  // Controles de búsqueda y aviso rápido
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState<{ song: SongItem; bookName: string } | null>(
    null
  );
  const [tickerDraft, setTickerDraft] = useState('');

  const clientRef = useRef<RemoteClient | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const flash = useCallback((msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 2400);
  }, []);

  const refreshCatalogs = useCallback(
    async (opts?: { force?: boolean; only?: 'biblia' | 'cancioneros'; silent?: boolean }) => {
      setIsSyncingCatalogs(true);
      try {
        const res = await syncCatalogsFromServer({
          force: opts?.force,
          only: opts?.only,
        });
        if (res.bible) setBible(res.bible);
        if (res.songbooks) setSongbooks(res.songbooks);

        const parts: string[] = [];
        if (res.bible) parts.push('Biblia RV1960');
        if (res.songbooks) parts.push(`${res.songbooks.totalSongs} cantos`);

        if (res.bibleDownloaded || res.songsDownloaded) {
          const msg = `Catálogo actualizado (${parts.join(' · ')})`;
          setCatalogStatus(msg);
          if (!opts?.silent) flash(msg);
        } else if (parts.length > 0) {
          setCatalogStatus(`Caché local lista: ${parts.join(' · ')}`);
        } else {
          setCatalogStatus('Sin catálogos en servidor (importa JSON en PC)');
        }
      } finally {
        setIsSyncingCatalogs(false);
      }
    },
    [flash]
  );

  // 1. Cargar caché IndexedDB instantánea + sincronizar metadata contra el servidor
  useEffect(() => {
    document.title = 'Control Remoto — Proyektor Fe Viva';
    let active = true;
    void loadCachedCatalogs().then((cached) => {
      if (!active) return;
      if (cached.bible) setBible(cached.bible);
      if (cached.songbooks) setSongbooks(cached.songbooks);
      if (cached.bible || cached.songbooks) {
        const parts: string[] = [];
        if (cached.bible) parts.push('Biblia');
        if (cached.songbooks) parts.push(`${cached.songbooks.totalSongs} cantos`);
        setCatalogStatus(`Caché local: ${parts.join(' · ')}`);
      }
      void refreshCatalogs({ silent: true });
    });
    return () => {
      active = false;
    };
  }, [refreshCatalogs]);

  // 2. Conexión WebSocket bidireccional (+ SSE/HTTP fallback)
  useEffect(() => {
    const client = createRemoteClient({
      onState: (incoming) => {
        setLiveState(incoming);
        if (incoming.ticker?.text && !tickerDraft) {
          setTickerDraft(incoming.ticker.text);
        }
      },
      onStatusChange: setNetStatus,
      onRemoteEnabledChange: setRemoteEnabled,
      onRundownChange: setRundown,
      onCatalogUpdated: (catalog) => {
        flash(
          catalog === 'biblia'
            ? 'Nueva Biblia disponible en servidor. Actualizando caché…'
            : 'Nuevo cancionero disponible en servidor. Actualizando caché…'
        );
        void refreshCatalogs({ only: catalog, silent: false });
      },
      onCommandRejected: (reason) => {
        if (reason === 'REMOTE_CONTROL_DISABLED') {
          flash('Control remoto pausado desde la consola de cabina');
        } else {
          flash('No se pudo aplicar el comando');
        }
      },
    });

    clientRef.current = client;
    return () => {
      client.destroy();
      clientRef.current = null;
    };
  }, [flash, refreshCatalogs]);

  // 3. Reloj interno para cronómetro en vivo
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 300);
    return () => window.clearInterval(id);
  }, []);

  const sendCmd = useCallback(
    async (command: RemoteCommand, successMsg?: string) => {
      if (!remoteEnabled) {
        flash('Control remoto desactivado en la consola PC');
        return;
      }
      const res = await clientRef.current?.sendCommand(command);
      if (res?.ok) {
        if (successMsg) flash(successMsg);
      } else if (res?.reason === 'REMOTE_CONTROL_DISABLED') {
        setRemoteEnabled(false);
        flash('Control remoto desactivado desde cabina');
      } else {
        flash('Sin conexión con la consola');
      }
    },
    [remoteEnabled, flash]
  );

  // Resultados de búsqueda rápida (Biblia por cita + texto de canciones)
  const parsedBibleRef = useMemo(() => {
    if (!bible || !searchQuery.trim()) return null;
    return parseBibleReference(searchQuery, bible);
  }, [bible, searchQuery]);

  const matchedVerses = useMemo(() => {
    if (!parsedBibleRef) return [];
    const ch = parsedBibleRef.book.chapters.find((c) => c.chapter === parsedBibleRef.chapter);
    if (!ch) return [];
    if (parsedBibleRef.startVerse !== undefined) {
      const start = parsedBibleRef.startVerse;
      const end = parsedBibleRef.endVerse ?? start;
      return ch.verses.filter((v) => v.verse >= start && v.verse <= end);
    }
    return ch.verses.slice(0, 30);
  }, [parsedBibleRef]);

  const matchedSongs = useMemo(() => {
    if (!songbooks) return [];
    const q = normalizeText(searchQuery);
    const results: { song: SongItem; bookName: string }[] = [];

    for (const book of songbooks.cancioneros) {
      for (const song of book.canciones) {
        if (!q) {
          results.push({ song, bookName: book.nombre });
        } else {
          const hay = normalizeText(
            `${song.numero} ${song.titulo} ${song.autor ?? ''} ${song.estrofas[0] ?? ''}`
          );
          if (hay.includes(q)) {
            results.push({ song, bookName: book.nombre });
          }
        }
        if (results.length >= 25) return results;
      }
    }
    return results;
  }, [songbooks, searchQuery]);

  const activeMode = liveState?.displayMode ?? 'normal';
  const currentFontSize =
    liveState?.slide?.fontSize ?? liveState?.settings?.defaultFontSize ?? 54;
  const isAutoFit = liveState?.slide?.autoFit ?? liveState?.settings?.autoFitEnabled ?? true;
  const activeFontFamily: FontFamilyOption =
    liveState?.slide?.fontFamily ??
    liveState?.fontFamily ??
    liveState?.settings?.defaultFontFamily ??
    'sans';
  const timer = liveState?.timer;
  const remainingSec = timer ? getEffectiveRemainingSeconds(timer, nowMs) : 0;
  const tickerEnabled = Boolean(liveState?.ticker?.enabled);
  const isConnected = netStatus === 'connected-ws' || netStatus === 'connected-sse';

  return (
    <div className="min-h-screen flex flex-col bg-[#0A192F] text-[#f5f6f8] select-none pb-20">
      {/* Cabecera compacta móvil */}
      <header className="sticky top-0 z-30 bg-[#071121]/95 backdrop-blur-md border-b border-[#D4AF37]/30 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-display)] text-sm font-extrabold uppercase tracking-[0.14em] text-[#D4AF37] truncate">
              Proyektor Remoto
            </h1>
            <p className="font-[family-name:var(--font-mono)] text-[10px] text-[#94a3b8] truncate">
              Tabernáculo Fe Viva · Modo Seguro
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-[0.1em] border ${
                isConnected
                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/50'
                  : 'bg-amber-950/70 text-amber-300 border-amber-500/50'
              }`}
            >
              {isConnected ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3 animate-pulse" />
              )}
              <span>
                {netStatus === 'connected-ws'
                  ? 'WS Vivo'
                  : netStatus === 'connected-sse'
                    ? 'SSE Vivo'
                    : 'Reconectando'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => {
                clientRef.current?.requestSnapshot();
                void refreshCatalogs({ silent: false });
              }}
              aria-label="Sincronizar estado y catálogos"
              className="p-2 rounded-[3px] bg-[#112240] border border-[#D4AF37]/35 text-[#D4AF37] active:scale-95 transition-transform cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingCatalogs ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-3 space-y-4">
        {/* Aviso si cabina desactivó el control remoto LAN */}
        {!remoteEnabled && (
          <div className="flex items-center gap-2.5 p-3 rounded-[4px] bg-amber-950/60 border border-amber-400/60 text-amber-100 text-xs">
            <Lock className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              <strong>Control remoto pausado desde cabina.</strong> Actívalo en la PC (&ldquo;Espejo
              Red&rdquo;) para enviar comandos.
            </span>
          </div>
        )}

        {/* Tarjeta resumen de lo que está EN PANTALLA */}
        <section className="p-3.5 rounded-[4px] bg-[#071222] border border-[#D4AF37]/40 shadow-lg space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
              En pantalla ahora
            </span>
            <div className="flex items-center gap-2">
              {timer && (timer.isRunning || timer.showOnProjection) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#112240] border border-[#D4AF37]/40 font-[family-name:var(--font-mono)] text-[11px] font-bold text-[#F3D06B]">
                  <Clock className="w-3 h-3" />
                  {formatTimeMMSS(remainingSec)}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-[2px] bg-[#D4AF37]/20 text-[#F3D06B] font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase">
                {activeMode === 'normal'
                  ? 'Normal'
                  : activeMode === 'clear-text'
                    ? 'Sin texto'
                    : activeMode === 'black'
                      ? 'Negro'
                      : 'Logo'}
              </span>
            </div>
          </div>

          <p className="text-xs font-semibold text-[#D4AF37]/90 truncate">
            {liveState?.slide?.label || liveState?.reference || liveState?.title || 'Esperando proyección…'}
          </p>
          <p className="text-sm text-white/95 line-clamp-3 whitespace-pre-line leading-snug">
            {liveState?.slide?.text || liveState?.text || 'Sin texto activo en este momento.'}
          </p>
        </section>

        {/* PESTAÑA 1: CONTROL EN VIVO */}
        {activeTab === 'control' && (
          <div className="space-y-4">
            {/* Botones grandes ANTERIOR / SIGUIENTE */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!remoteEnabled}
                onClick={() => void sendCmd({ action: 'PREV' })}
                className="min-h-[72px] flex items-center justify-center gap-2 rounded-[4px] bg-[#112240] hover:bg-[#172e54] active:scale-[0.98] border-2 border-[#D4AF37]/50 text-white font-bold text-base uppercase tracking-[0.08em] transition-all cursor-pointer disabled:opacity-45"
              >
                <ChevronLeft className="w-6 h-6 text-[#D4AF37]" />
                <span>Anterior</span>
              </button>

              <button
                type="button"
                disabled={!remoteEnabled}
                onClick={() => void sendCmd({ action: 'NEXT' })}
                className="min-h-[72px] flex items-center justify-center gap-2 rounded-[4px] bg-[#D4AF37] hover:bg-[#e5c458] active:scale-[0.98] border-2 border-[#D4AF37] text-[#0A192F] font-extrabold text-base uppercase tracking-[0.08em] transition-all cursor-pointer disabled:opacity-45"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            {/* Modos rápidos N / C / B / L */}
            <div className="p-3.5 rounded-[4px] bg-[#0e203b] border border-white/10 space-y-2.5">
              <span className="block font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]">
                Modos de Salida (N / C / B / L)
              </span>
              <div className="grid grid-cols-4 gap-2">
                {MODE_BUTTONS.map((btn) => {
                  const isActive = activeMode === btn.mode;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      disabled={!remoteEnabled}
                      onClick={() => void sendCmd({ action: 'SET_MODE', mode: btn.key })}
                      className={`min-h-[58px] flex flex-col items-center justify-center gap-0.5 rounded-[4px] border font-[family-name:var(--font-mono)] transition-all active:scale-95 cursor-pointer disabled:opacity-45 ${
                        isActive
                          ? 'bg-[#D4AF37] text-[#0A192F] border-[#D4AF37] font-extrabold shadow-md'
                          : 'bg-[#071222] text-white border-white/15 hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <span className="text-base font-black">{btn.key}</span>
                      <span className="text-[10px] uppercase tracking-wider">{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tamaño de fuente + Auto-Fit + Tipografía */}
            <div className="p-3.5 rounded-[4px] bg-[#0e203b] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]">
                  <Type className="w-3.5 h-3.5" />
                  <span>Texto y Tipografía</span>
                </span>
                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() =>
                    void sendCmd(
                      { action: 'SET_AUTO_FIT', enabled: !isAutoFit },
                      !isAutoFit ? 'Auto-Fit activado' : 'Auto-Fit desactivado'
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.1em] border cursor-pointer disabled:opacity-45 ${
                    isAutoFit
                      ? 'bg-[#D4AF37] text-[#0A192F] border-[#D4AF37]'
                      : 'bg-[#071222] text-[#cbd5e1] border-white/20'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Fit {isAutoFit ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 items-center">
                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() => void sendCmd({ action: 'SET_FONT_SIZE', delta: -4 })}
                  className="min-h-[48px] flex items-center justify-center gap-1 rounded-[4px] bg-[#071222] border border-[#D4AF37]/40 text-white font-bold active:scale-95 cursor-pointer disabled:opacity-45"
                >
                  <Minus className="w-5 h-5 text-[#D4AF37]" />
                  <span>A-</span>
                </button>

                <div className="text-center font-[family-name:var(--font-mono)]">
                  <span className="text-lg font-extrabold text-[#F3D06B]">
                    {Math.round(currentFontSize)}px
                  </span>
                  <span className="block text-[10px] text-[#94a3b8]">
                    {isAutoFit ? 'Automático' : 'Manual'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() => void sendCmd({ action: 'SET_FONT_SIZE', delta: 4 })}
                  className="min-h-[48px] flex items-center justify-center gap-1 rounded-[4px] bg-[#071222] border border-[#D4AF37]/40 text-white font-bold active:scale-95 cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-5 h-5 text-[#D4AF37]" />
                  <span>A+</span>
                </button>
              </div>

              <select
                aria-label="Seleccionar tipografía de proyección"
                disabled={!remoteEnabled}
                value={activeFontFamily}
                onChange={(e) =>
                  void sendCmd(
                    {
                      action: 'SET_FONT_FAMILY',
                      fontFamily: e.target.value as FontFamilyOption,
                    },
                    'Tipografía actualizada'
                  )
                }
                className="w-full px-3 py-2.5 rounded-[4px] bg-[#071222] border border-white/15 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {PROJECTION_FONTS.map((font) => (
                  <option key={font.id} value={font.id}>
                    {font.label} ({font.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Control del Cronómetro */}
            <div className="p-3.5 rounded-[4px] bg-[#0e203b] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Cronómetro</span>
                </span>
                <span className="font-[family-name:var(--font-mono)] text-xl font-black text-white">
                  {formatTimeMMSS(remainingSec)}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() =>
                    void sendCmd(
                      {
                        action: 'TIMER_ACTION',
                        timerAction: timer?.isRunning ? 'pause' : 'start',
                        showOnProjection: true,
                      },
                      timer?.isRunning ? 'Cronómetro en pausa' : 'Cronómetro iniciado'
                    )
                  }
                  className="col-span-2 min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#D4AF37] text-[#0A192F] font-bold text-xs uppercase tracking-wider active:scale-95 cursor-pointer disabled:opacity-45"
                >
                  {timer?.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{timer?.isRunning ? 'Pausar' : 'Iniciar'}</span>
                </button>

                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() =>
                    void sendCmd(
                      { action: 'TIMER_ACTION', timerAction: 'add', seconds: 60 },
                      '+1 minuto agregado'
                    )
                  }
                  className="min-h-[46px] rounded-[4px] bg-[#071222] border border-[#D4AF37]/40 text-[#F3D06B] font-[family-name:var(--font-mono)] text-xs font-bold active:scale-95 cursor-pointer disabled:opacity-45"
                >
                  +1m
                </button>

                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() =>
                    void sendCmd({ action: 'TIMER_ACTION', timerAction: 'reset' }, 'Cronómetro reiniciado')
                  }
                  className="min-h-[46px] inline-flex items-center justify-center rounded-[4px] bg-[#071222] border border-white/15 text-white active:scale-95 cursor-pointer disabled:opacity-45"
                  title="Reiniciar cronómetro"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Aviso Deslizante (Ticker) */}
            <div className="p-3.5 rounded-[4px] bg-[#0e203b] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Aviso Deslizante (Ticker)</span>
                </span>
                <button
                  type="button"
                  disabled={!remoteEnabled}
                  onClick={() =>
                    void sendCmd(
                      {
                        action: 'TRIGGER_TICKER',
                        enabled: !tickerEnabled,
                        text: tickerDraft.trim() || liveState?.ticker?.text || undefined,
                      },
                      !tickerEnabled ? 'Aviso activado en pantalla' : 'Aviso retirado'
                    )
                  }
                  className={`px-3 py-1 rounded-[3px] font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase border cursor-pointer disabled:opacity-45 ${
                    tickerEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                      : 'bg-[#071222] text-[#94a3b8] border-white/20'
                  }`}
                >
                  {tickerEnabled ? 'Visible (Apagar)' : 'Apagado'}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={tickerDraft}
                  onChange={(e) => setTickerDraft(e.target.value)}
                  maxLength={300}
                  placeholder="Ej. Favor mover vehículo placa ABC-123…"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-[4px] bg-[#071222] border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  disabled={!remoteEnabled || !tickerDraft.trim()}
                  onClick={() =>
                    void sendCmd(
                      { action: 'TRIGGER_TICKER', enabled: true, text: tickerDraft.trim() },
                      'Aviso enviado en vivo'
                    )
                  }
                  className="shrink-0 px-3.5 py-2.5 rounded-[4px] bg-[#D4AF37] text-[#0A192F] font-bold active:scale-95 cursor-pointer disabled:opacity-45"
                  aria-label="Enviar aviso"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 2: BUSCADOR RÁPIDO (BIBLIA + CANCIONEROS EN CACHÉ INDEXEDDB) */}
        {activeTab === 'search' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-[family-name:var(--font-mono)] text-[#94a3b8]">
              <span className="truncate">{catalogStatus}</span>
              <button
                type="button"
                onClick={() => void refreshCatalogs({ force: true, silent: false })}
                className="shrink-0 text-[#D4AF37] underline cursor-pointer"
              >
                Actualizar
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedSong(null);
                }}
                placeholder="Cita (ej. jn 3 16, sal 23) o título de canto…"
                className="w-full pl-10 pr-3 py-3 rounded-[4px] bg-[#071222] border border-[#D4AF37]/45 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Vista de estrofas de una canción seleccionada */}
            {selectedSong ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSong(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] bg-[#112240] border border-white/15 text-xs text-[#F3D06B] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Volver a resultados</span>
                  </button>
                  <span className="text-xs font-bold text-[#D4AF37] truncate">
                    #{selectedSong.song.numero} {selectedSong.song.titulo}
                  </span>
                </div>

                <div className="space-y-2">
                  {selectedSong.song.estrofas.map((stanza, idx) => {
                    const label = `Estrofa ${idx + 1}`;
                    return (
                      <button
                        key={`${selectedSong.song.id}-${idx}`}
                        type="button"
                        disabled={!remoteEnabled}
                        onClick={() =>
                          void sendCmd(
                            {
                              action: 'SELECT_SONG_SLIDE',
                              title: selectedSong.song.titulo,
                              label,
                              text: stanza,
                              author: selectedSong.song.autor || selectedSong.bookName,
                              slideIndex: idx,
                              slides: selectedSong.song.estrofas.map((s, sIdx) => ({
                                label: `Estrofa ${sIdx + 1}`,
                                text: s,
                              })),
                            },
                            `Proyectando: ${selectedSong.song.titulo} (${label})`
                          )
                        }
                        className="w-full text-left p-3.5 rounded-[4px] bg-[#0e203b] hover:bg-[#142c52] active:scale-[0.99] border border-[#D4AF37]/30 transition-all cursor-pointer disabled:opacity-45"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]">
                            {label}
                          </span>
                          <span className="text-[10px] font-[family-name:var(--font-mono)] text-emerald-300">
                            Tocar para proyectar
                          </span>
                        </div>
                        <p className="text-sm text-white/95 whitespace-pre-line leading-snug">
                          {stanza}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Coincidencias de Biblia por cita */}
                {parsedBibleRef && matchedVerses.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#D4AF37]">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {parsedBibleRef.book.name} {parsedBibleRef.chapter}
                      </span>
                    </div>

                    {matchedVerses.length > 1 && parsedBibleRef.startVerse !== undefined && (
                      <button
                        type="button"
                        disabled={!remoteEnabled}
                        onClick={() => {
                          const ref = `${parsedBibleRef.book.name} ${parsedBibleRef.chapter}:${parsedBibleRef.startVerse}-${parsedBibleRef.endVerse}`;
                          const joined = matchedVerses
                            .map((v) => `${v.verse}. ${v.text}`)
                            .join(' ');
                          void sendCmd(
                            {
                              action: 'SELECT_VERSE',
                              reference: ref,
                              subtitle: `${ref} · RV1960`,
                              text: joined,
                              bookName: parsedBibleRef.book.name,
                              chapter: parsedBibleRef.chapter,
                              verse: parsedBibleRef.startVerse,
                            },
                            `Proyectando ${ref}`
                          );
                        }}
                        className="w-full text-left p-3 rounded-[4px] bg-[#D4AF37]/15 border border-[#D4AF37] text-white cursor-pointer"
                      >
                        <span className="block font-[family-name:var(--font-mono)] text-xs font-bold text-[#F3D06B]">
                          Proyectar rango completo ({parsedBibleRef.book.name}{' '}
                          {parsedBibleRef.chapter}:{parsedBibleRef.startVerse}-
                          {parsedBibleRef.endVerse})
                        </span>
                      </button>
                    )}

                    {matchedVerses.map((v) => {
                      const ref = `${parsedBibleRef.book.name} ${parsedBibleRef.chapter}:${v.verse}`;
                      return (
                        <button
                          key={v.verse}
                          type="button"
                          disabled={!remoteEnabled}
                          onClick={() =>
                            void sendCmd(
                              {
                                action: 'SELECT_VERSE',
                                reference: ref,
                                subtitle: `${ref} · RV1960`,
                                text: v.text,
                                bookName: parsedBibleRef.book.name,
                                chapter: parsedBibleRef.chapter,
                                verse: v.verse,
                              },
                              `Proyectando ${ref}`
                            )
                          }
                          className="w-full text-left p-3.5 rounded-[4px] bg-[#0e203b] hover:bg-[#152d52] active:scale-[0.99] border border-white/15 transition-all cursor-pointer disabled:opacity-45"
                        >
                          <span className="block font-[family-name:var(--font-mono)] text-xs font-bold text-[#D4AF37] mb-1">
                            {ref}
                          </span>
                          <p className="text-sm text-white/95 leading-snug">{v.text}</p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Coincidencias de Cancioneros */}
                {matchedSongs.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#D4AF37]">
                      <Music className="w-3.5 h-3.5" />
                      <span>Cancioneros ({matchedSongs.length})</span>
                    </div>
                    {matchedSongs.map((item) => (
                      <button
                        key={`${item.bookName}-${item.song.id}`}
                        type="button"
                        onClick={() => setSelectedSong(item)}
                        className="w-full text-left p-3 rounded-[4px] bg-[#0e203b] hover:bg-[#152d52] border border-white/10 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            <span className="text-[#D4AF37] mr-1.5">#{item.song.numero}</span>
                            {item.song.titulo}
                          </p>
                          <p className="text-[11px] text-[#94a3b8] truncate">
                            {item.bookName} · {item.song.estrofas.length} estrofas
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {!parsedBibleRef && matchedSongs.length === 0 && (
                  <div className="p-6 text-center rounded-[4px] bg-[#071222] border border-white/10 text-xs text-[#94a3b8] space-y-1">
                    <p>
                      Escribe una cita bíblica (como{' '}
                      <strong className="text-[#D4AF37]">Juan 3:16</strong> o{' '}
                      <strong className="text-[#D4AF37]">Sal 23</strong>) o el nombre de un canto.
                    </p>
                    {!bible && !songbooks && (
                      <p className="text-amber-300/90 pt-1">
                        Importa <code>rv1960.json</code> o <code>cancioneros_fe_viva.json</code> en
                        la consola PC para habilitarlos automáticamente en este dispositivo.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 3: COLA DE SERVICIO (SOLO LANZAR, SIN BORRAR) */}
        {activeTab === 'rundown' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]">
                Cola de Servicio ({rundown.length})
              </span>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#94a3b8]">
                Solo proyección (modo seguro)
              </span>
            </div>

            {rundown.length === 0 ? (
              <div className="p-6 text-center rounded-[4px] bg-[#071222] border border-white/10 text-xs text-[#94a3b8]">
                Aún no hay elementos en la cola de servicio de la consola PC.
              </div>
            ) : (
              <div className="space-y-2">
                {rundown.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!remoteEnabled}
                    onClick={() =>
                      void sendCmd(
                        { action: 'SELECT_RUNDOWN_ITEM', itemId: item.id },
                        `Lanzando: ${item.title}`
                      )
                    }
                    className="w-full text-left p-3.5 rounded-[4px] bg-[#0e203b] hover:bg-[#152d52] active:scale-[0.99] border border-white/15 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        <span className="text-[#D4AF37] font-[family-name:var(--font-mono)] mr-2">
                          {idx + 1}.
                        </span>
                        {item.title}
                      </p>
                      {item.subtitle && (
                        <p className="text-xs text-[#94a3b8] truncate mt-0.5">{item.subtitle}</p>
                      )}
                    </div>
                    <span className="shrink-0 px-2 py-1 rounded-[2px] bg-[#D4AF37]/15 border border-[#D4AF37]/40 font-[family-name:var(--font-mono)] text-[10px] uppercase text-[#F3D06B]">
                      Lanzar
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Toast discreto de confirmación */}
      {feedback && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-[4px] bg-[#071222]/95 border border-[#D4AF37] text-[#F3D06B] font-[family-name:var(--font-mono)] text-xs shadow-2xl max-w-[90vw] truncate"
        >
          {feedback}
        </div>
      )}

      {/* Barra inferior fija de navegación táctil */}
      <nav
        aria-label="Navegación de control remoto"
        className="fixed bottom-0 inset-x-0 z-30 bg-[#071121]/95 backdrop-blur-md border-t border-[#D4AF37]/30"
      >
        <div className="max-w-xl mx-auto grid grid-cols-3">
          {(
            [
              { id: 'control', label: 'Control', icon: Sliders },
              { id: 'search', label: 'Biblia / Cantos', icon: Search },
              { id: 'rundown', label: 'Cola', icon: ListMusic },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 flex flex-col items-center justify-center gap-1 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#D4AF37] bg-[#112240]/60 border-t-2 border-[#D4AF37]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
