import { describe, expect, it } from 'vitest';
import { proposerName, TestAppLogic } from './index.ts';

const proposer = { id: 'AAAAAAAAAAAAAAAAAAAAAA', displayName: 'Ben', connected: true };

describe('TestAppLogic', () => {
  it('appends each action it applies to its list, in order', () => {
    const app = new TestAppLogic(1, 8);
    const once = app.apply(app.initialState(), { by: 'Ben' });
    expect(app.apply(once, 'second')).toEqual({ actions: [{ by: 'Ben' }, 'second'] });
  });

  it('refuses the actions it was given, and accepts any other', () => {
    const app = new TestAppLogic(1, 8, [{ refused: true }, 'no']);
    const state = app.initialState();
    expect(app.validate(state, { refused: true }, proposer)).toBe(false);
    expect(app.validate(state, 'no', proposer)).toBe(false);
    expect(app.validate(state, { refused: false }, proposer)).toBe(true);
    expect(new TestAppLogic(1, 8).validate(state, 'no', proposer)).toBe(true);
  });
});

describe('TestAppLogic, participant events', () => {
  it('SC-35: records each participant event it is told, its kind and its participant identifier, in order, its actions kept', () => {
    const app = new TestAppLogic(1, 8);
    const ana = { id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', connected: true };
    const joined = app.participantsChanged(app.apply(app.initialState(), 'first'), {
      kind: 'joined',
      participant: proposer,
      participants: [ana, proposer],
    });
    const left = app.participantsChanged(joined, {
      kind: 'left',
      participant: proposer,
      participants: [ana],
    });
    expect(left).toEqual({
      actions: ['first'],
      events: [
        { kind: 'joined', participant: proposer.id },
        { kind: 'left', participant: proposer.id },
      ],
    });
  });
});

describe('proposerName', () => {
  const ana = { id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', connected: true };

  it("SC-17: names an action's proposer by the participant's current display name", () => {
    expect(proposerName({ by: ana.id, name: 'Ana before' }, [ana])).toBe('Ana');
  });

  it('SC-29: names a proposer who left by the display name that the action carries', () => {
    expect(proposerName({ by: proposer.id, name: 'Ben' }, [ana])).toBe('Ben');
  });

  it('names no one for an action that carries no display name, never its JSON', () => {
    expect(proposerName({ by: proposer.id }, [ana])).toBeUndefined();
    expect(proposerName({ by: proposer.id, name: 7 }, [ana])).toBeUndefined();
    expect(proposerName('second', [ana])).toBeUndefined();
    expect(proposerName([ana.id], [ana])).toBeUndefined();
  });
});
