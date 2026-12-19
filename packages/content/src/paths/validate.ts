import { type PathDefinition, pathNodes, type TaskSpec } from '@sevenchess/core';
import type { Library } from '../types';
import { ContentError } from '../validate';

/**
 * Checks a path against the content it refers to: unique node ids, every referenced line present
 * in the library given (pass the audience's library to be sure a kid can open it), and — when
 * `checkTask` is given (TaskRegistry.check from @sevenchess/progress) — task parameters valid.
 */
export function validatePath(path: PathDefinition, lib: Library, checkTask?: (spec: TaskSpec) => void): void {
  const ids = new Set(lib.flatMap((s) => s.lines.map((l) => l.id)));
  const withMg = new Set(lib.flatMap((s) => s.lines.filter((l) => l.mg).map((l) => l.id)));
  const seen = new Set<string>();
  for (const node of pathNodes(path)) {
    const where = `${path.id}.${node.id}`;
    if (seen.has(node.id)) throw new ContentError(where, 'duplicate node id');
    seen.add(node.id);
    try {
      checkTask?.(node.task);
    } catch (e) {
      throw new ContentError(where, (e as Error).message);
    }
    const p = node.task.params;
    const refs = [p.lineId, p.studyId, ...(Array.isArray(p.lineIds) ? p.lineIds : [])].filter(
      (x): x is string => typeof x === 'string',
    );
    for (const id of refs)
      if (!ids.has(id)) throw new ContentError(where, `line «${id}» is not in the library`);
    if (node.task.type === 'middlegame' && !withMg.has(p.lineId as string))
      throw new ContentError(where, `line «${String(p.lineId)}» has no middlegame`);
    if (node.reward.crystals < 0 || node.reward.xp < 0) throw new ContentError(where, 'negative reward');
  }
}
