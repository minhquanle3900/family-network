import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  server: {
    port: 3000,
    // Localhost only; run `npm run dev -- --host` to expose the dev server on the LAN deliberately.
    host: '127.0.0.1',
  },
  plugins: [react()],
  // Leaflet is only reached through a lazy import; pre-bundle it at startup so opening the
  // map the first time doesn't make Vite re-optimize and reload the page.
  optimizeDeps: {
    include: ['leaflet', 'react-leaflet'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep React Flow / dagre in their own cacheable chunk.
        manualChunks: {
          flow: ['reactflow', 'dagre'],
        },
      },
    },
  },
});
