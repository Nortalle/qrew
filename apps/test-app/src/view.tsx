import type { AppView, AppViewProps } from '@qrew/sdk/view';
import type { TestAppState } from './index.ts';
import { m } from './paraglide/messages.js';
import { overwriteGetLocale } from './paraglide/runtime.js';

function TestAppView({ state }: AppViewProps<TestAppState>) {
  return state.actions.length === 0 ? <p className="m-0">{m.no_action_yet()}</p> : null;
}

/** The test app's view: no mockup of its own (ADR-0029). */
export const testAppView: AppView<TestAppState> = {
  View: TestAppView,
  // The app's own Paraglide runtime reads the shell's language (ADR-0017).
  followLanguage: (language) => overwriteGetLocale(language),
};
