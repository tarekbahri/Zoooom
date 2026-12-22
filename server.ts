import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LocalAdminStore,
  SlidingWindowRateLimiter,
  extractBearerToken,
} from './server/adminStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const adminStore = new LocalAdminStore({
  dataFilePath: path.resolve(__dirname, '.cdbpro-data', 'admin-state.json'),
  envPasscode: process.env.ADMIN_PASSCODE,
});

const unlockRateLimiter = new SlidingWindowRateLimiter(12, 60_000);
const feedbackRateLimiter = new SlidingWindowRateLimiter(20, 60_000);
const adminApiRateLimiter = new SlidingWindowRateLimiter(90, 60_000);

function getClientKey(req: Request): string {
  const ip = typeof req.ip === 'string' && req.ip.trim() ? req.ip.trim() : '';
  return ip || req.socket.remoteAddress || 'unknown';
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
}

function requireAdminSession(req: Request, res: Response): string | null {
  const token = extractBearerToken(req.headers.authorization);
  if (!token || !adminStore.verifySessionToken(token)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return null;
  }
  return token;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (err && typeof err === 'object' && 'status' in err) {
      const status = Number((err as { status?: unknown }).status) || 400;
      setNoStore(res);
      res.status(status).json({ ok: false, error: 'invalid_payload' });
      return;
    }
    next(err);
  });

  // Public non-sensitive app settings (announcement banner, maintenance flag, direct contact info)
  app.get('/api/app-settings', (_req, res) => {
    setNoStore(res);
    res.json({ ok: true, settings: adminStore.getSettings() });
  });

  // Public visitor feedback / note submission (rate-limited, write-only for visitors)
  app.post('/api/messages', (req, res) => {
    setNoStore(res);
    if (!feedbackRateLimiter.allow(`msg:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    const body = (req.body ?? {}) as {
      sender?: unknown;
      subject?: unknown;
      message?: unknown;
      category?: unknown;
    };
    const created = adminStore.createMessage({
      sender: body.sender,
      subject: body.subject,
      message: body.message,
      category: body.category,
    });
    if (!created.ok) {
      res.status(created.status).json({ ok: false, error: created.error });
      return;
    }
    res.status(201).json({ ok: true, id: created.item.id });
  });

  // Admin passcode status (boolean only — never leaks hashes or secrets)
  app.get('/api/admin/status', (req, res) => {
    setNoStore(res);
    const status = adminStore.getAuthStatus();
    const token = extractBearerToken(req.headers.authorization);
    const unlocked = token ? adminStore.verifySessionToken(token) : false;
    res.json({ ok: true, ...status, unlocked });
  });

  // One-time first-run passcode setup (locks permanently once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/admin/setup', (req, res) => {
    setNoStore(res);
    if (!unlockRateLimiter.allow(`setup:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    const body = (req.body ?? {}) as { passcode?: unknown };
    const result = adminStore.setupPasscode(body.passcode);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      source: result.source,
    });
  });

  // Verify owner passcode and issue short-lived in-memory Bearer token
  app.post('/api/admin/unlock', (req, res) => {
    setNoStore(res);
    if (!unlockRateLimiter.allow(`unlock:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    const body = (req.body ?? {}) as { passcode?: unknown };
    const result = adminStore.unlockWithPasscode(body.passcode);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      source: result.source,
    });
  });

  // Lock & revoke active owner session token
  app.post('/api/admin/lock', (req, res) => {
    setNoStore(res);
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      adminStore.revokeSessionToken(token);
    }
    res.json({ ok: true });
  });

  // --- Protected Owner Admin Routes ---
  app.post('/api/admin/change-passcode', (req, res) => {
    setNoStore(res);
    if (!unlockRateLimiter.allow(`chg:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    if (!requireAdminSession(req, res)) return;
    const body = (req.body ?? {}) as { currentPasscode?: unknown; nextPasscode?: unknown };
    const updated = adminStore.changePasscode({
      currentPasscode: body.currentPasscode,
      nextPasscode: body.nextPasscode,
    });
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/settings', (req, res) => {
    setNoStore(res);
    if (!adminApiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    if (!requireAdminSession(req, res)) return;
    const body = (req.body ?? {}) as {
      announcement?: unknown;
      maintenance_mode?: unknown;
      support_email?: unknown;
      support_whatsapp?: unknown;
    };
    const updated = adminStore.updateSettings({
      announcement: body.announcement,
      maintenance_mode: body.maintenance_mode,
      support_email: body.support_email,
      support_whatsapp: body.support_whatsapp,
    });
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true, settings: updated.settings });
  });

  app.get('/api/admin/messages', (req, res) => {
    setNoStore(res);
    if (!adminApiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    if (!requireAdminSession(req, res)) return;
    res.json({ ok: true, messages: adminStore.listMessages() });
  });

  app.patch('/api/admin/messages/:id', (req, res) => {
    setNoStore(res);
    if (!adminApiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    if (!requireAdminSession(req, res)) return;
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const body = (req.body ?? {}) as { status?: unknown };
    if (!id) {
      res.status(400).json({ ok: false, error: 'invalid_id' });
      return;
    }
    const updated = adminStore.updateMessageStatus(id, body.status);
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    res.json({ ok: true, item: updated.item });
  });

  app.delete('/api/admin/messages/:id', (req, res) => {
    setNoStore(res);
    if (!adminApiRateLimiter.allow(`admin:${getClientKey(req)}`)) {
      res.status(429).json({ ok: false, error: 'too_many_requests' });
      return;
    }
    if (!requireAdminSession(req, res)) return;
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!id) {
      res.status(400).json({ ok: false, error: 'invalid_id' });
      return;
    }
    const deleted = adminStore.deleteMessage(id);
    if (!deleted.ok) {
      res.status(deleted.status).json({ ok: false, error: deleted.error ?? 'delete_failed' });
      return;
    }
    res.json({ ok: true });
  });

  // Never serve unknown /api/* routes as index.html
  app.use('/api', (_req, res) => {
    setNoStore(res);
    res.status(404).json({ ok: false, error: 'not_found' });
  });

  // Serve promo screenshot kit (gallery HTML, PNGs, and ZIP archive) directly before SPA fallback
  const distPromoKitDir = path.resolve(__dirname, 'dist', 'promo-kit');
  const publicPromoKitDir = path.resolve(__dirname, 'public', 'promo-kit');
  const promoKitDir =
    IS_PROD && fs.existsSync(distPromoKitDir) ? distPromoKitDir : publicPromoKitDir;
  app.use(
    '/promo-kit',
    express.static(promoKitDir, {
      index: 'index.html',
      dotfiles: 'ignore',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.zip')) {
          res.setHeader('Content-Type', 'application/zip');
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="${path.basename(filePath)}"`
          );
        }
      },
    })
  );

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CDBPRO server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
