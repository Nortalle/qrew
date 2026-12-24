import { SessionLogic, type ViewState } from '@qrew/core';
import { FakeWorld, joinThrough, TEST_OFFER_PREFIX } from '@qrew/core/testing';
import { TestAppLogic } from '@qrew/test-app';
import { describe, expect, it } from 'vitest';
import { device } from './devices.ts';

describe('Create a session', () => {
  it('SC-01: The creator of a session is its first leader', async () => {
    // Given Ana has opened Qrew
    const world = new FakeWorld();
    const ana = new SessionLogic(
      world.device('Ana', 1).ports,
      [new TestAppLogic(1, 8)],
      TEST_OFFER_PREFIX,
    );
    let shown: ViewState | undefined;
    ana.subscribe({ changed: (state) => (shown = state) });

    // When Ana creates a session with an app that accepts from 1 to 8 participants
    ana.createSession('test-app');
    ana.setDisplayName('Ana');
    await world.settle();

    // Then Ana is the only participant of the session
    expect(shown?.participants).toEqual([
      { id: expect.any(String), displayName: 'Ana', connected: true, isLocal: true },
    ]);
    // And Ana is the leader
    const replica = ana.replica;
    expect(replica?.session.leader.compare(replica.self)).toBe(0);
    // And the app runs on Ana's device
    expect(shown?.screen).toBe('session');
    expect(shown?.appId).toBe('test-app');
    expect(shown?.appState).toEqual(new TestAppLogic(1, 8).initialState());
  });

  it('SC-02: An app waits for its minimum number of participants', async () => {
    // Given Ana has opened Qrew
    const app = new TestAppLogic(2, 4);
    const world = new FakeWorld();
    const ana = new SessionLogic(world.device('Ana', 1).ports, [app], TEST_OFFER_PREFIX);
    let shown: ViewState | undefined;
    ana.subscribe({ changed: (state) => (shown = state) });

    // When Ana creates a session with an app that accepts from 2 to 4 participants
    ana.createSession('test-app');
    ana.setDisplayName('Ana');
    await world.settle();

    // Then Ana's device shows that 1 more participant is needed
    expect(shown?.screen).toBe('session');
    const connected = shown?.participants.filter((participant) => participant.connected) ?? [];
    expect(app.minParticipants - connected.length).toBe(1);
    // And the app does not run yet
    expect(shown?.appState).toBeUndefined();
  });

  it('SC-03: An app starts once it has its minimum number of participants', async () => {
    // Given Ana has created a session with an app that accepts from 2 to 4 participants
    const world = new FakeWorld();
    const ana = device(world, 'Ana', 1, 2, 4);
    const ben = device(world, 'Ben', 2, 2, 4);
    ana.logic.createSession('test-app');
    ana.logic.setDisplayName('Ana');
    await world.settle();
    expect(ana.shown()).toMatchObject({ screen: 'session' });
    expect(ana.shown().appState).toBeUndefined();

    // When Ben joins the session
    await joinThrough(ana, ben, 'Ben');

    // Then the app runs on Ana's and Ben's devices
    const initial = new TestAppLogic(2, 4).initialState();
    expect(ana.shown()).toMatchObject({ screen: 'session', appId: 'test-app', appState: initial });
    expect(ben.shown()).toMatchObject({ screen: 'session', appId: 'test-app', appState: initial });
  });
});
