import { clockContract } from '@qrew/core/testing';
import { SystemClock } from './system-clock.ts';

clockContract('SystemClock', () => ({
  clock: new SystemClock(),
  pass: (delay) =>
    new Promise((resolve) => {
      setTimeout(resolve, delay);
    }),
}));
