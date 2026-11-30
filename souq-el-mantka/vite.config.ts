import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base is overridden by `npm run build:pages` for GitHub Pages (/souq/)
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173, host: true },
  build: { chunkSizeWarningLimit: 900 },
});
