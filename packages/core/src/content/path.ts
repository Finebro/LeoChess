/**
 * The learning path as data: islands of nodes, each node one task with its parameters and reward.
 * How a task is checked lives in @sevenchess/progress (task registry); what it looks like lives in the app.
 */
export interface TaskSpec {
  /** Registered task type, e.g. 'line', 'puzzles', 'coords', 'game', 'lesson'. */
  type: string;
  /** Parameters of this task type (checked by the type's schema in the registry). */
  params: Record<string, unknown>;
}

export interface Reward {
  crystals: number;
  xp: number;
}

export interface PathNode {
  id: string;
  /** i18n key of the node title (the app translates it). */
  title: string;
  task: TaskSpec;
  reward: Reward;
  /** A chest at the end of an island gives an extra reward. */
  chest?: boolean;
}

export interface PathIsland {
  id: string;
  title: string;
  nodes: PathNode[];
}

export interface PathDefinition {
  id: string;
  version: number;
  islands: PathIsland[];
}

/** All nodes in the order they are walked. */
export const pathNodes = (p: PathDefinition): PathNode[] => p.islands.flatMap((i) => i.nodes);
