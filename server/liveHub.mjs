/**
 * Proyektor_FeViva — Hub de sincronización en red (WebSocket + SSE + HTTP Snapshot)
 * Sin dependencias externas para funcionar tanto en server.ts (dev) como en server-prod.mjs (.exe).
 */

import os from 'node:os';

export const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB máximo por snapshot
export const MAX_MIRROR_CLIENTS = 100;

const VALID_DISPLAY_MODES = new Set(['normal', 'black', 'clear-text', 'logo']);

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
    timestamp: typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp)
      ? raw.timestamp
      : Date.now(),
  };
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

export function createLiveHub() {
  let currentSnapshot = null;
  let seq = 0;
  let updatedAt = 0;
  let wsEnabled = false;

  /** @type {Set<import('node:http').ServerResponse>} */
  const sseClients = new Set();
  /** @type {Map<any, { role: 'viewer' | 'operator' }>} */
  const wsClients = new Map();

  function getViewerCount() {
    let count = sseClients.size;
    for (const meta of wsClients.values()) {
      if (meta.role === 'viewer') count += 1;
    }
    return count;
  }

  function broadcastPresence() {
    const viewers = getViewerCount();
    const wsPayload = JSON.stringify({
      type: 'PRESENCE',
      clients: viewers,
      timestamp: Date.now(),
    });
    for (const socket of wsClients.keys()) {
      if (socket.readyState === 1) {
        try {
          socket.send(wsPayload);
        } catch {
          // Ignorar cliente desconectándose
        }
      }
    }
  }

  function broadcastSnapshot(excludeSocket = null) {
    if (!currentSnapshot) return;
    const envelope = {
      type: 'STATE_UPDATE',
      seq,
      clients: getViewerCount(),
      payload: currentSnapshot,
    };
    const wsText = JSON.stringify(envelope);

    for (const socket of wsClients.keys()) {
      if (socket === excludeSocket) continue;
      if (socket.readyState === 1) {
        try {
          socket.send(wsText);
        } catch {
          // Ignorar
        }
      }
    }

    const sseText = `event: state\ndata: ${JSON.stringify({
      seq,
      payload: currentSnapshot,
    })}\n\n`;

    for (const res of sseClients) {
      try {
        res.write(sseText);
      } catch {
        sseClients.delete(res);
      }
    }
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
    };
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

    // Enviar snapshot inicial inmediatamente al conectar para evitar pantalla vacía
    if (currentSnapshot) {
      res.write(
        `event: snapshot\ndata: ${JSON.stringify({ seq, payload: currentSnapshot })}\n\n`
      );
    } else {
      res.write(`event: ready\ndata: ${JSON.stringify({ seq, hasSnapshot: false })}\n\n`);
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
      const role = reqUrl.searchParams.get('role') === 'operator' ? 'operator' : 'viewer';

      if (role === 'viewer' && getViewerCount() >= MAX_MIRROR_CLIENTS) {
        socket.close(1013, 'Limite maximo de clientes espejo alcanzado');
        return;
      }

      wsClients.set(socket, { role });
      broadcastPresence();

      // Enviar snapshot inicial al conectar inmediatamente
      try {
        socket.send(
          JSON.stringify({
            type: 'SNAPSHOT',
            seq,
            clients: getViewerCount(),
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

          if (msg.type === 'PUBLISH_STATE' && msg.payload) {
            const meta = wsClients.get(socket);
            if (meta && meta.role !== 'operator') {
              meta.role = 'operator';
              broadcastPresence();
            }
            publishState(msg.payload, socket);
          } else if (msg.type === 'REQUEST_STATE') {
            socket.send(
              JSON.stringify({
                type: 'SNAPSHOT',
                seq,
                clients: getViewerCount(),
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
    return {
      primaryIp,
      addresses,
      port,
      hostname: os.hostname(),
      clients: getViewerCount(),
      wsEnabled,
      hasSnapshot: Boolean(currentSnapshot),
      seq,
      updatedAt,
      urls: {
        console: base,
        live: `${base}/live`,
        stage: `${base}/stage`,
        lowerThird: `${base}/lower-third`,
        lowerThirdChromaGreen: `${base}/lower-third?bg=chroma-green`,
        lowerThirdChromaBlue: `${base}/lower-third?bg=chroma-blue`,
      },
    };
  }

  function getSnapshotEnvelope() {
    return {
      ok: true,
      seq,
      updatedAt,
      clients: getViewerCount(),
      payload: currentSnapshot,
    };
  }

  return {
    publishState,
    handleSse,
    attachWebSocketServer,
    getNetworkInfo,
    getSnapshotEnvelope,
    getViewerCount,
  };
}
