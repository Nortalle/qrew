import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Frame, type Page } from '@playwright/test';
import { type Harness, test } from './fixtures.ts';

/** K10: exactly these tags, no others (ADR-0028). */
const K10_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface Seen {
  readonly screen: string | null;
  readonly status: string;
  readonly focus: string;
}

const seen = new WeakMap<Page, Map<string, Seen>>();

function look(frame: Frame): Promise<Seen> {
  return frame.evaluate(() => {
    // A frame that lost the focus to another device's frame: the element it last focused, if still there.
    const last = window.qrewLastFocused;
    const active =
      document.hasFocus() || last?.isConnected !== true ? document.activeElement : last;
    return {
      screen: document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? null,
      // Every status of the screen: its message and the language switch's (I-14). Each message's
      // text node has a number, so that a message told again, a new node with the same text, is a
      // change: a live region announces it again.
      status: Array.from(document.querySelectorAll('[role="status"]'), (s) => {
        const nodes = (window.qrewTextNodes ??= { ids: new WeakMap(), next: 1 });
        const texts: Node[] = [];
        const walker = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text !== null; text = walker.nextNode())
          texts.push(text);
        if (texts.length === 0) return s.textContent;
        const ids = texts.map((text) => {
          let id = nodes.ids.get(text);
          if (id === undefined) {
            id = nodes.next++;
            nodes.ids.set(text, id);
          }
          return id;
        });
        return `${s.textContent}#${ids.join(',')}`;
      }).join('\n'),
      focus: active === null ? '' : `${active.tagName}#${active.id}:${active.textContent ?? ''}`,
    };
  });
}

/**
 * The device's frame is a new page, reloaded (K5): its next check is that of a
 * new screen, whatever mockup state it shows.
 */
export function forgetFrame(page: Page, name: string): void {
  seen.get(page)?.delete(name);
}

/** A step moved the device's focus itself: the checks compare later focus with this one. */
export async function focusMovedBy(page: Page, name: string): Promise<string> {
  const frame = page.frame({ name });
  if (frame === null) throw new Error(`${name}'s device is not open`);
  const now = await look(frame);
  seen.get(page)?.set(name, now);
  return now.focus;
}

/** The element that the device's frame focuses, as the checks compare it (I-14). */
export async function focusOf(page: Page, name: string): Promise<string> {
  const frame = page.frame({ name });
  if (frame === null) throw new Error(`${name}'s device is not open`);
  return (await look(frame)).focus;
}

/** The session screen's states: one Screen of the design, sc-23-disconnected's status in place (SC-23). */
const SESSION_STATES = ['sc-17-session-running', 'sc-02-waiting', 'sc-23-disconnected'];

/**
 * Whether two mockup states are one Screen of the design: moving into or out
 * of sc-23-disconnected within the session screen moves no focus (strategy,
 * End-to-end harness).
 */
function sameScreen(last: string | null, now: string | null): boolean {
  return (
    (last === 'sc-23-disconnected' || now === 'sc-23-disconnected') &&
    SESSION_STATES.includes(last ?? '') &&
    SESSION_STATES.includes(now ?? '')
  );
}

/**
 * Checks every frame whose screen or status changed since the last check
 * (strategy, End-to-end harness): the focus, then axe-core with K10's tags.
 * The hook calls it after each step; a step that crosses a screen calls it
 * when it reaches that screen.
 */
export async function checkChangedFrames(
  page: Page,
  harness: Harness,
  /** The device whose step has checked where its own action left the focus, the status changing with it. */
  { focusCheckedOn }: { readonly focusCheckedOn?: string } = {},
): Promise<void> {
  const before = seen.get(page) ?? new Map<string, Seen>();
  seen.set(page, before);
  // A frame that opened anew is a new page, whatever mockup state it shows (ADR-0029, K5).
  for (const name of harness.reopened) before.delete(name);
  harness.reopened.clear();
  for (const name of harness.names) {
    const frame = page.frame({ name });
    if (frame === null) continue;
    let now = await look(frame);
    const last = before.get(name);
    if (last?.screen === now.screen && last.status === now.status) continue;

    if (
      last === undefined ||
      (last.screen !== now.screen && !sameScreen(last.screen, now.screen))
    ) {
      // A new screen puts the focus on its h1 (I-14, the mockups' rules).
      await expect
        .poll(async () => (await look(frame)).focus, {
          message: `${name}: focus on the h1 of ${now.screen}`,
        })
        .toMatch(/^H1#/);
      now = await look(frame);
    } else if (name !== focusCheckedOn) {
      // A new status message, or sc-23-disconnected's status in place, is announced without
      // moving the focus (I-14).
      expect(now.focus, `${name}: focus kept when the status changes`).toBe(last.focus);
    }
    before.set(name, now);

    const results = await new AxeBuilder({ page })
      .include([`iframe[name="${name}"]`, 'html'])
      .withTags(K10_TAGS)
      .analyze();
    if (results.incomplete.length > 0) {
      await test.info().attach(`axe incomplete: ${name} ${now.screen}`, {
        body: JSON.stringify(results.incomplete, null, 2),
        contentType: 'application/json',
      });
    }
    expect(results.violations, `${name}: axe-core on ${now.screen}`).toEqual([]);
  }
}
