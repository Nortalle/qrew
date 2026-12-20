import { SessionLogic, type ViewState } from '@qrew/core';
import { MemoryStorage, SeededRandom } from '@qrew/core/testing';
import { TestAppLogic } from '@qrew/test-app';
import { describe, expect, it } from 'vitest';

describe('Create a session', () => {
  it('SC-01: The creator of a session is its first leader', () => {
    // Given Ana has opened Qrew
    const ana = new SessionLogic({ random: new SeededRandom(1), storage: new MemoryStorage() }, [
      new TestAppLogic(1, 8),
    ]);
    let shown: ViewState | undefined;
    ana.subscribe({ changed: (state) => (shown = state) });

    // When Ana creates a session with an app that accepts from 1 to 8 participants
    ana.createSession('test-app');
    ana.setDisplayName('Ana');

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

  it('SC-02: An app waits for its minimum number of participants', () => {
    // Given Ana has opened Qrew
    const app = new TestAppLogic(2, 4);
    const ana = new SessionLogic({ random: new SeededRandom(1), storage: new MemoryStorage() }, [
      app,
    ]);
    let shown: ViewState | undefined;
    ana.subscribe({ changed: (state) => (shown = state) });

    // When Ana creates a session with an app that accepts from 2 to 4 participants
    ana.createSession('test-app');
    ana.setDisplayName('Ana');

    // Then Ana's device shows that 1 more participant is needed
    expect(shown?.screen).toBe('session');
    const connected = shown?.participants.filter((participant) => participant.connected) ?? [];
    expect(app.minParticipants - connected.length).toBe(1);
    // And the app does not run yet
    expect(shown?.appState).toBeUndefined();
  });
});
