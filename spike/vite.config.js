import fs from 'node:fs';
import { defineConfig } from 'vite';

// The certificate comes from certs.sh, mounted read-only into the container.
const dir = process.env.SPIKE_CERT_DIR;

export default defineConfig({
  // GitHub Pages serves the site under /qrew/.
  base: process.env.SPIKE_BASE ?? '/',
  server: {
    host: true,
    port: 8443,
    strictPort: true,
    https: dir
      ? { key: fs.readFileSync(`${dir}/server.key`), cert: fs.readFileSync(`${dir}/server.crt`) }
      : undefined,
  },
});
