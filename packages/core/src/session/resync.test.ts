import { describe, expect, it } from 'vitest';
import type { Entry } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { HEARTBEAT_INTERVAL, JOIN_RETRY, SILENCE_TIMEOUT } from '../protocol/constants.ts';
import { sessionOf, type TestDevice } from '../testing/test-device.ts';
import { arrives, leading, sentBy } from '../testing/envelopes.ts';
import { entriesAfter, fail, follows, idOf } from '../testing/session-queries.ts';
import { comeBack, cutOff, sessionWith } from '../testing/scenarios.ts';

const lastOf = (device: TestDevice) =>
  device.logic.replica?.session.last ?? fail('expected a replica');

/** Ben's own action, numbered at n with this entry epoch, which Ana's log does not hold. */
function bensAction(ben: TestDevice, n: number, leader: TestDevice): Entry {
  const action = { proposer: idOf(ben), counter: 99, payload: 'lost' };
  const entryEpoch = new EntryEpoch(Epoch.FIRST, idOf(leader));
  return { n, entryEpoch, previous: lastOf(ben).entryEpoch, kind: 'action', action };
}

describe('SessionLogic, a follower whose log is repaired', () => {
  it("SC-22: a follower that misses entries keeps the later ones aside and sends `ResyncRequest`, one at a time; the leader answers with `Entries`, the next page, when its log holds the follower's last entry, and the follower applies them, then the entries kept aside", async () => {
    const { world, ana, ben } = await sessionWith(3);
    const before = lastOf(ben).n;
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('lost');
    await world.settle();
    world.network.restore('Ana');
    const requests = sentBy(ben, 'ResyncRequest');
    const answers = sentBy(ana, 'Entries');
    ana.logic.proposeAction('second');
    ana.logic.proposeAction('third');
    await world.settle();
    expect(requests().map(({ body }) => body['lastSequence'])).toEqual([before]);
    expect(answers()).toHaveLength(1);
    expect(entriesAfter(ben, before)).toEqual(['lost', 'second', 'third']);
  });

  it('SC-22: `Entries` that leave the follower behind lead to another `ResyncRequest`, until the gap is filled', async () => {
    const { world, ana, ben } = await sessionWith(3);
    const before = lastOf(ben).n;
    world.network.drop('Ana', 'Ben', ['Entry']);
    for (let k = 1; k <= 20; k += 1) ana.logic.proposeAction(k);
    await world.settle();
    world.network.restore('Ana');
    const requests = sentBy(ben, 'ResyncRequest');
    ana.logic.proposeAction('after');
    await world.settle();
    expect(requests().map(({ body }) => body['lastSequence'])).toEqual([before, before + 16]);
    expect(lastOf(ben)).toEqual(lastOf(ana));
    expect(entriesAfter(ben, before)).toEqual(entriesAfter(ana, before));
  });

  it("SC-22: `Entries` that leave the follower behind the last entry of its leader's latest `Heartbeat` lead to another `ResyncRequest` at once, with no entry kept aside, so it catches up page after page within one `HEARTBEAT_INTERVAL`", async () => {
    const { world, ana, ben } = await sessionWith(3);
    const before = lastOf(ben).n;
    world.network.drop('Ana', 'Ben', ['Entry', 'Heartbeat']);
    for (let k = 1; k <= 40; k += 1) ana.logic.proposeAction(k);
    await world.settle();
    world.network.restore('Ana');
    const requests = sentBy(ben, 'ResyncRequest');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(requests().map(({ body }) => body['lastSequence'])).toEqual([
      before,
      before + 16,
      before + 32,
    ]);
    expect(lastOf(ben)).toEqual(lastOf(ana));
  });

  it("SC-22: the last entry that a former leader's `Heartbeat` showed does not count once another leader leads: a gap left by the new leader's `Entry` lost brings one `ResyncRequest`, whose `Entries` end it", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    world.network.drop('Ben', 'Ana', ['ResyncRequest']);
    for (const follower of [ben, chloe]) {
      const beat = leading(ana);
      if (beat.t !== 'Heartbeat') fail('expected a Heartbeat');
      const body = { ...beat.body, lastSequence: beat.body.lastSequence + 50 };
      arrives(world, follower, ana, Epoch.FIRST, { ...beat, body });
    }
    world.network.drop('Chloe', 'Ben', ['Heartbeat']);
    world.network.drop('Ben', 'Chloe', ['Heartbeat']);
    for (const link of world.network.openLinks('Ana')) ana.transport.close(link);
    for (let waited = 0; !follows(ben, chloe) && !follows(chloe, ben); waited += 500) {
      expect(waited).toBeLessThan(10_000);
      await world.pass(500);
    }
    const [leader, follower] = follows(ben, chloe) ? [chloe, ben] : [ben, chloe];
    const [l, f] = [leader.transport.name, follower.transport.name];
    world.network.drop(l, f, ['Entry']);
    leader.logic.proposeAction('a');
    leader.logic.proposeAction('b');
    await world.settle();
    world.network.carryAgain(l, f);
    world.network.drop(l, f, ['Heartbeat']);
    world.network.drop(f, l, ['Heartbeat']);
    const requests = sentBy(follower, 'ResyncRequest');
    leader.logic.proposeAction('c');
    await world.settle();
    expect(lastOf(follower)).toEqual(lastOf(leader));
    expect(requests()).toHaveLength(1);
  });

  it("SC-22: a leader's `Heartbeat` beyond the follower's last entry sends `ResyncRequest`, again on the next one while no answer comes", async () => {
    const { world, ana, ben } = await sessionWith(3);
    const before = lastOf(ben).n;
    world.network.drop('Ana', 'Ben', ['Entry']);
    world.network.drop('Ben', 'Ana', ['ResyncRequest']);
    ana.logic.proposeAction('lost');
    await world.settle();
    const requests = sentBy(ben, 'ResyncRequest');
    await world.pass(HEARTBEAT_INTERVAL * 2);
    expect(requests().length).toBeGreaterThanOrEqual(2);
    world.network.restore('Ben');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(entriesAfter(ben, before)).toEqual(['lost']);
  });

  it('DR-03: an entry already applied with another entry epoch sends `ResyncRequest`, which the leader answers with a `Snapshot`; the follower adopts it, dropping the kept proposals that it shows numbered', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben).n;
    // Ben's log went another way at the next number, as if Chloe had numbered it.
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Entry', body: bensAction(ben, before + 1, chloe) });
    expect(lastOf(ben).n).toBe(before + 1);
    const requests = sentBy(ben, 'ResyncRequest');
    const snapshots = sentBy(ana, 'Snapshot');
    ben.logic.proposeAction('mine');
    await world.settle();
    expect(requests()).toHaveLength(1);
    expect(snapshots()).toHaveLength(1);
    expect(lastOf(ben)).toEqual(lastOf(ana));
    expect(ben.logic.replica?.session.appState).toEqual(ana.logic.replica?.session.appState);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });

  it("DR-03: a leader's `Heartbeat` whose last entry the follower holds with another entry epoch sends `ResyncRequest`, answered with a `Snapshot`", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('by Ana');
    await world.settle();
    world.network.restore('Ana');
    // Ben holds the leader's last number, numbered by another leader.
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: bensAction(ben, lastOf(ana).n, chloe),
    });
    const snapshots = sentBy(ana, 'Snapshot');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(snapshots()).toHaveLength(1);
    expect(lastOf(ben)).toEqual(lastOf(ana));
  });

  it("DR-03: a leader's `Heartbeat` whose last entry comes before the follower's own sends `ResyncRequest`, and the leader's `Snapshot` cuts the follower's log back, the entry after it numbered by a former leader", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben);
    // Only a source given up on holds such an entry: a former leader, Chloe, numbered it.
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: bensAction(ben, before.n + 1, chloe),
    });
    expect(lastOf(ben).n).toBe(before.n + 1);
    const requests = sentBy(ben, 'ResyncRequest');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(requests()).toHaveLength(1);
    expect(lastOf(ben)).toEqual(before);
    expect(lastOf(ben)).toEqual(lastOf(ana));
  });

  it("SC-28, DR-03: a `Snapshot` that replaces entries holding an action of the follower's own tells it that its last actions were lost (`actionsLost`, dismissible), and one that replaces none does not", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben).n;
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Entry', body: bensAction(ben, before + 1, chloe) });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(ben.shown()?.messages.at(-1)).toMatchObject({ code: 'actionsLost', dismissible: true });
    // Chloe's log went further with another participant's action only: nothing to tell.
    const anas = {
      ...bensAction(ben, before + 1, ben),
      action: { proposer: idOf(ana), counter: 9, payload: 'x' },
    };
    arrives(world, chloe, ana, Epoch.FIRST, { t: 'Entry', body: anas });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(lastOf(chloe)).toEqual(lastOf(ana));
    expect(chloe.shown()?.messages.some(({ code }) => code === 'actionsLost')).toBe(false);
  });

  it('SC-28, DR-03: `dismissMessage` removes a message that stays until dismissed, by its identifier, and leaves the others; an identifier shown by no message, or by one that is not dismissible, changes nothing', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: bensAction(ben, lastOf(ben).n + 1, chloe),
    });
    await world.pass(HEARTBEAT_INTERVAL);
    const lost = ben.shown()?.messages.at(-1) ?? fail('expected a message');
    expect(lost).toMatchObject({ code: 'actionsLost', dismissible: true });
    // A later message shows below it; Dismiss removes only the one that stays.
    world.network.silence('Chloe');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    const codes = () => ben.shown()?.messages.map(({ code }) => code);
    expect(codes()).toEqual(['actionsLost', 'participantDisconnected']);
    ben.logic.dismissMessage(lost.id + 1000);
    expect(codes()).toEqual(['actionsLost', 'participantDisconnected']);
    const disconnected = ben.shown()?.messages.at(-1) ?? fail('expected a message');
    expect(disconnected.dismissible).toBe(false);
    ben.logic.dismissMessage(disconnected.id);
    expect(codes()).toEqual(['actionsLost', 'participantDisconnected']);
    ben.logic.dismissMessage(lost.id);
    expect(codes()).toEqual(['participantDisconnected']);
  });

  it('SC-28, DR-03: a second `actionsLost` replaces the first, with a new identifier, so that it is told again and one Dismiss removes it', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: bensAction(ben, lastOf(ben).n + 1, chloe),
    });
    await world.pass(HEARTBEAT_INTERVAL);
    const first = ben.shown()?.messages.at(-1) ?? fail('expected a message');
    expect(first).toMatchObject({ code: 'actionsLost', dismissible: true });
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: bensAction(ben, lastOf(ben).n + 1, chloe),
    });
    await world.pass(HEARTBEAT_INTERVAL);
    const messages = ben.shown()?.messages ?? [];
    expect(messages.map(({ code }) => code)).toEqual(['actionsLost']);
    const [second] = messages;
    expect(second?.id).not.toBe(first.id);
    ben.logic.dismissMessage(second?.id ?? fail('expected a message'));
    expect(ben.shown()?.messages).toEqual([]);
  });

  it('SC-22: an entry after one refused as diverged is kept aside until the resync, not applied on the diverged log', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben).n;
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Entry', body: bensAction(ben, before + 1, chloe) });
    // Ana's next entries: the first is refused as diverged, the second waits for the Snapshot.
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    ana.logic.proposeAction('first');
    ana.logic.proposeAction('second');
    await world.settle();
    expect(lastOf(ben).n).toBe(before + 1);
    expect(entriesAfter(ben, before)).toEqual(['lost']);
    world.network.restore('Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(entriesAfter(ben, before)).toEqual([]);
    expect(lastOf(ben)).toEqual(lastOf(ana));
    expect(ben.logic.replica?.session.appState).toEqual(ana.logic.replica?.session.appState);
  });

  it("DR-03: a follower whose last entry `n` came from a former leader, and that missed the new leader's entry `n`, does not apply the new leader's entry `n` + 1, whose `previous` differs, keeps it aside and sends `ResyncRequest`; the leader's `Snapshot` replaces its log, then the entries kept aside that follow it are applied", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben).n;
    // Ben's last entry n came from a former leader, Chloe; Ana's entry n is lost on its way.
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Entry', body: bensAction(ben, before + 1, chloe) });
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('first');
    await world.settle();
    world.network.restore('Ana');
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    const requests = sentBy(ben, 'ResyncRequest');
    ana.logic.proposeAction('second');
    await world.settle();
    // Entry n + 1 follows Ana's entry n, not Ben's: kept aside, not applied.
    expect(lastOf(ben).n).toBe(before + 1);
    expect(entriesAfter(ben, before)).toEqual(['lost']);
    expect(requests()).toHaveLength(1);
    world.network.restore('Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(lastOf(ben)).toEqual(lastOf(ana));
    expect(ben.logic.replica?.session.appState).toEqual(ana.logic.replica?.session.appState);
  });

  it('DR-03: `Entries` that answer a `ResyncRequest` sent for a foreign entry are applied and clear the divergence, a kept entry that still does not follow dropped, with no endless exchange', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = lastOf(ben);
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('one');
    await world.settle();
    // Two entries of another leader reach Ben: the next number, not following its last entry, then the one after it.
    const foreign = new EntryEpoch(Epoch.FIRST.next(), idOf(chloe));
    const action = { proposer: idOf(chloe), counter: 5, payload: 'foreign' };
    const first: Entry = {
      n: before.n + 1,
      entryEpoch: foreign,
      previous: foreign,
      kind: 'action',
      action,
    };
    const requests = sentBy(ben, 'ResyncRequest');
    const answers = sentBy(ana, 'Entries');
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Entry', body: first });
    arrives(world, ben, ana, Epoch.FIRST, {
      t: 'Entry',
      body: { ...first, n: before.n + 2, action: { ...action, counter: 6 } },
    });
    await world.settle();
    expect(answers()).toHaveLength(1);
    expect(entriesAfter(ben, before.n)).toEqual(['one']);
    expect(lastOf(ben)).toEqual(lastOf(ana));
    world.network.restore('Ana');
    await world.pass(3 * HEARTBEAT_INTERVAL);
    expect(requests()).toHaveLength(1);
    ana.logic.proposeAction('two');
    await world.settle();
    expect(entriesAfter(ben, before.n)).toEqual(['one', 'two']);
  });

  it("DR-03: a `Snapshot` from its leader whose last entry the follower's log holds is dropped when every entry after it was numbered in the leader's own entry epoch (a late answer)", async () => {
    const { world, ana, ben } = await sessionWith(3);
    const late = ana.logic.replica?.session ?? fail('expected a replica');
    ana.logic.proposeAction('kept');
    await world.settle();
    const after = lastOf(ben);
    arrives(world, ben, ana, Epoch.FIRST, { t: 'Snapshot', body: late });
    expect(lastOf(ben)).toEqual(after);
    expect(entriesAfter(ben, late.last.n)).toEqual(['kept']);
  });
});

describe("SessionLogic, a participant of a merge's discarded branch", () => {
  it("SC-24, SC-28: keeps the kept leader's entries aside and sends no `ResyncRequest` until its merge `Snapshot`; one whose merge `Snapshot` was lost sends `ResyncRequest` `JOIN_RETRY` after the decision, again after each such wait, and adopts the answering `Snapshot` as the merge's (`adoptAfterMerge`), then applies the entries that follow it", async () => {
    const { world, ana, ben } = await sessionWith(3);
    await cutOff(world, ben);
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    const requests = sentBy(ben, 'ResyncRequest');
    await comeBack(world, ben, ana);
    ana.logic.proposeAction('during');
    await world.settle();
    // The kept leader's entries wait aside: no ResyncRequest before JOIN_RETRY.
    expect(requests()).toHaveLength(0);
    expect(ben.shown()?.disconnected).toBe(true);
    await world.pass(JOIN_RETRY);
    expect(requests()).toHaveLength(1);
    await world.pass(JOIN_RETRY);
    expect(requests()).toHaveLength(2);
    world.network.restore('Ana');
    ana.logic.proposeAction('after');
    await world.pass(JOIN_RETRY);
    expect(ben.shown()?.disconnected).toBe(false);
    expect(ben.shown()?.messages.map(({ code }) => code)).toContain('connectedAgain');
    expect(ben.shown()?.messages.map(({ code }) => code)).not.toContain('actionsDiscarded');
    expect(lastOf(ben)).toEqual(lastOf(ana));
    expect(ben.logic.replica?.session.appState).toEqual(ana.logic.replica?.session.appState);
    world.network.restore('Ben');
  });
});

describe('SessionLogic, a message of another session', () => {
  it("SC-24: a member drops a `Welcome` and a `Snapshot`, a merge's included, whose `session` is not its own, its replica unchanged", async () => {
    const { world, ana, ben, dan } = await sessionWith(3);
    await sessionOf(dan, 'Dan');
    dan.logic.proposeAction('other');
    await world.settle();
    const other = dan.logic.replica?.session ?? fail('expected a session');
    const fromAna = (t: 'Welcome' | 'Snapshot', e: Epoch) => {
      arrives(world, ben, ana, e, { t, body: other });
    };
    const before = ben.logic.replica;
    fromAna('Welcome', Epoch.FIRST);
    fromAna('Snapshot', Epoch.FIRST);
    expect(ben.logic.replica).toBe(before);
    // Waiting for its merge Snapshot, Ben drops one of another session too.
    await cutOff(world, ben);
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    await comeBack(world, ben, ana);
    const waiting = ben.logic.replica;
    fromAna('Snapshot', ana.logic.replica?.session.epoch ?? fail('expected an epoch'));
    expect(ben.logic.replica).toBe(waiting);
    expect(ben.shown()?.disconnected).toBe(true);
    world.network.restore('Ana');
  });
});

describe('SessionLogic, a ResyncRequest never replaces a merge', () => {
  it("SC-28: a leader with no record of a merge with a member that its replica lists as disconnected drops its `ResyncRequest` rather than answer with a `Snapshot`, which a device waiting for a merge `Snapshot` would take as the merge's; a connected member's gets its `Snapshot`", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    world.network.drop('Ben', 'Ana');
    world.network.drop('Ben', 'Chloe');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    expect(entriesAfter(ana, 0).at(-1)).toBe('participantDisconnected');
    // A last entry that Ana's log does not hold, numbered by another leader of a later epoch.
    const { n } = lastOf(ana);
    const foreign = new EntryEpoch(Epoch.of(5) ?? fail('expected an epoch'), idOf(ben));
    const snapshots = sentBy(ana, 'Snapshot');
    const resyncFrom = (member: TestDevice) => {
      const body = { lastSequence: n, lastEntryEpoch: foreign };
      arrives(world, ana, member, Epoch.FIRST, { t: 'ResyncRequest', body });
    };
    resyncFrom(ben);
    await world.settle();
    expect(snapshots()).toEqual([]);
    resyncFrom(chloe);
    await world.settle();
    expect(snapshots()).toHaveLength(1);
  });
});
