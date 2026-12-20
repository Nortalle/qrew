import { type Scene, SCENE_CODE, cameraContract } from './contracts/camera.contract.ts';
import { FakeCamera } from './fake-camera.ts';
import { FakeClock } from './fake-clock.ts';

const FRAMES = {
  sharpCode: [{ kind: 'codeInViewNotRead' }, { kind: 'codeRead', text: SCENE_CODE }],
  blurredCode: [{ kind: 'codeInViewNotRead' }, { kind: 'codeInViewNotRead' }],
  noCode: [{ kind: 'noCode' }, { kind: 'noCode' }],
} as const;

cameraContract('FakeCamera', (scene: Scene) => {
  const clock = new FakeClock();
  const camera = new FakeCamera(clock);
  if (scene === 'denied' || scene === 'missing') camera.fail(scene);
  else camera.script(FRAMES[scene]);
  return {
    camera,
    async settle(until) {
      const progress = { done: false };
      const result = until.finally(() => (progress.done = true));
      for (let turn = 0; turn < 100 && !progress.done; turn += 1) {
        await Promise.resolve();
        clock.advance(0);
      }
      return result;
    },
    pause: () => {
      clock.advance(1000);
      return Promise.resolve();
    },
    dispose: () => undefined,
  };
});
