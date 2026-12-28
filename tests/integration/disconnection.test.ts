import {
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LINK_OPEN_TIMEOUT,
  MAX_HISTORY,
  MAX_LOG,
  SILENCE_TIMEOUT,
} from '@qrew/core';
import {
  appliedActions,
  carryAgain,
  codeOf,
  codes,
  comeBack,
  comeBackLinked,
  cutOff,
  FakeWorld,
  follows,
  fragmentOf,
  joinThrough,
  listed,
  NAMES,
  read,
  split,
} from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { device, reload, testAppSession, typesReceived } from './devices.ts';

describe('Disconnection and return', () => {
  it('SC-22: the other participants are told that a participant is disconnected', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await cutOff(world, ben);
    for (const member of [ana, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', false],
        ['Chloe', true],
      ]);
      expect(member.shown().messages.at(-1)).toMatchObject({
        code: 'participantDisconnected',
        values: { name: 'Ben' },
      });
    }
  });

  it('SC-24: a disconnected participant resumes through a QR handshake with any participant: a link with every other member, the current app state, and the same display name everywhere', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await cutOff(world, ben);
    ana.logic.proposeAction('one');
    chloe.logic.proposeAction('two');
    await world.settle();
    await comeBackLinked(world, ben, chloe);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(follows(ben, ana)).toBe(true);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(false);
    expect(appliedActions(ben)).toEqual(['one', 'two']);
    expect(codes(ben)).toContain('connectedAgain');
    expect(codes(ben)).not.toContain('actionsDiscarded');
    for (const member of [ana, ben, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
    for (const member of [ana, chloe]) {
      expect(member.shown().messages.at(-1)).toMatchObject({
        code: 'participantBack',
        values: { name: 'Ben' },
      });
    }
    expect(chloe.shown().screen).toBe('session');
  });

  it('DR-03, SC-23: a participant cut off long enough to number `participant-disconnected` alone, as the leader of its group of one, keeps its pending proposal and has it applied once after its return, with no "actions discarded"', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3, 2);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    world.network.drop('Ben', 'Ana', ['ProposeAction']);
    world.network.drop('Ben', 'Chloe', ['ProposeAction']);
    ben.logic.proposeAction('kept');
    await world.settle();
    await cutOff(world, ben);
    world.network.restore('Ben');
    // Alone below the app's minimum, its group of one numbered no action.
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.session.log.map(({ kind }) => kind)).toContain(
      'participantDisconnected',
    );
    expect(ben.logic.replica?.pending?.payload).toBe('kept');
    await comeBackLinked(world, ben, ana);
    for (const member of [ana, ben, chloe]) expect(appliedActions(member)).toEqual(['kept']);
    expect(codes(ben)).not.toContain('actionsDiscarded');
    expect(ben.logic.replica?.pending).toBeUndefined();
  });

  it('SC-23, SC-24: in a session of two, both devices disconnected from each other, one shows its code through "Invite someone" in a full session and the other reads it: the reader comes back, keeps its place, both show the current app state, and the state ends on both devices', async () => {
    const world = new FakeWorld();
    const [ana, ben] = await testAppSession(world, 2, 1, 2);
    if (ana === undefined || ben === undefined) throw new Error('devices');
    ana.logic.proposeAction('before');
    await world.settle();
    await cutOff(world, ben);
    for (const member of [ana, ben]) expect(member.shown().disconnected).toBe(true);
    await comeBackLinked(world, ben, ana);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, ben]) {
      expect(member.shown().disconnected).toBe(false);
      expect(member.shown().screen).toBe('session');
      expect(codes(member)).toContain('connectedAgain');
      expect(appliedActions(member)).toEqual(['before']);
      expect(member.shown().participants.map(({ connected }) => connected)).toEqual([true, true]);
      expect(member.logic.replica?.session.members).toHaveLength(2);
    }
    expect(follows(ana, ben) || follows(ben, ana)).toBe(true);
    expect(follows(ana, ben) && follows(ben, ben)).toBe(follows(ana, ben));
  });

  it('SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader, the same list on every device, the returner last (three devices)', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    for (const action of ['one', 'two']) {
      await cutOff(world, ben);
      ana.logic.proposeAction(action);
      await world.settle();
      await comeBackLinked(world, ben, ana);
      await world.pass(JOIN_RETRY);
    }
    for (const member of [ana, ben, chloe]) {
      expect(member.shown().screen).toBe('session');
      expect(member.shown().disconnected).toBe(false);
      expect(follows(member, ana)).toBe(true);
      expect(appliedActions(member)).toEqual(['one', 'two']);
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
  });

  for (const [first, second] of [
    ['Ben', 'Ben'],
    ['Ben', 'Ana'],
    ['Ana', 'Ben'],
    ['Ana', 'Ana'],
  ] as const) {
    it(`SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader and the same list on every device (two devices, ${first} then ${second} reading the code)`, async () => {
      const world = new FakeWorld();
      const [ana, ben] = await testAppSession(world, 2, 1, 2);
      if (ana === undefined || ben === undefined) throw new Error('devices');
      const byName = { Ana: [ana, ben], Ben: [ben, ana] } as const;
      for (const [at, reader] of [first, second].entries()) {
        // An action before each disconnection, which every merge keeps.
        ana.logic.proposeAction(`action ${at}`);
        await world.settle();
        await cutOff(world, ben);
        const [returner, shower] = byName[reader];
        await comeBackLinked(world, returner, shower);
        await world.pass(JOIN_RETRY);
      }
      const leaders = [ana, ben].filter((member) => follows(member, member));
      expect(leaders).toHaveLength(1);
      for (const member of [ana, ben]) {
        expect(member.shown().screen).toBe('session');
        expect(member.shown().disconnected).toBe(false);
        expect(member.shown().participants.map(({ connected }) => connected)).toEqual([true, true]);
        expect(appliedActions(member)).toEqual(['action 0', 'action 1']);
      }
    });
  }

  it("SC-23, SC-24: with three devices, a returner whose kept leader's link closes before its `EpochStarted` and `Snapshot` arrive abandons the merge, then comes back through the third device's code", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await cutOff(world, ben);
    world.network.drop('Ana', 'Ben', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBackLinked(world, ben, ana);
    for (const link of world.network.openLinks('Ben')) ben.transport.close(link);
    world.network.restore('Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(true);
    expect(codes(ben).at(-1)).toBe('notLinkedAgain');
    await world.pass(SILENCE_TIMEOUT);
    await comeBackLinked(world, ben, chloe);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, ben, chloe]) {
      expect(member.shown().disconnected).toBe(false);
      expect(follows(member, ana)).toBe(true);
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
    expect(codes(ben)).toContain('connectedAgain');
  });

  it("SC-23, SC-24: a returner that receives the kept leader's `EpochStarted` but not its `Snapshot`, the kept leader then gone, abandons the merge at the kept leader's silence, before its election, starts an epoch of its own above the merge's and stays on `sc-23-disconnected`", async () => {
    const world = new FakeWorld();
    const [ana, ben] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined) throw new Error('devices');
    await cutOff(world, ben);
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    await comeBackLinked(world, ben, ana);
    const merge = ana.logic.replica?.session.epoch.number ?? 0;
    expect(follows(ben, ana)).toBe(true);
    world.network.silence('Ana');
    // Chloe too, whom Ben would otherwise meet as another group once he leads his own (SC-28).
    world.network.silence('Chloe');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(true);
    expect(codes(ben).at(-1)).toBe('notLinkedAgain');
    expect(codes(ben)).not.toContain('connectedAgain');
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.session.epoch.number).toBeGreaterThan(merge);
  });

  it("SC-23, SC-24: Ben and Chloe each alone, Chloe reads Ben's code, nothing of the merge reaches Ben and Chloe's link closes: Ben reads Ana's code at once, which abandons the decided merge, and Ana and Ben end with one leader, both connected and the same list", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await cutOff(world, ben);
    await cutOff(world, chloe);
    // Chloe's action alone keeps its branch against Ben's (D-15).
    chloe.logic.proposeAction('alone');
    await world.settle();
    world.network.drop('Chloe', 'Ben', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBackLinked(world, chloe, ben);
    expect(follows(ben, ben)).toBe(true);
    for (const link of world.network.openLinks('Chloe')) chloe.transport.close(link);
    world.network.restore('Chloe');
    await comeBackLinked(world, ben, ana);
    await world.pass(SILENCE_TIMEOUT + JOIN_RETRY + HEARTBEAT_INTERVAL);
    const leader = ana.logic.replica?.session.leader;
    expect(leader).toBeDefined();
    expect(ben.logic.replica?.session.leader.compare(leader ?? ben.logic.replica.self)).toBe(0);
    for (const member of [ana, ben]) {
      expect(member.shown().disconnected).toBe(false);
      expect(listed(member)).toEqual(listed(ana));
      expect(
        listed(member)
          .filter(([name]) => name !== 'Chloe')
          .map(([, connected]) => connected),
      ).toEqual([true, true]);
    }
    expect(codes(ben)).not.toContain('notLinkedAgain');
  });

  for (const way of ['Read a code', 'the camera app'] as const) {
    it(`SC-23, SC-24: a disconnected member of one session that reads the code of another session's participant (${way}) is refused with \`otherSession\`: it shows that failure, then \`sc-23-disconnected\` in its own session, its replica unchanged; the other session numbers nothing, and its participant's flow ends with \`newcomerLinkClosed\``, async () => {
      const world = new FakeWorld();
      const [, ben] = await testAppSession(world, 2);
      const dan = device(world, 'Dan', 4);
      if (ben === undefined) throw new Error('devices');
      dan.logic.createSession('test-app');
      dan.logic.setDisplayName('Dan');
      await world.settle();
      await cutOff(world, ben);
      const bens = ben.logic.replica;
      const dans = dan.logic.replica?.session.last;
      dan.logic.inviteSomeone();
      await world.settle();
      if (way === 'Read a code') {
        ben.logic.readACode();
        await world.settle();
        await read(world, ben, codeOf(dan));
      } else {
        ben.logic.joinFromOffer(fragmentOf(codeOf(dan)));
        await world.settle();
      }
      dan.logic.readACode();
      await read(world, dan, codeOf(ben));
      expect(ben.shown().screen).toBe('explained');
      expect(ben.shown().handshake?.failure).toBe('otherSession');
      expect(world.network.openLinks('Ben')).toHaveLength(0);
      expect(ben.logic.replica).toBe(bens);
      expect(dan.logic.replica?.session.last).toEqual(dans);
      expect(dan.logic.replica?.session.members).toHaveLength(1);
      expect(dan.shown().screen).toBe('session');
      expect(codes(dan).at(-1)).toBe('newcomerLinkClosed');
      ben.logic.cancelHandshake();
      await world.pass(JOIN_RETRY);
      expect(ben.shown().screen).toBe('session');
      expect(ben.shown().disconnected).toBe(true);
      expect(ben.logic.replica?.session.id).toEqual(bens?.session.id);
    });
  }

  it('SC-24: after the comeback the returner has a link with every other member, a pair whose forwarded handshake ended relayed before included', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = NAMES.slice(0, 3).map((name, at) => device(world, name, at + 1));
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    ana.logic.createSession('test-app');
    ana.logic.setDisplayName('Ana');
    await world.settle();
    await joinThrough(ana, ben, 'Ben');
    // Ben's forwarded handshake with Chloe never opens its link: it ends relayed (SC-09).
    world.network.holdInChecks('Ben');
    await joinThrough(ana, chloe, 'Chloe');
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    world.network.stopHolding('Ben');
    await cutOff(world, ben);
    await comeBackLinked(world, ben, ana);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    expect(world.network.openLinks('Chloe')).toHaveLength(2);
  });
});

describe('A member numbered disconnected that never left', () => {
  const cases = [2, 3].flatMap((count) =>
    [100, 500, 1000, 2500].flatMap((extra) =>
      [0, 370].map((phase) => [count, extra, phase] as const),
    ),
  );

  it.each(cases)(
    'SC-22, SC-23, SC-24: %i devices, minimum 2, a member silent on open links for `SILENCE_TIMEOUT` + %i ms, at heartbeat phase %i ms, is numbered disconnected while it keeps following, then listed connected on every device within 10 s, the app running again (P-NEVERLEFT-02)',
    async (count, extra, phase) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, count, 2);
      const [ana, ben] = devices;
      if (ana === undefined || ben === undefined) throw new Error('devices');
      await world.pass(phase);
      for (const other of devices)
        if (other !== ben) world.network.drop('Ben', other.transport.name);
      await world.pass(SILENCE_TIMEOUT + extra);
      world.network.restore('Ben');
      const status = (member: typeof ana) => listed(member).find(([name]) => name === 'Ben')?.[1];
      let disconnectedOnce = false;
      let elapsed = 0;
      for (; elapsed <= 10_000; elapsed += 100) {
        if (status(ana) === false) disconnectedOnce = true;
        if (devices.every((member) => status(member) === true) && elapsed > 0) break;
        await world.pass(100);
      }
      expect(follows(ben, ana)).toBe(true);
      expect(elapsed).toBeLessThanOrEqual(10_000);
      for (const member of devices) {
        expect(status(member)).toBe(true);
        expect(member.logic.replica?.session.isPaused()).toBe(false);
        expect(member.logic.replica?.session.leader).toEqual(ana.logic.replica?.self);
      }
      expect(disconnectedOnce || codes(ana).includes('participantDisconnected')).toBe(true);
    },
  );

  it("SC-22, SC-24: the member readmitted at its `Heartbeat` with a gap in its log, the entries it missed meanwhile actions of the others: its resync repairs it, no `actionsLost` told, and it ends listed connected with the leader's log (P-NEVERLEFT-05)", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 3, 2);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    world.network.drop('Ben', 'Ana');
    world.network.drop('Ben', 'Chloe');
    world.network.drop('Ana', 'Ben', ['Entry']);
    world.network.drop('Chloe', 'Ben', ['Entry']);
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    chloe.logic.proposeAction('meanwhile');
    await world.settle();
    world.network.restore('Ben');
    await world.pass(3 * HEARTBEAT_INTERVAL);
    for (const member of devices) {
      expect(listed(member).find(([name]) => name === 'Ben')?.[1]).toBe(true);
      expect(appliedActions(member)).toEqual(['meanwhile']);
      expect(member.logic.replica?.session.last).toEqual(ana.logic.replica?.session.last);
    }
    expect(follows(ben, ana)).toBe(true);
    expect(codes(ben)).not.toContain('actionsLost');
  });

  it.each([
    ['Ben', 'actionsDiscarded'],
    ['Ana', undefined],
  ] as const)(
    "SC-22, SC-24, SC-28: the member readmitted at its `Heartbeat` with a log that diverged: hidden, Ben followed the kept leader's `EpochStarted` at once, its merge `Snapshot` lost, then was numbered disconnected while it kept following; its resync repairs it, the kept leader's `Snapshot` adopted as its merge's, an action by %s replaced telling %s, and it ends listed connected with the leader's log (P-NEVERLEFT-05, P-REPEAT-03)",
    async (proposer, told) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 4, 2);
      const [ana, ben, chloe, dan] = devices;
      if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
        throw new Error('devices');
      }
      split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
      await world.pass(10_000);
      (proposer === 'Ben' ? ben : ana).logic.proposeAction(`by ${proposer}`);
      await world.pass(500);
      dan.logic.proposeAction('by Dan');
      await world.pass(500);
      // The groups meet, Chloe's branch kept; Ben, hidden, follows her EpochStarted at once.
      ben.visibility.hide();
      carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
      // The merge Snapshot never reaches Ben, nor his ResyncRequest the others.
      for (const other of ['Ana', 'Chloe', 'Dan']) {
        world.network.drop('Ben', other, ['ResyncRequest']);
        world.network.drop(other, 'Ben', ['Snapshot']);
      }
      await world.pass(4 * HEARTBEAT_INTERVAL);
      expect(follows(ben, chloe)).toBe(true);
      expect(appliedActions(ben)).toEqual([`by ${proposer}`]);
      ben.visibility.show();
      await world.pass(HEARTBEAT_INTERVAL);
      // Then nothing of Ben's reaches the others: Chloe numbers him disconnected, which drops his record.
      for (const other of ['Ana', 'Chloe', 'Dan']) world.network.drop('Ben', other);
      await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
      expect(listed(chloe).find(([name]) => name === 'Ben')?.[1]).toBe(false);
      expect(follows(ben, chloe)).toBe(true);
      world.network.restore('Ben');
      // Readmitted at his Heartbeat; his JOIN_RETRY ResyncRequest gets the Snapshot.
      await world.pass(JOIN_RETRY + 2 * HEARTBEAT_INTERVAL);
      for (const member of devices) {
        expect(listed(member).find(([name]) => name === 'Ben')?.[1]).toBe(true);
        expect(appliedActions(member)).toEqual(['by Dan']);
        expect(member.logic.replica?.session.last).toEqual(chloe.logic.replica?.session.last);
      }
      expect(follows(ben, chloe)).toBe(true);
      const lost = codes(ben).filter(
        (code) => code === 'actionsDiscarded' || code === 'actionsLost',
      );
      expect(lost).toEqual(told === undefined ? [] : [told]);
    },
  );
});

describe('A leader that reloads its page', () => {
  const cases = [2, 3].flatMap((count) =>
    [500, 2000, 3500].flatMap((delay) =>
      (['reloaded', 'other'] as const).map((reader) => [count, delay, reader] as const),
    ),
  );

  it.each(cases)(
    'SC-25, K5: %i devices, minimum 2, the leader reloads its page and a code is read %i ms later by the %s device: within 11 s of the code read, one session, every device connected and showing the app state of the group that stayed, with the action proposed after the reload (P-RESUME-04, P-FILTER-03)',
    async (count, delay, reader) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, count, 2);
      const [ana, ben] = devices;
      if (ana === undefined || ben === undefined) throw new Error('devices');
      ana.logic.proposeAction('before');
      ben.logic.proposeAction('also');
      await world.settle();
      const back = reload(world, ana, 'Ana', 31);
      await back.logic.resumeAfterReload();
      // Proposed while Ana's links are closed: her refusal, from her epoch above Ben's, keeps it pending.
      ben.logic.proposeAction('stayed');
      await world.pass(delay);
      if (reader === 'reloaded') await comeBack(world, back, ben);
      else await comeBack(world, ben, back);
      const all = [back, ...devices.slice(1)];
      const state = (member: typeof ana) => {
        const session = member.logic.replica?.session;
        return {
          leader: all.find((one) => {
            const self = one.logic.replica?.self;
            return self !== undefined && session?.leader.equals(self) === true;
          })?.transport.name,
          epoch: session?.epoch.number,
          connected: listed(member).filter(([, on]) => on === true).length,
          screen: member.shown().screen,
        };
      };
      const converged = () =>
        all.every((member) => {
          const one = state(member);
          const first = state(back);
          return (
            one.leader === first.leader &&
            one.epoch === first.epoch &&
            one.connected === count &&
            one.screen === 'session'
          );
        });
      let elapsed = 0;
      for (; elapsed <= 11_000 && !converged(); elapsed += 100) await world.pass(100);
      expect({ elapsed: elapsed <= 11_000, states: all.map(state) }).toEqual({
        elapsed: true,
        states: all.map(() => ({ ...state(back), connected: count, screen: 'session' })),
      });
      for (const member of all) {
        expect(listed(member)).toHaveLength(count);
        expect(appliedActions(member)).toEqual(['before', 'also', 'stayed']);
      }
    },
  );
});

describe('Page reload', () => {
  it('SC-25, K5: two devices, minimum 2, the one that does not lead reloads its page and comes back through a code 40 times, MAX_LOG + 6 actions numbered in one round: each return ends with one session, both connected, the app running, the history at most MAX_HISTORY and the log at most MAX_LOG on both, both bounds reached, the saved record resumable (P-LOG-05, P-LOG-03)', async () => {
    const world = new FakeWorld();
    const [first, second] = await testAppSession(world, 2, 2);
    if (first === undefined || second === undefined) throw new Error('devices');
    let devices = [first, second];
    let longestLog = 0;
    let longestHistory = 0;
    for (let round = 1; round <= 40; round += 1) {
      const leader = devices.find((member) => follows(member, member));
      const other = devices.find((member) => member !== leader);
      if (leader === undefined || other === undefined) throw new Error(`round ${round}: a leader`);
      const actions = round === 10 ? MAX_LOG + 6 : 5;
      for (let action = 0; action < actions; action += 1) {
        leader.logic.proposeAction(`${round}.${action}`);
      }
      await world.settle();
      const self = other.logic.replica?.self;
      // The one that does not lead reloads; a leader's own reload: A leader that reloads its page.
      const back = reload(world, other, other.transport.name, 100 + round);
      await back.logic.resumeAfterReload();
      expect(back.logic.replica?.self).toEqual(self);
      await comeBackLinked(world, back, leader);
      await world.pass(2 * HEARTBEAT_INTERVAL);
      devices = [leader, back];
      for (const member of devices) {
        const session = member.logic.replica?.session;
        const where = `round ${round}, ${member.transport.name}`;
        longestLog = Math.max(longestLog, session?.log.length ?? 0);
        longestHistory = Math.max(longestHistory, session?.history.length ?? 0);
        const names = listed(member).toSorted((one, two) =>
          String(one[0]).localeCompare(String(two[0])),
        );
        expect({
          where,
          leader: session?.leader,
          epoch: session?.epoch,
          names,
          started: session?.started,
          logWithin: (session?.log.length ?? 0) <= MAX_LOG,
          historyWithin: (session?.history.length ?? 0) <= MAX_HISTORY,
        }).toEqual({
          where,
          leader: leader.logic.replica?.session.leader,
          epoch: leader.logic.replica?.session.epoch,
          names: [
            ['Ana', true],
            ['Ben', true],
          ],
          started: true,
          logWithin: true,
          historyWithin: true,
        });
      }
    }
    expect([longestLog, longestHistory]).toEqual([MAX_LOG, MAX_HISTORY]);
  });

  it.each([
    ['at most 256', 0],
    ['more than 256', 257],
  ])(
    'SC-25: the messages a participant sends after its page reload reach the others, having sent %s before',
    async (_, beats) => {
      const world = new FakeWorld();
      const [ana, before, chloe] = await testAppSession(world, 3);
      if (ana === undefined || before === undefined || chloe === undefined)
        throw new Error('devices');
      // Ben's heartbeats: one each HEARTBEAT_INTERVAL.
      await world.pass(beats * HEARTBEAT_INTERVAL);
      const ben = reload(world, before, 'Ben', 21);
      await ben.logic.resumeAfterReload();
      expect(ben.shown().disconnected).toBe(true);
      await comeBackLinked(world, ben, ana);
      ben.logic.proposeAction('after');
      await world.settle();
      await world.pass(2 * SILENCE_TIMEOUT);
      for (const member of [ana, ben, chloe]) {
        expect(appliedActions(member)).toEqual(['after']);
        expect(listed(member)).toEqual([
          ['Ana', true],
          ['Chloe', true],
          ['Ben', true],
        ]);
      }
      expect(ben.logic.replica?.self).toEqual(before.logic.replica?.self);
      expect(follows(ben, ana)).toBe(true);
    },
  );

  it('DR-03, SC-25: a participant whose page reloads with a pending proposal keeps it and has it applied once after its return, with no "actions discarded"', async () => {
    const world = new FakeWorld();
    const [ana, before, chloe] = await testAppSession(world, 3, 2);
    if (ana === undefined || before === undefined || chloe === undefined)
      throw new Error('devices');
    world.network.drop('Ben', 'Ana', ['ProposeAction']);
    world.network.drop('Ben', 'Chloe', ['ProposeAction']);
    before.logic.proposeAction('kept');
    await world.settle();
    const ben = reload(world, before, 'Ben', 21);
    world.network.restore('Ben');
    await ben.logic.resumeAfterReload();
    // Alone below the app's minimum, its group of one numbers no action.
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.pending?.payload).toBe('kept');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    await comeBackLinked(world, ben, ana);
    await world.pass(HEARTBEAT_INTERVAL);
    for (const member of [ana, ben, chloe]) expect(appliedActions(member)).toEqual(['kept']);
    expect(codes(ben)).not.toContain('actionsDiscarded');
    expect(ben.logic.replica?.pending).toBeUndefined();
  });

  it('SC-25, K5: a participant whose page reloads comes back through a follower, not the leader: one session, every member listed connected, the app state and its display name the same everywhere', async () => {
    const world = new FakeWorld();
    const [ana, before, chloe] = await testAppSession(world, 3);
    if (ana === undefined || before === undefined || chloe === undefined)
      throw new Error('devices');
    ana.logic.proposeAction('one');
    await world.settle();
    const ben = reload(world, before, 'Ben', 31);
    await ben.logic.resumeAfterReload();
    chloe.logic.proposeAction('two');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    await comeBackLinked(world, ben, chloe);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, ben, chloe]) {
      expect(member.shown().disconnected).toBe(false);
      expect(follows(member, ana)).toBe(true);
      expect(appliedActions(member)).toEqual(['one', 'two']);
      // The returner is listed last, as after any return (D-15, mergeAdmission).
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
    expect(codes(ben)).not.toContain('actionsDiscarded');
  });

  it('DR-10: a record that cannot be loaded after a reload counts as no saved session: the device joins as a newcomer, and the others keep its participant disconnected', async () => {
    const world = new FakeWorld();
    const [ana, before, chloe] = await testAppSession(world, 3);
    if (ana === undefined || before === undefined || chloe === undefined)
      throw new Error('devices');
    const ben = reload(world, before, 'Ben', 21);
    vi.spyOn(ben.ports.storage, 'load').mockRejectedValue(new Error('blocked'));
    await ben.logic.resumeAfterReload();
    expect(ben.shown().screen).toBe('shell');
    expect(ben.logic.replica).toBeUndefined();
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    for (const member of [ana, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', false],
        ['Chloe', true],
      ]);
    }
    await joinThrough(chloe, ben, 'Ben');
    expect(ben.logic.replica?.self).not.toEqual(before.logic.replica?.self);
    // A new participant: the one before the reload keeps its place, disconnected.
    expect(listed(ana)).toHaveLength(4);
    expect(listed(ana)[1]).toEqual(['Ben', false]);
  });
});

describe('A member far behind its leader', () => {
  it.each([
    ['`MAX_LOG`', 'Entries', 1, MAX_LOG],
    ['`MAX_LOG` + 1', 'Snapshot', 1, MAX_LOG + 1],
  ])(
    "SC-22, SC-24: Ben gets no entry of Ana's or Chloe's while Chloe numbers actions and his own goes to Ana, until he is %s entries behind Ana; then his `ResyncRequest` brings him `%s` from Ana, not the other kind, and within %i × `HEARTBEAT_INTERVAL` he holds Ana's log, his own action applied once, told no `actionsLost` (P-LOG-04, P-LOG-05, F1)",
    async (_behind, kind, beats, gap) => {
      const world = new FakeWorld();
      const [ana, ben, chloe] = await testAppSession(world, 3);
      if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
      for (const from of ['Ana', 'Chloe'])
        world.network.drop(from, 'Ben', ['Entry', 'Entries', 'Snapshot']);
      const fromAna = typesReceived(ben, ana);
      ben.logic.proposeAction({ by: 'Ben' });
      await world.settle();
      const lastOf = (member: typeof ana) => member.logic.replica?.session.last.n ?? 0;
      for (let at = 0; lastOf(ana) - lastOf(ben) < gap; at += 1) {
        expect(at).toBeLessThan(MAX_LOG + 2);
        chloe.logic.proposeAction({ n: at });
        await world.settle();
      }
      expect(lastOf(ana) - lastOf(ben)).toBe(gap);
      for (const from of ['Ana', 'Chloe']) world.network.carryAgain(from, 'Ben');
      await world.pass(beats * HEARTBEAT_INTERVAL);
      const repairs = fromAna().filter((type) => type === 'Entries' || type === 'Snapshot');
      expect(new Set(repairs)).toEqual(new Set([kind]));
      expect(ben.logic.replica?.session.last).toEqual(ana.logic.replica?.session.last);
      const actions = appliedActions(ben);
      expect(appliedActions(ana)).toEqual(actions);
      expect(
        Array.isArray(actions)
          ? actions.filter((one) => JSON.stringify(one) === '{"by":"Ben"}')
          : [],
      ).toHaveLength(1);
      expect(codes(ben)).not.toContain('actionsLost');
    },
  );
});
