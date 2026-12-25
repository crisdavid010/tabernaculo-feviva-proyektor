import type {
  FontFamilyOption,
  LiveProjectionState,
  ProjectionMode,
  RundownItem,
  SlideBackground,
  TickerPosition,
  TickerSpeed,
} from '../types';
import type { CatalogMeta } from '../utils/catalogSync';
import { hydrateLiveState, isLiveProjectionState, resolveMediaRef } from './syncChannel';

export interface LanAddressInfo {
  address: string;
  interfaceName: string;
  score: number;
}

export interface RundownSummaryItem {
  id: string;
  title: string;
  subtitle?: string;
  type: string;
}

export interface NetworkMirrorInfo {
  primaryIp: string;
  addresses: LanAddressInfo[];
  port: number;
  hostname: string;
  clients: number;
  viewers?: number;
  remotes?: number;
  operators?: number;
  wsEnabled: boolean;
  remoteControlEnabled: boolean;
  hasSnapshot: boolean;
  catalogMeta?: CatalogMeta | null;
  seq: number;
  updatedAt: number;
  urls: {
    console: string;
    live: string;
    stage: string;
    lowerThird: string;
    lowerThirdChromaGreen: string;
    lowerThirdChromaBlue: string;
    remote: string;
  };
}

export type NetworkConnectionStatus =
  | 'connected-ws'
  | 'connected-sse'
  | 'reconnecting'
  | 'offline';

export type RemoteCommand =
  | { action: 'NEXT' }
  | { action: 'PREV' }
  | { action: 'SET_MODE'; mode: ProjectionMode | 'N' | 'C' | 'B' | 'L' }
  | { action: 'SET_FONT_SIZE'; delta?: number; fontSize?: number }
  | { action: 'SET_AUTO_FIT'; enabled: boolean }
  | { action: 'SET_FONT_FAMILY'; fontFamily: FontFamilyOption }
  | {
      action: 'TRIGGER_TICKER';
      enabled: boolean;
      text?: string;
      speed?: TickerSpeed;
      position?: TickerPosition;
    }
  | {
      action: 'TIMER_ACTION';
      timerAction: 'start' | 'pause' | 'reset' | 'add';
      seconds?: number;
      showOnProjection?: boolean;
    }
  | {
      action: 'SELECT_VERSE';
      reference: string;
      text: string;
      subtitle?: string;
      bookName?: string;
      chapter?: number;
      verse?: number;
    }
  | {
      action: 'SELECT_SONG_SLIDE';
      title: string;
      label: string;
      text: string;
      author?: string;
      slideIndex?: number;
      slides?: { label: string; text: string }[];
    }
  | { action: 'SELECT_RUNDOWN_ITEM'; itemId: string };

export interface PresenceSnapshot {
  clients: number;
  viewers: number;
  remotes: number;
  remoteControlEnabled: boolean;
}

const MAX_INLINE_DATA_URL_CHARS = 350_000;

function sanitizeNetworkUrl(raw: string | undefined): string {
  if (!raw) return '';
  const resolved = raw.startsWith('session://') ? resolveMediaRef(raw) : raw;
  if (!resolved) return '';
  const lower = resolved.trim().toLowerCase();
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:')
  ) {
    return '';
  }
  if (lower.startsWith('data:') && resolved.length > MAX_INLINE_DATA_URL_CHARS) {
    return '';
  }
  return resolved;
}

function sanitizeBackgroundForNetwork(bg: SlideBackground): SlideBackground {
  if (bg.type === 'color' || bg.type === 'gradient') return bg;
  const safeVal = sanitizeNetworkUrl(bg.value);
  const safeThumb = sanitizeNetworkUrl(bg.thumbnail);
  return {
    ...bg,
    value: safeVal || safeThumb || '',
    thumbnail: safeThumb || undefined,
  };
}

/**
 * Prepara el estado de proyección para viajar por red local (WS / SSE / HTTP)
 * eliminando referencias blob:/session:// privadas del navegador y limitando data URLs pesadas.
 */
export function prepareLiveStateForNetwork(state: LiveProjectionState): LiveProjectionState {
  const safeBg = sanitizeBackgroundForNetwork(state.background);
  const safeLogoBg = sanitizeBackgroundForNetwork(state.logoBackground);
  const safeLogoUrl = sanitizeNetworkUrl(state.settings.logoUrl);
  const safeBgUrl =
    state.displayMode === 'logo'
      ? safeLogoBg.value || sanitizeNetworkUrl(state.backgroundUrl)
      : safeBg.value || sanitizeNetworkUrl(state.backgroundUrl);

  return {
    ...state,
    backgroundUrl: safeBgUrl,
    background: safeBg,
    logoBackground: safeLogoBg,
    settings: {
      ...state.settings,
      logoUrl: safeLogoUrl,
    },
    slide: state.slide
      ? {
          ...state.slide,
          backgroundOverride: state.slide.backgroundOverride
            ? sanitizeBackgroundForNetwork(state.slide.backgroundOverride)
            : state.slide.backgroundOverride,
        }
      : null,
  };
}

export function toRundownSummary(items: RundownItem[]): RundownSummaryItem[] {
  return items.slice(0, 120).map((item) => ({
    id: item.id,
    title: item.title,
    subtitle: item.subtitle,
    type: item.type,
  }));
}

function buildWsUrl(role: 'operator' | 'viewer' | 'remote'): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/live?role=${role}`;
}

export async function fetchNetworkInfo(): Promise<NetworkMirrorInfo | null> {
  try {
    const res = await fetch('/api/network-info', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as NetworkMirrorInfo;
  } catch {
    return null;
  }
}

export async function setRemoteControlConfig(enabled: boolean): Promise<boolean> {
  try {
    const res = await fetch('/api/remote-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remoteControlEnabled: enabled }),
    });
    if (!res.ok) return enabled;
    const data = (await res.json()) as { remoteControlEnabled?: boolean };
    return Boolean(data.remoteControlEnabled);
  } catch {
    return enabled;
  }
}

export async function fetchServerLiveSnapshot(): Promise<{
  state: LiveProjectionState | null;
  remoteControlEnabled: boolean;
  rundown: RundownSummaryItem[];
  catalogMeta: CatalogMeta | null;
}> {
  try {
    const res = await fetch('/api/live/state', { cache: 'no-store' });
    if (!res.ok) {
      return { state: null, remoteControlEnabled: true, rundown: [], catalogMeta: null };
    }
    const data = (await res.json()) as {
      payload?: unknown;
      remoteControlEnabled?: boolean;
      rundown?: RundownSummaryItem[];
      catalogMeta?: CatalogMeta | null;
    };
    return {
      state: isLiveProjectionState(data?.payload) ? hydrateLiveState(data.payload) : null,
      remoteControlEnabled: data?.remoteControlEnabled ?? true,
      rundown: Array.isArray(data?.rundown) ? data.rundown : [],
      catalogMeta: data?.catalogMeta ?? null,
    };
  } catch {
    return { state: null, remoteControlEnabled: true, rundown: [], catalogMeta: null };
  }
}

export interface NetworkPublisherCallbacks {
  onPresenceChange?: (info: PresenceSnapshot) => void;
  onRemoteCommand?: (command: RemoteCommand) => void;
  onCatalogUpdated?: (catalog: 'biblia' | 'cancioneros', meta: CatalogMeta | null) => void;
  onRemoteConfigChange?: (enabled: boolean) => void;
}

export interface NetworkPublisher {
  publish: (liveState: LiveProjectionState, forceHttp?: boolean) => void;
  publishRundown: (rundown: RundownSummaryItem[]) => void;
  setRemoteControlEnabled: (enabled: boolean) => void;
  destroy: () => void;
}

/**
 * Emisor/receptor bidireccional para la consola de operador PC:
 * - Publica estado en vivo y cola de servicio por WebSocket (/ws/live?role=operator) + respaldo HTTP
 * - Recibe comandos validados desde /remote y eventos CATALOG_UPDATED / PRESENCE.
 */
export function createNetworkPublisher(
  callbacksOrPresence?: NetworkPublisherCallbacks | ((clients: number) => void)
): NetworkPublisher {
  const callbacks: NetworkPublisherCallbacks =
    typeof callbacksOrPresence === 'function'
      ? {
          onPresenceChange: (info) => callbacksOrPresence(info.clients),
        }
      : callbacksOrPresence ?? {};

  let ws: WebSocket | null = null;
  let destroyed = false;
  let reconnectTimer: number | null = null;
  let httpDebounceTimer: number | null = null;
  let retryDelayMs = 1000;
  let lastPayload: LiveProjectionState | null = null;
  let lastRundown: RundownSummaryItem[] = [];
  let lastSentJson = '';

  const postHttpSnapshot = async (payload: LiveProjectionState) => {
    try {
      const res = await fetch('/api/live/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload, rundown: lastRundown }),
        keepalive: true,
      });
      if (res.ok && callbacks.onPresenceChange) {
        const data = (await res.json()) as {
          clients?: number;
          remoteControlEnabled?: boolean;
        };
        if (typeof data.clients === 'number') {
          callbacks.onPresenceChange({
            clients: data.clients,
            viewers: data.clients,
            remotes: 0,
            remoteControlEnabled: data.remoteControlEnabled ?? true,
          });
        }
      }
    } catch {
      // Silencioso en modo offline
    }
  };

  const connect = () => {
    if (destroyed || typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    try {
      const socket = new WebSocket(buildWsUrl('operator'));
      ws = socket;

      socket.addEventListener('open', () => {
        retryDelayMs = 1000;
        if (lastPayload) {
          try {
            socket.send(
              JSON.stringify({
                type: 'PUBLISH_STATE',
                payload: lastPayload,
                rundown: lastRundown,
              })
            );
          } catch {
            void postHttpSnapshot(lastPayload);
          }
        } else if (lastRundown.length > 0) {
          try {
            socket.send(JSON.stringify({ type: 'PUBLISH_RUNDOWN', rundown: lastRundown }));
          } catch {
            // Ignorar
          }
        }
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            clients?: number;
            viewers?: number;
            remotes?: number;
            remoteControlEnabled?: boolean;
            command?: RemoteCommand;
            catalog?: 'biblia' | 'cancioneros';
            meta?: CatalogMeta | null;
          };

          if (msg.type === 'PRESENCE' || msg.type === 'SNAPSHOT') {
            if (typeof msg.clients === 'number') {
              callbacks.onPresenceChange?.({
                clients: msg.clients,
                viewers: msg.viewers ?? msg.clients,
                remotes: msg.remotes ?? 0,
                remoteControlEnabled: msg.remoteControlEnabled ?? true,
              });
            }
            if (typeof msg.remoteControlEnabled === 'boolean') {
              callbacks.onRemoteConfigChange?.(msg.remoteControlEnabled);
            }
          } else if (msg.type === 'REMOTE_CONFIG' && typeof msg.remoteControlEnabled === 'boolean') {
            callbacks.onRemoteConfigChange?.(msg.remoteControlEnabled);
          } else if (msg.type === 'REMOTE_COMMAND' && msg.command) {
            callbacks.onRemoteCommand?.(msg.command);
          } else if (msg.type === 'CATALOG_UPDATED' && msg.catalog) {
            callbacks.onCatalogUpdated?.(msg.catalog, msg.meta ?? null);
          }
        } catch {
          // Ignorar tramas no válidas
        }
      });

      socket.addEventListener('close', () => {
        if (ws === socket) ws = null;
        if (destroyed) return;
        reconnectTimer = window.setTimeout(() => {
          retryDelayMs = Math.min(8000, Math.round(retryDelayMs * 1.6));
          connect();
        }, retryDelayMs);
      });

      socket.addEventListener('error', () => {
        try {
          socket.close();
        } catch {
          // Ignorar
        }
      });
    } catch {
      // Fallback HTTP activo
    }
  };

  connect();

  return {
    publish(liveState, forceHttp = false) {
      if (destroyed) return;
      const prepared = prepareLiveStateForNetwork(liveState);
      const serialized = JSON.stringify(prepared);
      lastPayload = prepared;

      if (!forceHttp && serialized === lastSentJson) {
        return;
      }
      lastSentJson = serialized;

      if (ws && ws.readyState === WebSocket.OPEN && !forceHttp) {
        try {
          ws.send(
            JSON.stringify({
              type: 'PUBLISH_STATE',
              payload: prepared,
              rundown: lastRundown,
            })
          );
          return;
        } catch {
          // Continuar al respaldo HTTP
        }
      }

      if (httpDebounceTimer) window.clearTimeout(httpDebounceTimer);
      if (forceHttp) {
        void postHttpSnapshot(prepared);
      } else {
        httpDebounceTimer = window.setTimeout(() => {
          if (!destroyed && lastPayload) {
            void postHttpSnapshot(lastPayload);
          }
        }, 50);
      }
    },
    publishRundown(rundown) {
      lastRundown = rundown;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'PUBLISH_RUNDOWN', rundown }));
        } catch {
          // Ignorar
        }
      }
    },
    setRemoteControlEnabled(enabled) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'SET_REMOTE_CONTROL', enabled }));
        } catch {
          // Ignorar
        }
      }
      void setRemoteControlConfig(enabled);
    },
    destroy() {
      destroyed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (httpDebounceTimer) window.clearTimeout(httpDebounceTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // Ignorar
        }
        ws = null;
      }
    },
  };
}

export interface NetworkSubscriber {
  requestSnapshot: () => void;
  destroy: () => void;
}

/**
 * Suscriptor de red solo lectura para /live, /stage y /lower-third.
 */
export function createNetworkSubscriber(options: {
  onState: (state: LiveProjectionState) => void;
  onStatusChange?: (status: NetworkConnectionStatus) => void;
}): NetworkSubscriber {
  const { onState, onStatusChange } = options;
  let destroyed = false;
  let ws: WebSocket | null = null;
  let sse: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 1000;
  let wsConnected = false;

  const deliverState = (candidate: unknown) => {
    if (destroyed || !isLiveProjectionState(candidate)) return;
    onState(hydrateLiveState(candidate));
  };

  const closeSse = () => {
    if (sse) {
      try {
        sse.close();
      } catch {
        // Ignorar
      }
      sse = null;
    }
  };

  const startSseFallback = () => {
    if (destroyed || sse || typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource('/api/live/stream');
      sse = es;

      es.addEventListener('open', () => {
        if (!wsConnected) {
          onStatusChange?.('connected-sse');
        }
      });

      const handleSsePayload = (event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as { payload?: unknown };
          if (parsed?.payload) {
            deliverState(parsed.payload);
          }
        } catch {
          // Ignorar
        }
      };

      es.addEventListener('snapshot', handleSsePayload as EventListener);
      es.addEventListener('state', handleSsePayload as EventListener);

      es.addEventListener('error', () => {
        if (!wsConnected && !destroyed) {
          onStatusChange?.('reconnecting');
        }
      });
    } catch {
      // Ignorar si EventSource no está disponible
    }
  };

  const connectWs = () => {
    if (destroyed || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      startSseFallback();
      return;
    }

    try {
      const socket = new WebSocket(buildWsUrl('viewer'));
      ws = socket;

      socket.addEventListener('open', () => {
        wsConnected = true;
        retryDelayMs = 1000;
        closeSse();
        onStatusChange?.('connected-ws');
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            payload?: unknown;
          };
          if ((msg.type === 'SNAPSHOT' || msg.type === 'STATE_UPDATE') && msg.payload) {
            deliverState(msg.payload);
          }
        } catch {
          // Ignorar
        }
      });

      socket.addEventListener('close', () => {
        if (ws === socket) ws = null;
        wsConnected = false;
        if (destroyed) return;
        onStatusChange?.('reconnecting');
        startSseFallback();
        reconnectTimer = window.setTimeout(() => {
          retryDelayMs = Math.min(8000, Math.round(retryDelayMs * 1.6));
          connectWs();
        }, retryDelayMs);
      });

      socket.addEventListener('error', () => {
        try {
          socket.close();
        } catch {
          // Ignorar
        }
      });
    } catch {
      startSseFallback();
    }
  };

  const requestSnapshot = () => {
    void fetchServerLiveSnapshot().then((res) => {
      if (res.state) deliverState(res.state);
    });
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'REQUEST_STATE' }));
      } catch {
        // Ignorar
      }
    }
  };

  const handleOnline = () => {
    if (destroyed) return;
    requestSnapshot();
    if (!wsConnected) connectWs();
  };

  window.addEventListener('online', handleOnline);
  requestSnapshot();
  connectWs();

  return {
    requestSnapshot,
    destroy() {
      destroyed = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      closeSse();
      if (ws) {
        try {
          ws.close();
        } catch {
          // Ignorar
        }
        ws = null;
      }
    },
  };
}

export interface RemoteClient {
  sendCommand: (command: RemoteCommand) => Promise<{ ok: boolean; reason?: string }>;
  requestSnapshot: () => void;
  destroy: () => void;
}

/**
 * Cliente bidireccional para /remote (celular / tablet):
 * - Recibe snapshot inicial, actualizaciones de estado, cola de servicio, config remota y CATALOG_UPDATED
 * - Envía comandos validados por WebSocket (con respaldo HTTP POST /api/live/command).
 */
export function createRemoteClient(options: {
  onState: (state: LiveProjectionState) => void;
  onStatusChange?: (status: NetworkConnectionStatus) => void;
  onRemoteEnabledChange?: (enabled: boolean) => void;
  onRundownChange?: (rundown: RundownSummaryItem[]) => void;
  onCatalogUpdated?: (catalog: 'biblia' | 'cancioneros', meta: CatalogMeta | null) => void;
  onCommandRejected?: (reason: string) => void;
}): RemoteClient {
  const {
    onState,
    onStatusChange,
    onRemoteEnabledChange,
    onRundownChange,
    onCatalogUpdated,
    onCommandRejected,
  } = options;

  let destroyed = false;
  let ws: WebSocket | null = null;
  let sse: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 1000;
  let wsConnected = false;

  const deliverState = (candidate: unknown) => {
    if (destroyed || !isLiveProjectionState(candidate)) return;
    onState(hydrateLiveState(candidate));
  };

  const closeSse = () => {
    if (sse) {
      try {
        sse.close();
      } catch {
        // Ignorar
      }
      sse = null;
    }
  };

  const startSseFallback = () => {
    if (destroyed || sse || typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource('/api/live/stream');
      sse = es;

      es.addEventListener('open', () => {
        if (!wsConnected) onStatusChange?.('connected-sse');
      });

      const handleStateEvent = (event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as {
            payload?: unknown;
            remoteControlEnabled?: boolean;
          };
          if (parsed?.payload) deliverState(parsed.payload);
          if (typeof parsed?.remoteControlEnabled === 'boolean') {
            onRemoteEnabledChange?.(parsed.remoteControlEnabled);
          }
        } catch {
          // Ignorar
        }
      };

      es.addEventListener('snapshot', handleStateEvent as EventListener);
      es.addEventListener('state', handleStateEvent as EventListener);
      es.addEventListener('remote_config', ((event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as { remoteControlEnabled?: boolean };
          if (typeof parsed?.remoteControlEnabled === 'boolean') {
            onRemoteEnabledChange?.(parsed.remoteControlEnabled);
          }
        } catch {
          // Ignorar
        }
      }) as EventListener);
      es.addEventListener('catalog_updated', ((event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as {
            catalog?: 'biblia' | 'cancioneros';
            meta?: CatalogMeta | null;
          };
          if (parsed?.catalog) {
            onCatalogUpdated?.(parsed.catalog, parsed.meta ?? null);
          }
        } catch {
          // Ignorar
        }
      }) as EventListener);

      es.addEventListener('error', () => {
        if (!wsConnected && !destroyed) onStatusChange?.('reconnecting');
      });
    } catch {
      // Ignorar
    }
  };

  const connectWs = () => {
    if (destroyed || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      startSseFallback();
      return;
    }

    try {
      const socket = new WebSocket(buildWsUrl('remote'));
      ws = socket;

      socket.addEventListener('open', () => {
        wsConnected = true;
        retryDelayMs = 1000;
        closeSse();
        onStatusChange?.('connected-ws');
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            payload?: unknown;
            remoteControlEnabled?: boolean;
            rundown?: RundownSummaryItem[];
            catalog?: 'biblia' | 'cancioneros';
            meta?: CatalogMeta | null;
            reason?: string;
          };

          if (msg.type === 'SNAPSHOT' || msg.type === 'STATE_UPDATE') {
            if (msg.payload) deliverState(msg.payload);
            if (typeof msg.remoteControlEnabled === 'boolean') {
              onRemoteEnabledChange?.(msg.remoteControlEnabled);
            }
            if (Array.isArray(msg.rundown)) {
              onRundownChange?.(msg.rundown);
            }
          } else if (msg.type === 'RUNDOWN_UPDATE' && Array.isArray(msg.rundown)) {
            onRundownChange?.(msg.rundown);
          } else if (msg.type === 'REMOTE_CONFIG' && typeof msg.remoteControlEnabled === 'boolean') {
            onRemoteEnabledChange?.(msg.remoteControlEnabled);
          } else if (msg.type === 'CATALOG_UPDATED' && msg.catalog) {
            onCatalogUpdated?.(msg.catalog, msg.meta ?? null);
          } else if (msg.type === 'COMMAND_REJECTED' && msg.reason) {
            if (msg.reason === 'REMOTE_CONTROL_DISABLED') {
              onRemoteEnabledChange?.(false);
            }
            onCommandRejected?.(msg.reason);
          }
        } catch {
          // Ignorar
        }
      });

      socket.addEventListener('close', () => {
        if (ws === socket) ws = null;
        wsConnected = false;
        if (destroyed) return;
        onStatusChange?.('reconnecting');
        startSseFallback();
        reconnectTimer = window.setTimeout(() => {
          retryDelayMs = Math.min(8000, Math.round(retryDelayMs * 1.6));
          connectWs();
        }, retryDelayMs);
      });

      socket.addEventListener('error', () => {
        try {
          socket.close();
        } catch {
          // Ignorar
        }
      });
    } catch {
      startSseFallback();
    }
  };

  const requestSnapshot = () => {
    void fetchServerLiveSnapshot().then((res) => {
      if (res.state) deliverState(res.state);
      onRemoteEnabledChange?.(res.remoteControlEnabled);
      if (res.rundown.length > 0) onRundownChange?.(res.rundown);
    });
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'REQUEST_STATE' }));
      } catch {
        // Ignorar
      }
    }
  };

  const handleOnline = () => {
    if (destroyed) return;
    requestSnapshot();
    if (!wsConnected) connectWs();
  };

  window.addEventListener('online', handleOnline);
  requestSnapshot();
  connectWs();

  return {
    async sendCommand(command) {
      if (destroyed) return { ok: false, reason: 'DESTROYED' };

      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'REMOTE_COMMAND', command }));
          return { ok: true };
        } catch {
          // Respaldo HTTP
        }
      }

      try {
        const res = await fetch('/api/live/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(command),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (!res.ok || !data?.ok) {
          if (data?.error === 'REMOTE_CONTROL_DISABLED') {
            onRemoteEnabledChange?.(false);
          }
          return { ok: false, reason: data?.error || `HTTP_${res.status}` };
        }
        return { ok: true };
      } catch {
        return { ok: false, reason: 'NETWORK_ERROR' };
      }
    },
    requestSnapshot,
    destroy() {
      destroyed = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      closeSse();
      if (ws) {
        try {
          ws.close();
        } catch {
          // Ignorar
        }
        ws = null;
      }
    },
  };
}
