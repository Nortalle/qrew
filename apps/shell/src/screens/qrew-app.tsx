import type { HandshakeView, SessionApi, ViewState } from '@qrew/core';
import { useEffect, useState } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { browserLanguage, Localization } from '../i18n/index.ts';
import { DisplayNameScreen } from './display-name-screen.tsx';
import {
  CameraStartingScreen,
  CodeShownScreen,
  LinkingScreen,
  ScanningScreen,
  SwapOfferedScreen,
} from './handshake-screens.tsx';
import { HomeScreen } from './home-screen.tsx';
import { ExplainedScreen } from './refusal-screens.tsx';
import { SessionScreen } from './session-screen.tsx';

export interface QrewAppProps {
  readonly api: SessionApi;
  readonly apps: readonly RegisteredApp[];
}

/** The shell: the screen that the Session API's state names, in the chosen language or the browser's (SC-32, SC-33). */
export function QrewApp({ api, apps }: QrewAppProps) {
  const [state, setState] = useState<ViewState>();
  // The newcomer's name, kept for a Try again that comes back to the name step (mockups, Failure texts).
  const [chosenName, setChosenName] = useState('');
  useEffect(() => api.subscribe({ changed: setState }), [api]);
  return (
    <Localization language={state?.language ?? browserLanguage()}>
      {screenOf(state, api, apps, { chosenName, setChosenName })}
    </Localization>
  );
}

interface ChosenName {
  readonly chosenName: string;
  readonly setChosenName: (name: string) => void;
}

function screenOf(
  state: ViewState | undefined,
  api: SessionApi,
  apps: readonly RegisteredApp[],
  { chosenName, setChosenName }: ChosenName,
) {
  switch (state?.screen) {
    case undefined:
      return null;
    case 'shell':
      return <HomeScreen api={api} apps={apps} />;
    case 'displayName':
      return state.handshake?.side === 'newcomer' ? (
        <DisplayNameScreen
          api={api}
          scanGuidance={state.scanGuidance}
          initialName={chosenName}
          onChosen={setChosenName}
        />
      ) : (
        <DisplayNameScreen api={api} scanGuidance={state.scanGuidance} />
      );
    case 'linking':
      return <LinkingScreen api={api} />;
    case 'startingCamera':
    case 'offerShown':
    case 'answerShown':
    case 'answerSwapOffered':
    case 'answerExplained':
    case 'scanning':
    case 'swapOffered':
    case 'explained':
      return state.handshake === undefined ? null : handshakeScreen(api, state, state.handshake);
    case 'session': {
      const app = apps.find(({ contract }) => contract.id === state.appId);
      return app === undefined ? null : <SessionScreen api={api} state={state} app={app} />;
    }
    default:
      return null;
  }
}

function handshakeScreen(api: SessionApi, state: ViewState, handshake: HandshakeView) {
  switch (state.screen) {
    case 'startingCamera':
      return <CameraStartingScreen api={api} state={state} handshake={handshake} />;
    case 'scanning':
      return <ScanningScreen api={api} state={state} handshake={handshake} />;
    case 'swapOffered':
      return <SwapOfferedScreen api={api} handshake={handshake} />;
    case 'explained':
      return <ExplainedScreen api={api} state={state} handshake={handshake} />;
    default:
      return <CodeShownScreen api={api} state={state} handshake={handshake} />;
  }
}
