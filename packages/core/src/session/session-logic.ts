import type { AppContract, Json } from '@qrew/sdk';
import { DisplayName } from '../domain/display-name.ts';
import { DisplayNames } from '../domain/display-names.ts';
import type { Entry } from '../domain/entry.ts';
import { Epoch } from '../domain/epoch.ts';
import type { Language } from '../domain/language.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import type { SavedRecord } from '../ports/storage.ts';
import type { LinkId, TransportListener } from '../ports/transport.ts';
import type { VisibilityListener } from '../ports/visibility.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import type { Envelope, JoinRequestBody, Snapshot } from '../protocol/codec.ts';
import { encodeReplica } from '../protocol/replica-encoding.ts';
import { AppAdapter } from './app-adapter.ts';
import { HandshakeRunner } from './handshake-runner.ts';
import { MeshRunner } from './mesh-runner.ts';
import type { Ports } from './ports.ts';
import type { SessionApi, StateListener, Unsubscribe } from './session-api.ts';
import type { MessageCode, StatusMessage, ViewState } from './view-state.ts';

const IDENTIFIER_BYTES = 16;

/** A record that cannot be saved or read counts as one that vanished: the device would join as a newcomer (DR-10). */
const ignore = () => undefined;

/** A session being created: its app, and whether the creator publishes a real address (DR-02). */
interface Creating {
  readonly app: AppAdapter;
  readonly realAddress: Promise<boolean>;
  /** The creator chose a display name: the session is created once realAddress is known. */
  named?: true;
}

/** The messages after which this device may have a new member, or a new route to one. */
const CHANGE_MEMBERS_OR_ROUTES: ReadonlySet<Envelope['t']> = new Set([
  'JoinRequest',
  'Welcome',
  'Entry',
  'LinkState',
]);

/** Runs one device's part of a session through the ports. */

export class SessionLogic implements SessionApi, TransportListener, VisibilityListener {
  private readonly listeners = new Set<StateListener>();
  private state: ViewState = { screen: 'shell', participants: [], feedback: true, messages: [] };
  /** The device's saved record, as last loaded or saved; sound and vibration start on (sc-07-scanning). */
  private record: SavedRecord = { feedback: true };
  /** The session being created, until the creator chooses a display name. */
  private creating: Creating | undefined;
  /** The app of the session this device takes part in. */
  private app: AppAdapter | undefined;
  private current: Replica | undefined;
  private messages: readonly StatusMessage[] = [];
  private nextMessage = 1;
  private readonly mesh: MeshRunner;
  private readonly handshake: HandshakeRunner;

  constructor(
    private readonly ports: Ports,
    private readonly apps: readonly AppContract<Json>[],
    offerPrefix: string,
  ) {
    this.mesh = new MeshRunner(ports.transport, {
      self: () => this.current?.self ?? this.handshake.newcomerSelf,
      epoch: () => this.current?.session.epoch ?? Epoch.FIRST,
      seniority: () => this.current?.session.members.map(({ id }) => id) ?? [],
      received: (link, envelope) => this.received(link, envelope),
    });
    this.handshake = new HandshakeRunner(ports, offerPrefix, this.mesh, {
      changed: () => this.show(),
      feedbackOn: () => this.record.feedback,
      replica: () => this.current,
    });
    ports.transport.listen(this);
    ports.visibility.listen(this);
  }

  /** This device's copy of the session, for the tests' steps; the screens see only the view state. */
  get replica(): Replica | undefined {
    return this.current;
  }

  /** Messages that failed validation and were dropped, for the tests (message protocol). */
  get droppedMessages(): number {
    return this.mesh.droppedMessages;
  }

  createSession(appId: string): void {
    const app = this.apps.find((candidate) => candidate.id === appId);
    if (app === undefined) return;
    // Creating counts as joining (I-03): the throwaway offer of DR-02 starts now; a failure counts as no.
    const realAddress = this.ports.transport.publishesRealAddress().catch(() => false);
    this.creating = { app: new AppAdapter(app), realAddress };
    this.show();
  }

  joinFromOffer(fragment: string): void {
    // A participant who opens an offer is already in a session.
    if (this.current !== undefined) return;
    this.handshake.joinFromOffer(fragment);
  }

  setDisplayName(name: string): void {
    const chosen = DisplayName.of(name);
    if (this.handshake.awaitsDisplayName) {
      const self = this.newIdentifier();
      this.handshake.answerAs(chosen === undefined ? { self } : { self, displayName: chosen });
      return;
    }
    const creating = this.creating;
    if (creating === undefined || creating.named) return;
    creating.named = true;
    void this.create(creating, chosen);
  }

  inviteSomeone(): void {
    if (this.current !== undefined) this.handshake.invite();
  }

  readACode(): void {
    // In a session, "Read a code" links the groups of a network split again (SC-28).
    if (this.current !== undefined && this.handshake.state === undefined) return;
    this.handshake.readACode();
  }

  showMyCodeAgain(): void {
    this.handshake.showMyCodeAgain();
  }

  swapRoles(): void {
    this.handshake.swapRoles();
  }

  cancelHandshake(): void {
    this.creating = undefined;
    this.handshake.cancel();
  }

  setFeedback(on: boolean): void {
    this.save({ ...this.record, feedback: on });
    this.show();
  }

  setLanguage(language: Language): void {
    this.save({ ...this.record, language });
    this.show();
  }

  async resumeAfterReload(): Promise<void> {
    const record = await this.ports.storage.load().catch(ignore);
    if (record !== undefined) this.record = record;
    this.show();
  }

  subscribe(listener: StateListener): Unsubscribe {
    this.listeners.add(listener);
    listener.changed(this.state);
    return () => this.listeners.delete(listener);
  }

  linkChecking(link: LinkId): void {
    this.handshake.linkChecking(link);
  }

  linkOpen(link: LinkId): void {
    this.mesh.linkOpen(link);
    this.handshake.linkOpen(link);
  }

  message(link: LinkId, bytes: Uint8Array): void {
    this.mesh.message(link, bytes);
  }

  linkClosed(link: LinkId): void {
    this.mesh.linkClosed(link);
    this.handshake.linkClosed(link);
  }

  hidden(): void {
    // The away notice comes with the networked session (DR-07).
  }

  visible(): void {
    this.handshake.visible();
  }

  private received(link: LinkId, envelope: Envelope): void {
    if (envelope.t === 'JoinRequest') {
      // The newcomer's first message names the participant at the other end of its QR handshake's link.
      if (this.mesh.peerOf(link) === undefined) this.mesh.identify(link, envelope.from);
      this.joinRequest(link, envelope);
    } else if (envelope.t === 'Welcome') {
      this.welcomed(link, envelope.body);
    } else if (envelope.t === 'Entry') {
      this.follow(envelope.from, envelope.body);
    } else if (envelope.t === 'ForwardedOffer') {
      void this.handshake.offered(envelope.from, link, envelope.body.data);
    } else if (envelope.t === 'ForwardedAnswer') {
      this.handshake.answered(envelope.from, envelope.body.data);
    }
    // A new member, or a new route to one, may start a forwarded handshake (SC-08).
    if (CHANGE_MEMBERS_OR_ROUTES.has(envelope.t)) this.handshake.reconcile();
  }

  /**
   * Any participant takes a newcomer's request: the leader admits it, and
   * another participant forwards it to the leader it follows, `to` naming
   * that leader, so that the relays on its route pass it on (SC-08).
   */
  private joinRequest(link: LinkId, envelope: Envelope & { readonly t: 'JoinRequest' }): void {
    const replica = this.current;
    if (replica === undefined) return;
    const { leader } = replica.session;
    if (leader.compare(replica.self) === 0) this.admit(link, envelope.body);
    else this.mesh.forward(leader, envelope);
  }

  /**
   * The leader admits the newcomer and welcomes it with the session, by the
   * route its request came (SC-03, SC-04, SC-05, SC-07, SC-08). A repeated
   * request, whose Welcome was lost, gets the same answer.
   */
  private admit(link: LinkId, body: JoinRequestBody): void {
    const replica = this.current;
    const app = this.app;
    if (replica === undefined || app === undefined) return;
    const known = replica.session.members.some(({ id }) => id.compare(body.participant) === 0);
    if (!known) {
      const applied = replica.session.admit(
        body.participant,
        body.displayName,
        body.realAddress,
        app,
      );
      // A full session refuses with SC-12.
      if (typeof applied === 'string' || applied.entry?.kind !== 'participantJoined') return;
      this.current = replica.record(applied);
      this.save({ ...this.record, session: encodeReplica(this.current) });
      this.tell('participantJoined', { name: applied.entry.displayName.text });
      // The newcomer learns it from Welcome's snapshot; every other member, from the entry.
      this.mesh.broadcast({ t: 'Entry', body: applied.entry }, body.participant);
    }
    const { session } = this.current ?? replica;
    this.mesh.send(link, { t: 'Welcome', body: session }, body.participant);
    this.admitted(body.participant);
    this.show();
  }

  /** A QR handshake whose newcomer is now a member ends, on the leader or another participant. */
  private admitted(newcomer: ParticipantId): void {
    const link = this.mesh.linkTo(newcomer);
    if (link !== undefined) this.handshake.admitted(link);
  }

  /** A follower applies the entry that its leader numbered (SC-04, SC-08). */
  private follow(sender: ParticipantId, entry: Entry): void {
    const replica = this.current;
    const app = this.app;
    if (replica === undefined || app === undefined) return;
    if (sender.compare(replica.session.leader) !== 0) return;
    const applied = replica.session.applyEntry(entry, app);
    if (typeof applied === 'string') return;
    this.current = replica.record(applied);
    this.save({ ...this.record, session: encodeReplica(this.current) });
    if (entry.kind === 'participantJoined') {
      this.tell('participantJoined', { name: entry.displayName.text });
      this.admitted(entry.subject);
    }
    this.show();
  }

  /** The newcomer is welcomed: the snapshot becomes its replica (SC-07). */
  private welcomed(link: LinkId, snapshot: Snapshot): void {
    const contract = this.apps.find((candidate) => candidate.id === snapshot.appId);
    if (contract === undefined) return;
    const newcomer = this.handshake.welcomed(link);
    if (newcomer === undefined) return;
    const app = new AppAdapter(contract);
    const session = Session.restore({ ...snapshot, limits: app.limits() });
    this.tell('youJoined', {});
    this.join(app, Replica.welcome(newcomer.self, session));
  }

  /** The creator is the first member, once it knows whether it publishes a real address (DR-02). */
  private async create(creating: Creating, chosen: DisplayName | undefined): Promise<void> {
    const realAddress = await creating.realAddress;
    // The creator may have cancelled meanwhile.
    if (this.creating !== creating) return;
    this.creating = undefined;
    const { app } = creating;
    const self = this.newIdentifier();
    const name = chosen ?? DisplayNames.defaultDisplayName([]);
    const creator = new Participant(self, name, 'connected', 0, realAddress);
    const sessionId = new SessionId(this.ports.random.bytes(IDENTIFIER_BYTES));
    const { session } = Session.create(sessionId, app.app.id, app.limits(), creator, app);
    this.join(app, Replica.welcome(self, session));
  }

  private join(app: AppAdapter, replica: Replica): void {
    this.app = app;
    this.current = replica;
    this.ports.storage.requestPersistence().catch(ignore);
    this.save({ ...this.record, session: encodeReplica(replica) });
    this.show();
  }

  private newIdentifier(): ParticipantId {
    return new ParticipantId(this.ports.random.bytes(IDENTIFIER_BYTES));
  }

  /** A new message replaces the last one, except those that stay until dismissed. */
  private tell(code: MessageCode, values: Readonly<Record<string, string>>): void {
    const id = this.nextMessage++;
    const kept = this.messages.filter(({ dismissible }) => dismissible);
    this.messages = [...kept, { id, code, values, dismissible: false }];
  }

  private save(record: SavedRecord): void {
    this.record = record;
    this.ports.storage.save(record).catch(ignore);
  }

  /** Shows the current screen, in the language chosen on this device, if any. */
  private show(): void {
    const { language, feedback } = this.record;
    const replica = this.current;
    const flow = this.handshake.state;
    const base: ViewState = {
      screen: 'shell',
      participants: replica === undefined ? [] : participants(replica),
      feedback,
      messages: this.messages,
      ...(language === undefined ? {} : { language }),
      ...(replica === undefined ? {} : sessionFields(replica)),
    };
    if (flow !== undefined) {
      const { side, rolesSwapped, ...shown } = flow;
      this.state = { ...base, ...shown, handshake: { side, rolesSwapped } };
    } else if (this.creating !== undefined) {
      this.state = { ...base, screen: 'displayName' };
    } else {
      this.state = { ...base, screen: replica === undefined ? 'shell' : 'session' };
    }
    for (const listener of this.listeners) listener.changed(this.state);
  }
}

function sessionFields({ session }: Replica): Pick<ViewState, 'appId' | 'appState'> {
  return {
    appId: session.appId,
    ...(session.appState === undefined ? {} : { appState: session.appState }),
  };
}

function participants({ session, self }: Replica): ViewState['participants'] {
  return session.members.map((member) => ({
    id: toBase64Url(member.id.bytes),
    displayName: member.displayName.text,
    connected: member.status === 'connected',
    isLocal: member.id.compare(self) === 0,
  }));
}
