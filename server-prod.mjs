#!/usr/bin/env node
/**
 * Proyektor_FeViva v4.0.2 — Servidor de producción local sin dependencias externas
 * Sirve la compilación en ./dist y los catálogos JSON maestros (rv1960.json, cancioneros_fe_viva.json)
 * escuchando en http://0.0.0.0:3000 (configurable con la variable PORT).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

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
  const rel = path.relative(baseDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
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

function getLanUrls(port) {
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('\n[Proyektor_FeViva] ERROR: No se encontró dist/index.html.');
  console.error('Ejecute "npm run build" antes de iniciar server-prod.mjs.\n');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Método no permitido' }));
    return;
  }

  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Solicitud inválida');
    return;
  }

  // Endpoint de estado para el lanzador de escritorio
  if (pathname === '/api/health') {
    const body = JSON.stringify({
      ok: true,
      app: 'Proyektor_FeViva',
      version: APP_VERSION,
      distReady: true,
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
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

    // 3. Respaldo en public/ (p. ej. fondos o JSON añadidos después del build)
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

  // 4. Fallback SPA -> dist/index.html
  const indexPath = path.join(DIST_DIR, 'index.html');
  try {
    const stat = fs.statSync(indexPath);
    sendFile(req, res, indexPath, stat, 'no-cache, no-store, must-revalidate');
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No se pudo cargar dist/index.html');
  }
});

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
  const lanUrls = getLanUrls(PORT);
  console.log('');
  console.log('==============================================================');
  console.log(`   PROYEKTOR_FEVIVA v${APP_VERSION} — TABERNACULO FE VIVA`);
  console.log('==============================================================');
  console.log(`   Consola Local : http://localhost:${PORT}`);
  console.log(`   Proyector     : http://localhost:${PORT}/?mode=projector`);
  for (const url of lanUrls) {
    console.log(`   Red Local LAN : ${url}`);
  }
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
