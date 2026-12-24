import type { Replica } from '../domain/replica.ts';
import type { SavedRecord } from '../ports/storage.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import type { HandshakeState } from './handshake/qr-handshake.ts';
import type { StatusMessage, ViewState } from './view-state.ts';

/** What the screen shown depends on. */
export interface ViewInput {
  readonly record: SavedRecord;
  readonly replica: Replica | undefined;
  readonly disconnected: boolean;
  readonly messages: readonly StatusMessage[];
  /** The QR handshake under way, if any. */
  readonly handshake: HandshakeState | undefined;
  /** A member refused over the app's maximum by a merge, until its Back (SC-28). */
  readonly refusal: { readonly max: number } | undefined;
  /** The creator chooses its display name. */
  readonly creating: boolean;
}

/** The current screen, in the language chosen on this device, if any: no effect. */
export function viewOf({
  record,
  replica,
  disconnected,
  messages,
  handshake: flow,
  refusal,
  creating,
}: ViewInput): ViewState {
  const { language, feedback } = record;
  const base: ViewState = {
    screen: 'shell',
    participants: replica === undefined ? [] : participants(replica, disconnected),
    paused: replica?.session.isPaused() ?? false,
    disconnected,
    feedback,
    messages,
    ...(language === undefined ? {} : { language }),
    ...(replica === undefined ? {} : sessionFields(replica)),
  };
  if (flow !== undefined) {
    const { side, rolesSwapped, failure, max, ...shown } = flow;
    const explains = {
      ...(failure === undefined ? {} : { failure }),
      ...(max === undefined ? {} : { max }),
    };
    return { ...base, ...shown, handshake: { side, rolesSwapped, ...explains } };
  }
  if (refusal !== undefined) {
    const handshake = { side: 'newcomer', rolesSwapped: false, ...refusal } as const;
    return { ...base, screen: 'explained', handshake: { ...handshake, failure: 'fullAfterMerge' } };
  }
  if (creating) return { ...base, screen: 'displayName' };
  return { ...base, screen: replica === undefined ? 'shell' : 'session' };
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
    const isLocal = member.id.equals(self);
    return {
      id: toBase64Url(member.id.bytes),
      displayName: member.displayName.text,
      connected: member.status === 'connected' && (isLocal || !disconnected),
      isLocal,
    };
  });
}
