import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../testing/seeded-random.ts';
import { SessionLogic } from './session-logic.ts';
import type { ViewState } from './view-state.ts';

// A minimal app, defined here: no file under packages/ imports an app (ADR-0029).
const app: AppContract<Json> = {
  id: 'list',
  name: 'name',
  minParticipants: 1,
  maxParticipants: 8,
  messages: { en: { name: 'List' }, fr: { name: 'Liste' } },
  initialState: (participants) => ({ names: participants.map((p) => p.displayName) }),
};

function device(): { logic: SessionLogic; shown: () => ViewState | undefined } {
  const logic = new SessionLogic({ random: new SeededRandom(7) }, [app]);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return { logic, shown: () => shown };
}

describe('SessionLogic, creating a session', () => {
  it('shows the home screen first', () => {
    expect(device().shown()).toEqual({ screen: 'shell', participants: [] });
  });

  it('asks the creator for a display name once an app is chosen (I-03)', () => {
    const { logic, shown } = device();
    logic.createSession('list');
    expect(shown()?.screen).toBe('displayName');
    expect(logic.replica).toBeUndefined();
  });

  it('ignores an app that is not registered', () => {
    const { logic, shown } = device();
    logic.createSession('chess');
    expect(shown()?.screen).toBe('shell');
  });

  it('creates the session under the display name, with the app started', () => {
    const { logic, shown } = device();
    logic.createSession('list');
    logic.setDisplayName('  Ana ');
    expect(shown()).toMatchObject({
      screen: 'session',
      appId: 'list',
      appState: { names: ['Ana'] },
      participants: [{ displayName: 'Ana', connected: true, isLocal: true }],
    });
    expect(shown()?.participants[0]?.id).toMatch(/^[\w-]{22}$/);
  });

  it('gives a creator who chose no name a default one (I-03)', () => {
    const { logic, shown } = device();
    logic.createSession('list');
    logic.setDisplayName('');
    expect(shown()?.participants[0]?.displayName).toBe('Participant 1');
  });

  it('goes back to the home screen when the creator cancels', () => {
    const { logic, shown } = device();
    logic.createSession('list');
    logic.cancelHandshake();
    expect(shown()?.screen).toBe('shell');
    logic.setDisplayName('Ana');
    expect(logic.replica).toBeUndefined();
  });

  it('stops telling a listener that unsubscribed', () => {
    const logic = new SessionLogic({ random: new SeededRandom(7) }, [app]);
    const screens: string[] = [];
    const unsubscribe = logic.subscribe({ changed: (state) => screens.push(state.screen) });
    unsubscribe();
    logic.createSession('list');
    expect(screens).toEqual(['shell']);
  });
});
