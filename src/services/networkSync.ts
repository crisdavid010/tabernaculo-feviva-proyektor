import type { LiveProjectionState, SlideBackground } from '../types';
import { hydrateLiveState, isLiveProjectionState, resolveMediaRef } from './syncChannel';

export interface LanAddressInfo {
  address: string;
  interfaceName: string;
  score: number;
}

export interface NetworkMirrorInfo {
  primaryIp: string;
  addresses: LanAddressInfo[];
  port: number;
  hostname: string;
  clients: number;
  wsEnabled: boolean;
  hasSnapshot: boolean;
  seq: number;
  updatedAt: number;
  urls: {
    console: string;
    live: string;
    stage: string;
    lowerThird: string;
    lowerThirdChromaGreen: string;
    lowerThirdChromaBlue: string;
  };
}

export type NetworkConnectionStatus =
  | 'connected-ws'
  | 'connected-sse'
  | 'reconnecting'
  | 'offline';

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

function buildWsUrl(role: 'operator' | 'viewer'): string {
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

export async function fetchServerLiveSnapshot(): Promise<LiveProjectionState | null> {
  try {
    const res = await fetch('/api/live/state', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { payload?: unknown };
    if (isLiveProjectionState(data?.payload)) {
      return hydrateLiveState(data.payload);
    }
    return null;
  } catch {
    return null;
  }
}

export interface NetworkPublisher {
  publish: (liveState: LiveProjectionState, forceHttp?: boolean) => void;
  destroy: () => void;
}

/**
 * Emisor de red para la consola de operador:
 * usa WebSocket (/ws/live?role=operator) con reconexión automática y respaldo HTTP POST /api/live/state.
 */
export function createNetworkPublisher(
  onPresenceChange?: (clients: number) => void
): NetworkPublisher {
  let ws: WebSocket | null = null;
  let destroyed = false;
  let reconnectTimer: number | null = null;
  let httpDebounceTimer: number | null = null;
  let retryDelayMs = 1000;
  let lastPayload: LiveProjectionState | null = null;
  let lastSentJson = '';

  const postHttpSnapshot = async (payload: LiveProjectionState) => {
    try {
      const res = await fetch('/api/live/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      if (res.ok && onPresenceChange) {
        const data = (await res.json()) as { clients?: number };
        if (typeof data.clients === 'number') {
          onPresenceChange(data.clients);
        }
      }
    } catch {
      // Silencioso en modo offline o preview sin backend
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
              })
            );
          } catch {
            // Respaldo HTTP si el socket falla al enviar
            void postHttpSnapshot(lastPayload);
          }
        }
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            clients?: number;
          };
          if (
            (msg.type === 'PRESENCE' || msg.type === 'SNAPSHOT') &&
            typeof msg.clients === 'number'
          ) {
            onPresenceChange?.(msg.clients);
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
 * Suscriptor de red solo lectura para /live, /stage y /lower-third:
 * 1) Solicita snapshot HTTP inicial al montar para mostrar contenido inmediato.
 * 2) Mantiene canal WebSocket (/ws/live?role=viewer) con reconexión automática.
 * 3) Activa respaldo SSE (/api/live/stream) automáticamente si WS no está disponible.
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
          if (
            (msg.type === 'SNAPSHOT' || msg.type === 'STATE_UPDATE') &&
            msg.payload
          ) {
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
    void fetchServerLiveSnapshot().then((snapshot) => {
      if (snapshot) deliverState(snapshot);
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

  // 1. Snapshot inmediato por HTTP
  requestSnapshot();
  // 2. Conexión WebSocket en vivo (con respaldo automático SSE)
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
