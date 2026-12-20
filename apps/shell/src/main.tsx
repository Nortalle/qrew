import { SessionLogic } from '@qrew/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CryptoRandom } from './adapters/crypto-random.ts';
import { IndexedDbStorage } from './adapters/indexed-db-storage.ts';
import { apps } from './apps.ts';
import { QrewApp } from './screens/qrew-app.tsx';
import { registerOfflineCache } from './service-worker/register.ts';
import './styles.css';

// Composition root: the only place that creates adapters (design, Components).
const logic = new SessionLogic(
  { random: new CryptoRandom(), storage: new IndexedDbStorage() },
  apps.map(({ contract }) => contract),
);

// The saved record first, so that the first screen is already in the saved language.
await logic.resumeAfterReload();
const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <QrewApp api={logic} apps={apps} />
    </StrictMode>,
  );
}

registerOfflineCache();
