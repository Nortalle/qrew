import type { AppContract, Json } from '@qrew/sdk';
import { DisplayName } from '../domain/display-name.ts';
import { DisplayNames } from '../domain/display-names.ts';
import type { Language } from '../domain/language.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import type { SavedRecord } from '../ports/storage.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { encodeReplica } from '../protocol/replica-encoding.ts';
import { AppAdapter } from './app-adapter.ts';
import type { Ports } from './ports.ts';
import type { SessionApi, StateListener, Unsubscribe } from './session-api.ts';
import type { ViewState } from './view-state.ts';

const IDENTIFIER_BYTES = 16;

/** A record that cannot be saved or read counts as one that vanished: the device would join as a newcomer (DR-10). */
const ignore = () => undefined;

/** Runs one device's part of a session through the ports. */
export class SessionLogic implements SessionApi {
  private readonly listeners = new Set<StateListener>();
  private state: ViewState = { screen: 'shell', participants: [] };
  /** The device's saved record, as last loaded or saved; sound and vibration start on (sc-07-scanning). */
  private record: SavedRecord = { feedback: true };
  private chosenApp: AppAdapter | undefined;
  private current: Replica | undefined;

  constructor(
    private readonly ports: Ports,
    private readonly apps: readonly AppContract<Json>[],
  ) {}

  /** This device's copy of the session, for the tests' steps; the screens see only the view state. */
  get replica(): Replica | undefined {
    return this.current;
  }

  createSession(appId: string): void {
    const app = this.apps.find((candidate) => candidate.id === appId);
    if (app === undefined) return;
    this.chosenApp = new AppAdapter(app);
    this.show({ screen: 'displayName', participants: [] });
  }

  setDisplayName(name: string): void {
    const app = this.chosenApp;
    if (app === undefined) return;
    const self = new ParticipantId(this.ports.random.bytes(IDENTIFIER_BYTES));
    const creator = new Participant(
      self,
      DisplayName.of(name) ?? DisplayNames.defaultDisplayName([]),
      'connected',
    );
    const sessionId = new SessionId(this.ports.random.bytes(IDENTIFIER_BYTES));
    const { session } = Session.create(sessionId, app.app.id, app.limits(), creator, app);
    this.current = Replica.welcome(self, session);
    this.ports.storage.requestPersistence().catch(ignore);
    this.save({ ...this.record, session: encodeReplica(this.current) });
    this.show(this.sessionView(this.current));
  }

  cancelHandshake(): void {
    this.chosenApp = undefined;
    this.show({ screen: 'shell', participants: [] });
  }

  setLanguage(language: Language): void {
    this.save({ ...this.record, language });
    this.show(this.state);
  }

  async resumeAfterReload(): Promise<void> {
    const record = await this.ports.storage.load().catch(ignore);
    if (record !== undefined) this.record = record;
    this.show(this.state);
  }

  subscribe(listener: StateListener): Unsubscribe {
    this.listeners.add(listener);
    listener.changed(this.state);
    return () => this.listeners.delete(listener);
  }

  private sessionView(replica: Replica): ViewState {
    const { session, self } = replica;
    return {
      screen: 'session',
      appId: session.appId,
      ...(session.appState === undefined ? {} : { appState: session.appState }),
      participants: session.members.map((member) => ({
        id: toBase64Url(member.id.bytes),
        displayName: member.displayName.text,
        connected: member.status === 'connected',
        isLocal: member.id.compare(self) === 0,
      })),
    };
  }

  private save(record: SavedRecord): void {
    this.record = record;
    this.ports.storage.save(record).catch(ignore);
  }

  /** Shows a screen's state in the language chosen on this device, if any. */
  private show({ language: _shown, ...state }: ViewState): void {
    const { language } = this.record;
    this.state = language === undefined ? state : { ...state, language };
    for (const listener of this.listeners) listener.changed(this.state);
  }
}
