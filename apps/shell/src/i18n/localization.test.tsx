import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProgressBar, useLocale } from 'react-aria-components';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { apps } from '../apps.ts';
import { getLocale } from '../paraglide/runtime.js';
import { type ExplainedFailure, failureTexts } from '../screens/failure-screens.tsx';
import { guidanceText } from '../screens/handshake-screens.tsx';
import { SessionScreen, SessionStatus } from '../screens/session-screen.tsx';
import { m } from './index.ts';
import { Localization } from './localization.tsx';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** What a screen sees: a catalog message, React Aria's locale, and a value React Aria formats. */
function Probe() {
  const { locale } = useLocale();
  return (
    <>
      <p id="message">{m.home_create_session()}</p>
      <p id="locale">{locale}</p>
      <ProgressBar id="progress" value={50} aria-label="progress" />
    </>
  );
}

let root: Root | undefined;
const container = () => document.body.appendChild(document.createElement('div'));
const text = (id: string) => document.getElementById(id)?.textContent;

function show(language: 'en' | 'fr', into: HTMLElement, screen: ReactNode = <Probe />): void {
  act(() => {
    root ??= createRoot(into);
    root.render(<Localization language={language}>{screen}</Localization>);
  });
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

/** A session screen's status line, such as a newcomer who could not join (SC-12). */
const status = (code: Parameters<typeof SessionStatus>[0]['message']['code'], values = {}) => (
  <SessionStatus message={{ id: 1, code, values, dismissible: false }} />
);

/** The camera view's advice, rendered in the language active at render time. */
function Advice() {
  return <p>{guidanceText('codeInViewMoveCloser')}</p>;
}

/** A failure on this side; alone: the session's only participant (SC-16). */
type FailureCase = readonly [ExplainedFailure, 'newcomer' | 'participant', boolean];

const FAILURES: readonly FailureCase[] = [
  ['cameraDenied', 'newcomer', false],
  ['cameraMissing', 'newcomer', false],
  ['inAppBrowser', 'participant', false],
  ['localNetworkDenied', 'newcomer', false],
  ['linkClosedBeforeJoining', 'newcomer', false],
  ['cameraMissing', 'participant', true],
  ['cameraMissing', 'participant', false],
  ['linkFailedAfterSwap', 'newcomer', false],
];

/** Each failure's h1, page title, status, explanation, next action and button, in the active language. */
function FailureTextsProbe() {
  return (
    <>
      {FAILURES.map(([failure, side, alone]) => {
        const texts = failureTexts(failure, side, alone);
        return (
          <p key={`${failure} ${side} ${String(alone)}`}>
            {[texts.heading, texts.title, texts.status, texts.why, texts.next, texts.button].join(
              ' | ',
            )}
          </p>
        );
      })}
    </>
  );
}

const shownLines = (into: HTMLElement) => [...into.querySelectorAll('p')].map((p) => p.textContent);

/** The otherSession failure's texts, in the active language (SC-24). */
const OtherSession = () => {
  const texts = failureTexts('otherSession', 'newcomer', false);
  return (
    <p>
      {[texts.heading, texts.title, texts.status, texts.why, texts.next, texts.button].join(' | ')}
    </p>
  );
};

/** The session screen's props, whose types the screen takes from the session API. */
type ScreenProps = Parameters<typeof SessionScreen>[0];
type SessionApi = ScreenProps['api'];
type ViewState = ScreenProps['state'];
type StatusMessage = ViewState['messages'][number];

const nothing = () => undefined;

/** A session API that does nothing: these tests only render the screen. */
const api: SessionApi = {
  createSession: nothing,
  joinFromOffer: nothing,
  setDisplayName: nothing,
  inviteSomeone: nothing,
  readACode: nothing,
  showMyCodeAgain: nothing,
  swapRoles: nothing,
  cancelHandshake: nothing,
  proposeAction: nothing,
  dismissMessage: nothing,
  setFeedback: nothing,
  setLanguage: nothing,
  leave: nothing,
  resumeAfterReload: () => Promise.resolve(),
  subscribe: () => nothing,
};

const message = (id: number, code: StatusMessage['code']): StatusMessage => ({
  id,
  code,
  values: { name: 'Chloe' },
  dismissible: false,
});

/** Ana's running session of the test app with Chloe, disconnected or not, with these messages. */
const stateOf = (disconnected: boolean, messages: readonly StatusMessage[]): ViewState => ({
  screen: 'session',
  appId: 'test-app',
  appState: { actions: [] },
  participants: [
    { id: 'a', displayName: 'Ana', connected: true, isLocal: true },
    { id: 'c', displayName: 'Chloe', connected: !disconnected, isLocal: false },
  ],
  paused: false,
  disconnected,
  feedback: true,
  messages,
});

const regions = (into: HTMLElement) => [...into.querySelectorAll('main [role="status"]')];
/** The text node of a status region's message. */
const textIn = (region: Element | undefined) => region?.querySelector('span')?.firstChild;

/** The session screen of the registry's first app, in English, with this state. */
function shown(
  state: ViewState,
  into: HTMLElement,
  language: 'en' | 'fr' = 'en',
  with_: SessionApi = api,
): void {
  const [app] = apps;
  if (app === undefined) throw new Error('expected an app');
  show(language, into, <SessionScreen api={with_} state={state} app={app} />);
}

describe('Localization', () => {
  it("DR-14: sets the catalogs, React Aria and the page's lang to one language, without a reload", () => {
    const into = container();
    show('fr', into);
    expect(getLocale()).toBe('fr');
    expect(text('message')).toBe('Créer une session');
    expect(text('locale')).toBe('fr-FR');
    expect(document.getElementById('progress')?.getAttribute('aria-valuetext')).toMatch(/^50\s%$/u);
    expect(document.documentElement.lang).toBe('fr');

    show('en', into);
    expect(getLocale()).toBe('en');
    expect(text('message')).toBe('Create a session');
    expect(text('locale')).toBe('en-US');
    expect(document.getElementById('progress')?.getAttribute('aria-valuetext')).toBe('50%');
    expect(document.documentElement.lang).toBe('en');
  });

  it("SC-33: gives a registered app's view the same language, from the app's own catalogs (ADR-0017)", () => {
    const testApp = apps[0];
    if (testApp === undefined) throw new Error('expected the test app in the registry');
    const { View } = testApp.view;
    const ana = { id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', connected: true };
    // A new element each time, as the shell gives one at each render: React re-renders the view.
    const view = () => (
      <View state={{ actions: [] }} participants={[ana]} local={ana} propose={() => undefined} />
    );
    const into = container();
    show('fr', into, view());
    expect(into.textContent).toBe('Ajouter une actionAucune action pour l’instant.');
    show('en', into, view());
    expect(into.textContent).toBe('Add an actionNo action yet.');
  });

  it.each([
    [
      'en',
      8,
      'The newcomer could not join: the session is full, 8 of 8 participants.',
      'The newcomer could not join: the session is full, 1 of 1 participant.',
      'The newcomer could not join: the link closed.',
    ],
    [
      'fr',
      8,
      'La personne invitée n’a pas pu rejoindre\u202f: la session est complète, 8 participants sur 8.',
      'La personne invitée n’a pas pu rejoindre\u202f: la session est complète, 1 participant sur 1.',
      'La personne invitée n’a pas pu rejoindre\u202f: la liaison s’est fermée.',
    ],
  ] as const)(
    'SC-12: gives the session screen the statuses of a newcomer who could not join, in %s, with plural forms and the warning icon',
    (language, max, full, single, closed) => {
      const into = container();
      show(language, into, status('newcomerRefusedFull', { max: String(max) }));
      expect(into.textContent).toBe(full);
      const icon = into.querySelector('[role="status"] svg path')?.getAttribute('d');
      expect(icon).toMatch(/^M10 2\.5/u);
      show(language, into, status('newcomerRefusedFull', { max: '1' }));
      expect(into.textContent).toBe(single);
      show(language, into, status('newcomerLinkClosed'));
      expect(into.textContent).toBe(closed);
    },
  );

  it.each([
    ['en', 'Your last actions were lost in a connection problem. Do them again if needed.'],
    [
      'fr',
      'Vos dernières actions ont été perdues lors d’un problème de connexion. Refaites-les si besoin.',
    ],
  ] as const)(
    'DR-03: gives the session screen the status of actions lost in a resync, in %s, with the warning icon',
    (language, lost) => {
      const into = container();
      show(language, into, status('actionsLost'));
      expect(into.textContent).toBe(lost);
      expect(into.querySelector('[role="status"] svg path')?.getAttribute('d')).toMatch(
        /^M10 2\.5/u,
      );
    },
  );

  it.each([
    ['en', 'Chloe is back', 'Paused until the connection is back', 'Connected to the others again'],
    [
      'fr',
      'Chloe est de retour',
      'En pause jusqu’au retour de la connexion',
      'Connexion rétablie avec les autres',
    ],
  ] as const)(
    'SC-23, SC-24: gives the session screen the statuses of a disconnection and a return, in %s',
    (language, back, paused, again) => {
      const into = container();
      show(language, into, status('participantBack', { name: 'Chloe' }));
      expect(into.textContent).toBe(back);
      show(language, into, status('pausedUntilConnected'));
      expect(into.textContent).toBe(paused);
      show(language, into, status('connectedAgain'));
      expect(into.textContent).toBe(again);
    },
  );

  it.each([
    ['en', 'Chloe is disconnected'],
    ['fr', 'Chloe est injoignable'],
  ] as const)(
    'SC-22: gives the session screen the status of a disconnected participant, in %s, with the broken-link icon',
    (language, disconnected) => {
      const into = container();
      show(language, into, status('participantDisconnected', { name: 'Chloe' }));
      expect(into.textContent).toBe(disconnected);
      expect(into.querySelector('[role="status"] svg rect')).not.toBeNull();
    },
  );

  it("SC-14: gives the camera view's advice after 6 seconds in English and French", () => {
    const into = container();
    show('en', into, <Advice />);
    expect(into.textContent).toBe(
      'Code in view but not read: move the devices closer and hold still.',
    );
    show('fr', into, <Advice />);
    expect(into.textContent).toBe(
      'Code en vue mais pas lu\u202f: rapprochez les appareils et ne bougez plus.',
    );
  });

  it('SC-14, SC-16, SC-15: gives every failure screen its texts word for word in English and French', () => {
    const into = container();
    show('en', into, <FailureTextsProbe />);
    expect(shownLines(into)).toEqual([
      'The camera is needed | Camera needed | Camera access was refused. | Qrew reads the codes with the camera. | Allow the camera for this site in your browser settings, then try again. | Try again',
      'A camera is needed to join | Camera missing | No usable camera was found on this device. | A device without a usable camera cannot join. | Join from a device with a usable camera. | Back to the home screen',
      'Open Qrew in your browser | Open in your browser | This app’s browser does not let Qrew use the camera. | Qrew needs your device’s own browser to use the camera. | Open Qrew in your device’s browser, for example from this app’s menu. | Back',
      'Local network access is needed | Local network needed | Local network access was refused. | Qrew needs local network access to link devices. | Allow local network access for this site in your browser settings, then try again. | Try again',
      'The link closed | Link closed | The link closed before you joined the session. | The other person may have cancelled or closed Qrew, or the network dropped. | Ask the other person to show the code again, then try again. | Try again',
      'Nobody can join through this device | Cannot invite | This device has no usable camera. | Nobody can join through a device without a usable camera. | Create the session again from a device with a usable camera. | Back to the home screen',
      'Nobody can join through this device | Cannot invite | This device has no usable camera. | Nobody can join through a device without a usable camera. | Let the newcomer join through another participant. | Back to the session',
      'These devices cannot reach each other | Cannot link | The link did not open, even with the roles swapped. | This Wi-Fi network may not let devices reach each other. | Join another Wi-Fi network on both devices, then start again. | Start again',
    ]);
    show('fr', into, <FailureTextsProbe />);
    expect(shownLines(into)).toEqual([
      'La caméra est nécessaire | Caméra nécessaire | L’accès à la caméra a été refusé. | Qrew lit les codes avec la caméra. | Autorisez la caméra pour ce site dans les réglages du navigateur, puis réessayez. | Réessayer',
      'Une caméra est nécessaire pour rejoindre | Caméra absente | Aucune caméra utilisable n’a été trouvée sur cet appareil. | Un appareil sans caméra utilisable ne peut pas rejoindre. | Rejoignez depuis un appareil avec une caméra utilisable. | Retour à l’écran d’accueil',
      'Ouvrez Qrew dans votre navigateur | Ouvrir dans votre navigateur | Le navigateur de cette app ne laisse pas Qrew utiliser la caméra. | Qrew a besoin du navigateur de votre appareil pour utiliser la caméra. | Ouvrez Qrew dans le navigateur de votre appareil, par exemple depuis le menu de cette app. | Retour',
      'L’accès au réseau local est nécessaire | Réseau local nécessaire | L’accès au réseau local a été refusé. | Qrew a besoin d’accéder au réseau local pour relier les appareils. | Autorisez l’accès au réseau local pour ce site dans les réglages du navigateur, puis réessayez. | Réessayer',
      'La liaison s’est fermée | Liaison fermée | La liaison s’est fermée avant que vous ayez rejoint la session. | L’autre personne a peut-être annulé ou fermé Qrew, ou le réseau a été coupé. | Demandez à l’autre personne de montrer à nouveau le code, puis réessayez. | Réessayer',
      'Personne ne peut rejoindre par cet appareil | Invitation impossible | Cet appareil n’a pas de caméra utilisable. | Personne ne peut rejoindre par un appareil sans caméra utilisable. | Recréez la session depuis un appareil avec une caméra utilisable. | Retour à l’écran d’accueil',
      'Personne ne peut rejoindre par cet appareil | Invitation impossible | Cet appareil n’a pas de caméra utilisable. | Personne ne peut rejoindre par un appareil sans caméra utilisable. | Laissez la personne invitée rejoindre par un autre appareil de la session. | Retour à la session',
      'Ces appareils ne peuvent pas se joindre | Liaison impossible | La liaison ne s’est pas ouverte, même en échangeant les rôles. | Ce réseau Wi-Fi ne laisse peut-être pas les appareils se joindre. | Rejoignez un autre réseau Wi-Fi sur les deux appareils, puis recommencez. | Recommencer',
    ]);
  });

  it('SC-24, SC-34: gives the `otherSession` failure its h1, page title, status, explanation, next action and primary action in English and French', () => {
    const into = container();
    show('en', into, <OtherSession />);
    expect(into.textContent).toBe(
      'This code is from another session | Other session | The code you read belongs to another session. | This device still belongs to its own session. | Read a code shown in your own session, or leave your session to join this one. | Back to the session',
    );
    show('fr', into, <OtherSession />);
    expect(into.textContent).toBe(
      'Ce code vient d’une autre session | Autre session | Le code lu appartient à une autre session. | Cet appareil fait toujours partie de sa propre session. | Lisez un code montré dans votre session, ou quittez-la pour rejoindre celle-ci. | Retour à la session',
    );
  });

  it.each([
    [
      'en',
      8,
      'The session became full | Session full | When the groups were linked again, the session was full: 8 of 8 participants. | You were among the last to join during the network split. What you did in the session was discarded. | Create a new session, or join another one. | Back to the home screen',
    ],
    [
      'en',
      1,
      'The session became full | Session full | When the groups were linked again, the session was full: 1 of 1 participant. | You were among the last to join during the network split. What you did in the session was discarded. | Create a new session, or join another one. | Back to the home screen',
    ],
    [
      'fr',
      8,
      'La session est devenue complète | Session complète | Quand les groupes ont été de nouveau reliés, la session était complète\u202f: 8 participants sur 8. | Vous avez rejoint la session parmi les dernières personnes pendant la coupure du réseau. Ce que vous avez fait dans la session a été écarté. | Créez une nouvelle session ou rejoignez-en une autre. | Retour à l’écran d’accueil',
    ],
    [
      'fr',
      1,
      'La session est devenue complète | Session complète | Quand les groupes ont été de nouveau reliés, la session était complète\u202f: 1 participant sur 1. | Vous avez rejoint la session parmi les dernières personnes pendant la coupure du réseau. Ce que vous avez fait dans la session a été écarté. | Créez une nouvelle session ou rejoignez-en une autre. | Retour à l’écran d’accueil',
    ],
  ] as const)(
    "SC-28, SC-34: gives the `fullAfterMerge` failure, in %s, for an app of maximum %s, its h1, page title, status with the plural of the app's maximum, explanation, next action and primary action",
    (language, max, expected) => {
      const into = container();
      const texts = () => failureTexts('fullAfterMerge', 'newcomer', true, max);
      const Texts = () => {
        const full = texts();
        return (
          <p>
            {[full.heading, full.title, full.status, full.why, full.next, full.button].join(' | ')}
          </p>
        );
      };
      show(language, into, <Texts />);
      expect(into.textContent).toBe(expected);
      expect(texts().action).toBe('backHome');
    },
  );

  it.each([
    ['en', 'Could not link again. Read a code to try again.'],
    ['fr', 'Impossible de vous relier de nouveau. Lisez un code pour réessayer.'],
  ] as const)(
    'SC-24, SC-34: gives the status `notLinkedAgain`, after an abandoned merge, in %s, with the warning icon',
    (language, expected) => {
      const into = container();
      show(language, into, status('notLinkedAgain'));
      expect(into.textContent).toBe(expected);
    },
  );
});

describe('SessionScreen, its status regions', () => {
  it('I-14, SC-23: the status region of sc-17-session-running is the same node once sc-23-disconnected shows, and back; the regions for the messages that stay and below exist, empty, before their first message', () => {
    const into = container();
    shown(stateOf(false, [message(1, 'participantJoined')]), into);
    const all = regions(into);
    expect(all).toHaveLength(4);
    const [above, , , below] = all;
    expect(above?.textContent).toBe('Chloe joined');
    expect(below?.textContent).toBe('');
    shown(stateOf(true, []), into);
    expect(regions(into)).toEqual(all);
    expect(above?.textContent).toBe('Disconnected from the others');
    expect(below?.textContent).toBe('');
    shown(stateOf(true, [message(2, 'pausedUntilConnected')]), into);
    expect(regions(into)).toEqual(all);
    expect(below?.textContent).toBe('Paused until the connection is back');
    shown(stateOf(false, [message(3, 'connectedAgain')]), into);
    expect(regions(into)).toEqual(all);
    expect(above?.textContent).toBe('Connected to the others again');
    expect(below?.textContent).toBe('');
  });

  it('I-14, SC-23: a message repeated with a new identifier, "Paused until the connection is back" tried twice, puts a new text in its region, the same node, so that it is announced again', () => {
    const into = container();
    shown(stateOf(true, [message(2, 'pausedUntilConnected')]), into);
    const [, , , below] = regions(into);
    const first = textIn(below);
    expect(first?.textContent).toBe('Paused until the connection is back');
    shown(stateOf(true, [message(3, 'pausedUntilConnected')]), into);
    expect(regions(into)[3]).toBe(below);
    expect(textIn(below)?.textContent).toBe('Paused until the connection is back');
    expect(textIn(below)).not.toBe(first);
    // The same message again, with its identifier, is no new text.
    const second = textIn(below);
    shown(stateOf(true, [message(3, 'pausedUntilConnected')]), into);
    expect(textIn(below)).toBe(second);
    // So in the status region of sc-17-session-running.
    shown(stateOf(false, [message(4, 'participantJoined')]), into);
    const [above] = regions(into);
    const joined = textIn(above);
    shown(stateOf(false, [message(5, 'participantJoined')]), into);
    expect(regions(into)[0]).toBe(above);
    expect(textIn(above)).not.toBe(joined);
  });
});

describe('SessionScreen, a message that stays until dismissed', () => {
  it.each([
    [
      'en',
      'actionsDiscarded',
      'The groups are linked again. Your actions during the network split were discarded.',
      'Dismiss message',
    ],
    [
      'fr',
      'actionsLost',
      'Vos dernières actions ont été perdues lors d’un problème de connexion. Refaites-les si besoin.',
      'Fermer le message',
    ],
  ] as const)(
    'SC-28, DR-03: in %s, `%s` stays above a newer message, with a warning icon and a Dismiss button after it that moves the focus to the h1',
    async (language, code, expected, name) => {
      const into = container();
      const dismissMessage = vi.fn<(id: number) => void>();
      const kept = { ...message(1, code), dismissible: true };
      shown(stateOf(false, [kept, message(2, 'participantJoined')]), into, language, {
        ...api,
        dismissMessage,
      });
      // Its kind's region, after an empty status region: the discarded actions, then the lost ones.
      const [first, discarded, lost, below] = regions(into);
      const region = code === 'actionsLost' ? lost : discarded;
      expect(first?.textContent).toBe('');
      expect(region?.textContent).toBe(expected);
      expect(region?.querySelector('path')?.getAttribute('d')).toMatch(/^M10 2\.5/u);
      expect(below?.textContent).not.toBe('');
      const button = into.querySelector(`main button[aria-label="${name}"]`);
      expect(button).not.toBeNull();
      expect(region?.contains(button)).toBe(false);
      await userEvent.click(button ?? fail('expected a button'));
      expect(dismissMessage).toHaveBeenCalledWith(1);
      expect(document.activeElement?.tagName).toBe('H1');
    },
  );
});

describe('SessionScreen, the regions of the messages that stay', () => {
  it('I-14, SC-28: dismissing a message that stays moves no text into another region: the message below keeps its text node, the status region empties, so nothing is announced again', () => {
    const into = container();
    const kept = { ...message(1, 'actionsDiscarded'), dismissible: true };
    shown(stateOf(false, [kept, message(2, 'participantJoined')]), into);
    const [above, , , below] = regions(into);
    const joined = textIn(below);
    expect(joined?.textContent).toBe('Chloe joined');
    shown(stateOf(false, [message(2, 'participantJoined')]), into);
    expect(regions(into)[3]).toBe(below);
    expect(textIn(below)).toBe(joined);
    expect(above?.textContent).toBe('');
  });

  it('I-14, SC-28, DR-03: a second message that stays is told in a region already in the page, empty until then, and dismissing the first leaves it in that region', () => {
    const into = container();
    const discarded = { ...message(1, 'actionsDiscarded'), dismissible: true };
    const lost = { ...message(2, 'actionsLost'), dismissible: true };
    shown(stateOf(false, [discarded]), into);
    const [above, first, second] = regions(into);
    expect(first?.textContent).toBe(
      'The groups are linked again. Your actions during the network split were discarded.',
    );
    expect(second?.textContent).toBe('');
    shown(stateOf(false, [discarded, lost]), into);
    expect(regions(into)[2]).toBe(second);
    const told = textIn(second);
    expect(told?.textContent).toBe(
      'Your last actions were lost in a connection problem. Do them again if needed.',
    );
    shown(stateOf(false, [lost]), into);
    expect(textIn(second)).toBe(told);
    expect(above?.textContent).toBe('');
    expect(first?.textContent).toBe('');
    expect(into.querySelectorAll('main button[aria-label="Dismiss message"]')).toHaveLength(1);
  });
});

/** Messages that stay until dismissed, of each kind, and the Dismiss buttons shown. */
const keptDiscarded = (id: number) => ({ ...message(id, 'actionsDiscarded'), dismissible: true });
const keptLost = (id: number) => ({ ...message(id, 'actionsLost'), dismissible: true });
const dismissButtons = (into: HTMLElement) =>
  into.querySelectorAll('main button[aria-label="Dismiss message"]');

describe('SessionScreen, each kind of message that stays in its own region', () => {
  it.each([
    ['connected, the discarded actions first', false, false],
    ['disconnected, the discarded actions first', true, false],
    ['disconnected, the lost actions first', true, true],
  ] as const)(
    'SC-28, DR-03: %s, both kinds told in turn, each told again while the other stays, shows both, each with its Dismiss button',
    (_, disconnected, lostFirst) => {
      const into = container();
      const steps = lostFirst
        ? [[keptLost(1)], [keptLost(1), keptDiscarded(2)], [keptDiscarded(2), keptLost(3)]]
        : [
            [keptDiscarded(1)],
            [keptDiscarded(1), keptLost(2)],
            [keptLost(2), keptDiscarded(3)],
            [keptDiscarded(3), keptLost(4)],
          ];
      for (const messages of steps) shown(stateOf(disconnected, messages), into);
      const [, first, second] = regions(into);
      expect(first?.textContent).toBe(
        'The groups are linked again. Your actions during the network split were discarded.',
      );
      expect(second?.textContent).toBe(
        'Your last actions were lost in a connection problem. Do them again if needed.',
      );
      expect(dismissButtons(into)).toHaveLength(2);
    },
  );

  it('WCAG 2.4.3, SC-28: the focus stays on a Dismiss button when the other kind is told again and when the device is disconnected', () => {
    const into = container();
    shown(stateOf(false, [keptDiscarded(1), keptLost(2)]), into);
    const button = regions(into)[2]?.parentElement?.querySelector('button');
    if (!(button instanceof HTMLElement)) throw new Error('expected a Dismiss button');
    button.focus();
    shown(stateOf(false, [keptLost(2), keptDiscarded(3)]), into);
    expect(document.activeElement).toBe(button);
    shown(stateOf(true, [keptLost(2), keptDiscarded(3)]), into);
    expect(document.activeElement).toBe(button);
  });
});

describe('SessionScreen, its Session menu', () => {
  it.each([
    ['no participant disconnected', false, false, ['Invite someone', 'Leave']],
    ['another participant disconnected', true, false, ['Invite someone', 'Read a code', 'Leave']],
    ['this device disconnected', true, true, ['Invite someone', 'Read a code', 'Leave']],
  ] as const)(
    'SC-28: with %s, the menu lists "Read a code" only when a participant is disconnected',
    async (_, chloeAway, cutOff, items) => {
      const into = container();
      const state = { ...stateOf(chloeAway, []), disconnected: cutOff };
      shown(state, into);
      const trigger = [...into.querySelectorAll('header button')].find(
        (button) => button.textContent === 'Session',
      );
      await userEvent.click(trigger ?? fail('expected the Session menu'));
      const listed = [...document.querySelectorAll('[role="menuitem"]')].map(
        (item) => item.textContent,
      );
      expect(listed).toEqual(items);
      await userEvent.keyboard('{Escape}');
    },
  );
});

function fail(why: string): never {
  throw new Error(why);
}
