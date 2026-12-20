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
  /** Shown beside the title, folded or not. */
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
          className={`flex min-h-11 w-full cursor-default items-center gap-2 rounded-md px-3 text-left text-ink ${focusRing}`}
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
            <span className="text-[0.9375rem] text-muted">{summary}</span>
          )}
        </AriaButton>
      </Heading>
      <DisclosurePanel className="px-3 pb-3">{children}</DisclosurePanel>
    </AriaDisclosure>
  );
}
