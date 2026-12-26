import type { AppContract, Json } from '@qrew/sdk';
import type { AppJson } from '../domain/app-json.ts';
import type { DomainEvent } from '../domain/applied.ts';
import { DisplayName } from '../domain/display-name.ts';
import { DisplayNames } from '../domain/display-names.ts';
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
import type { Envelope, Snapshot } from '../protocol/messages.ts';
import { LEAVE_GRACE } from '../protocol/constants.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { decodeReplica, encodeReplica } from '../protocol/replica-encoding.ts';
import type { ActionPipeline } from './action-pipeline.ts';
import { AppAdapter } from './app-adapter.ts';
import { Connectivity } from './connectivity.ts';
import type { HandshakeRunner } from './handshake-runner.ts';
import type { LeadershipRunner } from './leadership-runner.ts';
import type { MeshRunner } from './mesh-runner.ts';
import type { MessageRouter } from './message-router.ts';
import type { Ports } from './ports.ts';
import type { SessionApi, StateListener, Unsubscribe } from './session-api.ts';
import { viewOf } from './view-projection.ts';
import type { MessageCode, StatusMessage, ViewState } from './view-state.ts';
import { wire } from './wiring.ts';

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
  private readonly router: MessageRouter;
  private readonly connectivity: Connectivity;

  constructor(
    private readonly ports: Ports,
    private readonly apps: readonly AppContract<Json>[],
    offerPrefix: string,
  ) {
    ({
      mesh: this.mesh,
      handshake: this.handshake,
      pipeline: this.pipeline,
      leadership: this.leadership,
      router: this.router,
    } = wire(ports, offerPrefix, {
      replica: () => this.current,
      app: () => this.app,
      feedbackOn: () => this.record.feedback,
      received: (link, envelope) => this.received(link, envelope),
      silent: (member) => this.silent(member),
      show: () => this.show(),
      tell: (code, values) => this.tell(code, values),
      keep: (replica, events) => this.keep(replica, events),
      merged: (bySnapshot) => this.merged(bySnapshot),
      mergeAbandoned: () => this.mergeAbandoned(),
      refusedInMerge: () => this.refusedInMerge(),
      welcomed: (link, snapshot) => this.welcomed(link, snapshot),
    }));
    this.connectivity = new Connectivity((member) => this.mesh.isHeard(member));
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
    if (this.connectivity.disconnected) {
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
    this.connectivity.reconnect();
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
    if (this.connectivity.hearsNoMember(this.current)) this.cutOff();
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
    if (this.router.route(link, envelope) && this.connectivity.hearsAgain(this.current)) {
      this.reconnected();
    }
  }

  /**
   * A member went silent: a device that hears no one is cut off before its
   * group of one numbers anything, so that its disconnections then tell
   * nothing (SC-23).
   */
  private silent(member: ParticipantId): void {
    if (!this.connectivity.disconnected && this.connectivity.hearsNoMember(this.current)) {
      this.cutOff();
    }
    this.leadership.silenceOf(member);
    this.show();
  }

  /**
   * This device hears no other member any more (SC-23): below the state's
   * status show only the messages told since, those that stay until
   * dismissed aside (step 5c's code review, F12).
   */
  private cutOff(): void {
    this.connectivity.cutOff();
    this.messages = this.messages.filter((message) => message.dismissible);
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
    if (this.connectivity.disconnected) this.reconnected();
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
    this.connectivity.reconnect();
    this.tell('connectedAgain', {});
    this.show();
  }

  /**
   * The replica that a command gave becomes this device's and is saved. Of
   * its domain events, a newcomer's joining is told on the screen and ends
   * the QR handshake that brought it, on the leader as on any other
   * participant (SC-04, SC-08), and ends this device's disconnection when
   * it hears the newcomer (SC-23); a member disconnected (SC-22), unless
   * this device is disconnected itself or is that member (SC-23), back,
   * unless it is this device (SC-24), or that left (SC-29) is told, and so
   * are this device's actions discarded by a merge or lost in a resync,
   * until dismissed (SC-28, DR-03); an action numbered shows only as the
   * new app state, and a refused action is not shown (SC-18). Then the
   * state is shown.
   */
  private keep(replica: Replica, events: readonly DomainEvent[]): void {
    const before = this.current;
    this.current = replica;
    this.save({ ...this.record, session: encodeReplica(replica) });
    // A newcomer admitted into its group, which it hears, ends it; its joining is told instead (SC-23).
    if (
      events.some(({ kind }) => kind === 'participantJoined') &&
      !this.connectivity.hearsNoMember(replica)
    ) {
      this.connectivity.reconnect();
    }
    const self = replica.self;
    const leads = events.some(
      ({ kind, participant }) => kind === 'leaderChanged' && participant.equals(self),
    );
    if (leads) this.connectivity.becameLeader();
    for (const { kind, participant } of events) {
      if (kind === 'actionsDiscarded' || kind === 'actionsLost') this.tell(kind, {}, true);
      if (kind === 'participantCameBack') {
        const member = replica.session.members.find(({ id }) => id.equals(participant));
        // Its own return tells nothing: connectedAgain says it (SC-23, SC-24).
        if (member !== undefined && !participant.equals(self)) {
          this.tell('participantBack', { name: member.displayName.text });
        }
        // Its forwarded handshake that ended relayed or refused ends, and the QR one that brought it back (SC-24).
        this.handshake.forgetUnlinked((peer) => peer.equals(participant));
        const link = this.mesh.linkTo(participant);
        if (link !== undefined) this.handshake.admitted(link);
      }
      // The disconnections that its group of one numbers, and its own, tell nothing: no text names the side that lost the network (SC-23).
      if (
        kind === 'participantDisconnected' &&
        !this.connectivity.disconnected &&
        !participant.equals(self)
      ) {
        const member = replica.session.members.find(({ id }) => id.equals(participant));
        if (member !== undefined) {
          this.tell('participantDisconnected', { name: member.displayName.text });
        }
      }
      if (kind === 'participantLeft') {
        const member = before?.session.members.find(({ id }) => id.equals(participant));
        if (member !== undefined) this.tell('participantLeft', { name: member.displayName.text });
      }
      if (kind !== 'participantJoined') continue;
      const member = replica.session.members.find(({ id }) => id.equals(participant));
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
    this.state = viewOf({
      record: this.record,
      replica: this.current,
      disconnected: this.connectivity.disconnected,
      messages: this.messages,
      handshake: this.handshake.state,
      refusal: this.refusal,
      creating: this.creating !== undefined,
    });
    for (const listener of this.listeners) listener.changed(this.state);
  }
}
