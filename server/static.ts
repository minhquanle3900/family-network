import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

/** Serves the built app (vite build output) after the API routes, for `npm start`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const serveApp = (app: Hono<any>, root: string) => {
  app.use('/*', serveStatic({
    root,
    onFound: (path, c) => {
      // Hashed bundles never change; the page and the service worker must be checked every time.
      c.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
  app.get('*', serveStatic({ path: join(root, 'index.html'), onFound: (_path, c) => { c.header('Cache-Control', 'no-cache'); } }));
};
