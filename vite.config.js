import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the built files can be dropped into any sub-directory
  // (GitHub Pages / itch.io / a static bucket) without extra configuration.
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: false,
  },
});
