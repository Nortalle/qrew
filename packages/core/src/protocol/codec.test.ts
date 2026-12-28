import { describe, expect, it } from 'vitest';
import { AppLimits } from '../domain/app-limits.ts';
import type { AppStep } from '../domain/app-step.ts';
import { DisplayName } from '../domain/display-name.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { MAX_HISTORY, Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { toBase64Url } from './base64url.ts';
import { decodeMessage, encodeMessage, fitsInMessage } from './codec.ts';
import { encodeConnectionData, encodeRefusal, Impossible, Invalid } from './connection-data.ts';
import {
  MAX_ACTION_SIZE,
  MAX_APP_STATE_SIZE,
  MAX_MESSAGE_SIZE,
  PROTOCOL_VERSION,
} from './constants.ts';
import { CHROMIUM_ANSWER, CHROMIUM_OFFER } from './fixtures/playwright-descriptions.ts';
import type { Envelope } from './messages.ts';
import { decodeUtf8, encodeUtf8 } from './utf8.ts';

const ANA = 'AQEBAQEBAQEBAQEBAQEBAQ';
const BEN = 'AgICAgICAgICAgICAgICAg';
const SESSION = 'CQkJCQkJCQkJCQkJCQkJCQ';
const ana = new ParticipantId(new Uint8Array(16).fill(1));
const ben = new ParticipantId(new Uint8Array(16).fill(2));

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

const app: AppStep = {
  initialState: () => ({ actions: [] }),
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (state) => state,
};

/** Ana's session with the test app (2 to 4 participants), once Ben is admitted. */
function anaAndBen(): Session {
  const created = Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(2, 4),
    new Participant(ana, DisplayName.of('Ana') ?? fail('a name'), 'connected'),
    app,
  ).session;
  const admitted = created.admit(ben, DisplayName.of('Ben'), true, app);
  return typeof admitted === 'string' ? fail('an admission') : admitted.session;
}

const ENVELOPE = { v: PROTOCOL_VERSION, id: 7, from: BEN, e: 1 };
/** Epoch 1 led by Ana, the creator: the entry epoch of her entries (Identifiers and values). */
const FIRST = { epoch: 1, leader: ANA };
const JOIN_REQUEST = {
  ...ENVELOPE,
  t: 'JoinRequest',
  body: { participant: BEN, displayName: 'Ben', realAddress: false },
};
const WELCOME = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  t: 'Welcome',
  body: {
    session: SESSION,
    app: 'test-app',
    members: [
      { id: ANA, displayName: 'Ana', status: 'connected', counter: 0, realAddress: false },
      { id: BEN, displayName: 'Ben', status: 'connected', counter: 0, realAddress: true },
    ],
    epoch: 1,
    leader: ANA,
    lastSequence: 1,
    lastEntryEpoch: FIRST,
    lastAction: null,
    history: [{ ...FIRST, from: 1 }],
    started: true,
    appState: { actions: [] },
  },
};
const PROPOSE_ACTION = {
  ...ENVELOPE,
  t: 'ProposeAction',
  body: { counter: 3, action: { cell: 4 } },
};

const ENTRY = {
  ...ENVELOPE,
  from: ANA,
  t: 'Entry',
  body: {
    n: 2,
    epoch: FIRST,
    previous: FIRST,
    kind: 'participant-joined',
    subject: BEN,
    displayName: 'Ben',
    realAddress: true,
  },
};

const LEFT_ENTRY = {
  ...ENVELOPE,
  from: ANA,
  t: 'Entry',
  body: { n: 3, epoch: FIRST, previous: FIRST, kind: 'participant-left', subject: BEN },
};

const ACTION_ENTRY = {
  ...ENVELOPE,
  from: ANA,
  t: 'Entry',
  body: {
    n: 2,
    epoch: FIRST,
    previous: FIRST,
    kind: 'action',
    subject: BEN,
    counter: 3,
    action: { cell: 4 },
  },
};

const ACTION_REFUSED = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  t: 'ActionRefused',
  body: { counter: 3, reason: 'rules' },
};

const JOIN_REFUSED = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  t: 'JoinRefused',
  body: { reason: 'full', max: 8 },
};

const LINK_STATE = { ...ENVELOPE, t: 'LinkState', body: { links: [ANA, SESSION] } };

const HEARTBEAT = {
  ...ENVELOPE,
  t: 'Heartbeat',
  body: { leader: ANA, lastSequence: 4, lastEntryEpoch: FIRST },
};
const AWAY = { ...ENVELOPE, t: 'Away', body: {} };
const BACK = { ...ENVELOPE, t: 'Back', body: {} };
const LEAVE = { ...ENVELOPE, t: 'Leave', body: {} };
const EPOCH_STARTED = {
  ...ENVELOPE,
  e: 2,
  t: 'EpochStarted',
  body: { members: [BEN, ANA], refused: [], lastSequence: 4, lastEntryEpoch: FIRST },
};
const EPOCH_ACK = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  e: 2,
  t: 'EpochAck',
  body: { lastSequence: 5, lastEntryEpoch: FIRST },
};
const ENTRIES_REQUEST = {
  ...ENVELOPE,
  to: ANA,
  t: 'EntriesRequest',
  body: { lastSequence: 4, lastEntryEpoch: FIRST },
};
const ENTRIES = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  t: 'Entries',
  body: { entries: [ENTRY.body, { ...ACTION_ENTRY.body, n: 3 }] },
};
const RESYNC_REQUEST = {
  ...ENVELOPE,
  to: ANA,
  t: 'ResyncRequest',
  body: { lastSequence: 5, lastEntryEpoch: FIRST },
};
const SNAPSHOT = { ...WELCOME, t: 'Snapshot' };

/** Connection data as an offer or answer code holds it, from a recorded description. */
function data(description: string, kind: 'offer' | 'answer'): string {
  const encoded = encodeConnectionData(description, kind, '');
  return encoded instanceof Impossible ? fail(`${kind} data`) : encoded;
}
const FORWARDED_OFFER = {
  ...ENVELOPE,
  to: ANA,
  t: 'ForwardedOffer',
  body: { data: data(CHROMIUM_OFFER, 'offer') },
};
const FORWARDED_ANSWER = {
  ...ENVELOPE,
  from: ANA,
  to: BEN,
  t: 'ForwardedAnswer',
  body: { data: data(CHROMIUM_ANSWER, 'answer') },
};

const bytes = (value: unknown) => encodeUtf8(JSON.stringify(value));
const decoded = (value: unknown) => decodeMessage(bytes(value));
const json = (encoded: Uint8Array): unknown => JSON.parse(decodeUtf8(encoded) ?? fail('UTF-8'));

/** A copy of a JSON value with the field at path changed, or removed when value is undefined. */
function changed(at: unknown, path: string, value: unknown): unknown {
  const [key = '', ...rest] = path.split('.');
  const inner = (field: unknown) =>
    rest.length === 0 ? value : changed(field, rest.join('.'), value);
  if (Array.isArray(at)) {
    return Array.from<unknown>(at).map((item, index) =>
      String(index) === key ? inner(item) : item,
    );
  }
  if (typeof at !== 'object' || at === null) return fail(`an object at ${key}`);
  const fields = Object.entries(at).map(([name, field]) => [
    name,
    name === key ? inner(field) : field,
  ]);
  if (!(key in at)) fields.push([key, inner(undefined)]);
  return Object.fromEntries(fields.filter(([, field]) => field !== undefined));
}

/** The JSON that encoding a decoded message gives. */
function reEncoded(value: unknown): unknown {
  const message = decoded(value);
  if (message instanceof Invalid) return fail(`a valid message, not ${message.reason}`);
  return json(encodeMessage(message));
}

describe('encodeMessage and decodeMessage', () => {
  it.each([
    ['JoinRequest', JOIN_REQUEST],
    ['Welcome', WELCOME],
    ['JoinRefused, the session full (SC-12)', JOIN_REFUSED],
    ['JoinRefused, the leader busy', { ...JOIN_REFUSED, body: { reason: 'busy' } }],
    ['JoinRefused, another session (SC-24)', { ...JOIN_REFUSED, body: { reason: 'otherSession' } }],
    ['ProposeAction', PROPOSE_ACTION],
    ['ActionRefused', ACTION_REFUSED],
    ['ActionRefused while the app does not run', changed(ACTION_REFUSED, 'body.reason', 'paused')],
    ['Entry', ENTRY],
    ['Entry of an action', ACTION_ENTRY],
    ['Entry of a member that left', LEFT_ENTRY],
    [
      'Entry of a member disconnected',
      changed(LEFT_ENTRY, 'body.kind', 'participant-disconnected'),
    ],
    [
      'Entry of a member that came back',
      changed(changed(LEFT_ENTRY, 'body.kind', 'participant-rejoined'), 'body.realAddress', true),
    ],
    ['LinkState', LINK_STATE],
    ['ForwardedOffer', FORWARDED_OFFER],
    ['ForwardedAnswer', FORWARDED_ANSWER],
    [
      'ForwardedAnswer with refusal data (SC-13)',
      changed(FORWARDED_ANSWER, 'body.data', encodeRefusal()),
    ],
    ['Heartbeat', HEARTBEAT],
    ['Away', AWAY],
    ['Back', BACK],
    ['Leave', LEAVE],
    ['EpochStarted', EPOCH_STARTED],
    ['EpochAck', EPOCH_ACK],
    ['EntriesRequest', ENTRIES_REQUEST],
    ['Entries', ENTRIES],
    ['ResyncRequest', RESYNC_REQUEST],
    ['Snapshot', SNAPSHOT],
  ])('give back a %s as the message protocol writes it', (_, message) => {
    expect(reEncoded(message)).toEqual(message);
  });

  it('DR-16: writes identifiers as 22 base64url characters', () => {
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 1,
      from: ben,
      e: Epoch.FIRST,
      t: 'JoinRequest',
      body: { participant: ben, realAddress: false },
    };
    expect(json(encodeMessage(envelope))).toEqual({
      v: PROTOCOL_VERSION,
      t: 'JoinRequest',
      id: 1,
      from: BEN,
      e: 1,
      body: { participant: BEN, realAddress: false },
    });
  });

  it("encodes a session as Welcome's snapshot (message protocol, Snapshot)", () => {
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 7,
      from: ana,
      to: ben,
      e: Epoch.FIRST,
      t: 'Welcome',
      body: anaAndBen(),
    };
    expect(json(encodeMessage(envelope))).toEqual(WELCOME);
  });

  it('leaves the app state out of a snapshot whose app has not started', () => {
    const waiting = changed(changed(WELCOME, 'body.started', false), 'body.appState', undefined);
    expect(reEncoded(waiting)).toEqual(waiting);
  });

  it('gives the snapshot as domain values: members, last point and history', () => {
    const message = decoded(WELCOME);
    if (message instanceof Invalid || message.t !== 'Welcome')
      throw new Error('expected a Welcome');
    expect(message.body.members.map((member) => member.displayName.text)).toEqual(['Ana', 'Ben']);
    expect(message.body.members[1]?.realAddress).toBe(true);
    expect(message.body.leader.compare(ana)).toBe(0);
    expect(message.body.last.n).toBe(1);
    expect(message.body.history[0]?.from).toBe(1);
  });

  it("encodes the leader's participant-joined entry (message protocol, Entries)", () => {
    const admitted = anaAndBen();
    const [entry] = admitted.log;
    if (entry === undefined) throw new Error('expected an entry');
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 7,
      from: ana,
      e: Epoch.FIRST,
      t: 'Entry',
      body: entry,
    };
    expect(json(encodeMessage(envelope))).toEqual(changed(ENTRY, 'body.n', 1));
  });

  it('gives the entry as a domain value', () => {
    const message = decoded(ENTRY);
    if (
      message instanceof Invalid ||
      message.t !== 'Entry' ||
      message.body.kind !== 'participantJoined'
    )
      throw new Error('expected a participant-joined Entry');
    expect(message.body.kind).toBe('participantJoined');
    expect(message.body.subject.compare(ben)).toBe(0);
    expect(message.body.displayName.text).toBe('Ben');
  });

  it("encodes the leader's action entry, its subject and counter its proposer's (message protocol, Entries)", () => {
    const applied = anaAndBen().number({ proposer: ben, counter: 3, payload: { cell: 4 } }, app);
    if (typeof applied === 'string' || applied.entry === undefined)
      throw new Error('expected an entry');
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 7,
      from: ana,
      e: Epoch.FIRST,
      t: 'Entry',
      body: applied.entry,
    };
    expect(json(encodeMessage(envelope))).toEqual(ACTION_ENTRY);
  });

  it('gives the action entry as a domain value', () => {
    const message = decoded(ACTION_ENTRY);
    if (message instanceof Invalid || message.t !== 'Entry' || message.body.kind !== 'action')
      throw new Error('expected an action entry');
    expect(message.body.action.proposer.compare(ben)).toBe(0);
    expect(message.body.action.counter).toBe(3);
    expect(message.body.action.payload).toEqual({ cell: 4 });
  });

  it("SC-29: encodes the leader's participant-left entry, and gives it as a domain value", () => {
    const left = anaAndBen().remove(ben, app);
    if (left.entry === undefined) throw new Error('expected an entry');
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 7,
      from: ana,
      e: Epoch.FIRST,
      t: 'Entry',
      body: left.entry,
    };
    expect(json(encodeMessage(envelope))).toEqual(changed(LEFT_ENTRY, 'body.n', 2));
    const message = decoded(LEFT_ENTRY);
    if (message instanceof Invalid || message.t !== 'Entry') throw new Error('expected an Entry');
    expect(message.body).toEqual({
      n: 3,
      entryEpoch: new EntryEpoch(Epoch.FIRST, ana),
      previous: new EntryEpoch(Epoch.FIRST, ana),
      kind: 'participantLeft',
      subject: ben,
    });
  });

  it('ignores fields it does not know (message protocol, Versioning)', () => {
    const later = changed(changed(JOIN_REQUEST, 'hops', 2), 'body.colour', 'red');
    expect(reEncoded(later)).toEqual(JOIN_REQUEST);
  });
});

describe('Protocol: Transport and encoding: decodeMessage drops what fails validation', () => {
  it.each([
    ['not UTF-8', Uint8Array.from([0x7b, 0xff, 0x7d])],
    ['not JSON', encodeUtf8(`{"v":${PROTOCOL_VERSION}`)],
    ['JSON that is not an object', bytes([JOIN_REQUEST])],
    ['JSON null', bytes(null)],
  ])('%s', (_, message) => {
    expect(decodeMessage(message)).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a version below 1', 'v', 0],
    ['a version above 255', 'v', 256],
    ['a version that is not an integer', 'v', 1.5],
    ['no version', 'v', undefined],
    ['an unknown type', 't', 'Gossip'],
    ['no type', 't', undefined],
    ['a message identifier of 0', 'id', 0],
    ['a message identifier above 2^31 − 1', 'id', 2 ** 31],
    ['a message identifier that is a string', 'id', '7'],
    ['no sender', 'from', undefined],
    ['a sender that is not base64url', 'from', '!'.repeat(22)],
    ['a sender of 15 bytes', 'from', 'AgICAgICAgICAgICAgIC'],
    ['a sender that is a number', 'from', 16],
    ['a receiver that is not an identifier', 'to', 'Ben'],
    ['an epoch of 0', 'e', 0],
    ['no epoch', 'e', undefined],
    ['no body', 'body', undefined],
    ['a body that is a list', 'body', []],
    ['a participant that is not an identifier', 'body.participant', 'Ben'],
    ['an empty display name', 'body.displayName', '   '],
    ['a display name that is not a string', 'body.displayName', 7],
    ['no realAddress', 'body.realAddress', undefined],
    ['a realAddress that is a string', 'body.realAddress', 'yes'],
  ])('JoinRequest with %s', (_, path, value) => {
    expect(decoded(changed(JOIN_REQUEST, path, value))).toBeInstanceOf(Invalid);
  });

  it('accepts a JoinRequest without a display name (SC-05)', () => {
    const message = decoded(changed(JOIN_REQUEST, 'body.displayName', undefined));
    expect(message).not.toBeInstanceOf(Invalid);
    expect(message).not.toHaveProperty('body.displayName');
  });

  it.each([
    ['no session', 'body.session', undefined],
    ['an app id that is empty', 'body.app', ''],
    ['an app id that is not a string', 'body.app', 3],
    ['members that are not a list', 'body.members', {}],
    ['no members', 'body.members', []],
    ['a member that is not an object', 'body.members.0', 'Ana'],
    ['a member without an identifier', 'body.members.0.id', undefined],
    ['a member whose display name is empty', 'body.members.0.displayName', ''],
    ['a member with an unknown status', 'body.members.0.status', 'away'],
    ['a member with a negative counter', 'body.members.0.counter', -1],
    ['a member without realAddress', 'body.members.0.realAddress', undefined],
    ['two members with one identifier', 'body.members.1.id', ANA],
    ['an epoch above 2^31 − 1', 'body.epoch', 2 ** 31],
    ['a leader that is not a member', 'body.leader', SESSION],
    ['a leader that is not an identifier', 'body.leader', 'Ana'],
    ['a negative lastSequence', 'body.lastSequence', -1],
    ['a lastEntryEpoch of 0', 'body.lastEntryEpoch.epoch', 0],
    ['a lastEntryEpoch without its leader', 'body.lastEntryEpoch.leader', undefined],
    ['a lastEntryEpoch that is a number', 'body.lastEntryEpoch', 1],
    ['a history that is not a list', 'body.history', 'none'],
    ['a history element that is not an object', 'body.history.0', 1],
    ['a history element with an epoch of 0', 'body.history.0.epoch', 0],
    ['a history element numbered from 0', 'body.history.0.from', 0],
    ['a history element without its leader', 'body.history.0.leader', undefined],
    ['a started that is not a boolean', 'body.started', 'yes'],
    ['a started app without its state', 'body.appState', undefined],
    ['an app state for an app not started', 'body.started', false],
  ])('Welcome with %s', (_, path, value) => {
    expect(decoded(changed(WELCOME, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a counter of 0', 'body.counter', 0],
    ['no action', 'body.action', undefined],
  ])('ProposeAction with %s', (_, path, value) => {
    expect(decoded(changed(PROPOSE_ACTION, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a sequence number of 0', 'body.n', 0],
    ['an epoch of 0', 'body.epoch.epoch', 0],
    ['an entry epoch without its leader', 'body.epoch.leader', undefined],
    ['an entry epoch that is a number', 'body.epoch', 1],
    ['an unknown kind', 'body.kind', 'participant-renamed'],
    ['no kind', 'body.kind', undefined],
    ['a subject that is not an identifier', 'body.subject', 'Ben'],
    ['no display name', 'body.displayName', undefined],
    ['no realAddress', 'body.realAddress', undefined],
  ])('Entry with %s', (_, path, value) => {
    expect(decoded(changed(ENTRY, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a counter of 0', 'body.counter', 0],
    ['no counter', 'body.counter', undefined],
    ['no action', 'body.action', undefined],
    ['a subject that is not an identifier', 'body.subject', 'Ben'],
  ])('Entry of an action with %s', (_, path, value) => {
    expect(decoded(changed(ACTION_ENTRY, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a counter of 0', 'body.counter', 0],
    ['an unknown reason', 'body.reason', 'full'],
    ['no reason', 'body.reason', undefined],
  ])('ActionRefused with %s', (_, path, value) => {
    expect(decoded(changed(ACTION_REFUSED, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['an unknown reason', 'body.reason', 'rules'],
    ['no reason', 'body.reason', undefined],
    ['full without max', 'body.max', undefined],
    ['a max of 0', 'body.max', 0],
    ['a max above MAX_PARTICIPANTS', 'body.max', 9],
    ['a max that is not an integer', 'body.max', 2.5],
  ])('JoinRefused with %s', (_, path, value) => {
    expect(decoded(changed(JOIN_REFUSED, path, value))).toBeInstanceOf(Invalid);
  });

  it('JoinRefused busy with a max', () => {
    expect(decoded(changed(JOIN_REFUSED, 'body.reason', 'busy'))).toBeInstanceOf(Invalid);
  });

  it('SC-24: JoinRefused otherSession with a max', () => {
    expect(decoded(changed(JOIN_REFUSED, 'body.reason', 'otherSession'))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['links that are not a list', 'body.links', ANA],
    ['a link that is not an identifier', 'body.links.0', 'Ana'],
  ])('LinkState with %s', (_, path, value) => {
    expect(decoded(changed(LINK_STATE, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['ForwardedOffer', 'answer data', FORWARDED_OFFER, FORWARDED_ANSWER.body.data],
    ['ForwardedAnswer', 'offer data', FORWARDED_ANSWER, FORWARDED_OFFER.body.data],
    ['ForwardedOffer', 'refusal data', FORWARDED_OFFER, encodeRefusal()],
    ['ForwardedOffer', 'data that is not connection data', FORWARDED_OFFER, 'AAAA'],
    ['ForwardedOffer', 'data that is not text', FORWARDED_OFFER, 7],
    ['ForwardedAnswer', 'no data', FORWARDED_ANSWER, undefined],
    ['ForwardedOffer', 'data above 256 characters', FORWARDED_OFFER, 'A'.repeat(257)],
  ])('%s with %s', (_, __, message, value) => {
    expect(decoded(changed(message, 'body.data', value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a leader that is not an identifier', 'body.leader', 'Ana'],
    ['a negative lastSequence', 'body.lastSequence', -1],
    ['no lastEntryEpoch', 'body.lastEntryEpoch', undefined],
    ['an away of false (P-ELECT-08)', 'body.away', false],
    ['an away that is not a boolean (P-ELECT-08)', 'body.away', 1],
  ])('Heartbeat with %s', (_, path, value) => {
    expect(decoded(changed(HEARTBEAT, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['no members', 'body.members', []],
    ['a member that is not an identifier', 'body.members.0', 'Ben'],
    ['a lastEntryEpoch of 0', 'body.lastEntryEpoch.epoch', 0],
    ['a lastEntryEpoch without its leader', 'body.lastEntryEpoch.leader', undefined],
  ])('EpochStarted with %s', (_, path, value) => {
    expect(decoded(changed(EPOCH_STARTED, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['EpochAck', EPOCH_ACK],
    ['EntriesRequest', ENTRIES_REQUEST],
    ['ResyncRequest', RESYNC_REQUEST],
  ])('%s with a lastSequence that is not an integer', (_, message) => {
    expect(decoded(changed(message, 'body.lastSequence', 1.5))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a negative lastSequence', 'body.lastSequence', -1],
    ['no lastEntryEpoch', 'body.lastEntryEpoch', undefined],
  ])('EntriesRequest with %s', (_, path, value) => {
    expect(decoded(changed(ENTRIES_REQUEST, path, value))).toBeInstanceOf(Invalid);
  });

  it.each([
    ['no entries', 'body.entries', []],
    ['an entry that is not an object', 'body.entries.0', 2],
    ['an entry of an unknown kind', 'body.entries.0.kind', 'participant-renamed'],
    ['entries that do not follow each other', 'body.entries.1.n', 4],
    ['entries out of order', 'body.entries.1.n', 1],
  ])('Entries with %s', (_, path, value) => {
    expect(decoded(changed(ENTRIES, path, value))).toBeInstanceOf(Invalid);
  });

  it('Snapshot with a leader that is not a member', () => {
    expect(decoded(changed(SNAPSHOT, 'body.leader', SESSION))).toBeInstanceOf(Invalid);
  });

  it('accepts a LinkState without any link', () => {
    expect(decoded(changed(LINK_STATE, 'body.links', []))).not.toBeInstanceOf(Invalid);
  });
});

/** A JSON string whose encoded size is exactly size bytes, quotes included. */
const sized = (size: number) => 'x'.repeat(size - 2);

/** Ana, then count − 1 other members. */
const members = (count: number) => [
  WELCOME.body.members[0],
  ...Array.from({ length: count - 1 }, (_, index) => ({
    id: toBase64Url(new Uint8Array(16).fill(index + 10)),
    displayName: `Participant ${index + 1}`,
    status: 'connected',
    counter: 0,
    realAddress: false,
  })),
];

const history = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ epoch: index + 1, leader: ANA, from: index + 1 }));

/** A group summary of Ana's alone, whose history the limits change. */
const LIMIT_GROUP = {
  members: [{ participant: ANA, displayName: 'Ana', realAddress: false }],
  epoch: 1,
  leader: ANA,
  lastSequence: 4,
  history: [],
  left: [],
};

/** What is limited, its limit, and a message that holds the given amount of it. */
const LIMITS: readonly [string, number, (amount: number) => unknown][] = [
  [
    `an action above MAX_ACTION_SIZE (${MAX_ACTION_SIZE} bytes)`,
    MAX_ACTION_SIZE,
    (size) => changed(PROPOSE_ACTION, 'body.action', sized(size)),
  ],
  [
    `an entry's action above MAX_ACTION_SIZE (${MAX_ACTION_SIZE} bytes)`,
    MAX_ACTION_SIZE,
    (size) => changed(ACTION_ENTRY, 'body.action', sized(size)),
  ],
  [
    `an app state above MAX_APP_STATE_SIZE (${MAX_APP_STATE_SIZE} bytes)`,
    MAX_APP_STATE_SIZE,
    (size) => changed(WELCOME, 'body.appState', sized(size)),
  ],
  [
    `a display name above ${DisplayName.MAX_LENGTH} code points`,
    DisplayName.MAX_LENGTH,
    (length) => changed(JOIN_REQUEST, 'body.displayName', '😀'.repeat(length)),
  ],
  [
    `a snapshot of more than ${AppLimits.MAX_PARTICIPANTS} members`,
    AppLimits.MAX_PARTICIPANTS,
    (count) => changed(WELCOME, 'body.members', members(count)),
  ],
  [
    `a LinkState of more than ${AppLimits.MAX_PARTICIPANTS - 1} links`,
    AppLimits.MAX_PARTICIPANTS - 1,
    (count) =>
      changed(
        LINK_STATE,
        'body.links',
        members(count + 1)
          .slice(1)
          .map((member) => member?.id),
      ),
  ],
  [
    `an EpochStarted that ranks more than ${AppLimits.MAX_PARTICIPANTS} members`,
    AppLimits.MAX_PARTICIPANTS,
    (count) =>
      changed(
        EPOCH_STARTED,
        'body.members',
        members(count).map((member) => member?.id),
      ),
  ],
  [
    'an Entries of more than 16 entries',
    16,
    (count) =>
      changed(
        ENTRIES,
        'body.entries',
        Array.from({ length: count }, (_, at) => ({ ...ACTION_ENTRY.body, n: at + 2 })),
      ),
  ],
  [
    'a history of more than MAX_HISTORY epochs (P-LOG-05)',
    MAX_HISTORY,
    (count) => changed(WELCOME, 'body.history', history(count)),
  ],
  [
    'a group summary history of more than MAX_HISTORY epochs (P-LOG-05)',
    MAX_HISTORY,
    (count) => ({
      ...ENVELOPE,
      t: 'GroupSummary',
      body: { ...LIMIT_GROUP, history: history(count) },
    }),
  ],
  [
    'an app id above 64 characters',
    64,
    (length) => changed(WELCOME, 'body.app', 'a'.repeat(length)),
  ],
];

describe('Protocol: Constants: decodeMessage refuses what is above its limit', () => {
  it(`refuses a message above MAX_MESSAGE_SIZE (${MAX_MESSAGE_SIZE} bytes)`, () => {
    const padded = new Uint8Array(MAX_MESSAGE_SIZE + 1).fill(0x20);
    padded.set(bytes(PROPOSE_ACTION));
    expect(decodeMessage(padded)).toBeInstanceOf(Invalid);
    expect(decodeMessage(padded.subarray(0, MAX_MESSAGE_SIZE))).not.toBeInstanceOf(Invalid);
  });

  it.each(LIMITS)('refuses %s, and takes one at its limit', (_, limit, holding) => {
    expect(decoded(holding(limit))).not.toBeInstanceOf(Invalid);
    expect(decoded(holding(limit + 1))).toBeInstanceOf(Invalid);
  });
});

/** An action entry numbered n whose payload is as large as an action may be. */
function largest(n: number) {
  const entry = decoded(changed(ACTION_ENTRY, 'body.n', n));
  if (entry instanceof Invalid || entry.t !== 'Entry') throw new Error('expected an Entry');
  const payload = 'x'.repeat(MAX_ACTION_SIZE - 2);
  return entry.body.kind === 'action'
    ? { ...entry.body, action: { ...entry.body.action, payload } }
    : entry.body;
}

describe('SC-28: entry epochs that name their leader', () => {
  /** Epoch 2 led by Ben: another leader than Ana's epoch 1. */
  const BENS = { epoch: 2, leader: BEN };

  it('round trips the entry epoch of an entry, its previous, of a last entry and of an epoch history, its leader included', () => {
    const entry = changed(changed(ACTION_ENTRY, 'body.epoch', BENS), 'body.previous', BENS);
    const ack = changed(EPOCH_ACK, 'body.lastEntryEpoch', BENS);
    const welcome = changed(changed(WELCOME, 'body.lastEntryEpoch', BENS), 'body.history', [
      { ...FIRST, from: 1 },
      { ...BENS, from: 2 },
    ]);
    for (const message of [entry, ack, welcome]) expect(reEncoded(message)).toEqual(message);
    const decodedEntry = decoded(entry);
    if (decodedEntry instanceof Invalid || decodedEntry.t !== 'Entry')
      throw new Error('expected an Entry');
    expect(decodedEntry.body.entryEpoch.leader.compare(ben)).toBe(0);
    expect(decodedEntry.body.previous.equals(new EntryEpoch(Epoch.FIRST.next(), ben))).toBe(true);
    const decodedWelcome = decoded(welcome);
    if (decodedWelcome instanceof Invalid || decodedWelcome.t !== 'Welcome')
      throw new Error('expected a Welcome');
    expect(
      decodedWelcome.body.last.entryEpoch.equals(new EntryEpoch(Epoch.FIRST.next(), ben)),
    ).toBe(true);
    expect(
      decodedWelcome.body.history.map(({ entryEpoch }) => entryEpoch.leader.compare(ana)),
    ).toEqual([0, 1]);
  });

  it.each([
    ['an entry', ACTION_ENTRY, 'body.epoch'],
    ["an entry's previous", ACTION_ENTRY, 'body.previous'],
    ['a last entry', EPOCH_ACK, 'body.lastEntryEpoch'],
    ['an epoch history', WELCOME, 'body.history.0'],
  ])('refuses the entry epoch of %s without its leader', (_, message, path) => {
    expect(decoded(changed(message, `${path}.leader`, undefined))).toBeInstanceOf(Invalid);
  });

  it('DR-03: tells whether an Entries page fits in MAX_MESSAGE_SIZE, the envelope included', () => {
    const page = Array.from({ length: 16 }, (_, i) => largest(i + 1));
    expect(fitsInMessage(page)).toBe(false);
    const fitting = page.slice(0, 15);
    expect(fitsInMessage(fitting)).toBe(true);
    const envelope: Envelope = {
      v: PROTOCOL_VERSION,
      id: 2 ** 30,
      from: ana,
      to: ben,
      e: Epoch.FIRST,
      t: 'Entries',
      body: { entries: fitting },
    };
    expect(encodeMessage(envelope).length).toBeLessThanOrEqual(MAX_MESSAGE_SIZE);
  });

  it('DR-03: refuses an entry without its previous', () => {
    expect(decoded(changed(ACTION_ENTRY, 'body.previous', undefined))).toBeInstanceOf(Invalid);
  });
});

describe('SC-22, SC-24: entries of a member disconnected and of a member that came back', () => {
  it('gives them as domain values, and refuses a participant-rejoined entry without realAddress', () => {
    const rejoined = changed(LEFT_ENTRY, 'body.kind', 'participant-rejoined');
    expect(decoded(rejoined)).toBeInstanceOf(Invalid);
    const message = decoded(changed(rejoined, 'body.realAddress', false));
    if (message instanceof Invalid || message.t !== 'Entry') throw new Error('expected an Entry');
    expect(message.body).toMatchObject({ kind: 'participantRejoined', realAddress: false });
    const disconnected = decoded(changed(LEFT_ENTRY, 'body.kind', 'participant-disconnected'));
    if (disconnected instanceof Invalid || disconnected.t !== 'Entry')
      throw new Error('expected an Entry');
    expect(disconnected.body.kind).toBe('participantDisconnected');
  });
});

describe('SC-24, SC-28: a returning participant and its group summary', () => {
  const GROUP = {
    members: [{ participant: BEN, displayName: 'Ben', realAddress: false }],
    epoch: 2,
    leader: BEN,
    lastSequence: 4,
    history: [
      { ...FIRST, from: 1 },
      { epoch: 2, leader: BEN, from: 4 },
    ],
    lastAction: { n: 3, epoch: FIRST },
    left: [ANA],
  };
  const REJOIN = changed(
    changed(JOIN_REQUEST, 'body.rejoin', {
      session: SESSION,
      lastSequence: 4,
      lastEntryEpoch: { epoch: 2, leader: BEN },
    }),
    'body.group',
    GROUP,
  );

  it("round trips a JoinRequest's rejoin and group, a group summary's lastAction present or none", () => {
    expect(reEncoded(REJOIN)).toEqual(REJOIN);
    const none = changed(REJOIN, 'body.group.lastAction', undefined);
    expect(reEncoded(none)).toEqual(none);
    const message = decoded(REJOIN);
    if (message instanceof Invalid || message.t !== 'JoinRequest')
      throw new Error('expected a JoinRequest');
    expect(message.body.group?.lastAction?.n).toBe(3);
    expect(message.body.group?.lastAction?.entryEpoch.leader.compare(ana)).toBe(0);
    expect(message.body.rejoin?.lastSequence).toBe(4);
    expect(message.body.group?.left.map((member) => member.compare(ana))).toEqual([0]);
  });

  it('round trips a `GroupSummary`, its `lastAction` present or none (Group summary)', () => {
    const summary = { ...ENVELOPE, from: ANA, t: 'GroupSummary', body: GROUP };
    expect(reEncoded(summary)).toEqual(summary);
    const none = changed(summary, 'body.lastAction', undefined);
    expect(reEncoded(none)).toEqual(none);
    const message = decoded(summary);
    if (message instanceof Invalid || message.t !== 'GroupSummary')
      throw new Error('expected a GroupSummary');
    expect(message.body.members.map(({ participant }) => participant.compare(ben))).toEqual([0]);
    expect(message.body.leader.compare(ben)).toBe(0);
  });

  /** Ben, then count − 1 other members of a group summary. */
  const groupMembers = (count: number) => [
    GROUP.members[0],
    ...members(count)
      .slice(1)
      .map((member) => ({
        participant: member?.id,
        displayName: member?.displayName,
        realAddress: true,
      })),
  ];
  const SUMMARY = { ...ENVELOPE, t: 'GroupSummary', body: GROUP };

  it("SC-28: a `GroupSummary`'s `members`, each `{participant, displayName, realAddress}`, round trip in order; its `to`, present or none, round trips (Group summary)", () => {
    const three = changed(SUMMARY, 'body.members', groupMembers(3).toReversed());
    expect(reEncoded(three)).toEqual(three);
    const message = decoded(three);
    if (message instanceof Invalid || message.t !== 'GroupSummary')
      throw new Error('expected a GroupSummary');
    expect(message.body.members.map(({ displayName }) => displayName.text)).toEqual([
      'Participant 2',
      'Participant 1',
      'Ben',
    ]);
    expect(message.body.members.map(({ realAddress }) => realAddress)).toEqual([true, true, false]);
    expect(message.body.to).toBeUndefined();
    const to = changed(SUMMARY, 'body.to', ANA);
    expect(reEncoded(to)).toEqual(to);
    const named = decoded(to);
    if (named instanceof Invalid || named.t !== 'GroupSummary')
      throw new Error('expected a GroupSummary');
    expect(named.body.to?.compare(ana)).toBe(0);
    const eight = changed(SUMMARY, 'body.members', groupMembers(8));
    expect(reEncoded(eight)).toEqual(eight);
  });

  it.each([
    ['no `members`', 'body.members', []],
    ['more than 8 `members`', 'body.members', groupMembers(9)],
    ['an identifier twice', 'body.members', [GROUP.members[0], GROUP.members[0]]],
    ['`members` that do not hold its `leader`', 'body.leader', ANA],
    ['a display name over 32 code points', 'body.members.0.displayName', '😀'.repeat(33)],
    ['a member without `realAddress`', 'body.members.0.realAddress', undefined],
    ['a `to` equal to its `leader`', 'body.to', BEN],
  ])('SC-28: refuses a `GroupSummary` with %s', (_, path, value) => {
    expect(decoded(changed(SUMMARY, path, value))).toBeInstanceOf(Invalid);
  });

  it("DR-07: a `Heartbeat`'s `away`, true or none, round trips, a visible page's `Heartbeat` unchanged (P-ELECT-08)", () => {
    const away = changed(HEARTBEAT, 'body.away', true);
    expect(reEncoded(away)).toEqual(away);
    const heartbeat = decoded(away);
    if (heartbeat instanceof Invalid || heartbeat.t !== 'Heartbeat')
      throw new Error('expected a Heartbeat');
    expect(heartbeat.body.away).toBe(true);
    const visible = decoded(HEARTBEAT);
    if (visible instanceof Invalid || visible.t !== 'Heartbeat')
      throw new Error('expected a Heartbeat');
    expect('away' in visible.body).toBe(false);
  });

  it("SC-28: a `Heartbeat`'s `merging`, present or none, round trips; an `EpochStarted`'s `refused`, empty or up to 7, round trips", () => {
    expect(reEncoded(HEARTBEAT)).toEqual(HEARTBEAT);
    const merging = changed(HEARTBEAT, 'body.merging', BEN);
    expect(reEncoded(merging)).toEqual(merging);
    const heartbeat = decoded(merging);
    if (heartbeat instanceof Invalid || heartbeat.t !== 'Heartbeat')
      throw new Error('expected a Heartbeat');
    expect(heartbeat.body.merging?.compare(ben)).toBe(0);
    expect(decoded(changed(HEARTBEAT, 'body.merging', 'Ben'))).toBeInstanceOf(Invalid);
    const seven = members(8)
      .slice(1)
      .map((member) => member?.id);
    const refused = changed(EPOCH_STARTED, 'body.refused', seven);
    expect(reEncoded(refused)).toEqual(refused);
    const started = decoded(refused);
    if (started instanceof Invalid || started.t !== 'EpochStarted')
      throw new Error('expected an EpochStarted');
    expect(started.body.refused).toHaveLength(7);
    expect(decoded(changed(EPOCH_STARTED, 'body.refused', [...seven, BEN]))).toBeInstanceOf(
      Invalid,
    );
    expect(decoded(changed(EPOCH_STARTED, 'body.refused', undefined))).toBeInstanceOf(Invalid);
  });

  const GROUP_SEEN = { ...ENVELOPE, to: ANA, t: 'GroupSeen', body: { leader: BEN, epoch: 3 } };

  it('SC-28: a `GroupSeen` `{leader, epoch}` round trips', () => {
    expect(reEncoded(GROUP_SEEN)).toEqual(GROUP_SEEN);
    const message = decoded(GROUP_SEEN);
    if (message instanceof Invalid || message.t !== 'GroupSeen')
      throw new Error('expected a GroupSeen');
    expect(message.body.leader.compare(ben)).toBe(0);
    expect(message.body.epoch.number).toBe(3);
  });

  it.each([
    ['without `leader`', 'body.leader', undefined],
    ['with an epoch of 0', 'body.epoch', 0],
    ['with an epoch that is not an integer', 'body.epoch', 1.5],
  ])('SC-28: refuses a `GroupSeen` %s', (_, path, value) => {
    expect(decoded(changed(GROUP_SEEN, path, value))).toBeInstanceOf(Invalid);
  });

  it("round trips a `Welcome`'s and a `Snapshot`'s `lastAction`, present or none, and refuses one without it", () => {
    const last = { n: 1, epoch: FIRST };
    for (const message of [WELCOME, SNAPSHOT]) {
      expect(reEncoded(message)).toEqual(message);
      const present = changed(message, 'body.lastAction', last);
      expect(reEncoded(present)).toEqual(present);
      const decodedOne = decoded(present);
      if (decodedOne instanceof Invalid || decodedOne.t !== message.t)
        throw new Error(`expected a ${message.t}`);
      if (decodedOne.t !== 'Welcome' && decodedOne.t !== 'Snapshot') throw new Error('a snapshot');
      expect(decodedOne.body.lastAction?.n).toBe(1);
      expect(decoded(changed(message, 'body.lastAction', undefined))).toBeInstanceOf(Invalid);
      expect(decoded(changed(present, 'body.lastAction.n', 0))).toBeInstanceOf(Invalid);
    }
  });

  it.each([
    ['a rejoin without group', changed(REJOIN, 'body.group', undefined)],
    ['a group with no members', changed(REJOIN, 'body.group.members', [])],
    [
      'a lastAction without its entry epoch',
      changed(REJOIN, 'body.group.lastAction.epoch', undefined),
    ],
    ['a rejoin without its session', changed(REJOIN, 'body.rejoin.session', undefined)],
  ])('refuses %s', (_, message) => {
    expect(decoded(message)).toBeInstanceOf(Invalid);
  });
});
