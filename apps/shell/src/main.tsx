import { SessionLogic } from '@qrew/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { CryptoRandom } from './adapters/crypto-random.ts';
import { apps } from './apps.ts';
import { QrewApp } from './screens/qrew-app.tsx';
import './styles.css';

// Composition root: the only place that creates adapters (design, Components).
const logic = new SessionLogic(
  { random: new CryptoRandom() },
  apps.map(({ contract }) => contract),
);

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <QrewApp api={logic} apps={apps} />
    </StrictMode>,
  );
}

// The offline cache; a new version waits for the next start (ADR-0019, DR-09).
registerSW({ immediate: true });
