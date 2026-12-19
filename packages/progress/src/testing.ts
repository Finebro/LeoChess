import type { Clock } from './events';

/** A clock the tests move by hand. */
export class FakeClock implements Clock {
  constructor(public t = Date.UTC(2026, 11, 1, 10)) {}
  now(): number {
    return this.t;
  }
  tick(ms = 1000): number {
    this.t += ms;
    return this.t;
  }
}
