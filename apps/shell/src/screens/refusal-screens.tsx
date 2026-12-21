import type { HandshakeView, SessionApi, ViewState } from '@qrew/core';
import { Button, QrCode, ScreenHeading, StatusMessage } from '@qrew/ui-kit';
import { m } from '../i18n/index.ts';
import { HandshakeLayout } from './handshake-layout.tsx';
import { usePageTitle } from './use-page-title.ts';

export interface ExplainedScreenProps {
  readonly api: SessionApi;
  readonly state: ViewState;
  readonly handshake: HandshakeView;
}

/**
 * The explained screen, by side and failure: a full session refuses the
 * newcomer (sc-12-refused-newcomer, SC-12); incompatible versions, on the
 * newcomer with its refusal code (sc-13-versions-newcomer) or on the
 * participant (sc-13-versions-participant) (SC-13). Its one action, like
 * "Cancel", ends the QR handshake.
 */
export function ExplainedScreen({ api, state, handshake }: ExplainedScreenProps) {
  usePageTitle(m.refused_title());
  const { side, failure, max } = handshake;
  if (failure === 'sessionFull' && max !== undefined) {
    return (
      <HandshakeLayout
        api={api}
        screen="sc-12-refused-newcomer"
        actions={<Button onPress={() => api.cancelHandshake()}>{m.back_to_home()}</Button>}
      >
        <ScreenHeading>{m.refused_heading()}</ScreenHeading>
        <StatusMessage icon="warning">{m.session_full({ max })}</StatusMessage>
        <p className="m-0">{m.session_full_why()}</p>
      </HandshakeLayout>
    );
  }
  if (failure !== 'ownMustUpdate' && failure !== 'otherMustUpdate') return null;
  const own = failure === 'ownMustUpdate';
  if (side === 'participant') {
    return (
      <HandshakeLayout
        api={api}
        screen="sc-13-versions-participant"
        actions={<Button onPress={() => api.cancelHandshake()}>{m.back_to_session()}</Button>}
      >
        <ScreenHeading>{m.versions_participant_heading()}</ScreenHeading>
        <StatusMessage icon="warning">
          {own ? m.versions_participant_own() : m.versions_participant_other()}
        </StatusMessage>
        <p className="m-0">
          {own ? m.versions_participant_next_own() : m.versions_participant_next_other()}
        </p>
      </HandshakeLayout>
    );
  }
  return (
    <HandshakeLayout
      api={api}
      screen="sc-13-versions-newcomer"
      actions={<Button onPress={() => api.cancelHandshake()}>{m.back_to_home()}</Button>}
    >
      <ScreenHeading>{m.refused_heading()}</ScreenHeading>
      <StatusMessage icon="warning">
        {own ? m.versions_newcomer_own() : m.versions_newcomer_other()}
      </StatusMessage>
      <p className="m-0">
        {own ? m.versions_newcomer_next_own() : m.versions_newcomer_next_other()}
      </p>
      {state.code === undefined ? null : (
        <div className="flex justify-center">
          <QrCode text={state.code} label={m.versions_refusal_alt()} />
        </div>
      )}
    </HandshakeLayout>
  );
}
