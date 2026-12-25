/**
 * Proyektor_FeViva v4.0.2 — Servidor Express + WebSocket + SSE + Catálogos Maestros (Desarrollo)
 * Escucha en 0.0.0.0:3000 y expone:
 * - /ws/live (WebSocket bidireccional con snapshot inicial, comandos /remote y CATALOG_UPDATED)
 * - /api/catalog/meta, /api/catalog/biblia (GET/POST), /api/catalog/cancioneros (GET/POST)
 * - /api/live/state (GET/POST), /api/live/stream (SSE), /api/live/command (POST), /api/remote-config (GET/POST)
 * - /api/network-info, /api/health
 */

import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import {
  createCatalogStore,
  createLiveHub,
  MAX_CATALOG_BYTES,
  MAX_PAYLOAD_BYTES,
} from './server/liveHub.mjs';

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

  for (const dir of [DATA_DIR, PUBLIC_DIR, DIST_DIR, __dirname]) {
    const found = resolveConfinedFile(dir, baseName);
    if (found) return found;
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const catalogStore = createCatalogStore(__dirname);
  const hub = createLiveHub({ catalogStore });

  // Adjuntar WebSocket (/ws/live) en el puerto 3000
  hub.attachWebSocketServer(httpServer, WebSocketServer);

  app.disable('x-powered-by');
  app.use('/api/live', express.json({ limit: MAX_PAYLOAD_BYTES }));
  app.use('/api/remote-config', express.json({ limit: '64kb' }));
  app.use('/api/catalog', express.json({ limit: MAX_CATALOG_BYTES }));

  // Estado de salud
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      app: 'Proyektor_FeViva',
      version: APP_VERSION,
      wsEnabled: true,
      remoteControlEnabled: hub.getRemoteControlEnabled(),
      clients: hub.getViewerCount(),
      catalogMeta: catalogStore.getMeta(),
    });
  });

  // Información de red local (IP LAN, estado de catálogos y URLs /live, /stage, /lower-third, /remote)
  app.get('/api/network-info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getNetworkInfo(PORT));
  });

  // Configuración del interruptor "Permitir control remoto LAN"
  app.get('/api/remote-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, remoteControlEnabled: hub.getRemoteControlEnabled() });
  });

  app.post('/api/remote-config', (req, res) => {
    const enabled = Boolean(req.body?.remoteControlEnabled ?? req.body?.enabled);
    res.json(hub.setRemoteControlEnabled(enabled));
  });

  // Snapshot inicial vía HTTP GET
  app.get('/api/live/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(hub.getSnapshotEnvelope());
  });

  // Publicación de estado (y rundown opcional) desde consola PC
  app.post('/api/live/state', (req, res) => {
    const body = req.body;
    const statePayload = body && typeof body === 'object' && 'payload' in body ? body.payload : body;
    const result = hub.publishState(statePayload);
    if (!result.ok) {
      const status = result.error === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      res.status(status).json(result);
      return;
    }
    if (body && Array.isArray(body.rundown)) {
      hub.updateRundownSummary(body.rundown);
    }
    res.json(result);
  });

  // Respaldo HTTP para comandos desde /remote (cuando el cliente usa SSE en vez de WS)
  app.post('/api/live/command', (req, res) => {
    const result = hub.dispatchRemoteCommand(req.body, 'remote');
    if (!result.ok) {
      const status = result.error === 'REMOTE_CONTROL_DISABLED' ? 403 : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  });

  // Stream SSE en tiempo real
  app.get('/api/live/stream', (req, res) => {
    hub.handleSse(req, res);
  });

  // --- API DE CATÁLOGOS MAESTROS (datos_maestros/) ---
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
        const status = result.error === 'CATALOG_TOO_LARGE' ? 413 : 400;
        res.status(status).json(result);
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
        const status = result.error === 'CATALOG_TOO_LARGE' ? 413 : 400;
        res.status(status).json(result);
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
    console.log(
      `[Proyektor_FeViva v${APP_VERSION}] LAN: ${net.urls.live} | ${net.urls.stage} | ${net.urls.lowerThird} | ${net.urls.remote}`
    );
  });
}

startServer().catch((err) => {
  console.error('[Proyektor_FeViva] Error iniciando servidor:', err);
  process.exit(1);
});
