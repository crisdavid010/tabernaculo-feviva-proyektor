/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Database, ExternalLink, Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackgroundPickerModal } from './components/BackgroundPickerModal';
import { AvCabinModal } from './components/AvCabinModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { BibleView } from './components/BibleView';
import { ControlPanel } from './components/ControlPanel';
import { DataManagerModal } from './components/DataManagerModal';
import { Header } from './components/Header';
import { LibrarySidebar } from './components/LibrarySidebar';
import { MediaManagerView } from './components/MediaManagerView';
import { NetworkMirrorModal } from './components/NetworkMirrorModal';
import { ProjectionWindow } from './components/ProjectionWindow';
import { RemoteControlView } from './components/RemoteControlView';
import { SettingsView } from './components/SettingsView';
import { SlideEditorView } from './components/SlideEditorView';
import { SlideGrid } from './components/SlideGrid';
import { SongbooksView } from './components/SongbooksView';
import { StageMonitorWindow } from './components/StageMonitorWindow';
import { getProjectionFontMeta } from './config/projectionFonts';
import { DEFAULT_EAGLE_LOGO_URL, PRESET_BACKGROUNDS } from './data/presets';
import { fetchPublicRv1960, RV1960_SAMPLE } from './data/rv1960Sample';
import { SONGBOOKS_SAMPLE } from './data/songbookSample';
import {
  getCustomFontBuffer,
  hydrateAllCustomFonts,
  importLocalFontFile,
  loadCustomFontRecords,
  removeCustomFontRecord,
} from './services/customFonts';
import {
  clearBibleDatasetHybrid,
  clearSongbookDatasetHybrid,
  clearSecondBibleDatasetHybrid,
  loadBibleDatasetHybrid,
  loadSongbookDatasetHybrid,
  loadSecondBibleDatasetHybrid,
  saveBibleDatasetHybrid,
  saveSongbookDatasetHybrid,
  saveSecondBibleDatasetHybrid,
} from './services/dataStore';
import { deleteMediaFile, getMediaBlob, getMediaDataUrl, getMediaObjectUrl } from './services/mediaStore';
import {
  clearSavedBible,
  createInitialState,
  exportBackupJson,
  loadPersistedState,
  parseFullBackupJson,
  readImageAsDataUrl,
  savePersistedState,
} from './services/storage';
import {
  createNetworkPublisher,
  toRundownSummary,
  type NetworkPublisher,
  type RemoteCommand,
} from './services/networkSync';
import {
  createSyncTransport,
  saveLiveStateToStorage,
  type SyncTransport,
} from './services/syncChannel';
import {
  syncCatalogsFromServer,
  uploadCatalogToServer,
  type CatalogMeta,
} from './utils/catalogSync';
import type {
  AppSettings,
  AppTab,
  AudioPlaybackState,
  BibleDataset,
  CountdownConfig,
  CustomFontRecord,
  FontFamilyOption,
  LiveProjectionState,
  MediaAsset,
  NextPreviewInfo,
  OutputStyle,
  PersistedAppState,
  Presentation,
  ProjectionFontCategory,
  ProjectionMode,
  RundownItem,
  SidebarMode,
  SlideBackground,
  SlideItem,
  SongbookDataset,
  TickerConfig,
  VideoPlaybackState,
} from './types';
import { formatTimeMMSS, generateId, getEffectiveRemainingSeconds } from './utils/format';

function buildLiveState(params: {
  presentation: Presentation | null;
  slideIndex: number;
  slide: SlideItem | null;
  background: SlideBackground;
  displayMode: ProjectionMode;
  outputStyle?: OutputStyle;
  logoBackground: SlideBackground;
  settings: AppSettings;
  ticker: TickerConfig;
  timer: CountdownConfig;
  titleOverride?: string;
  referenceOverride?: string;
  mediaKind?: 'slide' | 'image' | 'video' | 'pdf';
  video?: VideoPlaybackState | null;
  pdfPage?: LiveProjectionState['pdfPage'];
  allMuted?: boolean;
  nextItem?: NextPreviewInfo | null;
}): LiveProjectionState {
  const {
    presentation,
    slideIndex,
    slide,
    background,
    displayMode,
    outputStyle = 'standard',
    logoBackground,
    settings,
    ticker,
    timer,
    titleOverride,
    referenceOverride,
    mediaKind = 'slide',
    video = null,
    pdfPage = null,
    allMuted = false,
    nextItem = null,
  } = params;

  const title = titleOverride ?? presentation?.title ?? settings.churchName;
  const reference = referenceOverride ?? slide?.label ?? '';
  const subtitle = slide?.subtitle ?? (presentation?.author || settings.churchName);
  const text = slide?.text ?? '';
  const effectiveBg = displayMode === 'logo' ? logoBackground : background;
  const effectiveFontFamily: FontFamilyOption =
    slide?.fontFamily ?? settings.defaultFontFamily ?? 'sans';
  const storedCustomFonts = loadCustomFontRecords();
  const matchedCustomFont = effectiveFontFamily.startsWith('custom:')
    ? storedCustomFonts.find((f) => f.id === effectiveFontFamily) ?? null
    : null;
  const resolvedFontMeta = getProjectionFontMeta(
    effectiveFontFamily,
    storedCustomFonts,
    matchedCustomFont
  );
  const effectiveFontWeight = slide?.fontWeight ?? resolvedFontMeta.recommendedWeight;

  return {
    title,
    subtitle,
    text,
    reference,
    backgroundUrl: effectiveBg.value,
    displayMode,
    outputStyle,
    tickerText: ticker.enabled ? ticker.text : '',
    timer,
    activeSlideId: slide?.id ?? null,
    activePresentationId: presentation?.id ?? null,
    activeSlideIndex: Math.max(0, slideIndex),
    mediaKind,
    video,
    pdfPage,
    allMuted,
    transitionEnabled: settings.fadeEnabled ?? true,
    transitionDurationMs: settings.fadeDurationMs ?? 320,
    nextItem,
    fontFamily: effectiveFontFamily,
    fontWeight: effectiveFontWeight,
    customFont: matchedCustomFont,
    slide,
    background,
    logoBackground,
    settings,
    ticker,
    timestamp: Date.now(),
  };
}

function buildLiveStateFromAppState(appState: PersistedAppState): LiveProjectionState {
  const pres =
    appState.presentations.find((p) => p.id === appState.live.activePresentationId) ??
    appState.presentations[0] ??
    null;
  const safeIndex =
    pres && pres.slides.length > 0
      ? Math.min(Math.max(0, appState.live.activeSlideIndex), pres.slides.length - 1)
      : 0;
  const slide = pres?.slides[safeIndex] ?? null;
  const bg = slide?.backgroundOverride ?? pres?.defaultBackground ?? PRESET_BACKGROUNDS[0];

  return buildLiveState({
    presentation: pres,
    slideIndex: safeIndex,
    slide,
    background: bg,
    displayMode: appState.live.mode,
    outputStyle: appState.live.outputStyle ?? 'standard',
    logoBackground: appState.live.logoBackground,
    settings: appState.settings,
    ticker: appState.ticker,
    timer: appState.countdown,
  });
}

type BgPickerTarget =
  | { scope: 'presentation'; presentationId: string }
  | { scope: 'slide'; presentationId: string; slideId: string }
  | { scope: 'logo' };

const MOBILE_TABS: { id: AppTab; label: string }[] = [
  { id: 'live', label: 'En Vivo' },
  { id: 'bible', label: 'Biblia' },
  { id: 'songbooks', label: 'Cantos' },
  { id: 'media', label: 'Media' },
  { id: 'editor', label: 'Editor' },
  { id: 'settings', label: 'Ajustes' },
];

type MirrorViewRoute = 'console' | 'live' | 'stage' | 'lower-third' | 'remote';

function detectMirrorRoute(): MirrorViewRoute {
  if (typeof window === 'undefined') return 'console';
  const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view')?.toLowerCase();
  const modeParam = params.get('mode')?.toLowerCase();

  if (pathname === '/remote' || viewParam === 'remote' || modeParam === 'remote') {
    return 'remote';
  }
  if (pathname === '/stage' || viewParam === 'stage' || modeParam === 'stage') {
    return 'stage';
  }
  if (
    pathname === '/lower-third' ||
    viewParam === 'lower-third' ||
    modeParam === 'lower-third'
  ) {
    return 'lower-third';
  }
  if (
    pathname === '/live' ||
    viewParam === 'projection' ||
    viewParam === 'live' ||
    modeParam === 'projector' ||
    modeParam === 'live'
  ) {
    return 'live';
  }
  return 'console';
}

export default function App() {
  // Detectar si esta instancia es una vista espejo (/live, /stage, /lower-third, /remote o ?view=projection)
  const mirrorRoute = useMemo(() => detectMirrorRoute(), []);

  if (mirrorRoute === 'remote') {
    return <RemoteControlView />;
  }
  if (mirrorRoute === 'stage') {
    return <StageMonitorWindow />;
  }
  if (mirrorRoute === 'lower-third') {
    return <ProjectionWindow routeMode="lower-third" />;
  }
  if (mirrorRoute === 'live') {
    return <ProjectionWindow routeMode="live" />;
  }

  return <OperatorConsole />;
}

function OperatorConsole() {
  const [state, setState] = useState<PersistedAppState>(() => loadPersistedState());
  const [liveState, setLiveState] = useState<LiveProjectionState>(() =>
    buildLiveStateFromAppState(loadPersistedState())
  );
  const [bible, setBible] = useState<BibleDataset | null>(null);
  const [secondBible, setSecondBible] = useState<BibleDataset | null>(null);
  const [songbooks, setSongbooks] = useState<SongbookDataset | null>(null);
  const [datasetsHydrated, setDatasetsHydrated] = useState(false);
  const [isLoadingPublicBible, setIsLoadingPublicBible] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isNetworkMirrorOpen, setIsNetworkMirrorOpen] = useState(false);
  const [mirrorClientsCount, setMirrorClientsCount] = useState(0);
  const [remoteControlEnabled, setRemoteControlEnabled] = useState(true);
  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta | null>(null);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>(() =>
    loadCustomFontRecords()
  );
  const [fontsVersion, setFontsVersion] = useState(0);

  useEffect(() => {
    void loadSecondBibleDatasetHybrid().then((sb) => {
      if (sb) setSecondBible(sb);
    });
    void hydrateAllCustomFonts().then((records) => {
      setCustomFonts(records);
      setFontsVersion((v) => v + 1);
    });
  }, []);

  const handleImportSecondBible = async (dataset: BibleDataset) => {
    const stored = await saveSecondBibleDatasetHybrid(dataset);
    setSecondBible(stored);
    showToast(`Segunda versión bíblica importada: ${stored.name}`);
  };

  const handleClearSecondBible = async () => {
    await clearSecondBibleDatasetHybrid();
    setSecondBible(null);
    showToast('Se eliminó la segunda versión bíblica.');
  };
  const [dataManagerOpen, setDataManagerOpen] = useState(false);
  const [dismissedWelcomeBanner, setDismissedWelcomeBanner] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('live');
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('library');
  const [bgPickerTarget, setBgPickerTarget] = useState<BgPickerTarget | null>(null);
  const [inlineProjectionOpen, setInlineProjectionOpen] = useState(false);
  const [isAvCabinOpen, setIsAvCabinOpen] = useState(false);
  const [typedBuffer, setTypedBuffer] = useState('');
  const [popupNotice, setPopupNotice] = useState<string | null>(null);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [allMuted, setAllMuted] = useState(false);
  const [liveSafeLock, setLiveSafeLock] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tfv_live_safe_lock') === 'true';
    } catch {
      return false;
    }
  });
  const [externalNextItem, setExternalNextItem] = useState<NextPreviewInfo | null>(null);
  const [audioState, setAudioState] = useState<AudioPlaybackState>({
    mediaId: null,
    name: '',
    isPlaying: false,
    isLooping: false,
    volume: 0.85,
    isMuted: false,
    currentTime: 0,
    duration: 0,
  });
  const [audioSrc, setAudioSrc] = useState<string>('');
  const audioElRef = useRef<HTMLAudioElement>(null);

  const transportRef = useRef<SyncTransport | null>(null);
  const networkPubRef = useRef<NetworkPublisher | null>(null);
  const remoteCommandRef = useRef<(cmd: RemoteCommand) => void>(() => undefined);
  const payloadRef = useRef<LiveProjectionState>(liveState);
  const projectionWinRef = useRef<Window | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushMediaDataToProjector = useCallback(
    async (
      mediaId: string,
      mediaType: 'image' | 'video',
      targetWin?: Window | null
    ) => {
      try {
        if (mediaType === 'image') {
          const dataUrl = await getMediaDataUrl(mediaId);
          if (!dataUrl) return;
          const msg = {
            type: 'MEDIA_DATA' as const,
            mediaId,
            mediaType: 'image' as const,
            dataUrl,
          };
          transportRef.current?.sendMessage(msg);
          const popup = targetWin ?? projectionWinRef.current;
          if (popup && !popup.closed) {
            popup.postMessage({ ...msg, timestamp: Date.now() }, window.location.origin);
          }
          // También actualizar el payloadRef si sigue siendo el fondo activo (o fondo de logo)
          const cur = payloadRef.current;
          if (
            cur.displayMode === 'logo' &&
            cur.logoBackground?.mediaId === mediaId &&
            !cur.logoBackground.value.startsWith('data:')
          ) {
            const enriched: LiveProjectionState = {
              ...cur,
              backgroundUrl: dataUrl,
              logoBackground: { ...cur.logoBackground, value: dataUrl },
              timestamp: Date.now(),
            };
            payloadRef.current = enriched;
            setLiveState(enriched);
            transportRef.current?.publishState(enriched);
            if (popup && !popup.closed) {
              popup.postMessage(enriched, window.location.origin);
            }
          } else if (cur.background?.mediaId === mediaId && !cur.background.value.startsWith('data:')) {
            const enriched: LiveProjectionState = {
              ...cur,
              backgroundUrl: dataUrl,
              background: { ...cur.background, value: dataUrl },
              timestamp: Date.now(),
            };
            payloadRef.current = enriched;
            setLiveState(enriched);
            transportRef.current?.publishState(enriched);
            if (popup && !popup.closed) {
              popup.postMessage(enriched, window.location.origin);
            }
          }
        } else {
          const blob = await getMediaBlob(mediaId);
          if (!blob) return;
          const buffer = await blob.arrayBuffer();
          const msg = {
            type: 'MEDIA_DATA' as const,
            mediaId,
            mediaType: 'video' as const,
            buffer,
            mimeType: blob.type || 'video/mp4',
          };
          transportRef.current?.sendMessage(msg);
          const popup = targetWin ?? projectionWinRef.current;
          if (popup && !popup.closed) {
            popup.postMessage({ ...msg, timestamp: Date.now() }, window.location.origin);
          }
        }
      } catch {
        // Ignorar si la ventana fue cerrada o no se pudo leer el recurso
      }
    },
    []
  );

  const pushCustomFontToProjector = useCallback(
    async (fontRecord: CustomFontRecord, targetWin?: Window | null, preloadedBuffer?: ArrayBuffer) => {
      try {
        const buffer = preloadedBuffer ?? (await getCustomFontBuffer(fontRecord.mediaId));
        if (!buffer) return;
        const msg = {
          type: 'FONT_DATA' as const,
          fontRecord,
          buffer,
        };
        transportRef.current?.sendMessage(msg);
        const popup = targetWin ?? projectionWinRef.current;
        if (popup && !popup.closed) {
          popup.postMessage({ ...msg, timestamp: Date.now() }, window.location.origin);
        }
      } catch {
        // Ignorar si la ventana fue cerrada o falló la transferencia
      }
    },
    []
  );

  const commitLiveState = useCallback(
    (next: LiveProjectionState) => {
      payloadRef.current = next;
      setLiveState(next);
      // 1. Sincronización inmediata local: localStorage('feviva_live_state') + BroadcastChannel('feviva_projector')
      if (transportRef.current) {
        transportRef.current.publishState(next);
      } else {
        saveLiveStateToStorage(next);
      }
      // 1b. Sincronización en red LAN (WebSocket /ws/live + respaldo HTTP/SSE)
      networkPubRef.current?.publish(next);
      // 2. Envío directo al popup externo (funciona incluso con Storage Partitioning de Chrome en iframes)
      try {
        const popup = projectionWinRef.current;
        if (popup && !popup.closed) {
          popup.postMessage(next, window.location.origin);
        }
      } catch {
        // Ignorar si la ventana aún está cargando o fue cerrada
      }
      // 3. Si el fondo activo es una imagen/PDF/video en IndexedDB sin data URL, enviarlo de inmediato
      const activeBg = next.displayMode === 'logo' ? next.logoBackground : next.background;
      if (activeBg?.mediaId && (activeBg.type === 'image' || activeBg.type === 'video')) {
        const needsImageData =
          activeBg.type === 'image' &&
          (!activeBg.value || activeBg.value.startsWith('blob:') || !activeBg.value.startsWith('data:'));
        const needsVideoData = activeBg.type === 'video';
        if (needsImageData || needsVideoData) {
          void pushMediaDataToProjector(activeBg.mediaId, activeBg.type);
        }
      }
      // 4. Si se proyecta una fuente local personalizada, asegurar su envío al proyector externo
      if (next.customFont) {
        void pushCustomFontToProjector(next.customFont);
      }
    },
    [pushMediaDataToProjector, pushCustomFontToProjector]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Restaurar Biblia RV1960 y Cancioneros desde almacenamiento local + sincronización inteligente con servidor LAN
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadBibleDatasetHybrid(), loadSongbookDatasetHybrid()])
      .then(async ([loadedBible, loadedSongbooks]) => {
        if (cancelled) return;
        if (loadedBible) setBible(loadedBible);
        if (loadedSongbooks) setSongbooks(loadedSongbooks);

        const synced = await syncCatalogsFromServer();
        if (cancelled) return;
        if (synced.meta) setCatalogMeta(synced.meta);

        if (synced.bible && (synced.bibleDownloaded || !loadedBible)) {
          const stored = await saveBibleDatasetHybrid(synced.bible);
          if (!cancelled) setBible(stored);
        } else if (loadedBible && !loadedBible.isSample && synced.meta && !synced.meta.bibleAvailable) {
          const up = await uploadCatalogToServer('biblia', loadedBible);
          if (!cancelled && up.meta) setCatalogMeta(up.meta);
        }

        if (synced.songbooks && (synced.songsDownloaded || !loadedSongbooks)) {
          const stored = await saveSongbookDatasetHybrid(synced.songbooks);
          if (!cancelled) setSongbooks(stored);
        } else if (
          loadedSongbooks &&
          !loadedSongbooks.isSample &&
          synced.meta &&
          !synced.meta.songsAvailable
        ) {
          const up = await uploadCatalogToServer('cancioneros', loadedSongbooks);
          if (!cancelled && up.meta) setCatalogMeta(up.meta);
        }
      })
      .finally(() => {
        if (!cancelled) setDatasetsHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Presentación seleccionada (en librería/editor) y presentación activa (en vivo)
  const selectedPresentation = useMemo(
    () =>
      state.presentations.find((p) => p.id === state.selectedPresentationId) ??
      state.presentations[0] ??
      null,
    [state.presentations, state.selectedPresentationId]
  );

  const livePresentation = useMemo(
    () =>
      state.presentations.find(
        (p) => p.id === (liveState.activePresentationId ?? state.live.activePresentationId)
      ) ??
      state.presentations[0] ??
      null,
    [state.presentations, liveState.activePresentationId, state.live.activePresentationId]
  );

  const safeLiveSlideIndex = useMemo(() => {
    if (!livePresentation || livePresentation.slides.length === 0) return 0;
    const byId = liveState.activeSlideId
      ? livePresentation.slides.findIndex((s) => s.id === liveState.activeSlideId)
      : -1;
    if (byId >= 0) return byId;
    return Math.min(liveState.activeSlideIndex, livePresentation.slides.length - 1);
  }, [livePresentation, liveState.activeSlideId, liveState.activeSlideIndex]);

  const nextSlide =
    livePresentation && safeLiveSlideIndex + 1 < livePresentation.slides.length
      ? livePresentation.slides[safeLiveSlideIndex + 1]
      : null;
  const nextBackground =
    nextSlide?.backgroundOverride ??
    livePresentation?.defaultBackground ??
    PRESET_BACKGROUNDS[0];

  const countdownRemaining = getEffectiveRemainingSeconds(liveState.timer, nowMs);

  // Resolver URL de objeto (URL.createObjectURL) para la pista de audio en paralelo
  useEffect(() => {
    let active = true;
    if (!audioState.mediaId) {
      setAudioSrc('');
      return;
    }
    void getMediaObjectUrl(audioState.mediaId).then((url) => {
      if (active && url) setAudioSrc(url);
    });
    return () => {
      active = false;
    };
  }, [audioState.mediaId]);

  // Controlar elemento <audio> persistente en la consola
  useEffect(() => {
    const el = audioElRef.current;
    if (!el || !audioSrc) return;
    el.volume = Math.max(0, Math.min(1, audioState.volume));
    el.muted = Boolean(allMuted || audioState.isMuted);
    el.loop = audioState.isLooping;
    if (audioState.isPlaying) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [audioSrc, audioState.isPlaying, audioState.volume, audioState.isMuted, audioState.isLooping, allMuted]);

  // Calcular "A continuación / Siguiente" (diapositiva, PDF, versículo, estrofa o siguiente ítem de la cola)
  const computedNextItem = useMemo<NextPreviewInfo | null>(() => {
    if (nextSlide) {
      return {
        label: nextSlide.label,
        text: nextSlide.text,
        kind: 'slide',
        subtitle: livePresentation?.title,
        background: nextBackground,
        slide: nextSlide,
      };
    }
    if (externalNextItem) return externalNextItem;
    if (state.rundown.length > 0 && livePresentation) {
      const idx = state.rundown.findIndex(
        (r) =>
          r.presentationId === livePresentation.id ||
          `pres-cola-${r.id}` === livePresentation.id
      );
      const nextRundown = idx >= 0 && idx + 1 < state.rundown.length ? state.rundown[idx + 1] : null;
      if (nextRundown) {
        return {
          label: nextRundown.title,
          text: nextRundown.title,
          kind: 'rundown',
          subtitle: nextRundown.subtitle,
        };
      }
    }
    return null;
  }, [nextSlide, nextBackground, livePresentation, externalNextItem, state.rundown]);

  // Inicializar BroadcastChannel('feviva_projector') + storage event + bridge postMessage + Red WS/SSE bidireccional
  useEffect(() => {
    const transport = createSyncTransport();
    transportRef.current = transport;
    const netPub = createNetworkPublisher({
      onPresenceChange: (info) => {
        setMirrorClientsCount(info.clients);
        setRemoteControlEnabled(info.remoteControlEnabled);
      },
      onRemoteConfigChange: (enabled) => {
        setRemoteControlEnabled(enabled);
      },
      onRemoteCommand: (cmd) => {
        remoteCommandRef.current(cmd);
      },
      onCatalogUpdated: (catalog, meta) => {
        if (meta) setCatalogMeta(meta);
        void syncCatalogsFromServer({ only: catalog }).then(async (res) => {
          if (res.meta) setCatalogMeta(res.meta);
          if (catalog === 'biblia' && res.bible) {
            const stored = await saveBibleDatasetHybrid(res.bible);
            setBible(stored);
          } else if (catalog === 'cancioneros' && res.songbooks) {
            const stored = await saveSongbookDatasetHybrid(res.songbooks);
            setSongbooks(stored);
          }
        });
      },
    });
    networkPubRef.current = netPub;
    // Publicar inmediatamente el liveState inicial local y en el servidor (snapshot inicial)
    transport.publishState(payloadRef.current);
    netPub.publish(payloadRef.current, true);

    const unsubscribe = transport.subscribe((message) => {
      if (message.type === 'REQUEST_STATE' && payloadRef.current) {
        transport.publishState(payloadRef.current);
        try {
          const popup = projectionWinRef.current;
          if (popup && !popup.closed) {
            popup.postMessage(payloadRef.current, window.location.origin);
          }
        } catch {
          // Ignorar
        }
        const activeBg =
          payloadRef.current.displayMode === 'logo'
            ? payloadRef.current.logoBackground
            : payloadRef.current.background;
        if (activeBg?.mediaId && (activeBg.type === 'image' || activeBg.type === 'video')) {
          void pushMediaDataToProjector(activeBg.mediaId, activeBg.type);
        }
        if (payloadRef.current.customFont) {
          void pushCustomFontToProjector(payloadRef.current.customFont);
        }
      } else if (message.type === 'REQUEST_MEDIA' && message.mediaId && message.mediaType) {
        void pushMediaDataToProjector(message.mediaId, message.mediaType);
      } else if (message.type === 'REQUEST_FONT' && message.fontRecord) {
        void pushCustomFontToProjector(message.fontRecord);
      }
    });

    const handlePopupMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        type?: string;
        mediaId?: string;
        mediaType?: 'image' | 'video';
        fontRecord?: CustomFontRecord;
      } | null;
      const sourceWin = event.source as Window | null;

      if (data?.type === 'REQUEST_STATE' && payloadRef.current) {
        try {
          sourceWin?.postMessage(payloadRef.current, event.origin);
        } catch {
          // Ignorar
        }
        transport.publishState(payloadRef.current);
        const activeBg =
          payloadRef.current.displayMode === 'logo'
            ? payloadRef.current.logoBackground
            : payloadRef.current.background;
        if (activeBg?.mediaId && (activeBg.type === 'image' || activeBg.type === 'video')) {
          void pushMediaDataToProjector(activeBg.mediaId, activeBg.type, sourceWin);
        }
        if (payloadRef.current.customFont) {
          void pushCustomFontToProjector(payloadRef.current.customFont, sourceWin);
        }
      } else if (data?.type === 'REQUEST_MEDIA' && data.mediaId && data.mediaType) {
        void pushMediaDataToProjector(data.mediaId, data.mediaType, sourceWin);
      } else if (data?.type === 'REQUEST_FONT' && data.fontRecord) {
        void pushCustomFontToProjector(data.fontRecord, sourceWin);
      }
    };

    window.addEventListener('message', handlePopupMessage);

    return () => {
      window.removeEventListener('message', handlePopupMessage);
      unsubscribe();
      transport.destroy();
      transportRef.current = null;
      netPub.destroy();
      networkPubRef.current = null;
    };
  }, [pushMediaDataToProjector, pushCustomFontToProjector]);

  // Mantener liveState sincronizado automáticamente ante CUALQUIER cambio visible
  // (texto, tipografía, tamaño, Auto-Fit, alineación, posición, versión paralela,
  // fondo, oscurecimiento, formato OBS/croma, avisos ticker, cronómetro y ajustes)
  useEffect(() => {
    const prev = payloadRef.current;
    const currentOutputStyle: OutputStyle = state.live.outputStyle ?? 'standard';

    // Si hay un recurso multimedia proyectado (foto/video/PDF), actualizar metadatos/overlays/modo
    if (prev.activeSlideId && prev.activeSlideId.startsWith('media:')) {
      const metaChanged =
        prev.displayMode !== state.live.mode ||
        (prev.outputStyle ?? 'standard') !== currentOutputStyle ||
        JSON.stringify(prev.logoBackground) !== JSON.stringify(state.live.logoBackground) ||
        JSON.stringify(prev.settings) !== JSON.stringify(state.settings) ||
        JSON.stringify(prev.ticker) !== JSON.stringify(state.ticker) ||
        JSON.stringify(prev.timer) !== JSON.stringify(state.countdown) ||
        Boolean(prev.allMuted) !== allMuted;
      if (metaChanged) {
        commitLiveState({
          ...prev,
          displayMode: state.live.mode,
          outputStyle: currentOutputStyle,
          logoBackground: state.live.logoBackground,
          settings: state.settings,
          ticker: state.ticker,
          tickerText: state.ticker.enabled ? state.ticker.text : '',
          timer: state.countdown,
          allMuted,
          transitionEnabled: state.settings.fadeEnabled ?? true,
          transitionDurationMs: state.settings.fadeDurationMs ?? 320,
          timestamp: Date.now(),
        });
      }
      return;
    }

    const pres =
      state.presentations.find((p) => p.id === state.live.activePresentationId) ??
      state.presentations[0] ??
      null;
    const safeIdx =
      pres && pres.slides.length > 0
        ? Math.min(Math.max(0, state.live.activeSlideIndex), pres.slides.length - 1)
        : 0;
    const slide = pres?.slides[safeIdx] ?? null;
    const bg = slide?.backgroundOverride ?? pres?.defaultBackground ?? PRESET_BACKGROUNDS[0];

    const changed =
      prev.activePresentationId !== (pres?.id ?? null) ||
      prev.activeSlideId !== (slide?.id ?? null) ||
      prev.activeSlideIndex !== safeIdx ||
      prev.displayMode !== state.live.mode ||
      (prev.outputStyle ?? 'standard') !== currentOutputStyle ||
      prev.title !== (pres?.title ?? state.settings.churchName) ||
      JSON.stringify(prev.slide) !== JSON.stringify(slide) ||
      JSON.stringify(prev.background) !== JSON.stringify(bg) ||
      JSON.stringify(prev.logoBackground) !== JSON.stringify(state.live.logoBackground) ||
      JSON.stringify(prev.settings) !== JSON.stringify(state.settings) ||
      JSON.stringify(prev.ticker) !== JSON.stringify(state.ticker) ||
      JSON.stringify(prev.timer) !== JSON.stringify(state.countdown) ||
      Boolean(prev.allMuted) !== allMuted;

    if (changed) {
      commitLiveState(
        buildLiveState({
          presentation: pres,
          slideIndex: safeIdx,
          slide,
          background: bg,
          displayMode: state.live.mode,
          outputStyle: currentOutputStyle,
          logoBackground: state.live.logoBackground,
          settings: state.settings,
          ticker: state.ticker,
          timer: state.countdown,
          allMuted,
          nextItem: computedNextItem,
        })
      );
    }
  }, [
    state.presentations,
    state.live,
    state.settings,
    state.ticker,
    state.countdown,
    allMuted,
    computedNextItem,
    commitLiveState,
  ]);

  // Persistir automáticamente en localStorage (con debounce ligero)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = savePersistedState(state);
      if (!result.ok && result.quotaExceeded) {
        setQuotaWarning(
          'El almacenamiento local está lleno. Exporta un respaldo JSON y elimina imágenes grandes si deseas guardar nuevos cambios.'
        );
      } else {
        setQuotaWarning(null);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Reloj maestro de la cuenta regresiva (sin deriva)
  useEffect(() => {
    if (!state.countdown.isRunning || !state.countdown.endsAt) return;

    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (state.countdown.endsAt && current >= state.countdown.endsAt) {
        setState((prev) => ({
          ...prev,
          countdown: {
            ...prev.countdown,
            isRunning: false,
            endsAt: null,
            remainingSeconds: 0,
          },
        }));
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [state.countdown.isRunning, state.countdown.endsAt]);

  // Acciones de navegación en vivo: actualizan inmediatamente liveState + localStorage + BroadcastChannel
  const goToSlideLive = useCallback(
    (presentationId: string, slideIndex: number) => {
      const targetPres = state.presentations.find((p) => p.id === presentationId);
      const safeIdx =
        targetPres && targetPres.slides.length > 0
          ? Math.min(Math.max(0, slideIndex), targetPres.slides.length - 1)
          : 0;
      const targetSlide = targetPres?.slides[safeIdx] ?? null;
      const targetBg =
        targetSlide?.backgroundOverride ??
        targetPres?.defaultBackground ??
        PRESET_BACKGROUNDS[0];

      commitLiveState(
        buildLiveState({
          presentation: targetPres ?? null,
          slideIndex: safeIdx,
          slide: targetSlide,
          background: targetBg,
          displayMode: 'normal',
          outputStyle: state.live.outputStyle ?? 'standard',
          logoBackground: state.live.logoBackground,
          settings: state.settings,
          ticker: state.ticker,
          timer: state.countdown,
        })
      );

      setState((prev) => ({
        ...prev,
        selectedPresentationId: presentationId,
        live: {
          ...prev.live,
          activePresentationId: presentationId,
          activeSlideIndex: safeIdx,
          mode: 'normal',
        },
      }));
    },
    [state.presentations, state.live.logoBackground, state.live.outputStyle, state.settings, state.ticker, state.countdown, commitLiveState]
  );

  const handleNextSlide = useCallback(() => {
    if (!livePresentation || livePresentation.slides.length === 0) return;
    const nextIdx = Math.min(livePresentation.slides.length - 1, safeLiveSlideIndex + 1);
    const targetSlide = livePresentation.slides[nextIdx] ?? null;
    const targetBg =
      targetSlide?.backgroundOverride ?? livePresentation.defaultBackground ?? PRESET_BACKGROUNDS[0];

    commitLiveState(
      buildLiveState({
        presentation: livePresentation,
        slideIndex: nextIdx,
        slide: targetSlide,
        background: targetBg,
        displayMode: 'normal',
        outputStyle: state.live.outputStyle ?? 'standard',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
      })
    );

    setState((prev) => ({
      ...prev,
      live: {
        ...prev.live,
        activePresentationId: livePresentation.id,
        activeSlideIndex: nextIdx,
        mode: 'normal',
      },
    }));
  }, [livePresentation, safeLiveSlideIndex, state.live.logoBackground, state.live.outputStyle, state.settings, state.ticker, state.countdown, commitLiveState]);

  const handlePrevSlide = useCallback(() => {
    if (!livePresentation || livePresentation.slides.length === 0) return;
    const prevIdx = Math.max(0, safeLiveSlideIndex - 1);
    const targetSlide = livePresentation.slides[prevIdx] ?? null;
    const targetBg =
      targetSlide?.backgroundOverride ?? livePresentation.defaultBackground ?? PRESET_BACKGROUNDS[0];

    commitLiveState(
      buildLiveState({
        presentation: livePresentation,
        slideIndex: prevIdx,
        slide: targetSlide,
        background: targetBg,
        displayMode: 'normal',
        outputStyle: state.live.outputStyle ?? 'standard',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
      })
    );

    setState((prev) => ({
      ...prev,
      live: {
        ...prev.live,
        activePresentationId: livePresentation.id,
        activeSlideIndex: prevIdx,
        mode: 'normal',
      },
    }));
  }, [livePresentation, safeLiveSlideIndex, state.live.logoBackground, state.live.outputStyle, state.settings, state.ticker, state.countdown, commitLiveState]);

  const handleSetMode = useCallback(
    (mode: ProjectionMode) => {
      const current = payloadRef.current;
      const effectiveBg = mode === 'logo' ? current.logoBackground : current.background;
      commitLiveState({
        ...current,
        displayMode: mode,
        backgroundUrl: effectiveBg.value,
        timestamp: Date.now(),
      });
      setState((prev) => ({
        ...prev,
        live: {
          ...prev.live,
          mode,
        },
      }));
    },
    [commitLiveState]
  );

  const handleSetOutputStyle = useCallback(
    (outputStyle: OutputStyle) => {
      const current = payloadRef.current;
      commitLiveState({
        ...current,
        outputStyle,
        timestamp: Date.now(),
      });
      setState((prev) => ({
        ...prev,
        live: {
          ...prev.live,
          outputStyle,
        },
      }));
    },
    [commitLiveState]
  );

  const handleToggleLiveSafeLock = useCallback(() => {
    setLiveSafeLock((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tfv_live_safe_lock', String(next));
      } catch {
        // Ignorar
      }
      showToast(
        next
          ? 'Seguro en Vivo activado: borrados bloqueados durante el servicio.'
          : 'Seguro en Vivo desactivado.'
      );
      return next;
    });
  }, [showToast]);

  // Atajos de teclado globales (ignorados dentro de campos de texto)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Cerrar modales con Esc
      if (e.key === 'Escape') {
        if (bgPickerTarget) {
          setBgPickerTarget(null);
          return;
        }
        if (dataManagerOpen) {
          setDataManagerOpen(false);
          return;
        }
        if (isAvCabinOpen) {
          setIsAvCabinOpen(false);
          return;
        }
        if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
          return;
        }
        return;
      }

      // Ctrl + K o Cmd + K para abrir paleta de comandos
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Alt + Shift + A para abrir Modo Cabina AV
      if (e.altKey && e.shiftKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        setIsAvCabinOpen(true);
        return;
      }

      if (bgPickerTarget || dataManagerOpen || isAvCabinOpen || isCommandPaletteOpen) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      // Detectar tipeo de avmode fuera de campos de texto
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const nextBuf = (typedBuffer + e.key.toLowerCase()).slice(-10);
        setTypedBuffer(nextBuf);
        if (nextBuf.includes('avmode')) {
          setTypedBuffer('');
          setIsAvCabinOpen(true);
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Salto directo por tecla numérica 1–9 a la sección/estrofa correspondiente en vista En Vivo
      if (/^[1-9]$/.test(e.key) && activeTab === 'live' && selectedPresentation) {
        const slideIdx = Number(e.key) - 1;
        if (slideIdx < selectedPresentation.slides.length) {
          e.preventDefault();
          goToSlideLive(selectedPresentation.id, slideIdx);
          return;
        }
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        if (activeTab === 'live' || inlineProjectionOpen) {
          e.preventDefault();
          handleNextSlide();
        } else if (activeTab === 'bible' || activeTab === 'songbooks') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('tfv-step', { detail: 1 }));
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (activeTab === 'live' || inlineProjectionOpen) {
          e.preventDefault();
          handlePrevSlide();
        } else if (activeTab === 'bible' || activeTab === 'songbooks') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('tfv-step', { detail: -1 }));
        }
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleSetMode('normal');
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleSetMode(liveState.displayMode === 'black' ? 'normal' : 'black');
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleSetMode(liveState.displayMode === 'clear-text' ? 'normal' : 'clear-text');
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleSetMode(liveState.displayMode === 'logo' ? 'normal' : 'logo');
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setAllMuted((prev) => {
          const next = !prev;
          const current = payloadRef.current;
          commitLiveState({ ...current, allMuted: next, timestamp: Date.now() });
          showToast(next ? 'Audio y video silenciados.' : 'Audio activado.');
          return next;
        });
      } else if ((e.key === 'f' || e.key === 'F') && !inlineProjectionOpen) {
        e.preventDefault();
        setInlineProjectionOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    bgPickerTarget,
    dataManagerOpen,
    isAvCabinOpen,
    isCommandPaletteOpen,
    inlineProjectionOpen,
    selectedPresentation,
    goToSlideLive,
    handleNextSlide,
    handlePrevSlide,
    handleSetMode,
    liveState.displayMode,
    typedBuffer,
    commitLiveState,
    showToast,
  ]);

  // Abrir ventana secundaria de proyección limpia y enviarle el liveState actual al cargar
  const handleOpenProjectionWindow = () => {
    const projectionUrl = new URL(window.location.href);
    projectionUrl.searchParams.set('view', 'projection');

    // Garantizar que feviva_live_state está recién guardado ANTES de abrir la ventana
    const currentLive = payloadRef.current;
    saveLiveStateToStorage(currentLive);
    transportRef.current?.publishState(currentLive);

    try {
      const existing = projectionWinRef.current;
      if (existing && !existing.closed) {
        existing.focus();
        const latest = { ...payloadRef.current, timestamp: Date.now() };
        payloadRef.current = latest;
        saveLiveStateToStorage(latest);
        transportRef.current?.publishState(latest);
        try {
          existing.postMessage(latest, window.location.origin);
        } catch {
          // Ignorar
        }
        const activeBg =
          latest.displayMode === 'logo' ? latest.logoBackground : latest.background;
        if (activeBg?.mediaId && (activeBg.type === 'image' || activeBg.type === 'video')) {
          void pushMediaDataToProjector(activeBg.mediaId, activeBg.type, existing);
        }
        showToast('Ventana de proyección enfocada y sincronizada.');
        return;
      }

      const win = window.open(
        projectionUrl.toString(),
        'TFVProjectionWindow',
        'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,resizable=yes'
      );

      if (!win) {
        setPopupNotice(projectionUrl.toString());
        return;
      }

      projectionWinRef.current = win;
      setPopupNotice(null);

      const pushCurrentState = () => {
        const latest = { ...payloadRef.current, timestamp: Date.now() };
        payloadRef.current = latest;
        saveLiveStateToStorage(latest);
        transportRef.current?.publishState(latest);
        try {
          if (!win.closed) {
            win.postMessage(latest, window.location.origin);
          }
        } catch {
          // Ignorar
        }
        const activeBg =
          latest.displayMode === 'logo' ? latest.logoBackground : latest.background;
        if (activeBg?.mediaId && (activeBg.type === 'image' || activeBg.type === 'video')) {
          void pushMediaDataToProjector(activeBg.mediaId, activeBg.type, win);
        }
        if (latest.customFont) {
          void pushCustomFontToProjector(latest.customFont, win);
        }
      };

      try {
        win.addEventListener('load', pushCurrentState, { once: true });
      } catch {
        // Ignorar si el navegador restringe acceso cross-window
      }

      window.setTimeout(pushCurrentState, 120);
      window.setTimeout(pushCurrentState, 350);
      window.setTimeout(pushCurrentState, 800);
      showToast('Ventana de proyección abierta y sincronizada.');
    } catch {
      setPopupNotice(projectionUrl.toString());
    }
  };

  // Gestión de presentaciones
  const handleCreatePresentation = () => {
    const newPres: Presentation = {
      id: generateId('pres'),
      title: 'Nueva Canción o Bloque',
      category: 'cancion',
      author: '',
      defaultBackground: PRESET_BACKGROUNDS[0],
      slides: [
        {
          id: generateId('slide'),
          label: 'Estrofa 1',
          text: 'Escribe aquí la letra o mensaje\nque deseas proyectar.',
          fontSize: state.settings.defaultFontSize,
          fontFamily: state.settings.defaultFontFamily,
          align: 'center',
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      presentations: [newPres, ...prev.presentations],
      selectedPresentationId: newPres.id,
    }));
    setActiveTab('editor');
  };

  const handleSavePresentation = (updated: Presentation) => {
    setState((prev) => ({
      ...prev,
      presentations: prev.presentations.map((p) => (p.id === updated.id ? updated : p)),
    }));
  };

  const handleDuplicatePresentation = (id: string) => {
    const original = state.presentations.find((p) => p.id === id);
    if (!original) return;
    const copy: Presentation = {
      ...original,
      id: generateId('pres'),
      title: `${original.title} (Copia)`,
      slides: original.slides.map((s) => ({ ...s, id: generateId('slide') })),
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      presentations: [copy, ...prev.presentations],
      selectedPresentationId: copy.id,
    }));
    showToast(`Duplicado: ${copy.title}`);
  };

  const handleDeletePresentation = (id: string) => {
    if (liveSafeLock) {
      showToast('Bloqueado: desactiva Seguro en Vivo para eliminar.');
      return;
    }
    setState((prev) => {
      if (prev.presentations.length <= 1) return prev;
      const remaining = prev.presentations.filter((p) => p.id !== id);
      const nextSelected =
        prev.selectedPresentationId === id ? remaining[0].id : prev.selectedPresentationId;
      const nextActive =
        prev.live.activePresentationId === id ? remaining[0].id : prev.live.activePresentationId;
      return {
        ...prev,
        presentations: remaining,
        selectedPresentationId: nextSelected,
        live: {
          ...prev.live,
          activePresentationId: nextActive,
          activeSlideIndex: prev.live.activePresentationId === id ? 0 : prev.live.activeSlideIndex,
        },
      };
    });
  };

  // Logo del águila (carga de archivo local)
  const handleUploadLogo = async (file: File) => {
    try {
      const dataUrl = await readImageAsDataUrl(file, 512, 0.9);
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          logoUrl: dataUrl,
          isCustomLogo: true,
        },
      }));
      showToast('Logo del águila actualizado.');
    } catch {
      showToast('No se pudo cargar el archivo de logo.');
    }
  };

  const handleResetLogo = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        logoUrl: DEFAULT_EAGLE_LOGO_URL,
        isCustomLogo: false,
      },
    }));
    showToast('Se restauró el logo del águila inicial.');
  };

  // Gestión de fondos
  const currentBgForPicker = useMemo<SlideBackground>(() => {
    if (!bgPickerTarget) return PRESET_BACKGROUNDS[0];
    if (bgPickerTarget.scope === 'logo') return state.live.logoBackground;
    const pres = state.presentations.find((p) => p.id === bgPickerTarget.presentationId);
    if (!pres) return PRESET_BACKGROUNDS[0];
    if (bgPickerTarget.scope === 'slide') {
      const slide = pres.slides.find((s) => s.id === bgPickerTarget.slideId);
      return slide?.backgroundOverride ?? pres.defaultBackground;
    }
    return pres.defaultBackground;
  }, [bgPickerTarget, state.presentations, state.live.logoBackground]);

  const handleSelectBackgroundFromPicker = (bg: SlideBackground) => {
    if (!bgPickerTarget) return;
    if (bgPickerTarget.scope === 'logo') {
      setState((prev) => ({
        ...prev,
        live: {
          ...prev.live,
          logoBackground: bg,
        },
      }));
      return;
    }

    setState((prev) => ({
      ...prev,
      presentations: prev.presentations.map((p) => {
        if (p.id !== bgPickerTarget.presentationId) return p;
        if (bgPickerTarget.scope === 'presentation') {
          return { ...p, defaultBackground: bg, updatedAt: new Date().toISOString() };
        }
        return {
          ...p,
          slides: p.slides.map((s) =>
            s.id === bgPickerTarget.slideId ? { ...s, backgroundOverride: bg } : s
          ),
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
  };

  const handleAddCustomBackground = (bg: SlideBackground) => {
    setState((prev) => ({
      ...prev,
      customBackgrounds: [bg, ...prev.customBackgrounds],
    }));
  };

  const handleDeleteCustomBackground = (id: string) => {
    const target = state.customBackgrounds.find((b) => b.id === id);
    if (target?.mediaId) {
      deleteMediaFile(target.mediaId);
    }
    setState((prev) => ({
      ...prev,
      customBackgrounds: prev.customBackgrounds.filter((b) => b.id !== id),
    }));
  };

  // Avisos en movimiento (Ticker)
  const handleUpdateTicker = (patch: Partial<TickerConfig>) => {
    setState((prev) => ({
      ...prev,
      ticker: { ...prev.ticker, ...patch },
    }));
  };

  // Cuenta regresiva
  const handleUpdateCountdown = (patch: Partial<CountdownConfig>) => {
    setState((prev) => ({
      ...prev,
      countdown: { ...prev.countdown, ...patch },
    }));
  };

  const handleStartCountdown = () => {
    setState((prev) => {
      const remaining =
        prev.countdown.remainingSeconds > 0
          ? prev.countdown.remainingSeconds
          : prev.countdown.durationSeconds;
      const now = Date.now();
      return {
        ...prev,
        countdown: {
          ...prev.countdown,
          remainingSeconds: remaining,
          endsAt: now + remaining * 1000,
          isRunning: true,
        },
      };
    });
  };

  const handlePauseCountdown = () => {
    const currentRemaining = getEffectiveRemainingSeconds(state.countdown, Date.now());
    setState((prev) => ({
      ...prev,
      countdown: {
        ...prev.countdown,
        remainingSeconds: currentRemaining,
        endsAt: null,
        isRunning: false,
      },
    }));
  };

  const handleResetCountdown = (newDurationSeconds?: number) => {
    setState((prev) => {
      const duration = newDurationSeconds ?? prev.countdown.durationSeconds;
      return {
        ...prev,
        countdown: {
          ...prev.countdown,
          durationSeconds: duration,
          remainingSeconds: duration,
          endsAt: null,
          isRunning: false,
        },
      };
    });
  };

  const handleAdjustCountdown = (deltaSeconds: number) => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      const currentRemaining = getEffectiveRemainingSeconds(prev.countdown, now);
      const nextRemaining = Math.max(0, Math.min(180 * 60, currentRemaining + deltaSeconds));
      const nextDuration = Math.max(prev.countdown.durationSeconds, nextRemaining);
      if (prev.countdown.isRunning) {
        return {
          ...prev,
          countdown: {
            ...prev.countdown,
            durationSeconds: nextDuration,
            remainingSeconds: nextRemaining,
            endsAt: nextRemaining > 0 ? now + nextRemaining * 1000 : null,
            isRunning: nextRemaining > 0,
          },
        };
      }
      return {
        ...prev,
        countdown: {
          ...prev.countdown,
          durationSeconds: Math.max(1, nextRemaining),
          remainingSeconds: nextRemaining,
          endsAt: null,
          isRunning: false,
        },
      };
    });
  };

  // Biblia RV1960 (híbrido localStorage / IndexedDB + sincronización al servidor LAN)
  const handleImportBible = async (dataset: BibleDataset) => {
    const stored = await saveBibleDatasetHybrid(dataset);
    setBible(stored);
    const location =
      stored.storageBackend === 'indexedDB'
        ? 'IndexedDB'
        : stored.storageBackend === 'localStorage'
          ? 'localStorage'
          : 'esta sesión';
    showToast(`Biblia importada (${location}): ${stored.fileName || stored.name}`);

    if (!stored.isSample) {
      void uploadCatalogToServer('biblia', stored).then((res) => {
        if (res.ok) {
          if (res.meta) setCatalogMeta(res.meta);
          showToast('Biblia sincronizada en servidor LAN (disponible para móviles)');
        }
      });
    }
  };

  const handleClearBible = async () => {
    await clearBibleDatasetHybrid();
    clearSavedBible();
    setBible(null);
    showToast('Datos de Biblia eliminados.');
  };

  const handleReloadPublicBible = async (): Promise<boolean> => {
    setIsLoadingPublicBible(true);
    try {
      const dataset = await fetchPublicRv1960();
      if (!dataset) {
        showToast('No se pudo cargar /rv1960.json.');
        return false;
      }
      const stored = await saveBibleDatasetHybrid({
        ...dataset,
        fileName: 'rv1960.json',
      });
      setBible(stored);
      showToast(`Biblia cargada desde /rv1960.json (${stored.totalVerses ?? 0} vers.).`);
      void uploadCatalogToServer('biblia', stored).then((res) => {
        if (res.ok && res.meta) setCatalogMeta(res.meta);
      });
      return true;
    } finally {
      setIsLoadingPublicBible(false);
    }
  };

  const handleResetBible = () => {
    void saveBibleDatasetHybrid({
      ...RV1960_SAMPLE,
      fileName: 'muestra-rv1960.json',
      loadedAt: Date.now(),
    }).then((stored) => {
      setBible(stored);
      showToast('Se cargó la muestra rápida RV1960.');
    });
  };

  // Cancioneros (híbrido localStorage / IndexedDB + sincronización al servidor LAN)
  const handleImportSongbooks = async (dataset: SongbookDataset) => {
    const stored = await saveSongbookDatasetHybrid(dataset);
    setSongbooks(stored);
    const location =
      stored.storageBackend === 'indexedDB'
        ? 'IndexedDB'
        : stored.storageBackend === 'localStorage'
          ? 'localStorage'
          : 'esta sesión';
    showToast(`Cancioneros importados (${location}): ${stored.totalSongs} canciones.`);

    if (!stored.isSample) {
      void uploadCatalogToServer('cancioneros', stored).then((res) => {
        if (res.ok) {
          if (res.meta) setCatalogMeta(res.meta);
          showToast('Cancioneros sincronizados en servidor LAN (disponibles para móviles)');
        }
      });
    }
  };

  const handleClearSongbooks = async () => {
    await clearSongbookDatasetHybrid();
    setSongbooks(null);
    showToast('Datos de cancioneros eliminados.');
  };

  const handleLoadQuickSample = async () => {
    const [storedBible, storedSongbooks] = await Promise.all([
      saveBibleDatasetHybrid({
        ...RV1960_SAMPLE,
        fileName: 'muestra-rv1960.json',
        loadedAt: Date.now(),
      }),
      saveSongbookDatasetHybrid({
        ...SONGBOOKS_SAMPLE,
        loadedAt: Date.now(),
      }),
    ]);
    setBible(storedBible);
    setSongbooks(storedSongbooks);
    showToast('Muestra rápida de Biblia RV1960 y Cancioneros cargada.');
  };

  const handleCreatePresentationFromBible = (
    newPres: Presentation,
    goLiveNow: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      presentations: [newPres, ...prev.presentations],
      selectedPresentationId: newPres.id,
      live: goLiveNow
        ? {
            ...prev.live,
            activePresentationId: newPres.id,
            activeSlideIndex: 0,
            mode: 'normal',
          }
        : prev.live,
    }));
    if (goLiveNow) {
      setActiveTab('live');
      showToast(`Proyectando: ${newPres.title}`);
    }
  };

  // Proyectar un versículo único en vivo inmediatamente a través de liveState
  const handleProjectVerseLive = (slide: SlideItem, title: string) => {
    const quickId = 'pres-biblia-en-vivo';
    const existing = state.presentations.find((p) => p.id === quickId);
    const updatedQuick: Presentation = {
      id: quickId,
      title: `Lectura: ${title}`,
      category: 'biblia',
      author: bible?.abbreviation || bible?.version || 'RV1960',
      defaultBackground: existing?.defaultBackground ?? PRESET_BACKGROUNDS[1],
      slides: [slide],
      updatedAt: new Date().toISOString(),
    };

    commitLiveState(
      buildLiveState({
        presentation: updatedQuick,
        slideIndex: 0,
        slide,
        background: updatedQuick.defaultBackground,
        displayMode: 'normal',
        outputStyle: state.live.outputStyle ?? 'standard',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
        titleOverride: updatedQuick.title,
        referenceOverride: title,
        allMuted,
        nextItem: computedNextItem,
      })
    );

    setState((prev) => {
      const hasQuick = prev.presentations.some((p) => p.id === quickId);
      const presentations = hasQuick
        ? prev.presentations.map((p) => (p.id === quickId ? updatedQuick : p))
        : [updatedQuick, ...prev.presentations];

      return {
        ...prev,
        presentations,
        live: {
          ...prev.live,
          activePresentationId: quickId,
          activeSlideIndex: 0,
          mode: 'normal',
        },
      };
    });
    showToast(`Proyectando: ${title}`);
  };

  // Proyectar una estrofa o título de cancionero en vivo inmediatamente a través de liveState
  const handleProjectSongSlideLive = (
    slide: SlideItem,
    title: string,
    author?: string
  ) => {
    const quickId = 'pres-cancionero-en-vivo';
    const existing = state.presentations.find((p) => p.id === quickId);
    const updatedQuick: Presentation = {
      id: quickId,
      title,
      category: 'cancion',
      author,
      defaultBackground: existing?.defaultBackground ?? PRESET_BACKGROUNDS[0],
      slides: [slide],
      updatedAt: new Date().toISOString(),
    };

    commitLiveState(
      buildLiveState({
        presentation: updatedQuick,
        slideIndex: 0,
        slide,
        background: updatedQuick.defaultBackground,
        displayMode: 'normal',
        outputStyle: state.live.outputStyle ?? 'standard',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
        titleOverride: title,
        referenceOverride: slide.label,
        allMuted,
        nextItem: computedNextItem,
      })
    );

    setState((prev) => {
      const hasQuick = prev.presentations.some((p) => p.id === quickId);
      const presentations = hasQuick
        ? prev.presentations.map((p) => (p.id === quickId ? updatedQuick : p))
        : [updatedQuick, ...prev.presentations];

      return {
        ...prev,
        presentations,
        live: {
          ...prev.live,
          activePresentationId: quickId,
          activeSlideIndex: 0,
          mode: 'normal',
        },
      };
    });
    showToast(`Proyectando: ${title}`);
  };

  // Cola de servicio (Rundown)
  const handleAddRundownItem = (item: RundownItem) => {
    setState((prev) => ({
      ...prev,
      rundown: [...prev.rundown, item],
    }));
    showToast(`Agregado a la cola: ${item.title}`);
  };

  const handleAddPresentationToRundown = (presentation: Presentation) => {
    const item: RundownItem = {
      id: generateId('run'),
      type: presentation.category === 'biblia' ? 'bible' : presentation.category === 'anuncio' ? 'announcement' : 'presentation',
      title: presentation.title,
      subtitle: `${presentation.slides.length} ${presentation.slides.length === 1 ? 'diap.' : 'diaps.'}`,
      presentationId: presentation.id,
      slideIndex: 0,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      rundown: [...prev.rundown, item],
    }));
    showToast(`Agregado a la cola: ${presentation.title}`);
  };

  const handleMoveRundownItem = (fromIndex: number, toIndex: number) => {
    setState((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.rundown.length ||
        toIndex >= prev.rundown.length
      ) {
        return prev;
      }
      const copy = [...prev.rundown];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return { ...prev, rundown: copy };
    });
  };

  const handleDuplicateRundownItem = (id: string) => {
    setState((prev) => {
      const idx = prev.rundown.findIndex((item) => item.id === id);
      if (idx < 0) return prev;
      const source = prev.rundown[idx];
      const copy: RundownItem = {
        ...source,
        id: generateId('run'),
        title: `${source.title} (Copia)`,
        slides: source.slides?.map((s) => ({ ...s, id: generateId('slide') })),
        createdAt: new Date().toISOString(),
      };
      const next = [...prev.rundown];
      next.splice(idx + 1, 0, copy);
      return { ...prev, rundown: next };
    });
    showToast('Elemento duplicado en la cola de servicio.');
  };

  const handleRemoveRundownItem = (id: string) => {
    if (liveSafeLock) {
      showToast('Bloqueado: desactiva Seguro en Vivo para quitar elementos.');
      return;
    }
    setState((prev) => ({
      ...prev,
      rundown: prev.rundown.filter((item) => item.id !== id),
    }));
  };

  const handleClearRundown = () => {
    if (liveSafeLock) {
      showToast('Bloqueado: desactiva Seguro en Vivo para vaciar la cola.');
      return;
    }
    setState((prev) => ({ ...prev, rundown: [] }));
    showToast('Cola de servicio vaciada.');
  };

  const handleExportRundown = () => {
    const payload = {
      app: 'Tabernáculo Fe Viva',
      kind: 'rundown',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: state.rundown,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orden-servicio-feviva-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Cola de servicio exportada (${state.rundown.length} ítems).`);
  };

  const handleImportRundown = async (file: File) => {
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const rawItems = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : null;
      if (!rawItems) {
        showToast('El JSON no contiene una cola de servicio válida.');
        return;
      }
      const validItems: RundownItem[] = rawItems
        .filter((it): it is RundownItem => Boolean(it && typeof it === 'object' && 'title' in it && 'type' in it))
        .map((it) => ({
          ...it,
          id: generateId('run'),
          createdAt: it.createdAt || new Date().toISOString(),
        }));
      if (validItems.length === 0) {
        showToast('No se encontraron elementos válidos en el JSON.');
        return;
      }
      setState((prev) => ({
        ...prev,
        rundown: validItems,
      }));
      showToast(`Orden de servicio importado (${validItems.length} ítems).`);
    } catch {
      showToast('No se pudo leer el archivo JSON de cola de servicio.');
    }
  };

  const handleLaunchRundownItem = (item: RundownItem) => {
    // 1. Si apunta a una presentación existente en librería
    if (item.presentationId) {
      const exists = state.presentations.some((p) => p.id === item.presentationId);
      if (exists) {
        goToSlideLive(item.presentationId, item.slideIndex ?? 0);
        showToast(`En vivo: ${item.title}`);
        return;
      }
    }

    // 2. Si es un pasaje o aviso autocontenido, creamos/reemplazamos un bloque temporal proyectable
    if (item.slides && item.slides.length > 0) {
      const targetId = `pres-cola-${item.id}`;
      const pres: Presentation = {
        id: targetId,
        title: item.title,
        category: item.type === 'bible' ? 'biblia' : 'anuncio',
        author: item.subtitle,
        defaultBackground: item.background ?? PRESET_BACKGROUNDS[item.type === 'bible' ? 1 : 2],
        slides: item.slides,
        updatedAt: new Date().toISOString(),
      };
      const firstSlide = pres.slides[0] ?? null;

      commitLiveState(
        buildLiveState({
          presentation: pres,
          slideIndex: 0,
          slide: firstSlide,
          background: firstSlide?.backgroundOverride ?? pres.defaultBackground,
          displayMode: 'normal',
          logoBackground: state.live.logoBackground,
          settings: state.settings,
          ticker: state.ticker,
          timer: state.countdown,
        })
      );

      setState((prev) => {
        const exists = prev.presentations.some((p) => p.id === targetId);
        const presentations = exists
          ? prev.presentations.map((p) => (p.id === targetId ? pres : p))
          : [pres, ...prev.presentations];

        return {
          ...prev,
          presentations,
          selectedPresentationId: targetId,
          live: {
            ...prev.live,
            activePresentationId: targetId,
            activeSlideIndex: 0,
            mode: 'normal',
          },
        };
      });
      showToast(`En vivo: ${item.title}`);
      return;
    }

    // 3. Si es un ítem multimedia o página PDF de la cola
    if (item.type === 'media' && item.mediaAssetId) {
      const asset = (state.mediaAssets ?? []).find((a) => a.id === item.mediaAssetId);
      if (!asset) {
        showToast('No se encontró el archivo multimedia en esta sesión.');
        return;
      }
      if (asset.kind === 'image') {
        handleProjectImage(asset);
      } else if (asset.kind === 'video') {
        handleProjectVideo(asset);
      } else if (asset.kind === 'audio') {
        handleSelectAudio(asset, true);
      } else if (asset.kind === 'pdf') {
        handleProjectPdfPage(asset, item.pdfPageIndex ?? 0);
      }
    }
  };

  // Sincronizar resumen de la cola de servicio hacia el hub LAN para /remote
  useEffect(() => {
    networkPubRef.current?.publishRundown(toRundownSummary(state.rundown));
  }, [state.rundown]);

  // Ejecutor de comandos recibidos desde el control remoto móvil (/remote) vía WebSocket LAN
  remoteCommandRef.current = (cmd: RemoteCommand) => {
    switch (cmd.action) {
      case 'NEXT':
        handleNextSlide();
        break;
      case 'PREV':
        handlePrevSlide();
        break;
      case 'SET_MODE': {
        const modeMap: Record<string, ProjectionMode> = {
          N: 'normal',
          C: 'clear-text',
          B: 'black',
          L: 'logo',
          normal: 'normal',
          'clear-text': 'clear-text',
          black: 'black',
          logo: 'logo',
        };
        const target = modeMap[cmd.mode];
        if (target) {
          handleSetMode(target);
        }
        break;
      }
      case 'SET_FONT_SIZE': {
        const currentSlide = payloadRef.current.slide;
        const baseSize = currentSlide?.fontSize ?? state.settings.defaultFontSize ?? 52;
        const computed =
          typeof cmd.fontSize === 'number'
            ? cmd.fontSize
            : baseSize + (typeof cmd.delta === 'number' ? cmd.delta : 0);
        const clamped = Math.max(24, Math.min(96, Math.round(computed)));

        if (currentSlide) {
          const updatedSlide: SlideItem = {
            ...currentSlide,
            fontSize: clamped,
            autoFit: false,
          };
          commitLiveState({
            ...payloadRef.current,
            slide: updatedSlide,
            settings: {
              ...payloadRef.current.settings,
              defaultFontSize: clamped,
              autoFitEnabled: false,
            },
            timestamp: Date.now(),
          });
        }

        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            defaultFontSize: clamped,
            autoFitEnabled: false,
          },
          presentations: prev.presentations.map((p) =>
            p.id !== prev.live.activePresentationId
              ? p
              : {
                  ...p,
                  slides: p.slides.map((s, idx) =>
                    idx === prev.live.activeSlideIndex
                      ? { ...s, fontSize: clamped, autoFit: false }
                      : s
                  ),
                  updatedAt: new Date().toISOString(),
                }
          ),
        }));
        break;
      }
      case 'SET_AUTO_FIT': {
        const enabled = Boolean(cmd.enabled);
        const currentSlide = payloadRef.current.slide;
        if (currentSlide) {
          commitLiveState({
            ...payloadRef.current,
            slide: { ...currentSlide, autoFit: enabled },
            settings: {
              ...payloadRef.current.settings,
              autoFitEnabled: enabled,
            },
            timestamp: Date.now(),
          });
        }
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            autoFitEnabled: enabled,
          },
          presentations: prev.presentations.map((p) =>
            p.id !== prev.live.activePresentationId
              ? p
              : {
                  ...p,
                  slides: p.slides.map((s, idx) =>
                    idx === prev.live.activeSlideIndex ? { ...s, autoFit: enabled } : s
                  ),
                  updatedAt: new Date().toISOString(),
                }
          ),
        }));
        break;
      }
      case 'SET_FONT_FAMILY': {
        const fontFamily = cmd.fontFamily;
        const currentSlide = payloadRef.current.slide;
        if (currentSlide) {
          commitLiveState({
            ...payloadRef.current,
            slide: { ...currentSlide, fontFamily },
            settings: {
              ...payloadRef.current.settings,
              defaultFontFamily: fontFamily,
            },
            timestamp: Date.now(),
          });
        }
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            defaultFontFamily: fontFamily,
          },
          presentations: prev.presentations.map((p) =>
            p.id !== prev.live.activePresentationId
              ? p
              : {
                  ...p,
                  slides: p.slides.map((s, idx) =>
                    idx === prev.live.activeSlideIndex ? { ...s, fontFamily } : s
                  ),
                  updatedAt: new Date().toISOString(),
                }
          ),
        }));
        break;
      }
      case 'TRIGGER_TICKER': {
        handleUpdateTicker({
          enabled: cmd.enabled,
          ...(cmd.text !== undefined ? { text: cmd.text } : {}),
          ...(cmd.speed ? { speed: cmd.speed } : {}),
          ...(cmd.position ? { position: cmd.position } : {}),
        });
        break;
      }
      case 'TIMER_ACTION': {
        if (typeof cmd.showOnProjection === 'boolean') {
          handleUpdateCountdown({ showOnProjection: cmd.showOnProjection });
        }
        if (cmd.timerAction === 'start') {
          handleStartCountdown();
        } else if (cmd.timerAction === 'pause') {
          handlePauseCountdown();
        } else if (cmd.timerAction === 'reset') {
          handleResetCountdown(
            typeof cmd.seconds === 'number' && cmd.seconds > 0 ? cmd.seconds : undefined
          );
        } else if (cmd.timerAction === 'add') {
          handleAdjustCountdown(typeof cmd.seconds === 'number' ? cmd.seconds : 60);
        }
        break;
      }
      case 'SELECT_VERSE': {
        const slide: SlideItem = {
          id: generateId('remote-verse'),
          label: cmd.reference,
          subtitle: cmd.subtitle || cmd.reference,
          text: cmd.text,
          fontSize: state.settings.defaultFontSize,
          fontFamily: state.settings.defaultFontFamily,
          autoFit: state.settings.autoFitEnabled ?? true,
          align: 'center',
        };
        handleProjectVerseLive(slide, cmd.reference);
        break;
      }
      case 'SELECT_SONG_SLIDE': {
        if (cmd.slides && cmd.slides.length > 0) {
          const quickId = 'pres-cancionero-en-vivo';
          const existing = state.presentations.find((p) => p.id === quickId);
          const builtSlides: SlideItem[] = cmd.slides.map((item, idx) => ({
            id: `remote-song-${idx}`,
            label: item.label || `Estrofa ${idx + 1}`,
            text: item.text,
            fontSize: state.settings.defaultFontSize,
            fontFamily: state.settings.defaultFontFamily,
            autoFit: state.settings.autoFitEnabled ?? true,
            align: 'center',
          }));
          const safeIndex = Math.max(
            0,
            Math.min(cmd.slideIndex ?? 0, builtSlides.length - 1)
          );
          const targetSlide = builtSlides[safeIndex];
          const updatedQuick: Presentation = {
            id: quickId,
            title: cmd.title,
            category: 'cancion',
            author: cmd.author,
            defaultBackground: existing?.defaultBackground ?? PRESET_BACKGROUNDS[0],
            slides: builtSlides,
            updatedAt: new Date().toISOString(),
          };
          const nextInSong: NextPreviewInfo | null =
            safeIndex + 1 < builtSlides.length
              ? {
                  kind: 'stanza',
                  subtitle: cmd.title,
                  label: builtSlides[safeIndex + 1].label,
                  text: builtSlides[safeIndex + 1].text,
                  slide: builtSlides[safeIndex + 1],
                }
              : computedNextItem;

          commitLiveState(
            buildLiveState({
              presentation: updatedQuick,
              slideIndex: safeIndex,
              slide: targetSlide,
              background: updatedQuick.defaultBackground,
              displayMode: 'normal',
              outputStyle: state.live.outputStyle ?? 'standard',
              logoBackground: state.live.logoBackground,
              settings: state.settings,
              ticker: state.ticker,
              timer: state.countdown,
              titleOverride: cmd.title,
              referenceOverride: targetSlide.label,
              allMuted,
              nextItem: nextInSong,
            })
          );

          setState((prev) => {
            const hasQuick = prev.presentations.some((p) => p.id === quickId);
            const presentations = hasQuick
              ? prev.presentations.map((p) => (p.id === quickId ? updatedQuick : p))
              : [updatedQuick, ...prev.presentations];
            return {
              ...prev,
              presentations,
              live: {
                ...prev.live,
                activePresentationId: quickId,
                activeSlideIndex: safeIndex,
                mode: 'normal',
              },
            };
          });
          showToast(`Remoto: ${cmd.title} (${targetSlide.label})`);
        } else {
          const singleSlide: SlideItem = {
            id: generateId('remote-song'),
            label: cmd.label || 'Estrofa',
            text: cmd.text,
            fontSize: state.settings.defaultFontSize,
            fontFamily: state.settings.defaultFontFamily,
            autoFit: state.settings.autoFitEnabled ?? true,
            align: 'center',
          };
          handleProjectSongSlideLive(singleSlide, cmd.title, cmd.author);
        }
        break;
      }
      case 'SELECT_RUNDOWN_ITEM': {
        const targetItem = state.rundown.find((r) => r.id === cmd.itemId);
        if (targetItem) {
          handleLaunchRundownItem(targetItem);
        }
        break;
      }
    }
  };

  // Manejadores de Multimedia (Fotos, Video, Audio en paralelo y PDF)
  const handleToggleMuteAll = useCallback(() => {
    setAllMuted((prev) => {
      const next = !prev;
      const current = payloadRef.current;
      commitLiveState({ ...current, allMuted: next, timestamp: Date.now() });
      showToast(next ? 'Audio y video silenciados.' : 'Audio activado.');
      return next;
    });
  }, [commitLiveState, showToast]);

  const handleAddMediaAsset = (asset: MediaAsset) => {
    setState((prev) => ({
      ...prev,
      mediaAssets: [asset, ...(prev.mediaAssets ?? [])],
    }));
  };

  const handleDeleteMediaAsset = (id: string) => {
    setState((prev) => ({
      ...prev,
      mediaAssets: (prev.mediaAssets ?? []).filter((a) => a.id !== id),
    }));
    showToast('Archivo multimedia eliminado.');
  };

  const handleProjectImage = (asset: MediaAsset) => {
    if (!asset.mediaId) return;
    const bg: SlideBackground = {
      id: `bg-media-${asset.id}`,
      name: asset.name,
      type: 'image',
      value: '',
      mediaId: asset.mediaId,
      thumbnail: asset.thumbnailDataUrl,
      scrimOpacity: 0,
      isCustom: true,
    };
    const slide: SlideItem = {
      id: `media:${asset.id}:image`,
      label: asset.name,
      text: '',
    };
    commitLiveState(
      buildLiveState({
        presentation: null,
        slideIndex: 0,
        slide,
        background: bg,
        displayMode: 'normal',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
        titleOverride: asset.name,
        referenceOverride: 'Foto',
        mediaKind: 'image',
        video: null,
        pdfPage: null,
        allMuted,
      })
    );
    showToast(`Proyectando foto: ${asset.name}`);
  };

  const handleUseImageAsBackground = (asset: MediaAsset) => {
    if (!asset.mediaId) return;
    const bg: SlideBackground = {
      id: `bg-media-${asset.id}`,
      name: asset.name,
      type: 'image',
      value: '',
      mediaId: asset.mediaId,
      thumbnail: asset.thumbnailDataUrl,
      scrimOpacity: 0.42,
      isCustom: true,
    };
    setState((prev) => ({
      ...prev,
      customBackgrounds: [bg, ...prev.customBackgrounds.filter((b) => b.id !== bg.id)],
      presentations: prev.presentations.map((p) =>
        p.id === prev.live.activePresentationId ? { ...p, defaultBackground: bg } : p
      ),
    }));
    // Si hay un slide o fondo proyectándose, aplicar y difundir de inmediato el nuevo fondo
    const current = payloadRef.current;
    commitLiveState({
      ...current,
      background: bg,
      backgroundUrl: bg.thumbnail || '',
      mediaKind: current.mediaKind === 'pdf' || current.mediaKind === 'video' ? 'slide' : current.mediaKind,
      timestamp: Date.now(),
    });
    showToast(`Fondo actualizado en vivo: ${asset.name}`);
  };

  const handleProjectVideo = (asset: MediaAsset) => {
    if (!asset.mediaId) return;
    const bg: SlideBackground = {
      id: `bg-media-${asset.id}`,
      name: asset.name,
      type: 'video',
      value: '',
      mediaId: asset.mediaId,
      scrimOpacity: 0,
      isCustom: true,
    };
    const video: VideoPlaybackState = {
      mediaId: asset.mediaId,
      name: asset.name,
      isPlaying: true,
      isLooping: true,
      volume: 0.85,
      isMuted: false,
      currentTime: 0,
      duration: asset.duration ?? 0,
      seekNonce: Date.now(),
      seekTarget: 0,
    };
    const slide: SlideItem = {
      id: `media:${asset.id}:video`,
      label: asset.name,
      text: '',
    };
    commitLiveState(
      buildLiveState({
        presentation: null,
        slideIndex: 0,
        slide,
        background: bg,
        displayMode: 'normal',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
        titleOverride: asset.name,
        referenceOverride: 'Video',
        mediaKind: 'video',
        video,
        pdfPage: null,
        allMuted,
      })
    );
    showToast(`Reproduciendo video en proyector: ${asset.name}`);
  };

  const handleUpdateVideoState = (patch: Partial<VideoPlaybackState>) => {
    const current = payloadRef.current;
    if (!current.video) return;
    commitLiveState({
      ...current,
      video: { ...current.video, ...patch },
      timestamp: Date.now(),
    });
  };

  const handleRestartVideo = () => {
    const current = payloadRef.current;
    if (!current.video) return;
    commitLiveState({
      ...current,
      video: {
        ...current.video,
        isPlaying: true,
        currentTime: 0,
        seekTarget: 0,
        seekNonce: Date.now(),
      },
      timestamp: Date.now(),
    });
  };

  const handleSelectAudio = (asset: MediaAsset, autoplay: boolean) => {
    if (!asset.mediaId) return;
    setAudioState((prev) => ({
      ...prev,
      mediaId: asset.mediaId!,
      name: asset.name,
      isPlaying: autoplay,
      currentTime: prev.mediaId === asset.mediaId ? prev.currentTime : 0,
      duration: asset.duration ?? prev.duration,
    }));
    showToast(autoplay ? `Audio reproduciendo: ${asset.name}` : `Audio cargado: ${asset.name}`);
  };

  const handleUpdateAudioState = (patch: Partial<AudioPlaybackState>) => {
    setAudioState((prev) => ({ ...prev, ...patch }));
  };

  const handleSeekAudio = (timeSec: number) => {
    const el = audioElRef.current;
    if (el) {
      try {
        el.currentTime = Math.max(0, timeSec);
      } catch {
        // Ignorar si aún no cargaron metadatos
      }
    }
    setAudioState((prev) => ({ ...prev, currentTime: timeSec }));
  };

  const handleRestartAudio = () => {
    handleSeekAudio(0);
    setAudioState((prev) => ({ ...prev, isPlaying: true }));
  };

  const handleProjectPdfPage = (asset: MediaAsset, pageIndex: number) => {
    const pages = asset.pdfPageMediaIds ?? [];
    if (pages.length === 0) return;
    const safeIdx = Math.max(0, Math.min(pageIndex, pages.length - 1));
    const pageMediaId = pages[safeIdx];
    const nextIdx = safeIdx + 1;

    const bg: SlideBackground = {
      id: `bg-pdf-${asset.id}-${safeIdx}`,
      name: `${asset.name} (Pág. ${safeIdx + 1})`,
      type: 'image',
      value: '',
      mediaId: pageMediaId,
      scrimOpacity: 0,
      isCustom: true,
    };

    const slide: SlideItem = {
      id: `media:${asset.id}:page:${safeIdx}`,
      label: `${asset.name} · Pág. ${safeIdx + 1}`,
      text: '',
    };

    const nextInfo: NextPreviewInfo | null =
      nextIdx < pages.length
        ? {
            label: `${asset.name} — Pág. ${nextIdx + 1}`,
            text: `Página ${nextIdx + 1} de ${pages.length}`,
            kind: 'pdf',
            subtitle: asset.name,
            background: {
              id: `bg-pdf-${asset.id}-${nextIdx}`,
              name: `${asset.name} (Pág. ${nextIdx + 1})`,
              type: 'image',
              value: '',
              mediaId: pages[nextIdx],
              scrimOpacity: 0,
            },
          }
        : null;

    setExternalNextItem(nextInfo);

    commitLiveState(
      buildLiveState({
        presentation: null,
        slideIndex: safeIdx,
        slide,
        background: bg,
        displayMode: 'normal',
        logoBackground: state.live.logoBackground,
        settings: state.settings,
        ticker: state.ticker,
        timer: state.countdown,
        titleOverride: asset.name,
        referenceOverride: `Página ${safeIdx + 1} de ${pages.length}`,
        mediaKind: 'pdf',
        video: null,
        pdfPage: {
          assetId: asset.id,
          name: asset.name,
          pageIndex: safeIdx,
          pageCount: pages.length,
          mediaId: pageMediaId,
        },
        allMuted,
        nextItem: nextInfo,
      })
    );
    showToast(`Proyectando PDF: ${asset.name} (Pág. ${safeIdx + 1}/${pages.length})`);
  };

  const handleAddAnnouncementToRundown = (title: string, text: string, goLiveNow: boolean) => {
    const newItem: RundownItem = {
      id: generateId('run'),
      type: 'announcement',
      title,
      subtitle: 'Aviso',
      slides: [
        {
          id: generateId('aviso'),
          label: title,
          text,
          subtitle: state.settings.churchName,
          fontFamily: 'sans',
          fontSize: 44,
          align: 'center',
        },
      ],
      background: PRESET_BACKGROUNDS[2],
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      rundown: [...prev.rundown, newItem],
    }));
    if (goLiveNow) {
      handleLaunchRundownItem(newItem);
    } else {
      showToast(`Aviso agregado a la cola: ${title}`);
    }
  };

  // Backup JSON Export / Import (completo: cola, ajustes, avisos, fondos y referencias cargadas)
  const handleExportBackup = () => {
    exportBackupJson(state, { bible, songbooks });
    showToast('Respaldo completo descargado (.json).');
  };

  const handleImportBackup = async (file: File): Promise<{ ok: boolean; message: string }> => {
    try {
      const text = await file.text();
      const parsed = parseFullBackupJson(text);
      if (!parsed) {
        return {
          ok: false,
          message: 'El archivo JSON no contiene un respaldo válido de Tabernáculo Fe Viva.',
        };
      }
      setState(parsed.state);
      const restoredParts: string[] = [
        `${parsed.state.presentations.length} presentaciones`,
        `${parsed.state.rundown.length} en cola`,
      ];

      if (parsed.bible) {
        const stored = await saveBibleDatasetHybrid(parsed.bible);
        setBible(stored);
        restoredParts.push(`Biblia (${stored.books.length} libros)`);
      }
      if (parsed.songbooks) {
        const stored = await saveSongbookDatasetHybrid(parsed.songbooks);
        setSongbooks(stored);
        restoredParts.push(`${stored.totalSongs} canciones`);
      }

      showToast('Respaldo restaurado correctamente.');
      return {
        ok: true,
        message: `Respaldo restaurado: ${restoredParts.join(' · ')}.`,
      };
    } catch {
      return {
        ok: false,
        message: 'No se pudo leer el archivo JSON seleccionado.',
      };
    }
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleApplyGlobalFont = (family: FontFamilyOption) => {
    const meta = getProjectionFontMeta(family, customFonts);
    handleUpdateSettings({ defaultFontFamily: family });
    showToast(`Look global actualizado a ${meta.label}.`);
  };

  const handleImportCustomFont = async (
    file: File,
    category: ProjectionFontCategory = 'cancion',
    recommendedWeight = 600
  ): Promise<{ ok: boolean; message: string; record?: CustomFontRecord }> => {
    const result = await importLocalFontFile(file, category, recommendedWeight);
    if (!result.ok) {
      showToast(result.error);
      return { ok: false, message: result.error };
    }
    const updated = loadCustomFontRecords();
    setCustomFonts(updated);
    setFontsVersion((v) => v + 1);
    void pushCustomFontToProjector(result.record, undefined, result.buffer);
    showToast(`Fuente local cargada: ${result.record.label}`);
    return {
      ok: true,
      message: `Fuente «${result.record.label}» disponible en Biblia, Cancioneros y Editor.`,
      record: result.record,
    };
  };

  const handleDeleteCustomFont = async (record: CustomFontRecord) => {
    if (liveSafeLock) {
      showToast('Bloqueado: desactiva Seguro en Vivo para eliminar fuentes.');
      return;
    }
    const remaining = await removeCustomFontRecord(record);
    setCustomFonts(remaining);
    setFontsVersion((v) => v + 1);
    if (state.settings.defaultFontFamily === record.id) {
      handleUpdateSettings({ defaultFontFamily: 'sans' });
    }
    showToast(`Fuente eliminada: ${record.label}`);
  };

  const handleRestoreDefaults = () => {
    if (liveSafeLock) {
      showToast('Bloqueado: desactiva Seguro en Vivo para restaurar.');
      return;
    }
    const fresh = createInitialState();
    setState(fresh);
  };

  const pickerTitle =
    bgPickerTarget?.scope === 'logo'
      ? 'Fondo para el modo Logo / Fondo'
      : bgPickerTarget?.scope === 'slide'
        ? 'Fondo individual de la diapositiva'
        : 'Fondo de la presentación';

  const hasAnyDatasetLoaded = Boolean(bible || songbooks);
  const showFirstRunBanner =
    datasetsHydrated && !hasAnyDatasetLoaded && !dismissedWelcomeBanner;

  return (
    <div className="h-screen w-screen flex flex-col tfv-shell-bg text-[#f5f6f8] overflow-hidden">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={state.settings}
        hasAnyDatasetLoaded={hasAnyDatasetLoaded}
        allMuted={allMuted}
        liveSafeLock={liveSafeLock}
        mirrorClientsCount={mirrorClientsCount}
        onToggleLiveSafeLock={handleToggleLiveSafeLock}
        onToggleMuteAll={handleToggleMuteAll}
        onUploadLogo={handleUploadLogo}
        onOpenDataManager={() => setDataManagerOpen(true)}
        onOpenProjectionWindow={handleOpenProjectionWindow}
        onOpenNetworkMirror={() => setIsNetworkMirrorOpen(true)}
        onOpenAvCabin={() => setIsAvCabinOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      {/* Elemento de audio persistente en la consola para reproducción paralela */}
      <audio
        ref={audioElRef}
        src={audioSrc || undefined}
        onTimeUpdate={(e) =>
          setAudioState((prev) => ({
            ...prev,
            currentTime: e.currentTarget.currentTime,
            duration: Number.isFinite(e.currentTarget.duration)
              ? e.currentTarget.duration
              : prev.duration,
          }))
        }
        onEnded={() => {
          if (!audioState.isLooping) {
            setAudioState((prev) => ({ ...prev, isPlaying: false, currentTime: 0 }));
          }
        }}
        className="hidden"
      />

      {/* Navegación compacta para pantallas móviles/tablets */}
      <div className="md:hidden shrink-0 grid grid-cols-6 border-b border-[rgba(245,246,248,0.08)] bg-[#0c0d11]">
        {MOBILE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.08em] cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? 'text-[#d4af37] border-b-2 border-[#d4af37]'
                  : 'text-[#828795] hover:text-[#f5f6f8]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Aviso inicial cuando aún no hay archivos JSON cargados */}
      {showFirstRunBanner && (
        <div className="shrink-0 px-6 py-2.5 bg-[#13151b] border-b border-[#d4af37]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#f5f6f8] min-w-0 font-[family-name:var(--font-mono)] text-[11px]">
            <Database className="w-4 h-4 text-[#d4af37] shrink-0" />
            <span>
              Aún no has cargado tus archivos <span className="text-[#d4af37]">.json</span> de Biblia RV1960 ni Cancioneros. Impórtalos desde Datos / JSON para empezar.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDataManagerOpen(true)}
              className="px-3.5 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] font-bold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              Importar JSON
            </button>
            <button
              type="button"
              onClick={() => {
                void handleLoadQuickSample();
              }}
              className="px-3.5 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#d4af37] bg-[#191c24] hover:bg-[#d4af37]/15 border border-[#d4af37]/35 rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              Cargar muestra rápida
            </button>
            <button
              type="button"
              onClick={() => setDismissedWelcomeBanner(true)}
              className="p-1 text-[#828795] hover:text-[#f5f6f8] cursor-pointer"
              aria-label="Ocultar aviso inicial"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Aviso discreto si el navegador bloqueó el popup de la segunda ventana */}
      {popupNotice && (
        <div className="shrink-0 px-6 py-2.5 bg-[#13151b] border-b border-[#d4af37]/45 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-[#f5f6f8] font-[family-name:var(--font-mono)] text-[11px]">
            El navegador bloqueó la ventana emergente de proyección. Ábrela manualmente en una pestaña nueva o usa la vista limpia en pantalla completa.
          </p>
          <div className="flex items-center gap-2">
            <a
              href={popupNotice}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] font-bold text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir pestaña</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setPopupNotice(null);
                setInlineProjectionOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#f5f6f8] bg-[#191c24] hover:border-[#d4af37]/60 border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Pantalla completa aquí</span>
            </button>
            <button
              type="button"
              onClick={() => setPopupNotice(null)}
              className="p-1 text-[#828795] hover:text-[#f5f6f8] cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Aviso de cuota llena en localStorage si aplica */}
      {quotaWarning && (
        <div className="shrink-0 px-6 py-2 bg-amber-950/75 border-b border-amber-500/40 font-[family-name:var(--font-mono)] text-[11px] text-amber-100 flex items-center justify-between gap-3">
          <span>{quotaWarning}</span>
          <button
            type="button"
            onClick={handleExportBackup}
            className="font-semibold text-[#d4af37] underline whitespace-nowrap cursor-pointer"
          >
            Exportar JSON
          </button>
        </div>
      )}

      {/* Contenido principal según pestaña */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {activeTab === 'live' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
            <LibrarySidebar
              presentations={state.presentations}
              selectedId={selectedPresentation?.id ?? null}
              activeLiveId={liveState.activePresentationId}
              sidebarMode={sidebarMode}
              onSidebarModeChange={setSidebarMode}
              rundown={state.rundown}
              liveSafeLock={liveSafeLock}
              onAddPresentationToRundown={handleAddPresentationToRundown}
              onLaunchRundownItem={handleLaunchRundownItem}
              onMoveRundownItem={handleMoveRundownItem}
              onDuplicateRundownItem={handleDuplicateRundownItem}
              onRemoveRundownItem={handleRemoveRundownItem}
              onAddAnnouncementToRundown={handleAddAnnouncementToRundown}
              onClearRundown={handleClearRundown}
              onExportRundown={handleExportRundown}
              onImportRundown={handleImportRundown}
              onGoToBible={() => setActiveTab('bible')}
              onGoToSongbooks={() => setActiveTab('songbooks')}
              onSelect={(id) => goToSlideLive(id, 0)}
              onCreateNew={handleCreatePresentation}
              onDuplicate={handleDuplicatePresentation}
              onDelete={handleDeletePresentation}
            />

            <SlideGrid
              presentation={selectedPresentation}
              activeLivePresentationId={liveState.activePresentationId}
              activeSlideId={liveState.activeSlideId}
              activeSlideIndex={safeLiveSlideIndex}
              liveMode={liveState.displayMode}
              outputStyle={liveState.outputStyle ?? 'standard'}
              logoBackground={liveState.logoBackground}
              settings={liveState.settings}
              customFonts={customFonts}
              fontsVersion={fontsVersion}
              onSelectSlideLive={goToSlideLive}
              onPrevSlide={handlePrevSlide}
              onNextSlide={handleNextSlide}
              onOpenEditor={() => setActiveTab('editor')}
              onOpenBackgroundPicker={() => {
                if (selectedPresentation) {
                  setBgPickerTarget({
                    scope: 'presentation',
                    presentationId: selectedPresentation.id,
                  });
                }
              }}
              onUpdatePresentation={handleSavePresentation}
              onAddToRundown={handleAddPresentationToRundown}
              onCreateNew={handleCreatePresentation}
            />

            <ControlPanel
              liveSlide={liveState.slide}
              liveBackground={liveState.background}
              nextSlide={nextSlide}
              nextBackground={nextBackground}
              nextItem={computedNextItem}
              mediaKind={liveState.mediaKind ?? 'slide'}
              videoState={liveState.video ?? null}
              allMuted={allMuted}
              mode={liveState.displayMode}
              outputStyle={liveState.outputStyle ?? 'standard'}
              logoBackground={liveState.logoBackground}
              settings={liveState.settings}
              customFonts={customFonts}
              fontsVersion={fontsVersion}
              ticker={liveState.ticker}
              countdown={liveState.timer}
              countdownRemaining={countdownRemaining}
              hasPrev={safeLiveSlideIndex > 0}
              hasNext={Boolean(
                livePresentation && safeLiveSlideIndex + 1 < livePresentation.slides.length
              )}
              onPrev={handlePrevSlide}
              onNext={handleNextSlide}
              onSetMode={handleSetMode}
              onSetOutputStyle={handleSetOutputStyle}
              onOpenFullscreen={() => setInlineProjectionOpen(true)}
              onOpenProjectorWindow={handleOpenProjectionWindow}
              onOpenBackgroundManager={() => {
                if (livePresentation) {
                  setBgPickerTarget({
                    scope: 'presentation',
                    presentationId: livePresentation.id,
                  });
                } else {
                  setBgPickerTarget({ scope: 'logo' });
                }
              }}
              onUpdateTicker={handleUpdateTicker}
              onUpdateCountdown={handleUpdateCountdown}
              onStartCountdown={handleStartCountdown}
              onPauseCountdown={handlePauseCountdown}
              onResetCountdown={handleResetCountdown}
              onAdjustCountdown={handleAdjustCountdown}
            />
          </div>
        )}

        {activeTab === 'editor' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            <LibrarySidebar
              presentations={state.presentations}
              selectedId={selectedPresentation?.id ?? null}
              activeLiveId={liveState.activePresentationId}
              liveSafeLock={liveSafeLock}
              onSelect={(id) =>
                setState((prev) => ({ ...prev, selectedPresentationId: id }))
              }
              onCreateNew={handleCreatePresentation}
              onDuplicate={handleDuplicatePresentation}
              onDelete={handleDeletePresentation}
            />
            <SlideEditorView
              presentation={selectedPresentation}
              logoBackground={liveState.logoBackground}
              settings={liveState.settings}
              customFonts={customFonts}
              fontsVersion={fontsVersion}
              liveSafeLock={liveSafeLock}
              onSavePresentation={handleSavePresentation}
              onOpenBackgroundPicker={(scope, slideId) => {
                if (!selectedPresentation) return;
                if (scope === 'slide' && slideId) {
                  setBgPickerTarget({
                    scope: 'slide',
                    presentationId: selectedPresentation.id,
                    slideId,
                  });
                } else {
                  setBgPickerTarget({
                    scope: 'presentation',
                    presentationId: selectedPresentation.id,
                  });
                }
              }}
              onGoLive={(presId, idx) => {
                goToSlideLive(presId, idx);
                setActiveTab('live');
              }}
              onCreateNew={handleCreatePresentation}
            />
          </div>
        )}

        {activeTab === 'bible' && (
          <BibleView
            bible={bible}
            secondBible={secondBible}
            activeSlideId={liveState.activeSlideId}
            customFonts={customFonts}
            isLoadingPublicBible={isLoadingPublicBible}
            onImportBible={handleImportBible}
            onImportSecondBible={handleImportSecondBible}
            onClearSecondBible={handleClearSecondBible}
            onReloadPublicBible={handleReloadPublicBible}
            onResetBible={handleResetBible}
            onOpenDataManager={() => setDataManagerOpen(true)}
            onLoadQuickSample={handleLoadQuickSample}
            onCreatePresentationFromBible={handleCreatePresentationFromBible}
            onProjectVerseLive={handleProjectVerseLive}
            onAddRundownItem={handleAddRundownItem}
            onApplyGlobalFont={handleApplyGlobalFont}
            onUpdateNextPreview={setExternalNextItem}
          />
        )}

        {activeTab === 'songbooks' && (
          <SongbooksView
            songbooks={songbooks}
            activeSlideId={liveState.activeSlideId}
            customFonts={customFonts}
            onOpenDataManager={() => setDataManagerOpen(true)}
            onLoadQuickSample={handleLoadQuickSample}
            onProjectSongSlideLive={handleProjectSongSlideLive}
            onAddRundownItem={handleAddRundownItem}
            onSaveSongAsPresentation={handleCreatePresentationFromBible}
            onApplyGlobalFont={handleApplyGlobalFont}
            onUpdateNextPreview={setExternalNextItem}
          />
        )}

        {activeTab === 'media' && (
          <MediaManagerView
            assets={state.mediaAssets ?? []}
            activeSlideId={liveState.activeSlideId}
            videoState={liveState.video ?? null}
            audioState={audioState}
            allMuted={allMuted}
            onAddAsset={handleAddMediaAsset}
            onDeleteAsset={handleDeleteMediaAsset}
            onProjectImage={handleProjectImage}
            onUseImageAsBackground={handleUseImageAsBackground}
            onProjectVideo={handleProjectVideo}
            onUpdateVideoState={handleUpdateVideoState}
            onRestartVideo={handleRestartVideo}
            onSelectAudio={handleSelectAudio}
            onUpdateAudioState={handleUpdateAudioState}
            onSeekAudio={handleSeekAudio}
            onRestartAudio={handleRestartAudio}
            onProjectPdfPage={handleProjectPdfPage}
            onAddRundownItem={handleAddRundownItem}
            onUpdateNextPreview={setExternalNextItem}
            onToggleMuteAll={handleToggleMuteAll}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={state.settings}
            logoBackground={state.live.logoBackground}
            customFonts={customFonts}
            liveSafeLock={liveSafeLock}
            onUpdateSettings={handleUpdateSettings}
            onImportCustomFont={handleImportCustomFont}
            onDeleteCustomFont={handleDeleteCustomFont}
            onUploadLogo={handleUploadLogo}
            onResetLogo={handleResetLogo}
            onOpenLogoBgPicker={() => setBgPickerTarget({ scope: 'logo' })}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onRestoreDefaults={handleRestoreDefaults}
          />
        )}
      </main>

      {/* Barra compacta de audio persistente mientras hay una pista cargada */}
      {audioState.mediaId && (
        <div className="shrink-0 h-11 px-5 bg-[#0c0d11] border-t border-[#d4af37]/30 flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => handleUpdateAudioState({ isPlaying: !audioState.isPlaying })}
            className="p-1.5 rounded-[2px] bg-[#d4af37] hover:bg-[#e5c458] text-[#0c0d11] cursor-pointer shrink-0"
            aria-label={audioState.isPlaying ? 'Pausar audio' : 'Reproducir audio'}
          >
            {audioState.isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
          </button>
          <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#f5f6f8] truncate max-w-[180px] sm:max-w-[260px]">
            {audioState.name}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, audioState.duration)}
            step={0.1}
            value={audioState.currentTime}
            onChange={(e) => handleSeekAudio(Number(e.target.value))}
            className="flex-1 accent-[#d4af37] cursor-pointer max-w-md"
          />
          <span className="hidden sm:inline font-[family-name:var(--font-mono)] text-[10px] text-[#828795] tabular-nums shrink-0">
            {formatTimeMMSS(audioState.currentTime)} / {formatTimeMMSS(audioState.duration)}
          </span>
          <button
            type="button"
            onClick={handleToggleMuteAll}
            className="p-1.5 text-[#f5f6f8] hover:text-[#d4af37] cursor-pointer shrink-0"
            title="Silenciar todo (M)"
            aria-label="Silenciar todo"
          >
            {allMuted || audioState.isMuted ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#d4af37]" />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              setAudioState((prev) => ({ ...prev, mediaId: null, name: '', isPlaying: false, currentTime: 0 }))
            }
            className="p-1 text-[#828795] hover:text-[#f5f6f8] cursor-pointer shrink-0"
            title="Cerrar pista de audio"
            aria-label="Cerrar audio"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barra inferior de estado (estilo Variation 3) */}
      <footer className="hidden sm:flex shrink-0 h-[34px] px-5 lg:px-8 bg-[#090a0d] border-t border-[rgba(245,246,248,0.08)] items-center justify-between font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#828795]">
        <div className="flex items-center gap-5 min-w-0 truncate">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block w-[7px] h-[7px] rounded-full bg-[#d4af37]" />
            <span>
              {liveState.displayMode === 'black'
                ? 'Pantalla en negro'
                : liveState.displayMode === 'logo'
                  ? 'Modo logo activo'
                  : liveState.displayMode === 'clear-text'
                    ? 'Solo fondo activo'
                    : 'Proyección activa'}
            </span>
          </span>
          <span className="hidden md:inline truncate">
            {liveState.reference
              ? `En vivo: ${liveState.reference}`
              : 'Modo: lectura continua'}
          </span>
        </div>
        <div className="flex items-center gap-5 shrink-0">
          <span className="hidden lg:inline">
            {bible
              ? `Base ${bible.abbreviation || bible.version} (${bible.books.length} libros)`
              : 'Sin base bíblica'}
          </span>
          <span className="text-[#d4af37]/90">Proyektor Fe Viva · v4.0.2</span>
        </div>
      </footer>

      {/* Gestor de datos / Importar JSON (Biblia RV1960, Cancioneros y Respaldo Completo) */}
      {dataManagerOpen && (
        <DataManagerModal
          bible={bible}
          songbooks={songbooks}
          rundownCount={state.rundown.length}
          presentationsCount={state.presentations.length}
          customBackgroundsCount={state.customBackgrounds.length}
          onImportBible={handleImportBible}
          onClearBible={handleClearBible}
          onImportSongbooks={handleImportSongbooks}
          onClearSongbooks={handleClearSongbooks}
          onLoadQuickSample={handleLoadQuickSample}
          onExportFullBackup={handleExportBackup}
          onRestoreFullBackup={handleImportBackup}
          onClose={() => setDataManagerOpen(false)}
        />
      )}

      {/* Selector de fondos (imágenes, videos locales, degradados, colores) */}
      {bgPickerTarget && (
        <BackgroundPickerModal
          title={pickerTitle}
          currentBackground={currentBgForPicker}
          customBackgrounds={state.customBackgrounds}
          onSelect={handleSelectBackgroundFromPicker}
          onAddCustomBackground={handleAddCustomBackground}
          onDeleteCustomBackground={handleDeleteCustomBackground}
          onClose={() => setBgPickerTarget(null)}
        />
      )}

      {/* Proyección limpia dentro de la misma pestaña (fallback cuando popups están bloqueados) */}
      {inlineProjectionOpen && (
        <ProjectionWindow
          inlineMode
          directPayload={liveState}
          onExitInline={() => setInlineProjectionOpen(false)}
        />
      )}

      {/* Buscador Rápido tipo Paleta de Comandos (Ctrl + K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        bible={bible}
        secondBible={secondBible}
        songbooks={songbooks}
        onProjectSlide={(slide, title) => {
          handleProjectVerseLive(slide, title);
        }}
        onAddRundownItem={handleAddRundownItem}
      />

      {/* Espejo Web y Control Remoto en Red Local (IP, QR, /live, /stage, /lower-third, /remote) */}
      <NetworkMirrorModal
        isOpen={isNetworkMirrorOpen}
        onClose={() => setIsNetworkMirrorOpen(false)}
        connectedClients={mirrorClientsCount}
        remoteControlEnabled={remoteControlEnabled}
        onToggleRemoteControl={(enabled) => {
          setRemoteControlEnabled(enabled);
          networkPubRef.current?.setRemoteControlEnabled(enabled);
          showToast(
            enabled
              ? 'Control remoto LAN activado (/remote)'
              : 'Control remoto LAN pausado (solo lectura)'
          );
        }}
        catalogMeta={catalogMeta}
        onForceSyncSnapshot={() => {
          networkPubRef.current?.publishRundown(toRundownSummary(state.rundown));
          networkPubRef.current?.publish(payloadRef.current, true);
          transportRef.current?.publishState(payloadRef.current);
          showToast('Snapshot en vivo reenviado a los dispositivos espejo');
        }}
      />

      {/* Modo Cabina AV / Easter Egg */}
      <AvCabinModal isOpen={isAvCabinOpen} onClose={() => setIsAvCabinOpen(false)} />

      {/* Notificación discreta */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-11 right-6 z-50 px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.08em] text-[#f5f6f8] bg-[#13151b]/95 border border-[#d4af37]/60 rounded-[2px] shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
