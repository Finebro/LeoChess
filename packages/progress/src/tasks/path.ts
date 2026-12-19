import { type PathDefinition, type PathNode, pathNodes, type Reward } from '@sevenchess/core';
import type { ProgressEvent } from '../events';
import type { TaskProgress, TaskRegistry } from './registry';

export type NodeState = 'done' | 'current' | 'locked';

export interface NodeStatus {
  node: PathNode;
  state: NodeState;
  progress: TaskProgress;
  /** When the node opened (the previous node was finished). */
  openedAt?: number;
}

export interface PathStatus {
  nodes: NodeStatus[];
  /** Index of the node to work on now, or −1 when the whole path is done. */
  current: number;
  done: number;
}

/**
 * Walks the path in order. A node opens when the one before it is done, and counts only what the learner did after
 * that — so «solve 10 puzzles» means 10 new puzzles, as the child expects. `events` must be in log order (`byTime`).
 */
export function evaluatePath(
  path: PathDefinition,
  events: readonly ProgressEvent[],
  tasks: TaskRegistry,
): PathStatus {
  const nodes = pathNodes(path);
  const out: NodeStatus[] = [];
  let openedAt = Number.NEGATIVE_INFINITY;
  let from = 0; // index of the first event the open node may count
  let current = -1;
  for (const [i, node] of nodes.entries()) {
    if (current >= 0) {
      out.push({ node, state: 'locked', progress: { done: 0, total: tasks.evaluate(node.task, []).total } });
      continue;
    }
    const since = events.slice(from); // the event that finished the last node does not count twice
    const progress = tasks.evaluate(node.task, since);
    const opened = Number.isFinite(openedAt) ? openedAt : undefined;
    if (progress.completedAt !== undefined) {
      out.push(
        opened === undefined
          ? { node, state: 'done', progress }
          : { node, state: 'done', progress, openedAt: opened },
      );
      openedAt = progress.completedAt;
      from = events.findIndex((e) => e.id === progress.completedBy) + 1;
    } else {
      out.push(
        opened === undefined
          ? { node, state: 'current', progress }
          : { node, state: 'current', progress, openedAt: opened },
      );
      current = i;
    }
  }
  return { nodes: out, current, done: out.filter((n) => n.state === 'done').length };
}

/** Finished nodes whose reward has not been given yet (the app records a `reward.granted` for each). */
export function pendingRewards(
  status: PathStatus,
  granted: Readonly<Record<string, true>>,
): { ref: string; reward: Reward }[] {
  return status.nodes
    .filter((n) => n.state === 'done' && !granted[`node:${n.node.id}`])
    .map((n) => ({ ref: n.node.id, reward: n.node.reward }));
}
