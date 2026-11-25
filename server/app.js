import express from 'express';
import { fileURLToPath } from 'node:url';
import { authenticate, login } from './auth.js';
import { imageFiles } from './image-files.js';
import { memoRoutes } from './memos.js';
import { adminRoutes } from './admin.js';
import { profileRoutes } from './profile.js';
import { avatarStorage } from './avatar-storage.js';

export function createApp(db, key, storageDirectory = fileURLToPath(new URL('../tmp/storage/', import.meta.url))) {
  const app = express();
  const storage = avatarStorage(db, storageDirectory);
  const memoFiles = imageFiles(storageDirectory, 'memo', '/api/memos/images/');
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const started = performance.now();
    const path = req.path;
    res.once('finish', () => {
      const elapsed = (performance.now() - started).toFixed(1);
      console.info(`${new Date().toISOString()} ${req.method} ${path} ${res.statusCode} ${elapsed}ms`);
    });
    next();
  });
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const json = express.json({ limit: '64kb' });
  app.post('/api/login', json, login(db, key));
  app.use('/api', authenticate(db, key));
  app.get('/api/avatars/:filename', storage.serve);
  app.use('/api/profile', profileRoutes(db, storage));
  app.use('/api/memos', express.json({ limit: '3mb' }), memoRoutes(db, storageDirectory, memoFiles));
  app.use('/api/admin', adminRoutes(db, storage, memoFiles));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API が見つかりません。' }));
  const clientRoot = fileURLToPath(new URL('../client/dist/', import.meta.url));
  app.use(express.static(clientRoot));
  app.get(['/login', '/memos', '/admin', '/admin/attachments', '/admin/attachments/:key', '/profile'], (_req, res) => res.sendFile('index.html', { root: clientRoot }));
  app.use((error, _req, res, _next) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status < 500 ? 'リクエストの形式を確認してください。' : '処理に失敗しました。' });
  });
  return app;
}
