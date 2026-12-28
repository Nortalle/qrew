import type { ReactNode } from 'react';
import {
  Button as AriaButton,
  Disclosure as AriaDisclosure,
  DisclosurePanel,
  Heading,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

export interface DisclosureProps {
  readonly title: ReactNode;
  /** Always visible after the title, folded or not ("you", "1 disconnected"; mockups, Session screens). */
  readonly summary?: ReactNode;
  readonly children: ReactNode;
}

/** A folded section with its trigger in a heading (React Aria's Disclosure). */
export function Disclosure({ title, summary, children }: DisclosureProps) {
  return (
    <AriaDisclosure className="group rounded-md border-2 border-line bg-white">
      <Heading level={2} className="m-0 text-base font-normal">
        <AriaButton
          slot="trigger"
          className={`flex min-h-11 w-full cursor-default items-center gap-2 rounded-md px-3 text-start text-ink ${focusRing}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-4 shrink-0 transition-transform group-expanded:rotate-90 motion-reduce:transition-none"
          >
            <path d="M5 3l6 5-6 5z" fill="currentColor" />
          </svg>
          <span className="font-bold">{title}</span>
          {summary === undefined ? null : (
            // The dot is drawn only: its alternative text is empty.
            <span className="text-muted before:me-1 before:content-['·'_/_'']">{summary}</span>
          )}
        </AriaButton>
      </Heading>
      {/* The padding sits inside the panel: a folded panel keeps its own box (hidden="until-found"). */}
      <DisclosurePanel>
        <div className="px-3 pb-3">{children}</div>
      </DisclosurePanel>
    </AriaDisclosure>
  );
}
