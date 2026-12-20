import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let root: Root | undefined;

/** Runs a render inside act, so that it is done on return; the user events of a test run outside it. */
function inAct(draw: () => void): void {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  act(draw);
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
}

/** Renders one component alone into the page, for the UI kit's adapter tests. */
export function render(node: ReactNode): HTMLElement {
  const into = document.body.appendChild(document.createElement('div'));
  inAct(() => {
    root ??= createRoot(into);
    root.render(node);
  });
  return into;
}

/** Unmounts what render drew and empties the page. */
export function cleanUp(): void {
  inAct(() => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
}
