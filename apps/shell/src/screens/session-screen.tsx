import type {
  MessageCode,
  ParticipantView,
  SessionApi,
  StatusMessage as Message,
  ViewState,
} from '@qrew/core';
import type { AppParticipant } from '@qrew/sdk';
import {
  Button,
  Disclosure,
  HeaderMenu,
  HeaderMenuItem,
  ScreenHeading,
  ScreenLayout,
  type StatusIcon,
  StatusMessage,
} from '@qrew/ui-kit';
import { Fragment, useId, useState } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { appMessage, m } from '../i18n/index.ts';
import { LanguageSelect } from './language-select.tsx';
import { NO_SLOTS, placeMessages, sameSlots, type StatusSlot } from './status-slots.ts';
import { usePageTitle } from './use-page-title.ts';

export interface SessionScreenProps {
  readonly api: SessionApi;
  readonly state: ViewState;
  readonly app: RegisteredApp;
}

/** A status message's text in the active language (SC-34). */
const messageTexts: Record<MessageCode, (values: Message['values']) => string> = {
  youJoined: () => m.message_you_joined(),
  participantJoined: ({ name = '' }) => m.message_participant_joined({ name }),
  participantDisconnected: ({ name = '' }) => m.message_participant_disconnected({ name }),
  participantLeft: ({ name = '' }) => m.message_participant_left({ name }),
  // The maximum comes as decimal text; the catalog's plural form takes a number (SC-12).
  newcomerRefusedFull: ({ max = '0' }) => m.message_newcomer_refused_full({ max: Number(max) }),
  newcomerLinkClosed: () => m.message_newcomer_link_closed(),
  actionsDiscarded: () => m.message_actions_discarded(),
  actionsLost: () => m.message_actions_lost(),
  participantBack: ({ name = '' }) => m.message_participant_back({ name }),
  pausedUntilConnected: () => m.message_paused_until_connected(),
  connectedAgain: () => m.message_connected_again(),
  notLinkedAgain: () => m.message_not_linked_again(),
};

const textOf = ({ code, values }: Message) => messageTexts[code](values);

/** The icon beside each status message: a broken link for a participant disconnected or who left (sc-17-session-running). */
const messageIcons: Record<MessageCode, StatusIcon> = {
  youJoined: 'info',
  participantJoined: 'info',
  participantDisconnected: 'brokenLink',
  participantLeft: 'brokenLink',
  newcomerRefusedFull: 'warning',
  newcomerLinkClosed: 'warning',
  actionsDiscarded: 'warning',
  actionsLost: 'warning',
  participantBack: 'info',
  pausedUntilConnected: 'info',
  connectedAgain: 'info',
  notLinkedAgain: 'warning',
};

/**
 * A message's text in a region that stays: keyed by its identifier, so that the
 * same text told again is a new text node, which a live region announces again
 * ("Paused until the connection is back" at each action tried, SC-23, I-14).
 */
const announced = (message: Message) => <Fragment key={message.id}>{textOf(message)}</Fragment>;

/** The session screen's status line for a status message, with its icon (sc-17-session-running). */
export function SessionStatus({ message }: { readonly message: Message }) {
  return <StatusMessage icon={messageIcons[message.code]}>{textOf(message)}</StatusMessage>;
}

/** A participant as the app contract gives it to the app's view: its opaque id, name and status. */
const toAppParticipant = ({ id, displayName, connected }: ParticipantView): AppParticipant => ({
  id,
  displayName,
  connected,
});

/**
 * sc-17-session-running: the app fills the screen below the status and the participants.
 * sc-02-waiting: until the app has its minimum, the status says how many more are needed (SC-02).
 * sc-23-disconnected: this device hears no other member; its status stays while it lasts,
 * other messages below it, and the app's view stays readable (SC-23).
 */
export function SessionScreen({ api, state, app }: SessionScreenProps) {
  const heading = useId();
  const { View } = app.view;
  const name = appMessage(app.contract.messages, app.contract.name);
  const connected = state.participants.filter((participant) => participant.connected).length;
  const missing = Math.max(app.contract.minParticipants - connected, 0);
  const disconnected = state.participants.length - connected;
  const { disconnected: cutOff } = state;
  // Before the app starts, or paused below its minimum, as for a new session (DR-17); not while disconnected (SC-23).
  const waiting = !cutOff && (state.appState === undefined || state.paused);
  const participants = state.participants.map(toAppParticipant);
  const own = state.participants.find(({ isLocal }) => isLocal);
  const local = own === undefined ? undefined : toAppParticipant(own);
  // A message that stays until dismissed shows first, newer messages below it (SC-28, DR-03); none
  // moves to another region at a dismissal, so that a dismissal announces nothing (status-slots.ts).
  const kept = state.messages.filter(({ dismissible }) => dismissible);
  const latest = state.messages.filter(({ dismissible }) => !dismissible).at(-1);
  // The regions of the last render, kept as state; placing again what it placed changes nothing.
  const [placed, setPlaced] = useState(NO_SLOTS);
  const slots = placeMessages(
    placed,
    cutOff,
    // One region per kind that stays: the discarded actions, then the lost ones (SC-28, DR-03).
    kept.map(({ id, code }) => ({ id, slot: code === 'actionsLost' ? 'kept2' : 'kept1' })),
    latest?.id,
  );
  if (!sameSlots(slots, placed)) setPlaced(slots);
  const dismiss = (id: number) => {
    api.dismissMessage(id);
    // Dismissing moves the focus to the h1 (mockups, Status messages).
    document.getElementById(heading)?.focus();
  };
  // A region's props and text: its message, with a Dismiss button if it stays, or nothing.
  const region = (slot: StatusSlot) => {
    const message = state.messages.find(({ id }) => id === slots[slot]);
    if (message === undefined) return { props: {}, text: undefined };
    const icon = messageIcons[message.code];
    const props = message.dismissible
      ? { icon, dismissLabel: m.dismiss_message(), onDismiss: () => dismiss(message.id) }
      : { icon };
    return { props, text: announced(message) };
  };
  const status = region('status');
  const kept1 = region('kept1');
  const kept2 = region('kept2');
  const below = region('below');
  usePageTitle(cutOff ? m.disconnected_title() : name);
  return (
    <ScreenLayout
      screen={cutOff ? 'sc-23-disconnected' : waiting ? 'sc-02-waiting' : 'sc-17-session-running'}
      // The shell's actions during a session; disconnected, "Read a code" is the primary action (SC-24).
      start={
        <HeaderMenu label={m.session_menu()}>
          <HeaderMenuItem onAction={() => api.inviteSomeone()}>{m.invite_someone()}</HeaderMenuItem>
          {/* Whenever a participant is disconnected, this device or another: linking the groups again (SC-28, I-09). */}
          {cutOff || disconnected > 0 ? (
            <HeaderMenuItem onAction={() => api.readACode()}>{m.read_a_code()}</HeaderMenuItem>
          ) : null}
          <HeaderMenuItem onAction={() => api.leave()}>{m.leave()}</HeaderMenuItem>
        </HeaderMenu>
      }
      end={<LanguageSelect api={api} />}
      // While the app waits, inviting is the one primary action (sc-02-waiting, Hick).
      // Disconnected, reading another participant's code links again (sc-23-disconnected).
      actions={
        cutOff ? (
          <Button onPress={() => api.readACode()}>{m.read_a_code()}</Button>
        ) : waiting ? (
          <Button onPress={() => api.inviteSomeone()}>{m.invite_someone()}</Button>
        ) : undefined
      }
    >
      <ScreenHeading id={heading}>{name}</ScreenHeading>
      {/* Four status regions, always in the page and empty when unused, so that each message is
          told by a text change in a region already there (I-14). The first holds sc-23-disconnected's
          status in place, or the first message, or what the app waits for. */}
      {cutOff ? (
        <StatusMessage icon="brokenLink">{m.disconnected_status()}</StatusMessage>
      ) : (
        <StatusMessage {...status.props}>
          {status.text ??
            (waiting && latest === undefined && kept.length === 0
              ? m.waiting_needed({ count: missing })
              : undefined)}
        </StatusMessage>
      )}
      {cutOff ? <p className="m-0">{m.disconnected_explanation()}</p> : null}
      <StatusMessage {...kept1.props}>{kept1.text}</StatusMessage>
      <StatusMessage {...kept2.props}>{kept2.text}</StatusMessage>
      <StatusMessage {...below.props}>{below.text}</StatusMessage>
      <Disclosure
        title={m.participants_summary({ count: state.participants.length })}
        // Alone in the session: "you" (sc-02-waiting); else how many are disconnected, if any (sc-17-session-running).
        summary={
          state.participants.length === 1 && state.participants[0]?.isLocal === true
            ? m.participants_only_you()
            : disconnected > 0
              ? m.participants_disconnected({ count: disconnected })
              : undefined
        }
      >
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {state.participants.map((participant) => (
            <li key={participant.id} className="flex flex-wrap gap-x-2">
              {/* A name without spaces wraps anywhere rather than run past the list (WCAG 1.4.10). */}
              <span className="min-w-0 wrap-anywhere">
                {participant.isLocal
                  ? m.participant_you({ name: participant.displayName })
                  : participant.displayName}
              </span>
              {/* Disconnected, the device cannot tell which side lost the network: its own entry has no status (SC-23). */}
              {cutOff && participant.isLocal ? null : (
                <span className="text-muted">
                  {participant.connected ? m.participant_connected() : m.participant_disconnected()}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Disclosure>
      <section aria-labelledby={heading}>
        {waiting ? (
          // Where the app will run: it does not run yet (mockup sc-02-waiting).
          <p className="m-0 flex min-h-60 items-center justify-center rounded-md border-2 border-dashed border-line p-4 text-center text-muted">
            {m.waiting_app_starts({ count: missing })}
          </p>
        ) : local === undefined || state.appState === undefined ? null : (
          <View
            state={state.appState}
            participants={participants}
            local={local}
            propose={(action) => api.proposeAction(action)}
          />
        )}
      </section>
    </ScreenLayout>
  );
}
