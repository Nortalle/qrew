import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageVisibility } from './page-visibility.ts';

function becomes(state: DocumentVisibilityState): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('PageVisibility', () => {
  afterEach(() => vi.restoreAllMocks());

  it('tells whether the page is hidden, from the Page Visibility API', () => {
    const visibility = new PageVisibility();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(visibility.isHidden()).toBe(true);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    expect(visibility.isHidden()).toBe(false);
  });

  it('tells its listener when the page is hidden and visible again', () => {
    const visibility = new PageVisibility();
    const told: string[] = [];
    visibility.listen({ hidden: () => told.push('hidden'), visible: () => told.push('visible') });
    becomes('hidden');
    becomes('visible');
    expect(told).toEqual(['hidden', 'visible']);
  });
});
