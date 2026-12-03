import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIRECTORY } from './db.ts';
import { seedInitialCatalogIfEmpty } from './seed.ts';
import { adminRouter } from './routes/adminRoutes.ts';
import { authRouter } from './routes/authRoutes.ts';
import { storeRouter } from './routes/storeRoutes.ts';

export function createApiApp(): express.Express {
  seedInitialCatalogIfEmpty();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Safely serve uploaded product images with path confinement
  app.get('/uploads/:filename', (req, res) => {
    const requestedName = req.params.filename || '';
    if (!/^[a-zA-Z0-9._-]+$/.test(requestedName) || requestedName === '.' || requestedName === '..') {
      res.status(400).end();
      return;
    }
    const rawName = path.basename(requestedName);
    const resolvedPath = path.resolve(UPLOADS_DIRECTORY, rawName);
    if (!resolvedPath.startsWith(UPLOADS_DIRECTORY + path.sep)) {
      res.status(403).end();
      return;
    }
    if (!fs.existsSync(resolvedPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  });

  // Mount API endpoints
  app.use('/api/auth', authRouter);
  app.use('/api', storeRouter);
  app.use('/api/admin', adminRouter);

  return app;
}

export function attachApiErrorHandler(app: express.Express) {
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError) {
        res.status(400).json({ error: 'ساختار داده ارسالی معتبر نیست.' });
        return;
      }
      res.status(500).json({ error: 'خطای داخلی سرور رخ داد.' });
    }
  );
}
