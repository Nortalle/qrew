import type { AppContract, Json } from '@qrew/sdk';
import type { AppJson } from '../domain/app-json.ts';
import type { DomainEvent } from '../domain/applied.ts';
import { DisplayName } from '../domain/display-name.ts';
import { DisplayNames } from '../domain/display-names.ts';
import { Epoch } from '../domain/epoch.ts';
import type { Language } from '../domain/language.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import type { TimerId } from '../ports/clock.ts';
import type { SavedRecord } from '../ports/storage.ts';
import type { LinkFailure, LinkId, TransportListener } from '../ports/transport.ts';
import type { VisibilityListener } from '../ports/visibility.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import type { Envelope, Snapshot } from '../protocol/codec.ts';
import { LEAVE_GRACE } from '../protocol/constants.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { decodeReplica, encodeReplica } from '../protocol/replica-encoding.ts';
import { ActionPipeline } from './action-pipeline.ts';
import { AppAdapter } from './app-adapter.ts';
import { HandshakeRunner } from './handshake-runner.ts';
import { LeadershipRunner } from './leadership-runner.ts';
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
  'Entries',
  'Snapshot',
  'EpochStarted',
  'LinkState',
]);

/** Runs one device's part of a session through the ports. */

export class SessionLogic implements SessionApi, TransportListener, VisibilityListener {
  private readonly listeners = new Set<StateListener>();
  private state: ViewState = {
    screen: 'shell',
    participants: [],
    paused: false,
    disconnected: false,
    feedback: true,
    messages: [],
  };
  /** The device's saved record, as last loaded or saved; sound and vibration start on (sc-07-scanning). */
  private record: SavedRecord = { feedback: true };
  /** The session being created, until the creator chooses a display name. */
  private creating: Creating | undefined;
  /** The app of the session this device takes part in. */
  private app: AppAdapter | undefined;
  private current: Replica | undefined;
  /** This device hears no other member of its session (SC-23, ViewState.disconnected). */
  private disconnected = false;
  /** Disconnected, it started an epoch of its own: the state ends at the merge's outcome (SC-23, SC-24). */
  private ownEpoch = false;
  /** The explained screen of a member refused over the app's maximum by a merge, until its Back (SC-28). */
  private refusal: { readonly max: number } | undefined;
  private messages: readonly StatusMessage[] = [];
  private nextMessage = 1;
  /** Closes the links of the session this device left, LEAVE_GRACE after it left (SC-29). */
  private graceTimer: TimerId | undefined;
  private readonly mesh: MeshRunner;
  private readonly handshake: HandshakeRunner;
  private readonly pipeline: ActionPipeline;
  private readonly leadership: LeadershipRunner;

  constructor(
    private readonly ports: Ports,
    private readonly apps: readonly AppContract<Json>[],
    offerPrefix: string,
  ) {
    // The first message identifier is drawn first, before any participant or session identifier.
    this.mesh = new MeshRunner(ports.transport, ports.clock, ports.random, {
      self: () => this.current?.self ?? this.handshake.newcomerSelf,
      epoch: () => this.current?.session.epoch ?? Epoch.FIRST,
      seniority: () => this.current?.session.members.map(({ id }) => id) ?? [],
      received: (link, envelope) => this.received(link, envelope),
      routeChanged: (member) => {
        this.pipeline.routeChanged(member);
        this.leadership.routeChanged(member);
      },
      heartbeat: () => {
        const session = this.current?.session;
        if (session === undefined) return undefined;
        const { leader, last } = session;
        const merging = this.leadership.partnerShown();
        return {
          leader,
          lastSequence: last.n,
          lastEntryEpoch: last.entryEpoch,
          ...(merging === undefined ? {} : { merging }),
        };
      },
      silent: (member) => {
        // Before the group of one numbers anything: its disconnections then tell nothing (SC-23).
        if (!this.disconnected && this.hearsNoMember()) this.cutOff();
        this.leadership.silenceOf(member);
        this.show();
      },
      refusalSent: (link, max) => this.handshake.newcomerRefused(link, max),
    });
    this.handshake = new HandshakeRunner(ports, offerPrefix, this.mesh, {
      changed: () => this.show(),
      feedbackOn: () => this.record.feedback,
      replica: () => this.current,
      announce: (code, values) => this.tell(code, values),
      returning: () => this.leadership.returning(),
      merging: () => this.leadership.merging(),
      starting: () => this.leadership.newHandshake(),
    });
    this.pipeline = new ActionPipeline(this.mesh, {
      replica: () => this.current,
      app: () => this.app,
      catchingUp: () => this.leadership.catchingUp(),
      keep: (replica, events) => this.keep(replica, events),
    });
    this.leadership = new LeadershipRunner(this.mesh, this.pipeline, ports.clock, {
      replica: () => this.current,
      app: () => this.app,
      keep: (replica, events) => this.keep(replica, events),
      hidden: () => ports.visibility.isHidden(),
      merged: (bySnapshot) => this.merged(bySnapshot),
      mergeAbandoned: () => this.mergeAbandoned(),
      refusedInMerge: () => this.refusedInMerge(),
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
    this.endGrace();
    // Creating counts as joining (I-03): the throwaway offer of DR-02 starts now; a failure counts as no.
    const realAddress = this.ports.transport.publishesRealAddress().catch(() => false);
    this.creating = { app: new AppAdapter(app), realAddress };
    this.show();
  }

  /** A device with a saved session answers the offer as a returner (message protocol, Session identifier). */
  joinFromOffer(fragment: string): void {
    if (this.current === undefined) this.endGrace();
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

  /** In a session, "Read a code" brings this device back through the code read (SC-24). */
  readACode(): void {
    if (this.current === undefined) this.endGrace();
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
    this.refusal = undefined;
    this.handshake.cancel();
    this.show();
  }

  /** While disconnected from the others, an action is not kept, and the device says so (SC-23). */
  proposeAction(action: AppJson): void {
    if (this.disconnected) {
      this.tell('pausedUntilConnected', {});
      this.show();
      return;
    }
    this.pipeline.propose(action);
  }

  /** A message that stays until dismissed goes; the others stay (SC-28, DR-03). */
  dismissMessage(id: number): void {
    const kept = this.messages.filter((message) => !(message.dismissible && message.id === id));
    if (kept.length === this.messages.length) return;
    this.messages = kept;
    this.show();
  }

  setFeedback(on: boolean): void {
    this.save({ ...this.record, feedback: on });
    this.show();
  }

  setLanguage(language: Language): void {
    this.save({ ...this.record, language });
    this.show();
  }

  /**
   * The others are told (Leave); then the runners forget what they kept of
   * the session, and LEAVE_GRACE later the device closes its links and
   * forgets the session's members, since Leave and the relays of the grace
   * still need them. Its record keeps only the language and the sound and
   * vibration choice, and it shows the home screen (SC-29).
   */
  leave(): void {
    if (this.current === undefined) return;
    this.mesh.broadcast({ t: 'Leave', body: {} });
    this.leadership.forget();
    this.pipeline.forget();
    this.handshake.forget();
    this.current = undefined;
    this.app = undefined;
    this.disconnected = false;
    this.ownEpoch = false;
    this.messages = [];
    const { language, feedback } = this.record;
    this.save({ feedback, ...(language === undefined ? {} : { language }) });
    this.graceTimer = this.ports.clock.setTimer(LEAVE_GRACE, () => this.endGrace());
    this.show();
  }

  /**
   * Ends the grace of a session left: its links close, and the device
   * forgets its members. When LEAVE_GRACE passes, or at once when the device
   * creates or joins a session before, whose links the timer would close.
   */
  private endGrace(): void {
    if (this.graceTimer === undefined) return;
    this.ports.clock.cancelTimer(this.graceTimer);
    this.graceTimer = undefined;
    this.mesh.closeLinks();
  }

  /**
   * The saved record gives the language, the sound and vibration choice and
   * the session under way, if any: a record that cannot be loaded or read,
   * one of an older build included, counts as no saved session (DR-10).
   */
  async resumeAfterReload(): Promise<void> {
    const record = await this.ports.storage.load().catch(ignore);
    if (record !== undefined) this.record = record;
    if (record?.session !== undefined && this.current === undefined) this.resume(record.session);
    this.show();
  }

  /**
   * The session resumes from its saved replica, under the same participant
   * identifier: the device hears no member until a message arrives from it,
   * so it is disconnected from the others, its list from the saved replica,
   * and it starts an epoch of its own before it numbers anything or sends
   * a summary (SC-25, message protocol, Linking groups again, step 1).
   */
  private resume(saved: string): void {
    const apps = new Map(this.apps.map((contract) => [contract.id, new AppAdapter(contract)]));
    const replica = decodeReplica(saved, (appId) => apps.get(appId)?.limits());
    const app = replica instanceof Invalid ? undefined : apps.get(replica.session.appId);
    if (replica instanceof Invalid || app === undefined) return;
    this.app = app;
    this.current = replica;
    this.mesh.resumed(replica.session.members.map(({ id }) => id));
    if (this.hearsNoMember()) this.cutOff();
    this.leadership.resume();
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

  linkFailed(link: LinkId, reason: LinkFailure): void {
    this.handshake.linkFailed(link, reason);
  }

  /** A member whose page is hidden tells the others, which mark it away (DR-07). */
  hidden(): void {
    if (this.current !== undefined) this.mesh.broadcast({ t: 'Away', body: {} });
  }

  /** Back on the page, a member tells the others, then its election starts if its leader is gone (DR-07). */
  visible(): void {
    this.handshake.visible();
    if (this.current === undefined) return;
    this.mesh.broadcast({ t: 'Back', body: {} });
    this.leadership.visible();
  }

  private received(link: LinkId, envelope: Envelope): void {
    // A Welcome or a Snapshot of another session is dropped before any runner sees it (Ordering).
    if (
      (envelope.t === 'Welcome' || envelope.t === 'Snapshot') &&
      this.otherSession(envelope.body.id)
    ) {
      return;
    }
    const { rejoin } = envelope.t === 'JoinRequest' ? envelope.body : {};
    if (rejoin !== undefined && this.otherSession(rejoin.session)) {
      // A return through another session's code: refused at once, before the link's peer is identified (SC-24).
      this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'otherSession' } }, envelope.from);
      return;
    }
    if (envelope.t === 'JoinRequest') {
      // The newcomer's first message names the participant at the other end of its QR handshake's link.
      if (this.mesh.peerOf(link) === undefined) this.mesh.identify(link, envelope.from);
      this.joinRequest(link, envelope);
    } else if (envelope.t === 'Welcome') {
      this.welcomed(link, envelope.body);
    } else if (envelope.t === 'JoinRefused') {
      // busy: the newcomer asks again after JOIN_RETRY, showing nothing (SC-28, slice 5e).
      if (envelope.body.reason === 'full') this.handshake.refused(link, envelope.body.max);
      if (envelope.body.reason === 'otherSession') this.handshake.refusedOtherSession(link);
    } else if (envelope.t === 'ProposeAction') {
      this.pipeline.proposal(envelope.from, envelope.body);
    } else if (envelope.t === 'Entry') {
      this.entry(envelope);
    } else if (envelope.t === 'ActionRefused') {
      if (this.fromLeader(envelope)) this.pipeline.refused(envelope.body, envelope.e);
    } else if (envelope.t === 'ForwardedOffer') {
      void this.handshake.offered(envelope.from, link, envelope.body.data);
    } else if (envelope.t === 'ForwardedAnswer') {
      this.handshake.answered(envelope.from, envelope.body.data);
    } else if (envelope.t === 'GroupSummary') {
      this.leadership.groupSummary(envelope.from, envelope.body);
    } else if (envelope.t === 'GroupSeen') {
      this.leadership.groupSeen(envelope.from, envelope.body);
    } else {
      this.toLeadership(envelope);
    }
    // A new member, or a new route to one, may start a forwarded handshake (SC-08).
    if (CHANGE_MEMBERS_OR_ROUTES.has(envelope.t)) this.handshake.reconcile();
    if (this.hearsAgain()) this.reconnected();
  }

  /**
   * This device hears no other member any more (SC-23): below the state's
   * status show only the messages told since, those that stay until
   * dismissed aside (step 5c's code review, F12).
   */
  private cutOff(): void {
    this.disconnected = true;
    this.messages = this.messages.filter((message) => message.dismissible);
  }

  /** Whether this device is a member of a session other than this one (message protocol, Session identifier). */
  private otherSession(id: SessionId): boolean {
    const own = this.current?.session.id;
    return own !== undefined && toBase64Url(own.bytes) !== toBase64Url(id.bytes);
  }

  /** Whether this device is a member of a session that has another member, none of whom it hears (SC-23). */
  private hearsNoMember(): boolean {
    const replica = this.current;
    if (replica === undefined) return false;
    const others = replica.session.members.filter(({ id }) => id.compare(replica.self) !== 0);
    return others.length > 0 && others.every(({ id }) => !this.mesh.isHeard(id));
  }

  /**
   * Whether this device, disconnected from the others, follows again a
   * leader that it hears, another member heard: at once if it started no
   * epoch of its own, never otherwise, the merge's outcome ending it then
   * (SC-23, SC-24).
   */
  private hearsAgain(): boolean {
    const replica = this.current;
    if (!this.disconnected || this.ownEpoch || replica === undefined) return false;
    return this.mesh.isHeard(replica.session.leader) && !this.hearsNoMember();
  }

  /**
   * A merge reached its outcome: the QR handshake screens end, the
   * forwarded handshakes start with the members it has no link with, and
   * a device disconnected from the others is so no more (SC-23, SC-24).
   */
  private merged(bySnapshot: boolean): void {
    this.handshake.mergeEnded();
    // Its own Snapshot after a merge ends every forwarded handshake that ended relayed or refused (step 6).
    if (bySnapshot) this.handshake.forgetUnlinked();
    this.handshake.reconcile();
    if (this.disconnected) this.reconnected();
    else this.show();
  }

  /**
   * A merge whose kept leader vanished was abandoned: the QR handshake
   * screens end, and the device, still disconnected from the others, says
   * that it could not link again (SC-23, SC-24).
   */
  private mergeAbandoned(): void {
    this.handshake.mergeEnded();
    this.tell('notLinkedAgain', {});
    this.show();
  }

  /**
   * The kept leader of a merge refused this device over the app's maximum
   * (SC-28, step 4): it leaves as leave does, its Leave telling the others
   * of its group, and shows the explained screen with fullAfterMerge and
   * its own app's maximum, whether or not a QR handshake was under way;
   * its Back to the home screen is cancelHandshake.
   */
  private refusedInMerge(): void {
    const max = this.app?.limits().max;
    this.leave();
    if (max !== undefined) this.refusal = { max };
    this.show();
  }

  /** The device is no longer disconnected from the others, and says so (SC-23, SC-24). */
  private reconnected(): void {
    this.disconnected = false;
    this.ownEpoch = false;
    this.tell('connectedAgain', {});
    this.show();
  }

  /**
   * An Entry counts from the leader that this device follows; one from a
   * leader of a newer epoch is kept with that leader's EpochStarted, if
   * this device kept it aside (message protocol, Ordering).
   */
  private entry(envelope: Envelope & { readonly t: 'Entry' }): void {
    const epoch = this.current?.session.epoch;
    if (this.fromLeader(envelope)) this.pipeline.entry(envelope.body, envelope.e);
    else if (epoch?.isOlderThan(envelope.e) === true) {
      this.leadership.newerEntry(envelope.from, envelope.body, envelope.e);
    }
  }

  /**
   * The messages of elections, epochs and catching up go to the leadership
   * runner; from the leader that this device follows, a Heartbeat also goes
   * to the action pipeline, and Entries and a Snapshot repair its log, unless
   * it catches up from them as a new leader (message protocol, Ordering).
   */
  private toLeadership(envelope: Envelope): void {
    const { from, e } = envelope;
    const repairs = this.fromLeader(envelope) && !this.leadership.catchingUp();
    if (envelope.t === 'Snapshot' && this.leadership.awaitsMergeFrom(from)) {
      this.leadership.mergeSnapshot(from, envelope.body, e);
    } else if (envelope.t === 'ResyncRequest' && this.leadership.resyncRequest(from, e)) {
      // A participant of a merge's other group asked for its merge Snapshot again.
    } else if (envelope.t === 'Away') this.leadership.awayOf(from);
    else if (envelope.t === 'Leave') this.leadership.leaveOf(from);
    else if (envelope.t === 'Back') this.leadership.backOf(from);
    else if (envelope.t === 'Heartbeat') this.heartbeat(envelope);
    else if (envelope.t === 'EpochStarted') this.leadership.epochStarted(from, envelope.body, e);
    else if (envelope.t === 'EpochAck') this.leadership.epochAck(from, envelope.body);
    else if (envelope.t === 'EntriesRequest') this.leadership.entriesRequest(from, envelope.body);
    else if (envelope.t === 'ResyncRequest') this.pipeline.resyncRequest(from, envelope.body);
    else if (envelope.t === 'Entries' && repairs) this.pipeline.entries(envelope.body, e);
    else if (envelope.t === 'Entries') this.leadership.entries(from, envelope.body, e);
    else if (envelope.t === 'Snapshot' && repairs) this.pipeline.resync(envelope.body, e);
    else if (envelope.t === 'Snapshot') this.leadership.snapshot(from, envelope.body, e);
  }

  /** A Heartbeat: to the leadership runner, and from the leader it follows, to the action pipeline. */
  private heartbeat(envelope: Envelope & { readonly t: 'Heartbeat' }): void {
    const { from, e, body } = envelope;
    const leader = this.fromLeader(envelope) && body.leader.compare(from) === 0;
    this.leadership.heartbeat(from, body, e);
    if (leader && this.fromLeader(envelope)) this.pipeline.leaderHeartbeat(body);
  }

  /** Whether a message comes from the leader that this device follows: only its entries and refusals count. */
  private fromLeader({ from }: Envelope): boolean {
    return this.current?.session.leader.compare(from) === 0;
  }

  /**
   * Any participant takes a newcomer's request: the leader admits it, and
   * another participant forwards it to the leader it follows, `to` naming
   * that leader, so that the relays on its route pass it on (SC-08).
   */
  private joinRequest(link: LinkId, envelope: Envelope & { readonly t: 'JoinRequest' }): void {
    const replica = this.current;
    if (replica === undefined) return;
    const { leader, members } = replica.session;
    const { group, participant } = envelope.body;
    const returns = group !== undefined && members.some(({ id }) => id.compare(participant) === 0);
    if (leader.compare(replica.self) !== 0) this.mesh.forward(leader, envelope);
    // A member that comes back starts a merge, keeping its place (SC-24, SC-26).
    else if (returns) this.leadership.joinRequest(link, envelope.body);
    else this.pipeline.admit(link, envelope.body);
  }

  /**
   * The replica that a command gave becomes this device's and is saved. Of
   * its domain events, a newcomer's joining is told on the screen and ends
   * the QR handshake that brought it, on the leader as on any other
   * participant (SC-04, SC-08), and ends this device's disconnection when
   * it hears the newcomer (SC-23); a member disconnected (SC-22), unless
   * this device is disconnected itself or is that member (SC-23), back
   * (SC-24) or that left (SC-29) is told, and so are this device's actions
   * discarded by a merge or
   * lost in a resync, until dismissed (SC-28, DR-03); an action numbered shows only as the new app state, and
   * a refused action is not shown (SC-18). Then the state is shown.
   */
  private keep(replica: Replica, events: readonly DomainEvent[]): void {
    const before = this.current;
    this.current = replica;
    this.save({ ...this.record, session: encodeReplica(replica) });
    // A newcomer admitted into its group, which it hears, ends it; its joining is told instead (SC-23).
    if (events.some(({ kind }) => kind === 'participantJoined') && !this.hearsNoMember()) {
      this.disconnected = false;
      this.ownEpoch = false;
    }
    const self = replica.self;
    const leads = events.some(
      ({ kind, participant }) => kind === 'leaderChanged' && participant.compare(self) === 0,
    );
    if (this.disconnected && leads) this.ownEpoch = true;
    for (const { kind, participant } of events) {
      if (kind === 'actionsDiscarded' || kind === 'actionsLost') this.tell(kind, {}, true);
      if (kind === 'participantCameBack') {
        const member = replica.session.members.find(({ id }) => id.compare(participant) === 0);
        if (member !== undefined) this.tell('participantBack', { name: member.displayName.text });
        // Its forwarded handshake that ended relayed or refused ends, and the QR one that brought it back (SC-24).
        this.handshake.forgetUnlinked((peer) => peer.compare(participant) === 0);
        const link = this.mesh.linkTo(participant);
        if (link !== undefined) this.handshake.admitted(link);
      }
      // The disconnections that its group of one numbers, and its own, tell nothing: no text names the side that lost the network (SC-23).
      if (
        kind === 'participantDisconnected' &&
        !this.disconnected &&
        participant.compare(self) !== 0
      ) {
        const member = replica.session.members.find(({ id }) => id.compare(participant) === 0);
        if (member !== undefined) {
          this.tell('participantDisconnected', { name: member.displayName.text });
        }
      }
      if (kind === 'participantLeft') {
        const member = before?.session.members.find(({ id }) => id.compare(participant) === 0);
        if (member !== undefined) this.tell('participantLeft', { name: member.displayName.text });
      }
      if (kind !== 'participantJoined') continue;
      const member = replica.session.members.find(({ id }) => id.compare(participant) === 0);
      if (member !== undefined) this.tell('participantJoined', { name: member.displayName.text });
      const link = this.mesh.linkTo(participant);
      if (link !== undefined) this.handshake.admitted(link);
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
    const session = Session.restore({
      ...snapshot,
      baseLastAction: snapshot.lastAction,
      limits: app.limits(),
    });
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
  private tell(
    code: MessageCode,
    values: Readonly<Record<string, string>>,
    dismissible = false,
  ): void {
    const id = this.nextMessage++;
    const kept = this.messages.filter((message) => message.dismissible);
    this.messages = [...kept, { id, code, values, dismissible }];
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
      participants: replica === undefined ? [] : participants(replica, this.disconnected),
      paused: replica?.session.isPaused() ?? false,
      disconnected: this.disconnected,
      feedback,
      messages: this.messages,
      ...(language === undefined ? {} : { language }),
      ...(replica === undefined ? {} : sessionFields(replica)),
    };
    if (flow !== undefined) {
      const { side, rolesSwapped, failure, max, ...shown } = flow;
      const explains = {
        ...(failure === undefined ? {} : { failure }),
        ...(max === undefined ? {} : { max }),
      };
      this.state = { ...base, ...shown, handshake: { side, rolesSwapped, ...explains } };
    } else if (this.refusal !== undefined) {
      const handshake = { side: 'newcomer', rolesSwapped: false, ...this.refusal } as const;
      this.state = {
        ...base,
        screen: 'explained',
        handshake: { ...handshake, failure: 'fullAfterMerge' },
      };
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

/** The replica's members; disconnected from the others, every other one is shown disconnected (SC-23). */
function participants(
  { session, self }: Replica,
  disconnected: boolean,
): ViewState['participants'] {
  return session.members.map((member) => {
    const isLocal = member.id.compare(self) === 0;
    return {
      id: toBase64Url(member.id.bytes),
      displayName: member.displayName.text,
      connected: member.status === 'connected' && (isLocal || !disconnected),
      isLocal,
    };
  });
}
