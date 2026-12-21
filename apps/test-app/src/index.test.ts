import { describe, expect, it } from 'vitest';
import { TestAppLogic } from './index.ts';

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
