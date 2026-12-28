import { defineConfig } from 'vite';

export default defineConfig({
  base: '/duel/',
  server: {
    port: 4173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
