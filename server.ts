import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { attachApiErrorHandler, createApiApp } from './server/app.ts';
import { logStartupEnvironmentDiagnostics } from './server/env.ts';
import { sweepExpiredReservations } from './server/storeService.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  logStartupEnvironmentDiagnostics();

  const app = createApiApp();

  // Periodic background sweep for abandoned online checkout stock reservations
  const sweepTimer = setInterval(() => {
    try {
      sweepExpiredReservations();
    } catch {
      // ignore transient sweep failure
    }
  }, 60_000);
  sweepTimer.unref();

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  attachApiErrorHandler(app);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GHOLAMIAN full-stack storefront listening on port ${PORT}`);
  });
}

startServer();
