import { clockContract } from './contracts/clock.contract.ts';
import { FakeClock } from './fake-clock.ts';

clockContract('FakeClock', () => {
  const clock = new FakeClock();
  return {
    clock,
    pass: (delay) => {
      clock.advance(delay);
      return Promise.resolve();
    },
  };
});
