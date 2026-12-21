import { SessionLogic } from '@qrew/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  CameraScanner,
  CryptoRandom,
  IndexedDbStorage,
  offerPrefix,
  PageVisibility,
  ScreenWakeLock,
  SoundAndVibration,
  SystemClock,
  takeOffer,
  WebRtcTransport,
} from './adapters/index.ts';
import { apps } from './apps.ts';
import { QrewApp } from './screens/qrew-app.tsx';
import { registerOfflineCache } from './service-worker/register.ts';
import './styles.css';

// Composition root: the only place that creates adapters (design, Components).
const logic = new SessionLogic(
  {
    transport: new WebRtcTransport(),
    camera: new CameraScanner(),
    storage: new IndexedDbStorage(),
    wakeLock: new ScreenWakeLock(),
    visibility: new PageVisibility(),
    feedback: new SoundAndVibration(),
    clock: new SystemClock(),
    random: new CryptoRandom(),
  },
  apps.map(({ contract }) => contract),
  offerPrefix(import.meta.env.BASE_URL),
);

// The saved record first, so that the first screen is already in the saved language.
await logic.resumeAfterReload();
// An offer opened by the phone's camera app (SC-07).
const offer = takeOffer();
if (offer !== undefined) logic.joinFromOffer(offer);
const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <QrewApp api={logic} apps={apps} />
    </StrictMode>,
  );
}

registerOfflineCache();
