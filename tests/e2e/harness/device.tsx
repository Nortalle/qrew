import { SessionLogic } from '@qrew/core';
import { offerPrefix, takeOffer } from '@qrew/shell/adapters';
import { registered } from '@qrew/shell/apps';
import { QrewApp } from '@qrew/shell/screens';
import '@qrew/shell/styles.css';
import { TestAppLogic } from '@qrew/test-app';
import { testAppView } from '@qrew/test-app/view';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Test composition root: the shell's screens with the session logic, every port
// on the parent page's fakes, and the harness's own app registry.
const devices = window.parent.qrewDevices;
const name = new URLSearchParams(location.search).get('name') ?? '';
const { minParticipants, maxParticipants } = devices.setup(name);
const apps = [registered(new TestAppLogic(minParticipants, maxParticipants), testAppView)];
const logic = new SessionLogic(
  devices.ports(name),
  apps.map(({ contract }) => contract),
  offerPrefix('/'),
);

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

devices.register(name, () => {
  const replica = logic.replica;
  if (replica === undefined) return { participants: [] };
  return {
    self: hex(replica.self.bytes),
    leader: hex(replica.session.leader.bytes),
    participants: replica.session.members.map((member) => ({
      id: hex(member.id.bytes),
      displayName: member.displayName.text,
    })),
  };
});

// The saved record first, so that the first screen is already in the saved language.
await logic.resumeAfterReload();
// An offer opened in this frame stands for the phone's camera app (SC-07).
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
