import type { AppParticipant, Json } from '@qrew/sdk';
import type { AppView, AppViewProps } from '@qrew/sdk/view';
import { Button } from '@qrew/ui-kit';
import type { TestAppState } from './index.ts';
import { m } from './paraglide/messages.js';
import { overwriteGetLocale } from './paraglide/runtime.js';

/** The participant whose identifier an action of this view carries, as `by`. */
function proposerOf(action: Json, participants: readonly AppParticipant[]): string {
  const by =
    typeof action === 'object' && action !== null
      ? Object.entries(action).find(([key]) => key === 'by')?.[1]
      : undefined;
  return participants.find(({ id }) => id === by)?.displayName ?? JSON.stringify(action);
}

/**
 * "Add an action" proposes an action that names this device's participant,
 * since an app's apply never sees the proposer; the applied actions follow,
 * in the leader's order, each with its proposer (SC-17).
 */
function TestAppView({ state, participants, local, propose }: AppViewProps<TestAppState>) {
  return (
    <div className="flex flex-col gap-3">
      <Button variant="secondary" onPress={() => propose({ by: local.id })}>
        {m.add_action()}
      </Button>
      {state.actions.length === 0 ? (
        <p className="m-0">{m.no_action_yet()}</p>
      ) : (
        <ol className="m-0 flex flex-col gap-1 pl-6">
          {state.actions.map((action, at) => (
            // The list only grows at its end: its position names each action.
            <li key={at}>{m.action_by({ name: proposerOf(action, participants) })}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The test app's view: no mockup of its own (ADR-0029). */
export const testAppView: AppView<TestAppState> = {
  View: TestAppView,
  // The app's own Paraglide runtime reads the shell's language (ADR-0017).
  followLanguage: (language) => overwriteGetLocale(language),
};
