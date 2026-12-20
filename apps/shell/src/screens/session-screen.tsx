import type { SessionApi, ViewState } from '@qrew/core';
import { Disclosure, ScreenHeading, ScreenLayout, StatusMessage } from '@qrew/ui-kit';
import { useId } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { appMessage, m } from '../i18n/index.ts';
import { LanguageSelect } from './language-select.tsx';
import { usePageTitle } from './use-page-title.ts';

export interface SessionScreenProps {
  readonly api: SessionApi;
  readonly state: ViewState;
  readonly app: RegisteredApp;
}

/**
 * sc-17-session-running: the app fills the screen below the status and the participants.
 * sc-02-waiting: until the app has its minimum, the status says how many more are needed (SC-02).
 */
export function SessionScreen({ api, state, app }: SessionScreenProps) {
  const heading = useId();
  const { View } = app.view;
  const name = appMessage(app.contract.messages, app.contract.name);
  const connected = state.participants.filter((participant) => participant.connected).length;
  const missing = Math.max(app.contract.minParticipants - connected, 0);
  usePageTitle(name);
  return (
    <ScreenLayout
      screen={state.appState === undefined ? 'sc-02-waiting' : 'sc-17-session-running'}
      end={<LanguageSelect api={api} />}
    >
      <ScreenHeading id={heading}>{name}</ScreenHeading>
      <StatusMessage>
        {state.appState === undefined ? m.waiting_needed({ count: missing }) : undefined}
      </StatusMessage>
      <Disclosure
        title={m.participants_summary({ count: state.participants.length })}
        // Alone in the session: "you" (sc-02-waiting); the summary of statuses comes with disconnections (slice 5).
        summary={
          state.participants.length === 1 && state.participants[0]?.isLocal === true
            ? m.participants_only_you()
            : undefined
        }
      >
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {state.participants.map((participant) => (
            <li key={participant.id} className="flex flex-wrap gap-x-2">
              <span>
                {participant.isLocal
                  ? m.participant_you({ name: participant.displayName })
                  : participant.displayName}
              </span>
              <span className="text-muted">{m.participant_connected()}</span>
            </li>
          ))}
        </ul>
      </Disclosure>
      <section aria-labelledby={heading}>
        {state.appState === undefined ? (
          // Where the app will run: it does not run yet (mockup sc-02-waiting).
          <p className="m-0 flex min-h-60 items-center justify-center rounded-md border-2 border-dashed border-line p-4 text-center text-muted">
            {m.waiting_app_starts({ count: missing })}
          </p>
        ) : (
          <View state={state.appState} />
        )}
      </section>
    </ScreenLayout>
  );
}
