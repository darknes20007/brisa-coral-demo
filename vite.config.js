import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createPosApiMiddleware } from './server/posApi.js';

function posApiPlugin() {
  const middleware = createPosApiMiddleware();
  return {
    name: 'brisa-coral-pos-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), posApiPlugin()],
  server: {
    host: true,
    allowedHosts: true,
  },
});
