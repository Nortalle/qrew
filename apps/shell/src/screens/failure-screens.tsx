import type { HandshakeFailure, HandshakeView, SessionApi, ViewState } from '@qrew/core';
import { Button, ScreenHeading, StatusMessage } from '@qrew/ui-kit';
import { m } from '../i18n/index.ts';
import { HandshakeLayout } from './handshake-layout.tsx';
import { usePageTitle } from './use-page-title.ts';

/**
 * The failures of sc-14-handshake-failure and sc-15-network-failure, each
 * with its own texts; otherSession, a return through another session's
 * code, and fullAfterMerge, a member refused over the app's maximum when
 * the groups are linked again, have sc-14's layout (mockups, Failure texts).
 */
export type ExplainedFailure = Extract<
  HandshakeFailure,
  | 'cameraDenied'
  | 'cameraMissing'
  | 'inAppBrowser'
  | 'localNetworkDenied'
  | 'linkClosedBeforeJoining'
  | 'linkFailedAfterSwap'
  | 'otherSession'
  | 'fullAfterMerge'
>;

/** Where a failure's one primary action leads (mockups, Failure texts). */
type Action = 'tryAgain' | 'backHome' | 'leave' | 'back' | 'startAgain';

/** A failure's texts, in the active language, and its primary action. */
export interface FailureTexts {
  readonly heading: string;
  /** The page title, before " – Qrew". */
  readonly title: string;
  readonly status: string;
  readonly why: string;
  readonly next: string;
  readonly button: string;
  readonly action: Action;
}

const EXPLAINED: ReadonlySet<HandshakeFailure> = new Set<ExplainedFailure>([
  'cameraDenied',
  'cameraMissing',
  'inAppBrowser',
  'localNetworkDenied',
  'linkClosedBeforeJoining',
  'linkFailedAfterSwap',
  'otherSession',
  'fullAfterMerge',
]);

/** Whether the failure has the texts of the failure screens. */
export function isExplainedFailure(failure: HandshakeFailure): failure is ExplainedFailure {
  return EXPLAINED.has(failure);
}

/**
 * The texts of a failure, word for word from the mockups (Failure texts,
 * sc-15-network-failure); `alone`: the participant is the session's only
 * one (SC-16); `max`: the app's maximum, which fullAfterMerge counts.
 * Called while rendering, so that the active language applies.
 */
export function failureTexts(
  failure: ExplainedFailure,
  side: HandshakeView['side'],
  alone: boolean,
  max = 0,
): FailureTexts {
  const newcomer = side === 'newcomer';
  switch (failure) {
    case 'cameraDenied':
      return {
        heading: m.failure_camera_denied_heading(),
        title: m.failure_camera_denied_title(),
        status: m.failure_camera_denied_status(),
        why: m.failure_camera_denied_why(),
        next: m.failure_camera_denied_next(),
        button: m.try_again(),
        action: 'tryAgain',
      };
    case 'cameraMissing':
      if (newcomer) {
        return {
          heading: m.failure_camera_missing_heading(),
          title: m.failure_camera_missing_title(),
          status: m.failure_camera_missing_status(),
          why: m.failure_camera_missing_why(),
          next: m.failure_camera_missing_next(),
          button: m.back_to_home(),
          action: 'backHome',
        };
      }
      // SC-16: the only participant goes back to the home screen; with others, to the session.
      return {
        heading: m.failure_cannot_invite_heading(),
        title: m.failure_cannot_invite_title(),
        status: m.failure_cannot_invite_status(),
        why: m.failure_cannot_invite_why(),
        next: alone ? m.failure_cannot_invite_next_alone() : m.failure_cannot_invite_next_others(),
        button: alone ? m.back_to_home() : m.back_to_session(),
        action: alone ? 'leave' : 'back',
      };
    case 'inAppBrowser':
      return {
        heading: m.failure_in_app_heading(),
        title: m.failure_in_app_title(),
        status: m.failure_in_app_status(),
        why: m.failure_in_app_why(),
        next: m.failure_in_app_next(),
        button: m.back(),
        action: 'back',
      };
    case 'localNetworkDenied':
      return {
        heading: m.failure_local_network_heading(),
        title: m.failure_local_network_title(),
        status: m.failure_local_network_status(),
        why: m.failure_local_network_why(),
        next: m.failure_local_network_next(),
        button: m.try_again(),
        action: 'tryAgain',
      };
    case 'linkClosedBeforeJoining':
      return {
        heading: m.failure_link_closed_heading(),
        title: m.failure_link_closed_title(),
        status: m.failure_link_closed_status(),
        why: m.failure_link_closed_why(),
        next: m.failure_link_closed_next(),
        button: m.try_again(),
        action: 'tryAgain',
      };
    case 'otherSession':
      // A returner's code from another session: back to its own, sc-23-disconnected (SC-24).
      return {
        heading: m.failure_other_session_heading(),
        title: m.failure_other_session_title(),
        status: m.failure_other_session_status(),
        why: m.failure_other_session_why(),
        next: m.failure_other_session_next(),
        button: m.back_to_session(),
        action: 'back',
      };
    case 'fullAfterMerge':
      // Refused when the groups were linked again, the device has left: back home (SC-28).
      return {
        heading: m.failure_full_after_merge_heading(),
        title: m.failure_full_after_merge_title(),
        status: m.failure_full_after_merge_status({ max }),
        why: m.failure_full_after_merge_why(),
        next: m.failure_full_after_merge_next(),
        button: m.back_to_home(),
        action: 'backHome',
      };
    case 'linkFailedAfterSwap':
      return {
        heading: m.network_failure_heading(),
        title: m.network_failure_title(),
        status: m.network_failure_status(),
        why: m.network_failure_why(),
        next: m.network_failure_next(),
        button: m.start_again(),
        action: 'startAgain',
      };
    default:
      return failure satisfies never;
  }
}

/**
 * Where this device's handshake starts again (mockups, Failure texts): on
 * the newcomer's device, as "Join a session" on the home screen, the camera
 * view reading the offer; on a participant's, a new invitation, the session
 * kept (sc-06-camera-starting).
 */
export function startAgain(api: SessionApi, side: HandshakeView['side']): void {
  if (side === 'participant') {
    api.inviteSomeone();
    return;
  }
  api.cancelHandshake();
  api.readACode();
}

function run(api: SessionApi, action: Action, side: HandshakeView['side']): void {
  switch (action) {
    case 'tryAgain':
    case 'startAgain':
      startAgain(api, side);
      return;
    case 'leave':
      api.leave();
      return;
    default:
      // Back, Back to the home screen, Back to the session: the screen before the handshake.
      api.cancelHandshake();
  }
}

export interface FailureScreenProps {
  readonly api: SessionApi;
  readonly state: ViewState;
  readonly handshake: HandshakeView;
  readonly failure: ExplainedFailure;
}

/**
 * sc-14-handshake-failure: a failure of SC-14 or SC-16 explained with what
 * to do and one primary action; sc-15-network-failure: the link did not
 * open after a role swap (SC-15). On arrival the focus moves to the h1.
 */
export function FailureScreen({ api, state, handshake, failure }: FailureScreenProps) {
  const texts = failureTexts(
    failure,
    handshake.side,
    state.participants.length <= 1,
    handshake.max,
  );
  usePageTitle(texts.title);
  return (
    <HandshakeLayout
      api={api}
      screen={
        failure === 'linkFailedAfterSwap' ? 'sc-15-network-failure' : 'sc-14-handshake-failure'
      }
      actions={
        <Button onPress={() => run(api, texts.action, handshake.side)}>{texts.button}</Button>
      }
    >
      <ScreenHeading>{texts.heading}</ScreenHeading>
      <StatusMessage icon="warning">{texts.status}</StatusMessage>
      <p className="m-0">{texts.why}</p>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-bold">{m.failure_what_to_do()}</h2>
        <p className="m-0">{texts.next}</p>
      </div>
    </HandshakeLayout>
  );
}
