import type { AppJson } from '../domain/app-json.ts';
import type { HandshakeFailure } from '../domain/handshake-failure.ts';
import type { Language } from '../domain/language.ts';
import type { PreviewHandle } from '../ports/camera.ts';
import type { GuidanceMessage } from './scan-guidance.ts';

/** The screen to show, one per state of the mockups that the session logic reaches. */
export type Screen =
  | 'shell'
  | 'displayName'
  | 'startingCamera'
  | 'offerShown'
  | 'scanning'
  | 'answerShown'
  | 'answerSwapOffered'
  /** After a role swap, no check reached the answer shown: it stays, beside what to do (SC-15). */
  | 'answerExplained'
  | 'linking'
  | 'swapOffered'
  | 'explained'
  | 'session';

/** This device's side of a QR handshake: it shows the first code, or it joins. */
export type HandshakeSide = 'participant' | 'newcomer';

/** The QR handshake under way, for the texts of its screens (SC-10, SC-11). */
export interface HandshakeView {
  readonly side: HandshakeSide;
  /** After a role swap, the newcomer shows the offer (SC-11). */
  readonly rolesSwapped: boolean;
  /** On the explained screen, what it explains (SC-12, SC-13). */
  readonly failure?: HandshakeFailure;
  /** With sessionFull, the app's maximum that JoinRefused carries (SC-12); with fullAfterMerge, the app's own (SC-28). */
  readonly max?: number;
}

/** One status message of the mockups; the shell's catalogs give its text (SC-34). */
export type MessageCode =
  | 'youJoined'
  | 'participantJoined'
  /** A member is disconnected: values.name (SC-22). */
  | 'participantDisconnected'
  | 'participantLeft'
  /** The newcomer could not join, the session full: values.max, the app's maximum (SC-12). */
  | 'newcomerRefusedFull'
  /** The newcomer could not join: the QR link closed before its admission (step 5a). */
  | 'newcomerLinkClosed'
  /** A member came back: values.name (SC-24). */
  | 'participantBack'
  /** An action tried while this device is disconnected from the others was not kept (SC-23). */
  | 'pausedUntilConnected'
  /** This device is no longer disconnected from the others (SC-23, SC-24). */
  | 'connectedAgain'
  /** A merge that this device abandoned, its kept leader gone: it is still disconnected (SC-24). */
  | 'notLinkedAgain'
  /** A merge discarded this device's actions: it stays until dismissed (SC-28, DR-03). */
  | 'actionsDiscarded'
  /** This device's last actions were lost in a resync: it stays until dismissed (DR-03). */
  | 'actionsLost';

export interface StatusMessage {
  readonly id: number;
  readonly code: MessageCode;
  /** The values that its text names, such as a participant's display name. */
  readonly values: Readonly<Record<string, string>>;
  readonly dismissible: boolean;
}

/**
 * The messages shown once `message` is told: it replaces the last one, except
 * those that stay until dismissed; one that stays replaces an earlier one of
 * its code, so that the screen shows at most one of each (mockups, Status
 * messages).
 */
export function withMessage(
  messages: readonly StatusMessage[],
  message: StatusMessage,
): readonly StatusMessage[] {
  const kept = messages.filter(
    (shown) => shown.dismissible && !(message.dismissible && shown.code === message.code),
  );
  return [...kept, message];
}

/** A participant, as the screens show it. */
export interface ParticipantView {
  /** Opaque: the screens compare identifiers and never read them. */
  readonly id: string;
  readonly displayName: string;
  readonly connected: boolean;
  readonly isLocal: boolean;
}

/** The state that the screens show. */
export interface ViewState {
  readonly screen: Screen;
  readonly appId?: string;
  readonly appState?: AppJson;
  readonly participants: readonly ParticipantView[];
  /** The app started, and fewer members than its minimum are connected: the screens show the waiting state (DR-17). */
  readonly paused: boolean;
  /**
   * This device is a member, the session has another member, and it hears
   * none of them: the session screen is sc-23-disconnected, whatever paused
   * says; its own participant has no status and every other is
   * disconnected (SC-23).
   */
  readonly disconnected: boolean;
  /** The language chosen on this device; absent: the browser's (SC-32). */
  readonly language?: Language;
  /** Sound and vibration while reading a code (DR-05). */
  readonly feedback: boolean;
  /** Present during a QR handshake. */
  readonly handshake?: HandshakeView;
  /** The text drawn as a QR code: the offer URL, the answer or a refusal code (SC-06, SC-07, SC-13). */
  readonly code?: string;
  /** The camera's live image, while the camera view shows it. */
  readonly cameraPreview?: PreviewHandle;
  /** The scan guidance shown and announced in the camera view (DR-05), and "code read" on the screen that follows a code read at once. */
  readonly scanGuidance?: GuidanceMessage;
  /** At most one message, except those that stay until dismissed. */
  readonly messages: readonly StatusMessage[];
}
