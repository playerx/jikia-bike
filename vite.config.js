import { defineConfig } from 'vite';

// The game is plain static files (import map + ES modules) in public/,
// so serve them as-is instead of letting Vite bundle them.
const serveIndex = {
  name: 'serve-public-index',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/' || req.url.startsWith('/?')) req.url = '/index.html' + req.url.slice(1);
      next();
    });
  },
};

export default defineConfig({
  plugins: [serveIndex],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
