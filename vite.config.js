import { defineConfig } from 'vite';
import { resolve } from 'path';

// Mirrors the production .htaccess pretty-URL rewrites so /works and /work/<id>
// behave the same in `vite dev` as they will on Hostinger.
function prettyUrlsMiddleware(req, res, next) {
  const url = req.url.split('?')[0];
  if (url === '/works' || url === '/works/') {
    req.url = '/works.html';
  } else if (/^\/work\/[A-Za-z0-9_-]+\/?$/.test(url)) {
    req.url = '/work.html';
  } else if (url === '/admin' || url === '/admin/') {
    req.url = '/admin/index.html';
  }
  next();
}

function prettyUrlsDev() {
  return {
    name: 'pretty-urls-dev',
    // `vite dev` and `vite preview` run separate middleware stacks (configureServer vs.
    // configurePreviewServer) — without both hooks, `vite preview` falls back to serving
    // index.html for unmatched non-slash paths like /admin instead of the admin page.
    configureServer(server) {
      server.middlewares.use(prettyUrlsMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(prettyUrlsMiddleware);
    },
  };
}

export default defineConfig({
  root: '.',
  base: '/',
  plugins: [prettyUrlsDev()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        works: resolve(__dirname, 'works.html'),
        work: resolve(__dirname, 'work.html'),
        admin: resolve(__dirname, 'admin/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
