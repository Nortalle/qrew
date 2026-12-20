import { afterEach, describe, expect, it } from 'vitest';
import type { SavedRecord, Storage } from '../../ports/storage.ts';

const RECORD: SavedRecord = {
  session: '{"self":"AAAAAAAAAAAAAAAAAAAAAA"}',
  language: 'fr',
  feedback: false,
};

/**
 * What every Storage must do, run against the fake and the browser adapter
 * (strategy, contract suites). open gives an empty store; dispose removes it.
 */
export function storageContract(
  name: string,
  open: () => Storage,
  dispose: () => Promise<void> = () => Promise.resolve(),
): void {
  describe(`Storage contract: ${name}`, () => {
    afterEach(dispose);

    it('loads nothing before the first save', async () => {
      expect(await open().load()).toBeUndefined();
    });

    it('gives back the record saved', async () => {
      const storage = open();
      await storage.save(RECORD);
      expect(await storage.load()).toEqual(RECORD);
    });

    it('keeps only the last record saved, without what it leaves out', async () => {
      const storage = open();
      await storage.save(RECORD);
      await storage.save({ language: 'en', feedback: true });
      expect(await storage.load()).toEqual({ language: 'en', feedback: true });
    });

    it('answers whether persistence is granted', async () => {
      expect(typeof (await open().requestPersistence())).toBe('boolean');
    });
  });
}
