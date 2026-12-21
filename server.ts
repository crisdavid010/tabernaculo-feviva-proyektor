/**
 * Proyektor_FeViva v4.0.2 — Servidor Express + WebSocket + SSE + Vite (Desarrollo / Full-Stack)
 * Expone el canal de espejo en red en vivo (/ws/live, /api/live/stream, /api/live/state, /api/network-info)
 * y sirve los catálogos maestros (rv1960.json, cancioneros_fe_viva.json) en el puerto 3000.
 */

import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import { createLiveHub, MAX_PAYLOAD_BYTES } from './server/liveHub.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION = '4.0.2';
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DIST_DIR = path.resolve(__dirname, 'dist');
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DATA_DIR = path.resolve(__dirname, 'datos_maestros');
const MASTER_JSON_FILES = new Set(['rv1960.json', 'cancioneros_fe_viva.json']);

function resolveConfinedFile(baseDir: string, relativePath: string): string | null {
  const cleanRel = relativePath.replace(/^\/+/, '');
  if (!cleanRel) return null;
  const candidate = path.resolve(baseDir, cleanRel);
  const boundary = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
  if (!candidate.startsWith(boundary)) return null;
  try {
    return fs.statSync(candidate).isFile() ? candidate : null;
  } catch {
    return null;
  }
}

function findMasterJson(urlPath: string): string | null {
  const baseName = path.basename(urlPath);
  const isKnown = MASTER_JSON_FILES.has(baseName);
  const isDatosRoute = urlPath.startsWith('/datos_maestros/') && baseName.endsWith('.json');
  if (!isKnown && !isDatosRoute) return null;

  for (const dir of [PUBLIC_DIR, DATA_DIR, DIST_DIR, __dirname]) {
    const found = resolveConfinedFile(dir, baseName);
    if (found) return found;
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const hub = createLiveHub();

  // Adjuntar WebSocket (/ws/live) al mismo servidor HTTP del puerto 3000
  hub.attachWebSocketServer(httpServer, WebSocketServer);

  app.disable('x-powered-by');
  app.use('/api/live/state', express.json({ limit: MAX_PAYLOAD_BYTES }));

  // Estado de salud del servidor
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      app: 'Proyektor_FeViva',
      version: APP_VERSION,
      wsEnabled: true,
      clients: hub.getViewerCount(),
    });
  });

  // Información de red local (IP LAN y enlaces /live, /stage, /lower-third)
  app.get('/api/network-info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getNetworkInfo(PORT));
  });

  // Snapshot inicial vía HTTP GET para nuevos clientes
  app.get('/api/live/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getSnapshotEnvelope());
  });

  // Publicación de estado desde la consola de operador (respaldo HTTP junto a WS)
  app.post('/api/live/state', (req, res) => {
    const result = hub.publishState(req.body);
    if (!result.ok) {
      const status = result.error === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  });

  // Stream en tiempo real Server-Sent Events (SSE) para clientes espejo
  app.get('/api/live/stream', (req, res) => {
    hub.handleSse(req, res);
  });

  // Catálogos maestros JSON (rv1960.json, cancioneros_fe_viva.json)
  app.get(['/rv1960.json', '/cancioneros_fe_viva.json', '/datos_maestros/:file'], (req, res, next) => {
    const found = findMasterJson(req.path);
    if (!found) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/json; charset=utf-8');
    res.sendFile(found);
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR, { index: false }));
    app.use(express.static(PUBLIC_DIR, { index: false }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    const net = hub.getNetworkInfo(PORT);
    console.log(`[Proyektor_FeViva v${APP_VERSION}] Consola: http://localhost:${PORT}`);
    console.log(`[Proyektor_FeViva v${APP_VERSION}] Espejo LAN: ${net.urls.live} | ${net.urls.stage} | ${net.urls.lowerThird}`);
  });
}

startServer().catch((err) => {
  console.error('[Proyektor_FeViva] Error iniciando servidor:', err);
  process.exit(1);
});
