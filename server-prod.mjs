#!/usr/bin/env node
/**
 * Proyektor_FeViva v4.0.2 — Servidor de producción Express + WebSocket (ws) + SSE + Catálogos LAN
 * Escucha en http://0.0.0.0:3000:
 * - Sirve dist/ y SPA routes: /, /live, /stage, /lower-third, /remote
 * - Sirve y actualiza catálogos maestros en datos_maestros/: /api/catalog/meta, /biblia, /cancioneros
 * - Sincroniza proyección en vivo y comandos de control remoto vía WebSocket (/ws/live) y SSE (/api/live/stream)
 * - Compatible tanto con node_modules (Express + ws) como en modo compacto portable (.exe sin node_modules).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCatalogStore,
  createLiveHub,
  MAX_CATALOG_BYTES,
  MAX_PAYLOAD_BYTES,
  readJsonBody,
} from './server/liveHub.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION = '4.0.2';
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;

const DIST_DIR = path.resolve(__dirname, 'dist');
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DATA_DIR = path.resolve(__dirname, 'datos_maestros');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const MASTER_JSON_FILES = new Set(['rv1960.json', 'cancioneros_fe_viva.json']);

function isSafeChild(baseDir, targetPath) {
  const boundary = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
  return targetPath.startsWith(boundary);
}

function resolveExistingFile(baseDir, relativePath) {
  const cleanRel = relativePath.replace(/^\/+/, '');
  if (!cleanRel) return null;
  const candidate = path.resolve(baseDir, cleanRel);
  if (!isSafeChild(baseDir, candidate)) return null;
  try {
    const stat = fs.statSync(candidate);
    if (stat.isFile()) return { filePath: candidate, stat };
  } catch {
    return null;
  }
  return null;
}

function findMasterJson(urlPath) {
  const baseName = path.basename(urlPath);
  const isKnownMaster = MASTER_JSON_FILES.has(baseName);
  const isDatosRoute = urlPath.startsWith('/datos_maestros/') && baseName.endsWith('.json');
  if (!isKnownMaster && !isDatosRoute) return null;

  for (const dir of [DATA_DIR, PUBLIC_DIR, DIST_DIR, __dirname]) {
    const found = resolveExistingFile(dir, baseName);
    if (found) return found;
  }
  return null;
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('\n[Proyektor_FeViva] ERROR: No se encontró dist/index.html.');
  console.error('Ejecute "npm run build" antes de iniciar server-prod.mjs.\n');
  process.exit(1);
}

const catalogStore = createCatalogStore(__dirname);
const hub = createLiveHub({ catalogStore });

// Intentar cargar Express (estándar en instalaciones con node_modules); si no está, usar http nativo
let expressFactory = null;
try {
  const mod = await import('express');
  expressFactory = mod.default || mod;
} catch {
  expressFactory = null;
}

let server;

if (expressFactory) {
  const app = expressFactory();
  app.disable('x-powered-by');
  app.use('/api/live', expressFactory.json({ limit: MAX_PAYLOAD_BYTES }));
  app.use('/api/remote-config', expressFactory.json({ limit: '64kb' }));
  app.use('/api/catalog', expressFactory.json({ limit: MAX_CATALOG_BYTES }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      app: 'Proyektor_FeViva',
      version: APP_VERSION,
      distReady: true,
      remoteControlEnabled: hub.getRemoteControlEnabled(),
      clients: hub.getViewerCount(),
      catalogMeta: catalogStore.getMeta(),
    });
  });

  app.get('/api/network-info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getNetworkInfo(PORT));
  });

  app.get('/api/remote-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, remoteControlEnabled: hub.getRemoteControlEnabled() });
  });

  app.post('/api/remote-config', (req, res) => {
    const enabled = Boolean(req.body?.remoteControlEnabled ?? req.body?.enabled);
    res.json(hub.setRemoteControlEnabled(enabled));
  });

  app.get('/api/live/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getSnapshotEnvelope());
  });

  app.post('/api/live/state', (req, res) => {
    const body = req.body;
    const statePayload = body && typeof body === 'object' && 'payload' in body ? body.payload : body;
    const result = hub.publishState(statePayload);
    if (!result.ok) {
      res.status(result.error === 'PAYLOAD_TOO_LARGE' ? 413 : 400).json(result);
      return;
    }
    if (body && Array.isArray(body.rundown)) {
      hub.updateRundownSummary(body.rundown);
    }
    res.json(result);
  });

  app.post('/api/live/command', (req, res) => {
    const result = hub.dispatchRemoteCommand(req.body, 'remote');
    if (!result.ok) {
      res.status(result.error === 'REMOTE_CONTROL_DISABLED' ? 403 : 400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/live/stream', (req, res) => {
    hub.handleSse(req, res);
  });

  // Endpoints REST de catálogos maestros
  app.get('/api/catalog/meta', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(catalogStore.getMeta());
  });

  app.get('/api/catalog/biblia', (req, res) => {
    catalogStore.sendCatalogFile('biblia', req, res);
  });

  app.get('/api/catalog/cancioneros', (req, res) => {
    catalogStore.sendCatalogFile('cancioneros', req, res);
  });

  app.post('/api/catalog/biblia', (req, res) => {
    try {
      const result = catalogStore.saveCatalog('biblia', req.body);
      if (!result.ok) {
        res.status(result.error === 'CATALOG_TOO_LARGE' ? 413 : 400).json(result);
        return;
      }
      hub.broadcastCatalogUpdated('biblia', result.meta);
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'CATALOG_WRITE_ERROR' });
    }
  });

  app.post('/api/catalog/cancioneros', (req, res) => {
    try {
      const result = catalogStore.saveCatalog('cancioneros', req.body);
      if (!result.ok) {
        res.status(result.error === 'CATALOG_TOO_LARGE' ? 413 : 400).json(result);
        return;
      }
      hub.broadcastCatalogUpdated('cancioneros', result.meta);
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'CATALOG_WRITE_ERROR' });
    }
  });

  // Rutas directas heredadas para JSON maestros
  app.get(['/rv1960.json', '/cancioneros_fe_viva.json', '/datos_maestros/:file'], (req, res, next) => {
    const found = findMasterJson(req.path);
    if (!found) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/json; charset=utf-8');
    res.sendFile(found.filePath);
  });

  // Archivos estáticos de dist/ y respaldo public/
  app.use(
    expressFactory.static(DIST_DIR, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`) && !filePath.endsWith('.json')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.use(expressFactory.static(PUBLIC_DIR, { index: false }));

  // Fallback SPA para /, /live, /stage, /lower-third y /remote
  app.get('*', (req, res) => {
    const ext = path.extname(req.path).toLowerCase();
    if (ext && ext !== '.html') {
      res.status(404).type('text/plain; charset=utf-8').send('Archivo no encontrado');
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });

  server = http.createServer(app);
} else {
  // Respaldo nativo sin dependencias para paquetes .exe compactos sin node_modules
  const sendJson = (req, res, statusCode, payload) => {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body),
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };

  const sendFile = (req, res, filePath, stat, cacheControl) => {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  };

  server = http.createServer(async (req, res) => {
    let pathname = '/';
    try {
      const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Solicitud inválida');
      return;
    }

    if (req.method === 'POST') {
      try {
        if (pathname === '/api/live/state') {
          const body = await readJsonBody(req, MAX_PAYLOAD_BYTES);
          const statePayload = body && typeof body === 'object' && 'payload' in body ? body.payload : body;
          const result = hub.publishState(statePayload);
          if (result.ok && body && Array.isArray(body.rundown)) {
            hub.updateRundownSummary(body.rundown);
          }
          sendJson(req, res, result.ok ? 200 : result.error === 'PAYLOAD_TOO_LARGE' ? 413 : 400, result);
          return;
        }
        if (pathname === '/api/live/command') {
          const body = await readJsonBody(req, 64 * 1024);
          const result = hub.dispatchRemoteCommand(body, 'remote');
          sendJson(req, res, result.ok ? 200 : result.error === 'REMOTE_CONTROL_DISABLED' ? 403 : 400, result);
          return;
        }
        if (pathname === '/api/remote-config') {
          const body = await readJsonBody(req, 64 * 1024);
          sendJson(req, res, 200, hub.setRemoteControlEnabled(Boolean(body?.remoteControlEnabled ?? body?.enabled)));
          return;
        }
        if (pathname === '/api/catalog/biblia' || pathname === '/api/catalog/cancioneros') {
          const kind = pathname.endsWith('/biblia') ? 'biblia' : 'cancioneros';
          const body = await readJsonBody(req, MAX_CATALOG_BYTES);
          const result = catalogStore.saveCatalog(kind, body);
          if (result.ok) hub.broadcastCatalogUpdated(kind, result.meta);
          sendJson(req, res, result.ok ? 200 : result.error === 'CATALOG_TOO_LARGE' ? 413 : 400, result);
          return;
        }
      } catch (err) {
        const status = err && typeof err.statusCode === 'number' ? err.statusCode : 400;
        sendJson(req, res, status, { ok: false, error: err?.message || 'BAD_REQUEST' });
        return;
      }
      sendJson(req, res, 404, { error: 'Ruta POST no encontrada' });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(req, res, 405, { error: 'Método no permitido' });
      return;
    }

    if (pathname === '/api/health') {
      sendJson(req, res, 200, {
        ok: true,
        app: 'Proyektor_FeViva',
        version: APP_VERSION,
        distReady: true,
        remoteControlEnabled: hub.getRemoteControlEnabled(),
        clients: hub.getViewerCount(),
        catalogMeta: catalogStore.getMeta(),
      });
      return;
    }
    if (pathname === '/api/network-info') {
      sendJson(req, res, 200, hub.getNetworkInfo(PORT));
      return;
    }
    if (pathname === '/api/remote-config') {
      sendJson(req, res, 200, { ok: true, remoteControlEnabled: hub.getRemoteControlEnabled() });
      return;
    }
    if (pathname === '/api/live/state') {
      sendJson(req, res, 200, hub.getSnapshotEnvelope());
      return;
    }
    if (pathname === '/api/live/stream') {
      hub.handleSse(req, res);
      return;
    }
    if (pathname === '/api/catalog/meta') {
      sendJson(req, res, 200, catalogStore.getMeta());
      return;
    }
    if (pathname === '/api/catalog/biblia') {
      catalogStore.sendCatalogFile('biblia', req, res);
      return;
    }
    if (pathname === '/api/catalog/cancioneros') {
      catalogStore.sendCatalogFile('cancioneros', req, res);
      return;
    }

    const masterJson = findMasterJson(pathname);
    if (masterJson) {
      sendFile(req, res, masterJson.filePath, masterJson.stat, 'no-cache, no-store, must-revalidate');
      return;
    }

    if (pathname !== '/') {
      const distHit = resolveExistingFile(DIST_DIR, pathname);
      if (distHit) {
        const isImmutableAsset = pathname.startsWith('/assets/') && !pathname.endsWith('.json');
        sendFile(req, res, distHit.filePath, distHit.stat, isImmutableAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
        return;
      }
      const publicHit = resolveExistingFile(PUBLIC_DIR, pathname);
      if (publicHit) {
        sendFile(req, res, publicHit.filePath, publicHit.stat, 'no-cache');
        return;
      }
      const ext = path.extname(pathname).toLowerCase();
      if (ext && ext !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Archivo no encontrado');
        return;
      }
    }

    const indexPath = path.join(DIST_DIR, 'index.html');
    const stat = fs.statSync(indexPath);
    sendFile(req, res, indexPath, stat, 'no-cache, no-store, must-revalidate');
  });
}

// Adjuntar WebSocket (/ws/live) automáticamente si 'ws' está disponible
let wsAttached = false;
try {
  const wsMod = await import('ws');
  const WebSocketServerCtor = wsMod.WebSocketServer || wsMod.default?.Server;
  if (WebSocketServerCtor) {
    hub.attachWebSocketServer(server, WebSocketServerCtor);
    wsAttached = true;
  }
} catch {
  // Modo compacto sin node_modules: SSE + HTTP continúan activos
}

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`\n[Proyektor_FeViva] El puerto ${PORT} ya está en uso.`);
    console.error(`Es posible que Proyektor_FeViva ya esté abierto en http://localhost:${PORT}\n`);
    process.exit(1);
  }
  console.error('[Proyektor_FeViva] Error en el servidor:', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const net = hub.getNetworkInfo(PORT);
  console.log('');
  console.log('==============================================================');
  console.log(`   PROYEKTOR_FEVIVA v${APP_VERSION} — TABERNACULO FE VIVA`);
  console.log('==============================================================');
  console.log(`   Consola Local  : http://localhost:${PORT}`);
  console.log(`   Espejo /live   : ${net.urls.live}`);
  console.log(`   Retorno /stage : ${net.urls.stage}`);
  console.log(`   OBS Lower 3rd  : ${net.urls.lowerThird}`);
  console.log(`   Remoto /remote : ${net.urls.remote}`);
  console.log(`   Motor / Red    : ${expressFactory ? 'Express' : 'HTTP nativo'} + ${wsAttached ? 'WebSocket + SSE' : 'SSE + HTTP'}`);
  console.log('--------------------------------------------------------------');
  console.log('   Mantenga esta ventana abierta durante el servicio.');
  console.log('   Presione Ctrl + C para detener el servidor.');
  console.log('==============================================================');
  console.log('');
});

function shutdown() {
  console.log('\n[Proyektor_FeViva] Cerrando servidor de forma segura...');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
