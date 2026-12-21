import type { ReactNode } from 'react';
import {
  Button as AriaButton,
  Menu,
  MenuItem,
  type MenuItemProps,
  MenuTrigger,
  Popover,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

export interface HeaderMenuProps {
  readonly label: string;
  readonly children: ReactNode;
}

/** The header's menu at the top left during a session: "Session ▾" (mockups, Header). */
export function HeaderMenu({ label, children }: HeaderMenuProps) {
  return (
    <MenuTrigger>
      <AriaButton
        className={`inline-flex h-11 cursor-default items-center gap-1.5 rounded-md border-2 border-line bg-white px-4 text-[0.9375rem] font-bold text-ink pressed:bg-surface ${focusRing}`}
      >
        {label}
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
          <path d="M3 6l5 5 5-5z" fill="currentColor" />
        </svg>
      </AriaButton>
      <Popover className="min-w-56 rounded-md border-2 border-line bg-white shadow-lg forced-colors:bg-[Canvas]">
        <Menu className="max-h-[inherit] overflow-auto p-1 outline-none">{children}</Menu>
      </Popover>
    </MenuTrigger>
  );
}

/**
 * One item of a header menu, 44 px high. Focused by keyboard, it shows the
 * mockups' indicator inside its edge, since the menu's scrolling box would
 * clip an outline drawn outside it; the grey background stays for the pointer.
 */
export function HeaderMenuItem(props: Omit<MenuItemProps, 'className'>) {
  return (
    <MenuItem
      {...props}
      className="flex min-h-11 cursor-default items-center rounded px-3 text-base text-ink outline-hidden focus:bg-surface focus-visible:outline-solid focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus forced-colors:focus:bg-[Highlight] forced-colors:focus:text-[HighlightText] forced-colors:focus-visible:outline-[HighlightText]"
    />
  );
}
