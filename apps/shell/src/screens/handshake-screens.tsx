import type { GuidanceMessage, HandshakeView, Screen, SessionApi, ViewState } from '@qrew/core';
import {
  Button,
  CameraView,
  ProgressBar,
  ProgressList,
  QrCode,
  ScreenHeading,
  StatusMessage,
  Switch,
} from '@qrew/ui-kit';
import { m } from '../i18n/index.ts';
import { startAgain } from './failure-screens.tsx';
import { HandshakeLayout } from './handshake-layout.tsx';
import { readsOffer, stepOf } from './handshake-steps.ts';
import { usePageTitle } from './use-page-title.ts';

export interface HandshakeScreenProps {
  readonly api: SessionApi;
  readonly state: ViewState;
  readonly handshake: HandshakeView;
}

function Steps({ state, handshake }: Omit<HandshakeScreenProps, 'api'>) {
  const { label, step } = stepOf(state.screen, handshake);
  return <ProgressList label={label} step={step} steps={2} />;
}

function Intro({ heading, text }: { readonly heading: string; readonly text: string }) {
  return (
    <div className="flex flex-col gap-2">
      <ScreenHeading>{heading}</ScreenHeading>
      <p className="m-0">{text}</p>
    </div>
  );
}

/** sc-06-camera-starting: the camera starts before the offer is shown (SC-06, DR-01). */
export function CameraStartingScreen({ api, state, handshake }: HandshakeScreenProps) {
  usePageTitle(m.camera_starting_heading());
  return (
    <HandshakeLayout api={api} screen="sc-06-camera-starting">
      <Steps state={state} handshake={handshake} />
      <Intro heading={m.camera_starting_heading()} text={m.camera_starting_intro()} />
      {/* Empty until the camera runs: no offer is shown before (D-10). */}
      <div className="flex h-58 w-full items-center justify-center rounded-md border-2 border-dashed border-line p-4 text-center text-muted">
        {m.camera_starting_placeholder()}
      </div>
      <ProgressBar label={m.camera_starting_heading()}>{m.camera_starting_progress()}</ProgressBar>
    </HandshakeLayout>
  );
}

/**
 * sc-06-offer-shown and sc-11-fresh-offer-shown: the device shows the offer
 * with its camera running; sc-07-answer-shown: it shows its answer and waits,
 * and offers to swap roles once no check has reached it in time
 * (sc-10-swap-offered-answer-shown, DR-04), or after a role swap says what
 * to do (sc-15-network-failure-answer-shown, SC-15): the same screen, its
 * status announced without moving the focus.
 */
export function CodeShownScreen({ api, state, handshake }: HandshakeScreenProps) {
  const swap = state.screen === 'answerSwapOffered';
  const explained = state.screen === 'answerExplained';
  const answer = swap || explained || state.screen === 'answerShown';
  const fresh = handshake.rolesSwapped && !answer;
  const texts = answer
    ? {
        heading: m.answer_heading(),
        title: m.answer_heading(),
        intro: m.answer_intro(),
        alt: m.answer_alt(),
      }
    : fresh
      ? {
          heading: m.fresh_offer_heading(),
          title: m.fresh_offer_heading(),
          intro: m.fresh_offer_intro(),
          alt: m.fresh_offer_alt(),
        }
      : {
          heading: m.offer_heading(),
          title: m.offer_title(),
          intro: m.offer_intro(),
          alt: m.offer_alt(),
        };
  usePageTitle(texts.title);
  const screen = answer
    ? 'sc-07-answer-shown'
    : fresh
      ? 'sc-11-fresh-offer-shown'
      : 'sc-06-offer-shown';
  return (
    <HandshakeLayout
      api={api}
      screen={screen}
      actions={
        swap ? (
          <Button onPress={() => api.swapRoles()}>{m.swap_roles()}</Button>
        ) : explained ? (
          <Button onPress={() => startAgain(api, handshake.side)}>{m.start_again()}</Button>
        ) : answer ? undefined : (
          <Button onPress={() => api.readACode()}>{m.read_their_answer()}</Button>
        )
      }
    >
      <Steps state={state} handshake={handshake} />
      <Intro heading={texts.heading} text={texts.intro} />
      {state.code === undefined ? null : (
        <div className="flex justify-center">
          <QrCode text={state.code} label={texts.alt} />
        </div>
      )}
      <CodeShownStatus screen={state.screen} codeRead={state.scanGuidance === 'codeRead'} />
    </HandshakeLayout>
  );
}

function CodeShownStatus({ screen, codeRead }: { screen: Screen; codeRead: boolean }) {
  switch (screen) {
    case 'answerSwapOffered':
      return <StatusMessage icon="warning">{m.answer_not_linked()}</StatusMessage>;
    case 'answerExplained':
      return <StatusMessage icon="warning">{m.answer_network_failure()}</StatusMessage>;
    case 'answerShown':
      // Reached straight from the camera view, it tells that the code was read (SC-36).
      return (
        <StatusMessage icon="busy">
          {codeRead ? m.answer_waiting_code_read() : m.answer_waiting()}
        </StatusMessage>
      );
    default:
      return <StatusMessage icon="camera">{m.camera_on()}</StatusMessage>;
  }
}

const guidanceTexts: Record<GuidanceMessage, () => string> = {
  noCodeInView: () => m.guidance_no_code(),
  codeInViewHoldStill: () => m.guidance_hold_still(),
  codeInViewMoveCloser: () => m.guidance_move_closer(),
  codeRead: () => m.guidance_code_read(),
};

/** The camera view's guidance in the active language (DR-05, SC-14). */
export const guidanceText = (message: GuidanceMessage) => guidanceTexts[message]();

/** sc-07-scanning: the camera view reads a code, with non-visual guidance (SC-36, DR-05). */
export function ScanningScreen({ api, state, handshake }: HandshakeScreenProps) {
  const offer = readsOffer(handshake);
  const heading = !offer
    ? m.read_their_answer()
    : handshake.rolesSwapped
      ? m.scan_their_code()
      : m.scan_offer_heading();
  usePageTitle(offer ? heading : m.scan_answer_title());
  return (
    <HandshakeLayout
      api={api}
      screen="sc-07-scanning"
      actions={
        // Back to the code, for the device that showed it.
        offer ? undefined : (
          <Button variant="quiet" onPress={() => api.showMyCodeAgain()}>
            {m.show_my_code_again()}
          </Button>
        )
      }
    >
      <Steps state={state} handshake={handshake} />
      <ScreenHeading>{heading}</ScreenHeading>
      <CameraView source={state.cameraPreview?.source} />
      <StatusMessage icon="camera">
        {state.scanGuidance === undefined ? undefined : guidanceText(state.scanGuidance)}
      </StatusMessage>
      <Switch
        label={m.feedback_label()}
        stateText={state.feedback ? m.feedback_on() : m.feedback_off()}
        isSelected={state.feedback}
        onChange={(on) => api.setFeedback(on)}
      />
    </HandshakeLayout>
  );
}

/** sc-07-linking: the answer was read and the devices are linking; the same on both devices. */
export function LinkingScreen({ api }: Pick<HandshakeScreenProps, 'api'>) {
  usePageTitle(m.linking_title());
  return (
    <HandshakeLayout api={api} screen="sc-07-linking">
      <Intro heading={m.linking_heading()} text={m.linking_intro()} />
      <ProgressBar label={m.linking_title()}>{m.linking_progress()}</ProgressBar>
    </HandshakeLayout>
  );
}

/** sc-10-swap-offered-*: the link did not open; each person taps Swap roles on their own device (SC-10, SC-11). */
export function SwapOfferedScreen({ api, handshake }: Omit<HandshakeScreenProps, 'state'>) {
  const newcomer = handshake.side === 'newcomer';
  usePageTitle(m.swap_title());
  return (
    <HandshakeLayout
      api={api}
      screen={newcomer ? 'sc-10-swap-offered-newcomer' : 'sc-10-swap-offered-participant'}
      actions={<Button onPress={() => api.swapRoles()}>{m.swap_roles()}</Button>}
    >
      <ScreenHeading>{m.swap_heading()}</ScreenHeading>
      <StatusMessage icon="warning">{m.swap_status()}</StatusMessage>
      <p className="m-0">{newcomer ? m.swap_newcomer() : m.swap_participant()}</p>
    </HandshakeLayout>
  );
}
