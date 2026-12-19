import type { ProgressEvent } from '../events';

/**
 * A view of the event log: start from `init()` and fold every event in with `apply`. `apply` may change the state
 * it is given (each run starts from a fresh `init()`), and must ignore event types it does not know.
 */
export interface Projection<S> {
  init(): S;
  apply(state: S, e: ProgressEvent): S;
}

export const project = <S>(p: Projection<S>, events: readonly ProgressEvent[]): S =>
  events.reduce((s, e) => p.apply(s, e), p.init());
