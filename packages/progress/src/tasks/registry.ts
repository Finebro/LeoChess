import type { TaskSpec } from '@sevenchess/core';
import type { ProgressEvent } from '../events';

export interface TaskProgress {
  done: number;
  total: number;
  /** Time of the event that finished the task, if it is finished. */
  completedAt?: number;
  /** Id of that event: the next path node counts only events after it. */
  completedBy?: string;
}

/**
 * One kind of path task. `evaluate` gets only the events since the node became available, oldest first, and says
 * how far the learner is. New kinds of tasks are added by registering a new TaskType — nothing else changes.
 */
export interface TaskType<P = Record<string, unknown>> {
  type: string;
  /** Checks the parameters from content data; throws with a clear message if they are wrong. */
  parse(params: Record<string, unknown>): P;
  evaluate(params: P, events: readonly ProgressEvent[]): TaskProgress;
}

export class TaskRegistry {
  private readonly types = new Map<string, TaskType<never>>();

  register<P>(t: TaskType<P>): this {
    if (this.types.has(t.type)) throw new Error(`Task type «${t.type}» is registered twice`);
    this.types.set(t.type, t as unknown as TaskType<never>);
    return this;
  }

  has(type: string): boolean {
    return this.types.has(type);
  }

  /** Validates a task from content (used by content tests, so a typo in the path data fails the build). */
  check(spec: TaskSpec): void {
    this.get(spec.type).parse(spec.params);
  }

  evaluate(spec: TaskSpec, events: readonly ProgressEvent[]): TaskProgress {
    const t = this.get(spec.type) as unknown as TaskType<unknown>;
    return t.evaluate(t.parse(spec.params), events);
  }

  private get(type: string): TaskType<never> {
    const t = this.types.get(type);
    if (!t) throw new Error(`Unknown task type «${type}»`);
    return t;
  }
}

/** Counts matching events until `total` is reached; the time of the last counted one is the completion time. */
export function countUntil(
  events: readonly ProgressEvent[],
  total: number,
  match: (e: ProgressEvent) => boolean,
): TaskProgress {
  let done = 0;
  for (const e of events) {
    if (!match(e)) continue;
    done++;
    if (done >= total) return { done: total, total, completedAt: e.at, completedBy: e.id };
  }
  return { done, total };
}
