#!/usr/bin/env node
/**
 * Proyektor_FeViva v4.0.2 — Servidor de producción local con Espejo Web en Red (WS + SSE)
 * Sirve dist/, los JSON maestros (rv1960.json, cancioneros_fe_viva.json) y sincroniza
 * el estado en vivo hacia /live, /stage y /lower-third en http://0.0.0.0:3000.
 * Funciona con WebSocket (si 'ws' está disponible) y siempre con SSE + HTTP sin dependencias externas.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLiveHub, MAX_PAYLOAD_BYTES, readJsonBody } from './server/liveHub.mjs';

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

const MASTER_JSON_FILES = new Set([
  'rv1960.json',
  'cancioneros_fe_viva.json',
]);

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

  const searchDirs = [DIST_DIR, PUBLIC_DIR, DATA_DIR, __dirname];
  for (const dir of searchDirs) {
    const found = resolveExistingFile(dir, baseName);
    if (found) return found;
  }
  return null;
}

function sendJson(req, res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sendFile(req, res, filePath, stat, cacheControl) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Error interno leyendo el archivo.');
  });
  stream.pipe(res);
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('\n[Proyektor_FeViva] ERROR: No se encontró dist/index.html.');
  console.error('Ejecute "npm run build" antes de iniciar server-prod.mjs.\n');
  process.exit(1);
}

const hub = createLiveHub();

const server = http.createServer(async (req, res) => {
  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Solicitud inválida');
    return;
  }

  // API de sincronización en red
  if (pathname === '/api/live/state' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req, MAX_PAYLOAD_BYTES);
      const result = hub.publishState(body);
      if (!result.ok) {
        sendJson(req, res, result.error === 'PAYLOAD_TOO_LARGE' ? 413 : 400, result);
        return;
      }
      sendJson(req, res, 200, result);
    } catch (err) {
      const status = err && typeof err.statusCode === 'number' ? err.statusCode : 400;
      sendJson(req, res, status, { ok: false, error: err?.message || 'BAD_REQUEST' });
    }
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
      clients: hub.getViewerCount(),
    });
    return;
  }

  if (pathname === '/api/network-info') {
    sendJson(req, res, 200, hub.getNetworkInfo(PORT));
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

  // 1. Archivos JSON maestros (Biblia RV1960 y Cancioneros Fe Viva)
  const masterJson = findMasterJson(pathname);
  if (masterJson) {
    sendFile(req, res, masterJson.filePath, masterJson.stat, 'no-cache, no-store, must-revalidate');
    return;
  }

  // 2. Archivos compilados en dist/
  if (pathname !== '/') {
    const distHit = resolveExistingFile(DIST_DIR, pathname);
    if (distHit) {
      const isImmutableAsset = pathname.startsWith('/assets/') && !pathname.endsWith('.json');
      const cache = isImmutableAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
      sendFile(req, res, distHit.filePath, distHit.stat, cache);
      return;
    }

    // 3. Respaldo en public/ (fondos o JSON añadidos después del build)
    const publicHit = resolveExistingFile(PUBLIC_DIR, pathname);
    if (publicHit) {
      sendFile(req, res, publicHit.filePath, publicHit.stat, 'no-cache');
      return;
    }

    // Si solicita un archivo con extensión conocida que no existe, devolver 404 real
    const ext = path.extname(pathname).toLowerCase();
    if (ext && ext !== '.html') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Archivo no encontrado');
      return;
    }
  }

  // 4. Fallback SPA -> dist/index.html (incluye /live, /stage, /lower-third)
  const indexPath = path.join(DIST_DIR, 'index.html');
  try {
    const stat = fs.statSync(indexPath);
    sendFile(req, res, indexPath, stat, 'no-cache, no-store, must-revalidate');
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No se pudo cargar dist/index.html');
  }
});

// Adjuntar WebSocket (/ws/live) automáticamente si 'ws' está presente; SSE siempre queda activo
let wsAttached = false;
try {
  const wsMod = await import('ws');
  const WebSocketServerCtor = wsMod.WebSocketServer || wsMod.default?.Server;
  if (WebSocketServerCtor) {
    hub.attachWebSocketServer(server, WebSocketServerCtor);
    wsAttached = true;
  }
} catch {
  // Instalación compacta sin node_modules: SSE (/api/live/stream) + POST /api/live/state continúan activos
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
  console.log(`   Consola Local : http://localhost:${PORT}`);
  console.log(`   Espejo /live  : ${net.urls.live}`);
  console.log(`   Retorno /stage: ${net.urls.stage}`);
  console.log(`   OBS Lower 3rd : ${net.urls.lowerThird}`);
  console.log(`   Transporte    : ${wsAttached ? 'WebSocket + SSE' : 'SSE + HTTP'}`);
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
