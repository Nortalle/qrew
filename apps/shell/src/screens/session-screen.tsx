import type { ViewState } from '@qrew/core';
import { Disclosure, ScreenHeading, ScreenLayout, StatusMessage } from '@qrew/ui-kit';
import { useId } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { appMessage, m } from '../i18n/index.ts';
import { usePageTitle } from './use-page-title.ts';

export interface SessionScreenProps {
  readonly state: ViewState;
  readonly app: RegisteredApp;
}

/** sc-17-session-running: the app fills the screen below the status and the participants. */
export function SessionScreen({ state, app }: SessionScreenProps) {
  const heading = useId();
  const { View } = app.view;
  const name = appMessage(app.contract.messages, app.contract.name);
  usePageTitle(name);
  return (
    <ScreenLayout screen="sc-17-session-running">
      <ScreenHeading id={heading}>{name}</ScreenHeading>
      <StatusMessage />
      <Disclosure title={m.participants_summary({ count: state.participants.length })}>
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
        {state.appState === undefined ? null : <View state={state.appState} />}
      </section>
    </ScreenLayout>
  );
}
