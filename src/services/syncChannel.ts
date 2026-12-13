import type { LiveProjectionState, SlideBackground, SyncMessage } from '../types';

export const SYNC_CHANNEL_NAME = 'feviva_projector';
export const LIVE_STATE_STORAGE_KEY = 'feviva_live_state';
const SYNC_EVENT_STORAGE_KEY = 'feviva_projector_event';
const SESSION_MEDIA_PREFIX = 'feviva_media_ref:';
const HEAVY_DATA_URL_THRESHOLD = 8_000;

const instanceSenderId = `feviva-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export interface SyncTransport {
  publishState: (liveState: LiveProjectionState) => void;
  sendMessage: (message: Omit<SyncMessage, 'senderId' | 'timestamp'>) => void;
  requestState: () => void;
  sendPing: () => void;
  sendPong: () => void;
  subscribe: (onMessage: (message: SyncMessage) => void) => () => void;
  loadLastPayload: () => LiveProjectionState | null;
  destroy: () => void;
}

/** Valida si un objeto desconocido corresponde a un estado de proyección liveState */
export function isLiveProjectionState(value: unknown): value is LiveProjectionState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.displayMode !== 'string') return false;
  return (
    'text' in candidate ||
    'title' in candidate ||
    'reference' in candidate ||
    'slide' in candidate
  );
}

function hashString(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function storeHeavyDataUrl(url: string, preferredId?: string): string {
  if (
    !url ||
    url.length < HEAVY_DATA_URL_THRESHOLD ||
    (!url.startsWith('data:image/') && !url.startsWith('data:video/'))
  ) {
    return url;
  }

  const refKey = `${SESSION_MEDIA_PREFIX}${preferredId || hashString(url)}`;
  try {
    window.sessionStorage.setItem(refKey, url);
    return `session://${refKey}`;
  } catch {
    return '';
  }
}

export function resolveMediaRef(url: string | undefined): string {
  if (!url) return '';
  if (!url.startsWith('session://')) return url;
  const key = url.slice('session://'.length);
  try {
    return window.sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function sanitizeBackgroundForStorage(bg: SlideBackground): SlideBackground {
  // Nunca persistir ni compartir blob: URLs entre ventanas
  if (bg.value.startsWith('blob:')) {
    return { ...bg, value: '' };
  }
  if (bg.mediaId && bg.value.startsWith('data:') && bg.value.length >= HEAVY_DATA_URL_THRESHOLD) {
    return { ...bg, value: '' };
  }
  const lightValue = storeHeavyDataUrl(bg.value, bg.id);
  if (lightValue === bg.value) return bg;
  return { ...bg, value: lightValue };
}

function hydrateBackgroundFromStorage(bg: SlideBackground): SlideBackground {
  if (!bg.value || !bg.value.startsWith('session://')) return bg;
  return { ...bg, value: resolveMediaRef(bg.value) };
}

/**
 * Crea una versión ligera de liveState apta para localStorage('feviva_live_state'):
 * si algún fondo o logo es un data URL pesado, lo guarda en sessionStorage o lo referencia
 * por ID/URL para no exceder la cuota de localStorage.
 */
export function buildLightweightLiveState(liveState: LiveProjectionState): LiveProjectionState {
  const lightBackground = sanitizeBackgroundForStorage(liveState.background);
  const lightLogoBg = sanitizeBackgroundForStorage(liveState.logoBackground);
  const lightLogoUrl = storeHeavyDataUrl(liveState.settings.logoUrl, 'church-logo');
  const lightBgUrl =
    liveState.displayMode === 'logo' ? lightLogoBg.value : lightBackground.value;

  return {
    ...liveState,
    backgroundUrl: lightBgUrl,
    background: lightBackground,
    logoBackground: lightLogoBg,
    settings: {
      ...liveState.settings,
      logoUrl: lightLogoUrl,
    },
    slide: liveState.slide
      ? {
          ...liveState.slide,
          backgroundOverride: liveState.slide.backgroundOverride
            ? sanitizeBackgroundForStorage(liveState.slide.backgroundOverride)
            : liveState.slide.backgroundOverride,
        }
      : null,
  };
}

export function hydrateLiveState(raw: LiveProjectionState): LiveProjectionState {
  const hydratedBg = raw.background
    ? hydrateBackgroundFromStorage(raw.background)
    : raw.background;
  const hydratedLogoBg = raw.logoBackground
    ? hydrateBackgroundFromStorage(raw.logoBackground)
    : raw.logoBackground;
  const hydratedLogoUrl = resolveMediaRef(raw.settings?.logoUrl);
  const hydratedBgUrl = resolveMediaRef(raw.backgroundUrl);

  return {
    ...raw,
    backgroundUrl: hydratedBgUrl || hydratedBg?.value || raw.backgroundUrl,
    background: hydratedBg,
    logoBackground: hydratedLogoBg,
    settings: raw.settings
      ? { ...raw.settings, logoUrl: hydratedLogoUrl }
      : raw.settings,
    slide: raw.slide
      ? {
          ...raw.slide,
          backgroundOverride: raw.slide.backgroundOverride
            ? hydrateBackgroundFromStorage(raw.slide.backgroundOverride)
            : raw.slide.backgroundOverride,
        }
      : null,
  };
}

/**
 * Guarda inmediatamente la versión ligera de liveState en localStorage('feviva_live_state').
 */
export function saveLiveStateToStorage(liveState: LiveProjectionState): void {
  if (typeof window === 'undefined') return;
  const lightState = buildLightweightLiveState(liveState);
  try {
    window.localStorage.setItem(LIVE_STATE_STORAGE_KEY, JSON.stringify(lightState));
  } catch {
    // Último respaldo mínimo sin objetos anidados grandes
    try {
      const minimal: LiveProjectionState = {
        ...lightState,
        background: {
          ...lightState.background,
          type: lightState.background.value.startsWith('data:') ? 'color' : lightState.background.type,
          value: lightState.background.value.startsWith('data:') ? '#0A192F' : lightState.background.value,
        },
        logoBackground: {
          ...lightState.logoBackground,
          type: lightState.logoBackground.value.startsWith('data:') ? 'color' : lightState.logoBackground.type,
          value: lightState.logoBackground.value.startsWith('data:') ? '#0A192F' : lightState.logoBackground.value,
        },
        settings: {
          ...lightState.settings,
          logoUrl: lightState.settings.logoUrl.startsWith('data:') ? '' : lightState.settings.logoUrl,
        },
      };
      window.localStorage.setItem(LIVE_STATE_STORAGE_KEY, JSON.stringify(minimal));
    } catch {
      // BroadcastChannel y postMessage continúan entregando el estado
    }
  }
}

export function loadLiveStateFromStorage(): LiveProjectionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIVE_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isLiveProjectionState(parsed)) return null;
    return hydrateLiveState(parsed);
  } catch {
    return null;
  }
}

/**
 * Canal de sincronización en tiempo real entre la consola de operador y la
 * ventana secundaria de proyección usando BroadcastChannel('feviva_projector') +
 * localStorage('feviva_live_state').
 */
export function createSyncTransport(): SyncTransport {
  const channel: BroadcastChannel | null =
    typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined'
      ? new window.BroadcastChannel(SYNC_CHANNEL_NAME)
      : null;

  const postToChannelAndStorage = (message: SyncMessage) => {
    if (message.type === 'STATE_UPDATE' && message.payload) {
      // 1. Guardar copia ligera en localStorage bajo 'feviva_live_state'
      saveLiveStateToStorage(message.payload);

      // 2. Emitir el objeto state directamente por BroadcastChannel('feviva_projector')
      if (channel) {
        try {
          channel.postMessage(message.payload);
        } catch {
          // Si falla clonado de algún campo, enviar versión ligera
          try {
            channel.postMessage(buildLightweightLiveState(message.payload));
          } catch {
            // Ignorar
          }
        }
      }
    } else if (channel) {
      try {
        channel.postMessage(message);
      } catch {
        // Ignorar
      }
    }

    // 3. Señal auxiliar para eventos 'storage' entre ventanas/pestañas
    try {
      window.localStorage.setItem(
        SYNC_EVENT_STORAGE_KEY,
        JSON.stringify({
          type: message.type,
          senderId: message.senderId,
          timestamp: message.timestamp,
          _nonce: Math.random(),
        })
      );
    } catch {
      // Ignorar
    }
  };

  return {
    publishState(liveState) {
      postToChannelAndStorage({
        type: 'STATE_UPDATE',
        payload: liveState,
        senderId: instanceSenderId,
        timestamp: liveState.timestamp || Date.now(),
      });
    },
    sendMessage(message) {
      if (!channel) return;
      try {
        channel.postMessage({
          ...message,
          senderId: instanceSenderId,
          timestamp: Date.now(),
        });
      } catch {
        // Ignorar si falla clonado
      }
    },
    requestState() {
      postToChannelAndStorage({
        type: 'REQUEST_STATE',
        senderId: instanceSenderId,
        timestamp: Date.now(),
      });
    },
    sendPing() {
      postToChannelAndStorage({
        type: 'PING',
        senderId: instanceSenderId,
        timestamp: Date.now(),
      });
    },
    sendPong() {
      postToChannelAndStorage({
        type: 'PONG',
        senderId: instanceSenderId,
        timestamp: Date.now(),
      });
    },
    subscribe(onMessage) {
      const handleBc = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (!data || typeof data !== 'object') return;

        // Soportar tanto el objeto liveState emitido directamente...
        if (isLiveProjectionState(data)) {
          onMessage({
            type: 'STATE_UPDATE',
            payload: hydrateLiveState(data),
            senderId: 'broadcast-state',
            timestamp: data.timestamp || Date.now(),
          });
          return;
        }

        // ...como mensajes de control ({ type: 'REQUEST_STATE' | 'STATE_UPDATE' | ... })
        const msg = data as SyncMessage;
        if (msg.senderId === instanceSenderId) return;
        if (msg.type === 'STATE_UPDATE' && msg.payload) {
          onMessage({ ...msg, payload: hydrateLiveState(msg.payload) });
        } else {
          onMessage(msg);
        }
      };

      const handleStorage = (event: StorageEvent) => {
        if (event.key === LIVE_STATE_STORAGE_KEY && event.newValue) {
          try {
            const parsed: unknown = JSON.parse(event.newValue);
            if (isLiveProjectionState(parsed)) {
              onMessage({
                type: 'STATE_UPDATE',
                payload: hydrateLiveState(parsed),
                senderId: 'storage-event',
                timestamp: parsed.timestamp || Date.now(),
              });
            }
          } catch {
            // Ignorar payload inválido
          }
          return;
        }

        if (event.key === SYNC_EVENT_STORAGE_KEY && event.newValue) {
          try {
            const msg = JSON.parse(event.newValue) as SyncMessage;
            if (!msg || msg.senderId === instanceSenderId) return;
            if (msg.type === 'STATE_UPDATE') {
              const latest = loadLiveStateFromStorage();
              if (latest) {
                onMessage({
                  type: 'STATE_UPDATE',
                  payload: latest,
                  senderId: msg.senderId,
                  timestamp: msg.timestamp,
                });
              }
            } else {
              onMessage(msg);
            }
          } catch {
            // Ignorar
          }
        }
      };

      if (channel) {
        channel.addEventListener('message', handleBc);
      }
      window.addEventListener('storage', handleStorage);

      return () => {
        if (channel) {
          channel.removeEventListener('message', handleBc);
        }
        window.removeEventListener('storage', handleStorage);
      };
    },
    loadLastPayload() {
      return loadLiveStateFromStorage();
    },
    destroy() {
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignorar
        }
      }
    },
  };
}
