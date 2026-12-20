import { registerSW } from 'virtual:pwa-register';

/**
 * The offline cache: vite-plugin-pwa generates the service worker from the
 * shell's Vite configuration; once registered, it keeps Qrew's files on the
 * device, and a new version waits for the next start (ADR-0019, DR-09).
 */
export function registerOfflineCache(): void {
  registerSW({ immediate: true });
}
