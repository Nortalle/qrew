import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

/** The real link's test page: built beside the shipped build, never deployed (ADR-0016). */
export default defineConfig({
  root,
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    rollupOptions: { input: { 'real-link': resolve(root, 'real-link.html') } },
  },
});
