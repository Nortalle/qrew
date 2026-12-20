import { afterEach, describe, expect, it } from 'vitest';
import type { Camera, Frame } from '../../ports/camera.ts';

/** What the camera is pointed at, or why it cannot start. */
export type Scene = 'sharpCode' | 'blurredCode' | 'noCode' | 'denied' | 'missing';

/** A camera under test, pointed at a scene, and a way to let its frames come. */
export interface CameraUnderTest {
  readonly camera: Camera;
  /** Resolves once until resolves: the fake moves its clock, the browser waits. */
  readonly settle: <T>(until: Promise<T>) => Promise<T>;
  /** Lets the time of a few frames pass. */
  readonly pause: () => Promise<void>;
  readonly dispose: () => void;
}

/** The text of the sharp code in every scene of the contract. */
export const SCENE_CODE = 'AQECb2ZmZXIx';

/**
 * What every Camera must do, run against the fake and the browser adapter
 * (strategy, contract suites): it reads a sharp code, locates a blurred one
 * without reading it, sees no code in an empty scene, says why it cannot
 * start, and sees nothing once stopped.
 */
export function cameraContract(name: string, make: (scene: Scene) => CameraUnderTest): void {
  describe(`Camera contract: ${name}`, () => {
    let current: CameraUnderTest | undefined;
    afterEach(() => current?.dispose());

    function pointedAt(scene: Scene) {
      current = make(scene);
      const frames: Frame[] = [];
      const waiting: (() => void)[] = [];
      current.camera.listen({
        frame: (frame) => {
          frames.push(frame);
          for (const wake of waiting) wake();
        },
      });
      const until = (seen: (all: readonly Frame[]) => boolean) =>
        new Promise<void>((resolve) => {
          const check = () => {
            if (seen(frames)) resolve();
          };
          waiting.push(check);
          check();
        });
      return { ...current, frames, until };
    }

    it('reads a sharp code and gives its text', async () => {
      const { camera, settle, frames, until } = pointedAt('sharpCode');
      expect(await settle(camera.start())).toHaveProperty('source');
      await settle(until((all) => all.some(({ kind }) => kind === 'codeRead')));
      expect(frames.find(({ kind }) => kind === 'codeRead')).toEqual({
        kind: 'codeRead',
        text: SCENE_CODE,
      });
    });

    it('DR-05: locates a blurred code without reading it', async () => {
      const { camera, settle, frames, until } = pointedAt('blurredCode');
      await settle(camera.start());
      await settle(until((all) => all.some(({ kind }) => kind === 'codeInViewNotRead')));
      expect(frames.some(({ kind }) => kind === 'codeRead')).toBe(false);
    });

    it('sees no code in a scene without one', async () => {
      const { camera, settle, frames, until } = pointedAt('noCode');
      await settle(camera.start());
      await settle(until((all) => all.length >= 2));
      expect(new Set(frames.map(({ kind }) => kind))).toEqual(new Set(['noCode']));
    });

    it.each(['denied', 'missing'] as const)(
      'says that the camera cannot start when it is %s',
      async (scene) => {
        const { camera, settle } = pointedAt(scene);
        expect(await settle(camera.start())).toBe(scene);
      },
    );

    it('sees nothing once stopped', async () => {
      const { camera, settle, pause, frames, until } = pointedAt('noCode');
      await settle(camera.start());
      await settle(until((all) => all.length >= 1));
      camera.stop();
      const seen = frames.length;
      await pause();
      expect(frames.length).toBe(seen);
    });
  });
}
