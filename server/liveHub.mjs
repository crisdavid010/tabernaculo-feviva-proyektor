/**
 * Proyektor_FeViva v4.0.2 — Hub de sincronización LAN bidireccional + Gestión de Catálogos Maestros
 * Soporta:
 * - Snapshot inicial inmediato por WS (/ws/live), SSE (/api/live/stream) y HTTP (/api/live/state)
 * - Comandos remotos validados desde /remote (con interruptor server-side remoteControlEnabled)
 * - Catálogos maestros centralizados en datos_maestros/ (rv1960.json y cancioneros_fe_viva.json)
 *   con respaldo automático .bak, ETag/hash ligero y difusión CATALOG_UPDATED en tiempo real.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

export const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB máximo para snapshots de proyección
export const MAX_CATALOG_BYTES = 25 * 1024 * 1024; // 25 MB máximo para Biblia/Cancioneros JSON
export const MAX_MIRROR_CLIENTS = 100;

const VALID_DISPLAY_MODES = new Set(['normal', 'black', 'clear-text', 'logo']);
const VALID_REMOTE_ACTIONS = new Set([
  'NEXT',
  'PREV',
  'SET_MODE',
  'SET_FONT_SIZE',
  'SET_AUTO_FIT',
  'SET_FONT_FAMILY',
  'TRIGGER_TICKER',
  'TIMER_ACTION',
  'SELECT_VERSE',
  'SELECT_SONG_SLIDE',
  'SELECT_RUNDOWN_ITEM',
]);

const MODE_SHORTCUT_MAP = {
  N: 'normal',
  C: 'clear-text',
  B: 'black',
  L: 'logo',
  normal: 'normal',
  'clear-text': 'clear-text',
  black: 'black',
  logo: 'logo',
};

function sanitizeUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('session://') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:')
  ) {
    return '';
  }
  return trimmed;
}

function sanitizeBackground(bg) {
  if (!bg || typeof bg !== 'object') return bg;
  const cleanValue = sanitizeUrl(bg.value);
  return {
    ...bg,
    value: cleanValue || (bg.type === 'color' || bg.type === 'gradient' ? bg.value : ''),
    thumbnail: typeof bg.thumbnail === 'string' ? sanitizeUrl(bg.thumbnail) : bg.thumbnail,
  };
}

export function isValidLiveProjectionState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (typeof value.displayMode !== 'string' || !VALID_DISPLAY_MODES.has(value.displayMode)) {
    return false;
  }
  return (
    'text' in value ||
    'title' in value ||
    'reference' in value ||
    'slide' in value
  );
}

export function sanitizeLiveProjectionState(raw) {
  const safeBg = sanitizeBackground(raw.background);
  const safeLogoBg = sanitizeBackground(raw.logoBackground);
  const safeSettings =
    raw.settings && typeof raw.settings === 'object'
      ? {
          ...raw.settings,
          logoUrl: sanitizeUrl(raw.settings.logoUrl),
        }
      : raw.settings;
  const safeSlide =
    raw.slide && typeof raw.slide === 'object'
      ? {
          ...raw.slide,
          backgroundOverride: raw.slide.backgroundOverride
            ? sanitizeBackground(raw.slide.backgroundOverride)
            : raw.slide.backgroundOverride,
        }
      : null;

  return {
    ...raw,
    backgroundUrl: sanitizeUrl(raw.backgroundUrl),
    background: safeBg,
    logoBackground: safeLogoBg,
    settings: safeSettings,
    slide: safeSlide,
    timestamp:
      typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp)
        ? raw.timestamp
        : Date.now(),
  };
}

export function sanitizeRemoteCommand(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const action = typeof raw.action === 'string' ? raw.action.trim().toUpperCase() : '';
  if (!VALID_REMOTE_ACTIONS.has(action)) return null;

  switch (action) {
    case 'NEXT':
    case 'PREV':
      return { action };

    case 'SET_MODE': {
      const rawMode = typeof raw.mode === 'string' ? raw.mode.trim() : '';
      const mapped = MODE_SHORTCUT_MAP[rawMode] || MODE_SHORTCUT_MAP[rawMode.toUpperCase()];
      if (!mapped) return null;
      return { action, mode: mapped };
    }

    case 'SET_FONT_SIZE': {
      const cmd = { action };
      if (typeof raw.delta === 'number' && Number.isFinite(raw.delta)) {
        cmd.delta = Math.max(-24, Math.min(24, Math.round(raw.delta)));
      }
      if (typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)) {
        cmd.fontSize = Math.max(24, Math.min(96, Math.round(raw.fontSize)));
      }
      if (cmd.delta === undefined && cmd.fontSize === undefined) return null;
      return cmd;
    }

    case 'SET_AUTO_FIT': {
      if (typeof raw.enabled !== 'boolean') return null;
      return { action, enabled: raw.enabled };
    }

    case 'SET_FONT_FAMILY': {
      const family = typeof raw.fontFamily === 'string' ? raw.fontFamily.trim() : '';
      if (!family || family.length > 64 || !/^[a-z0-9:_-]+$/i.test(family)) return null;
      return { action, fontFamily: family };
    }

    case 'TRIGGER_TICKER': {
      const cmd = {
        action,
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
      };
      if (typeof raw.text === 'string') {
        cmd.text = raw.text.slice(0, 320);
      }
      if (raw.speed === 'slow' || raw.speed === 'normal' || raw.speed === 'fast') {
        cmd.speed = raw.speed;
      }
      if (raw.position === 'top' || raw.position === 'bottom') {
        cmd.position = raw.position;
      }
      return cmd;
    }

    case 'TIMER_ACTION': {
      const sub = typeof raw.timerAction === 'string'
        ? raw.timerAction.trim().toLowerCase()
        : typeof raw.subAction === 'string'
          ? raw.subAction.trim().toLowerCase()
          : '';
      if (!['start', 'pause', 'reset', 'add'].includes(sub)) return null;
      const cmd = { action, timerAction: sub };
      if (typeof raw.seconds === 'number' && Number.isFinite(raw.seconds)) {
        cmd.seconds = Math.max(-3600, Math.min(3600, Math.round(raw.seconds)));
      }
      if (typeof raw.showOnProjection === 'boolean') {
        cmd.showOnProjection = raw.showOnProjection;
      }
      return cmd;
    }

    case 'SELECT_VERSE': {
      const reference = typeof raw.reference === 'string' ? raw.reference.trim().slice(0, 120) : '';
      const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 4000) : '';
      if (!reference || !text) return null;
      return {
        action,
        reference,
        text,
        subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim().slice(0, 120) : reference,
        bookName: typeof raw.bookName === 'string' ? raw.bookName.trim().slice(0, 80) : undefined,
        chapter: typeof raw.chapter === 'number' && Number.isFinite(raw.chapter) ? raw.chapter : undefined,
        verse: typeof raw.verse === 'number' && Number.isFinite(raw.verse) ? raw.verse : undefined,
      };
    }

    case 'SELECT_SONG_SLIDE': {
      const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 180) : '';
      const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 80) : 'Estrofa';
      const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 4000) : '';
      if (!title || !text) return null;
      const slides = Array.isArray(raw.slides)
        ? raw.slides
            .slice(0, 60)
            .filter((s) => s && typeof s === 'object' && typeof s.text === 'string')
            .map((s, idx) => ({
              label: typeof s.label === 'string' ? s.label.trim().slice(0, 80) : `Estrofa ${idx + 1}`,
              text: s.text.trim().slice(0, 4000),
            }))
        : undefined;
      return {
        action,
        title,
        label,
        text,
        author: typeof raw.author === 'string' ? raw.author.trim().slice(0, 120) : undefined,
        slideIndex:
          typeof raw.slideIndex === 'number' && Number.isFinite(raw.slideIndex)
            ? Math.max(0, Math.round(raw.slideIndex))
            : 0,
        slides,
      };
    }

    case 'SELECT_RUNDOWN_ITEM': {
      const itemId = typeof raw.itemId === 'string' ? raw.itemId.trim().slice(0, 120) : '';
      if (!itemId) return null;
      return { action, itemId };
    }

    default:
      return null;
  }
}

export function isValidBibleCatalogPayload(raw) {
  if (!raw) return false;
  if (Array.isArray(raw)) {
    return raw.length > 0 && raw.some((b) => b && typeof b === 'object' && Array.isArray(b.chapters));
  }
  if (typeof raw !== 'object') return false;
  if (raw.libros && typeof raw.libros === 'object' && !Array.isArray(raw.libros)) {
    return Object.keys(raw.libros).length > 0;
  }
  if (Array.isArray(raw.books) && raw.books.length > 0) {
    return true;
  }
  return false;
}

export function isValidSongbooksCatalogPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  return Array.isArray(raw.cancioneros) && raw.cancioneros.length > 0;
}

function scoreIpv4(ip) {
  if (ip.startsWith('192.168.')) return 3;
  if (ip.startsWith('10.')) return 2;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 1;
  return 0;
}

export function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const list = [];
  for (const [ifaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && info.address) {
        list.push({
          address: info.address,
          interfaceName: ifaceName,
          score: scoreIpv4(info.address),
        });
      }
    }
  }
  list.sort((a, b) => b.score - a.score || a.address.localeCompare(b.address));
  return list;
}

export function readJsonBody(req, maxBytes = MAX_PAYLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('PAYLOAD_TOO_LARGE');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : null);
      } catch {
        const err = new Error('INVALID_JSON');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

/**
 * Gestor de catálogos maestros (rv1960.json y cancioneros_fe_viva.json)
 * Prioriza datos_maestros/, con respaldo en public/, dist/ y raíz para lectura.
 * Todas las escrituras desde POST /api/catalog/* guardan atómicamente en datos_maestros/ + respaldo .bak.
 */
export function createCatalogStore(rootDir) {
  const dataDir = path.resolve(rootDir, 'datos_maestros');
  const publicDir = path.resolve(rootDir, 'public');
  const distDir = path.resolve(rootDir, 'dist');

  const CATALOG_FILES = {
    biblia: 'rv1960.json',
    cancioneros: 'cancioneros_fe_viva.json',
  };

  /** Cache ligero de hashes para no re-hashear archivos de varios MB en cada /meta */
  const hashCache = new Map();
  /** Respaldo rápido en memoria de la versión previa */
  const memoryBackups = new Map();

  function resolveCatalogPath(kind) {
    const fileName = CATALOG_FILES[kind];
    if (!fileName) return null;
    for (const dir of [dataDir, publicDir, distDir, rootDir]) {
      const candidate = path.resolve(dir, fileName);
      const boundary = dir.endsWith(path.sep) ? dir : `${dir}${path.sep}`;
      if (!candidate.startsWith(boundary)) continue;
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile()) {
          return { filePath: candidate, stat };
        }
      } catch {
        // Probar siguiente carpeta
      }
    }
    return null;
  }

  function inspectCatalog(kind) {
    const found = resolveCatalogPath(kind);
    if (!found) {
      return {
        available: false,
        version: null,
        size: 0,
        updatedAt: 0,
        filePath: null,
      };
    }

    const { filePath, stat } = found;
    const cacheKey = `${kind}:${filePath}`;
    const cached = hashCache.get(cacheKey);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      return {
        available: true,
        version: cached.version,
        size: stat.size,
        updatedAt: Math.round(stat.mtimeMs),
        filePath,
      };
    }

    const buf = fs.readFileSync(filePath);
    const shortHash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const version = `${shortHash}-${stat.size}`;
    hashCache.set(cacheKey, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      version,
    });

    return {
      available: true,
      version,
      size: stat.size,
      updatedAt: Math.round(stat.mtimeMs),
      filePath,
    };
  }

  function getMeta() {
    const bible = inspectCatalog('biblia');
    const songs = inspectCatalog('cancioneros');
    return {
      bibleVersion: bible.version,
      songsVersion: songs.version,
      bibleSize: bible.size,
      songsSize: songs.size,
      bibleAvailable: bible.available,
      songsAvailable: songs.available,
      updatedAt: Math.max(bible.updatedAt, songs.updatedAt, 0),
    };
  }

  function saveCatalog(kind, jsonPayload) {
    const fileName = CATALOG_FILES[kind];
    if (!fileName) {
      return { ok: false, error: 'UNKNOWN_CATALOG' };
    }

    const isValid =
      kind === 'biblia'
        ? isValidBibleCatalogPayload(jsonPayload)
        : isValidSongbooksCatalogPayload(jsonPayload);
    if (!isValid) {
      return { ok: false, error: 'INVALID_CATALOG_SCHEMA' };
    }

    const serialized = JSON.stringify(jsonPayload);
    const bytes = Buffer.byteLength(serialized, 'utf8');
    if (bytes > MAX_CATALOG_BYTES) {
      return { ok: false, error: 'CATALOG_TOO_LARGE' };
    }

    fs.mkdirSync(dataDir, { recursive: true });
    const targetPath = path.resolve(dataDir, fileName);
    const backupPath = path.resolve(dataDir, `${fileName}.bak`);
    const tempPath = path.resolve(dataDir, `.${fileName}.tmp.${Date.now()}`);

    // Crear respaldo rápido (.bak en disco + copia en memoria) si existía archivo previo
    try {
      if (fs.existsSync(targetPath)) {
        const prevBuf = fs.readFileSync(targetPath);
        memoryBackups.set(kind, prevBuf);
        fs.writeFileSync(backupPath, prevBuf);
      }
    } catch {
      // No bloquear guardado si falla el respaldo
    }

    // Escritura atómica
    fs.writeFileSync(tempPath, serialized, 'utf8');
    fs.renameSync(tempPath, targetPath);

    // Limpiar caché de hash para recalcular versión fresca
    hashCache.clear();
    const meta = getMeta();
    return { ok: true, meta, bytes };
  }

  function sendCatalogFile(kind, req, res) {
    const info = inspectCatalog(kind);
    if (!info.available || !info.filePath) {
      const body = JSON.stringify({
        ok: false,
        error: 'CATALOG_NOT_FOUND',
        message: `El catálogo ${kind} aún no está disponible en el servidor.`,
      });
      res.writeHead(404, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(body),
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    const etag = `"${info.version}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, {
        ETag: etag,
        'Cache-Control': 'no-cache',
      });
      res.end();
      return;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const supportsGzip = acceptEncoding.includes('gzip');

    if (req.method === 'HEAD') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ETag: etag,
        'Cache-Control': 'no-cache',
        'Content-Length': info.size,
        'X-Content-Type-Options': 'nosniff',
      });
      res.end();
      return;
    }

    if (supportsGzip) {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Encoding': 'gzip',
        Vary: 'Accept-Encoding',
        ETag: etag,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(info.filePath)
        .pipe(zlib.createGzip({ level: 6 }))
        .pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ETag: etag,
        'Cache-Control': 'no-cache',
        'Content-Length': info.size,
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(info.filePath).pipe(res);
    }
  }

  return {
    getMeta,
    saveCatalog,
    sendCatalogFile,
    resolveCatalogPath,
    getBackupSize: (kind) => memoryBackups.get(kind)?.length ?? 0,
  };
}

export function createLiveHub(options = {}) {
  const catalogStore = options.catalogStore ?? null;

  let currentSnapshot = null;
  let rundownSummary = [];
  let remoteControlEnabled = true;
  let seq = 0;
  let updatedAt = 0;
  let wsEnabled = false;

  /** @type {Set<import('node:http').ServerResponse>} */
  const sseClients = new Set();
  /** @type {Map<any, { role: 'viewer' | 'operator' | 'remote' }>} */
  const wsClients = new Map();

  function getCounts() {
    let viewers = sseClients.size;
    let remotes = 0;
    let operators = 0;
    for (const meta of wsClients.values()) {
      if (meta.role === 'operator') operators += 1;
      else if (meta.role === 'remote') remotes += 1;
      else viewers += 1;
    }
    return {
      viewers,
      remotes,
      operators,
      clients: viewers + remotes,
    };
  }

  function getViewerCount() {
    return getCounts().clients;
  }

  function broadcastJson(envelope, filterFn = null) {
    const wsText = JSON.stringify(envelope);
    for (const [socket, meta] of wsClients.entries()) {
      if (filterFn && !filterFn(socket, meta)) continue;
      if (socket.readyState === 1) {
        try {
          socket.send(wsText);
        } catch {
          // Ignorar cliente cerrando
        }
      }
    }
  }

  function broadcastSse(eventName, data) {
    const sseText = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(sseText);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function broadcastPresence() {
    const counts = getCounts();
    broadcastJson({
      type: 'PRESENCE',
      clients: counts.clients,
      viewers: counts.viewers,
      remotes: counts.remotes,
      operators: counts.operators,
      remoteControlEnabled,
      timestamp: Date.now(),
    });
  }

  function broadcastCatalogUpdated(catalogName, meta) {
    const payload = {
      type: 'CATALOG_UPDATED',
      catalog: catalogName,
      meta: meta || catalogStore?.getMeta() || null,
      timestamp: Date.now(),
    };
    broadcastJson(payload);
    broadcastSse('catalog_updated', payload);
  }

  function setRemoteControlEnabled(enabled) {
    remoteControlEnabled = Boolean(enabled);
    const payload = {
      type: 'REMOTE_CONFIG',
      remoteControlEnabled,
      timestamp: Date.now(),
    };
    broadcastJson(payload);
    broadcastSse('remote_config', payload);
    return { ok: true, remoteControlEnabled };
  }

  function updateRundownSummary(items) {
    if (!Array.isArray(items)) return;
    rundownSummary = items
      .slice(0, 120)
      .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
      .map((item) => ({
        id: String(item.id).slice(0, 120),
        title: typeof item.title === 'string' ? item.title.slice(0, 160) : 'Elemento',
        subtitle: typeof item.subtitle === 'string' ? item.subtitle.slice(0, 140) : undefined,
        type: typeof item.type === 'string' ? item.type.slice(0, 32) : 'presentation',
      }));
    broadcastJson(
      {
        type: 'RUNDOWN_UPDATE',
        rundown: rundownSummary,
        timestamp: Date.now(),
      },
      (_s, meta) => meta.role === 'remote'
    );
  }

  function broadcastSnapshot(excludeSocket = null) {
    if (!currentSnapshot) return;
    const counts = getCounts();
    broadcastJson(
      {
        type: 'STATE_UPDATE',
        seq,
        clients: counts.clients,
        remoteControlEnabled,
        payload: currentSnapshot,
      },
      (socket) => socket !== excludeSocket
    );

    broadcastSse('state', {
      seq,
      remoteControlEnabled,
      payload: currentSnapshot,
    });
  }

  function publishState(rawState, excludeSocket = null) {
    if (!isValidLiveProjectionState(rawState)) {
      return { ok: false, error: 'INVALID_LIVE_STATE' };
    }
    const sanitized = sanitizeLiveProjectionState(rawState);
    const byteSize = Buffer.byteLength(JSON.stringify(sanitized), 'utf8');
    if (byteSize > MAX_PAYLOAD_BYTES) {
      return { ok: false, error: 'PAYLOAD_TOO_LARGE' };
    }

    currentSnapshot = sanitized;
    seq += 1;
    updatedAt = Date.now();
    broadcastSnapshot(excludeSocket);

    return {
      ok: true,
      seq,
      updatedAt,
      clients: getViewerCount(),
      remoteControlEnabled,
    };
  }

  /**
   * Respaldo autónomo: si no hay consola PC conectada, aplica comandos seguros
   * directamente sobre el snapshot en memoria para que /remote siga controlando /live.
   */
  function applyCommandFallbackToSnapshot(cmd) {
    if (!currentSnapshot) return false;
    const next = {
      ...currentSnapshot,
      slide: currentSnapshot.slide ? { ...currentSnapshot.slide } : null,
      ticker: currentSnapshot.ticker ? { ...currentSnapshot.ticker } : undefined,
      timer: currentSnapshot.timer ? { ...currentSnapshot.timer } : undefined,
      timestamp: Date.now(),
    };

    switch (cmd.action) {
      case 'SET_MODE':
        next.displayMode = cmd.mode;
        break;
      case 'SET_FONT_SIZE': {
        const curSize = next.slide?.fontSize ?? next.settings?.defaultFontSize ?? 54;
        const target =
          cmd.fontSize !== undefined
            ? cmd.fontSize
            : Math.max(24, Math.min(96, curSize + (cmd.delta ?? 0)));
        if (next.slide) {
          next.slide.fontSize = target;
          next.slide.autoFit = false;
        }
        break;
      }
      case 'SET_AUTO_FIT':
        if (next.slide) next.slide.autoFit = cmd.enabled;
        break;
      case 'SET_FONT_FAMILY':
        next.fontFamily = cmd.fontFamily;
        if (next.slide) next.slide.fontFamily = cmd.fontFamily;
        break;
      case 'TRIGGER_TICKER':
        next.ticker = {
          enabled: cmd.enabled,
          text: cmd.text !== undefined ? cmd.text : next.ticker?.text || '',
          position: cmd.position || next.ticker?.position || 'bottom',
          speed: cmd.speed || next.ticker?.speed || 'normal',
        };
        next.tickerText = next.ticker.enabled ? next.ticker.text : '';
        break;
      case 'TIMER_ACTION': {
        if (!next.timer) break;
        const now = Date.now();
        const remaining =
          next.timer.isRunning && next.timer.endsAt
            ? Math.max(0, Math.ceil((next.timer.endsAt - now) / 1000))
            : Math.max(0, next.timer.remainingSeconds || 0);
        if (cmd.timerAction === 'start') {
          const secs = remaining > 0 ? remaining : Math.max(60, next.timer.durationSeconds || 300);
          next.timer = {
            ...next.timer,
            isRunning: true,
            remainingSeconds: secs,
            endsAt: now + secs * 1000,
            showOnProjection:
              cmd.showOnProjection !== undefined ? cmd.showOnProjection : true,
          };
        } else if (cmd.timerAction === 'pause') {
          next.timer = {
            ...next.timer,
            isRunning: false,
            remainingSeconds: remaining,
            endsAt: null,
          };
        } else if (cmd.timerAction === 'reset') {
          const base = Math.max(60, next.timer.durationSeconds || 300);
          next.timer = {
            ...next.timer,
            isRunning: false,
            remainingSeconds: base,
            endsAt: null,
          };
        } else if (cmd.timerAction === 'add') {
          const added = Math.max(0, remaining + (cmd.seconds ?? 60));
          next.timer = {
            ...next.timer,
            durationSeconds: Math.max(next.timer.durationSeconds || 0, added),
            remainingSeconds: added,
            endsAt: next.timer.isRunning ? now + added * 1000 : null,
          };
        }
        break;
      }
      case 'SELECT_VERSE':
        next.displayMode = 'normal';
        next.title = `Lectura: ${cmd.reference}`;
        next.reference = cmd.reference;
        next.subtitle = cmd.subtitle || cmd.reference;
        next.text = cmd.text;
        next.slide = {
          ...(next.slide || { id: `remote-verse-${Date.now()}`, align: 'center' }),
          id: `remote-verse-${Date.now()}`,
          label: cmd.reference,
          text: cmd.text,
          subtitle: cmd.subtitle || cmd.reference,
        };
        break;
      case 'SELECT_SONG_SLIDE':
        next.displayMode = 'normal';
        next.title = cmd.title;
        next.reference = cmd.label;
        next.subtitle = cmd.author || cmd.title;
        next.text = cmd.text;
        next.slide = {
          ...(next.slide || { id: `remote-song-${Date.now()}`, align: 'center' }),
          id: `remote-song-${Date.now()}`,
          label: cmd.label,
          text: cmd.text,
          subtitle: cmd.title,
        };
        break;
      default:
        return false;
    }

    publishState(next);
    return true;
  }

  function dispatchRemoteCommand(rawCommand, sourceRole = 'remote') {
    if (sourceRole !== 'operator' && !remoteControlEnabled) {
      return { ok: false, error: 'REMOTE_CONTROL_DISABLED' };
    }

    const cmd = sanitizeRemoteCommand(rawCommand);
    if (!cmd) {
      return { ok: false, error: 'INVALID_COMMAND' };
    }

    // Reenviar a las consolas de operador conectadas (fuente de verdad principal)
    let operatorDelivered = 0;
    const envelope = JSON.stringify({
      type: 'REMOTE_COMMAND',
      command: cmd,
      timestamp: Date.now(),
    });
    for (const [socket, meta] of wsClients.entries()) {
      if (meta.role === 'operator' && socket.readyState === 1) {
        try {
          socket.send(envelope);
          operatorDelivered += 1;
        } catch {
          // Ignorar
        }
      }
    }

    // Si no hay consola PC conectada en ese instante, aplicar respaldo directo sobre snapshot
    if (operatorDelivered === 0) {
      applyCommandFallbackToSnapshot(cmd);
    }

    return { ok: true, action: cmd.action, operatorDelivered };
  }

  function handleSse(req, res) {
    if (getViewerCount() >= MAX_MIRROR_CLIENTS) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Límite máximo de pantallas espejo alcanzado.' }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');

    sseClients.add(res);
    broadcastPresence();

    // Enviar snapshot inicial inmediatamente al conectar
    if (currentSnapshot) {
      res.write(
        `event: snapshot\ndata: ${JSON.stringify({
          seq,
          remoteControlEnabled,
          catalogMeta: catalogStore?.getMeta() || null,
          payload: currentSnapshot,
        })}\n\n`
      );
    } else {
      res.write(
        `event: ready\ndata: ${JSON.stringify({
          seq,
          hasSnapshot: false,
          remoteControlEnabled,
          catalogMeta: catalogStore?.getMeta() || null,
        })}\n\n`
      );
    }

    const keepAlive = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
        broadcastPresence();
      }
    }, 25000);
    if (typeof keepAlive.unref === 'function') keepAlive.unref();

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
      broadcastPresence();
    });
  }

  function attachWebSocketServer(httpServer, WebSocketServerCtor) {
    if (!WebSocketServerCtor) return null;

    const wss = new WebSocketServerCtor({
      server: httpServer,
      path: '/ws/live',
      maxPayload: MAX_PAYLOAD_BYTES,
    });
    wsEnabled = true;

    wss.on('connection', (socket, req) => {
      const reqUrl = new URL(req.url || '/ws/live', 'http://localhost');
      const roleParam = reqUrl.searchParams.get('role');
      const role =
        roleParam === 'operator'
          ? 'operator'
          : roleParam === 'remote'
            ? 'remote'
            : 'viewer';

      if (role !== 'operator' && getViewerCount() >= MAX_MIRROR_CLIENTS) {
        socket.close(1013, 'Limite maximo de clientes espejo alcanzado');
        return;
      }

      wsClients.set(socket, { role });
      broadcastPresence();

      // Enviar snapshot inicial + rundown + config remota + metadata de catálogo al instante
      try {
        socket.send(
          JSON.stringify({
            type: 'SNAPSHOT',
            seq,
            clients: getViewerCount(),
            remoteControlEnabled,
            catalogMeta: catalogStore?.getMeta() || null,
            rundown: role === 'remote' ? rundownSummary : undefined,
            payload: currentSnapshot,
          })
        );
      } catch {
        // Ignorar
      }

      socket.on('message', (data) => {
        try {
          const text = typeof data === 'string' ? data : data.toString('utf8');
          const msg = JSON.parse(text);
          if (!msg || typeof msg !== 'object') return;
          const meta = wsClients.get(socket);

          if (msg.type === 'PUBLISH_STATE' && msg.payload) {
            if (meta && meta.role !== 'operator') {
              meta.role = 'operator';
              broadcastPresence();
            }
            publishState(msg.payload, socket);
            if (Array.isArray(msg.rundown)) {
              updateRundownSummary(msg.rundown);
            }
          } else if (msg.type === 'PUBLISH_RUNDOWN' && Array.isArray(msg.rundown)) {
            if (meta?.role === 'operator') {
              updateRundownSummary(msg.rundown);
            }
          } else if (msg.type === 'SET_REMOTE_CONTROL' && typeof msg.enabled === 'boolean') {
            if (meta?.role === 'operator') {
              setRemoteControlEnabled(msg.enabled);
            }
          } else if (msg.type === 'REMOTE_COMMAND' && msg.command) {
            const result = dispatchRemoteCommand(msg.command, meta?.role || 'remote');
            if (!result.ok) {
              socket.send(
                JSON.stringify({
                  type: 'COMMAND_REJECTED',
                  reason: result.error,
                  timestamp: Date.now(),
                })
              );
            }
          } else if (msg.type === 'REQUEST_STATE') {
            socket.send(
              JSON.stringify({
                type: 'SNAPSHOT',
                seq,
                clients: getViewerCount(),
                remoteControlEnabled,
                catalogMeta: catalogStore?.getMeta() || null,
                rundown: meta?.role === 'remote' ? rundownSummary : undefined,
                payload: currentSnapshot,
              })
            );
          } else if (msg.type === 'PING') {
            socket.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
          }
        } catch {
          // Ignorar tramas inválidas sin afectar a otros clientes
        }
      });

      socket.on('close', () => {
        wsClients.delete(socket);
        broadcastPresence();
      });

      socket.on('error', () => {
        wsClients.delete(socket);
        broadcastPresence();
      });
    });

    return wss;
  }

  function getNetworkInfo(port) {
    const addresses = getLanAddresses();
    const primaryIp = addresses[0]?.address || '127.0.0.1';
    const base = `http://${primaryIp}:${port}`;
    const counts = getCounts();
    return {
      primaryIp,
      addresses,
      port,
      hostname: os.hostname(),
      clients: counts.clients,
      viewers: counts.viewers,
      remotes: counts.remotes,
      operators: counts.operators,
      wsEnabled,
      remoteControlEnabled,
      hasSnapshot: Boolean(currentSnapshot),
      catalogMeta: catalogStore?.getMeta() || null,
      seq,
      updatedAt,
      urls: {
        console: base,
        live: `${base}/live`,
        stage: `${base}/stage`,
        lowerThird: `${base}/lower-third`,
        lowerThirdChromaGreen: `${base}/lower-third?bg=chroma-green`,
        lowerThirdChromaBlue: `${base}/lower-third?bg=chroma-blue`,
        remote: `${base}/remote`,
      },
    };
  }

  function getSnapshotEnvelope() {
    return {
      ok: true,
      seq,
      updatedAt,
      clients: getViewerCount(),
      remoteControlEnabled,
      catalogMeta: catalogStore?.getMeta() || null,
      rundown: rundownSummary,
      payload: currentSnapshot,
    };
  }

  return {
    publishState,
    updateRundownSummary,
    setRemoteControlEnabled,
    getRemoteControlEnabled: () => remoteControlEnabled,
    dispatchRemoteCommand,
    broadcastCatalogUpdated,
    handleSse,
    attachWebSocketServer,
    getNetworkInfo,
    getSnapshotEnvelope,
    getViewerCount,
  };
}
