import type { AppView, AppViewProps } from '@qrew/sdk/view';
import { Button } from '@qrew/ui-kit';
import { proposerName, type TestAppState } from './index.ts';
import { m } from './paraglide/messages.js';
import { overwriteGetLocale } from './paraglide/runtime.js';

/** An action's text: its proposer's name, or a text that names no one. */
const named = (name: string | undefined) =>
  name === undefined ? m.action_unnamed() : m.action_by({ name });

/**
 * "Add an action" proposes an action that names this device's participant,
 * by its identifier and its display name, since an app's apply never sees
 * the proposer; the applied actions follow, in the leader's order, each with
 * its proposer, a proposer who left included (SC-17, SC-29).
 */
function TestAppView({ state, participants, local, propose }: AppViewProps<TestAppState>) {
  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="secondary"
        onPress={() => propose({ by: local.id, name: local.displayName })}
      >
        {m.add_action()}
      </Button>
      {/* A polite live region, in the page before the first action: each action applied is announced (WCAG 4.1.3); only additions, so that a language change, which rewrites the list, is not read as new actions. */}
      <div role="log" aria-relevant="additions">
        {state.actions.length === 0 ? (
          <p className="m-0">{m.no_action_yet()}</p>
        ) : (
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-6">
            {state.actions.map((action, at) => (
              // The list only grows at its end: its position names each action.
              <li key={at} className="wrap-anywhere">
                {named(proposerName(action, participants))}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/** The test app's view: no mockup of its own (ADR-0029). */
export const testAppView: AppView<TestAppState> = {
  View: TestAppView,
  // The app's own Paraglide runtime reads the shell's language (ADR-0017).
  followLanguage: (language) => overwriteGetLocale(language),
};
