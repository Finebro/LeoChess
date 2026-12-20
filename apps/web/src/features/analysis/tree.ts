import type { Line, StudyTree } from '@sevenchess/content';
import { applyUci, START_FEN, sideToMove } from '@sevenchess/core';
import { Chess } from 'chess.js';

/**
 * Free analysis of a line as a variation tree, as pure functions (the screen only draws it).
 * The main line (and the middlegame continuation, if it goes on from the line's end) are `main` nodes; a study's
 * author variations are `book` nodes (kept, never saved or deleted); every move the learner tries becomes a variation.
 * Trees are immutable: every change returns a new tree.
 */
export interface AnNode {
  id: number;
  parent: number | null;
  uci: string;
  san: string;
  /** Position after the move (the start position for the root). */
  fen: string;
  children: number[];
  main: boolean;
  book: boolean;
  comment: string;
}

export interface AnTree {
  /** Deleted nodes become null so ids stay stable. */
  nodes: (AnNode | null)[];
  /** Main-line node ids by ply: mainIds[0] is the root. */
  mainIds: number[];
}

const root = (fen: string): AnNode => ({
  id: 0,
  parent: null,
  uci: '',
  san: '',
  fen,
  children: [],
  main: true,
  book: false,
  comment: '',
});

export const nodeAt = (tree: AnTree, id: number | null | undefined): AnNode | null =>
  id === null || id === undefined ? null : (tree.nodes[id] ?? null);

const childByUci = (tree: AnTree, parent: AnNode, uci: string): AnNode | null => {
  for (const c of parent.children) {
    const n = tree.nodes[c];
    if (n && n.uci === uci) return n;
  }
  return null;
};

/**
 * Plays `uci` after node `parentId`. An existing child with that move is reused (no copy of the tree);
 * an illegal move returns null.
 */
export function play(
  tree: AnTree,
  parentId: number,
  uci: string,
  opts: { main?: boolean; book?: boolean; comment?: string } = {},
): { tree: AnTree; id: number } | null {
  const parent = nodeAt(tree, parentId);
  if (!parent) return null;
  const have = childByUci(tree, parent, uci);
  if (have) return { tree, id: have.id };
  const g = new Chess(parent.fen);
  const m = applyUci(g, uci);
  if (!m) return null;
  const id = tree.nodes.length;
  const node: AnNode = {
    id,
    parent: parentId,
    uci: m.from + m.to + (m.promotion ?? ''),
    san: m.san,
    fen: g.fen(),
    children: [],
    main: opts.main ?? false,
    book: opts.book ?? false,
    comment: opts.comment ?? '',
  };
  const nodes = tree.nodes.slice();
  nodes[parentId] = { ...parent, children: [...parent.children, id] };
  nodes.push(node);
  return { tree: { ...tree, nodes }, id };
}

/** Builds the tree of a line: main line, middlegame continuation, author variations, then saved variations. */
export function buildTree(line: Line, saved: readonly (readonly string[])[] = [], mgLabel = ''): AnTree {
  let tree: AnTree = { nodes: [root(line.fen0 ?? START_FEN)], mainIds: [0] };
  let at = 0;
  const mainMove = (uci: string, comment: string): boolean => {
    const r = play(tree, at, uci, { main: true, comment });
    if (!r) return false;
    tree = { ...r.tree, mainIds: [...r.tree.mainIds, r.id] };
    at = r.id;
    return true;
  };
  for (const [i, u] of line.uci.entries()) if (!mainMove(u, line.com[String(i + 1)] ?? '')) break;
  const mg = line.mg && !line.mg.custom ? line.mg : null;
  if (mg)
    for (const [i, u] of mg.uci.entries()) {
      const why = mg.why[i];
      if (!mainMove(u, [mgLabel, why].filter(Boolean).join(' '))) break;
    }
  if (line.st) {
    const add = (parentId: number, t: StudyTree): void => {
      const [uci, comment, ...kids] = t;
      const r = play(tree, parentId, uci, { book: true, comment });
      if (!r) return;
      tree = r.tree;
      for (const k of kids) add(r.id, k);
    };
    for (const [ply, t] of line.st.alt) {
      const from = tree.mainIds[ply];
      if (from !== undefined) add(from, t);
    }
  }
  for (const path of saved) {
    let x = 0;
    for (const u of path) {
      const r = play(tree, x, u);
      if (!r) break;
      tree = r.tree;
      x = r.id;
    }
  }
  return tree;
}

/** The learner's own variations as move paths from the root (one per leaf), for saving. */
export function userPaths(tree: AnTree): string[][] {
  const out: string[][] = [];
  for (const n of tree.nodes) {
    if (!n || n.main || n.book) continue;
    const ownKids = n.children.some((c) => {
      const k = tree.nodes[c];
      return k && !k.main;
    });
    if (ownKids) continue;
    out.push(pathTo(tree, n.id).map((x) => x.uci));
  }
  return out;
}

/** Nodes from the first move to `id` (the root is not included). */
export function pathTo(tree: AnTree, id: number): AnNode[] {
  const out: AnNode[] = [];
  for (let n = nodeAt(tree, id); n && n.parent !== null; n = nodeAt(tree, n.parent)) out.unshift(n);
  return out;
}

export const liveChildren = (tree: AnTree, n: AnNode): AnNode[] =>
  n.children.map((c) => tree.nodes[c]).filter((c): c is AnNode => !!c);

/** Whether the learner may delete the node (their own variation, not the main line or the author's). */
export const deletable = (n: AnNode | null): boolean => !!n && !n.main && !n.book && n.parent !== null;

/** Deletes a variation with everything after it; returns the new tree and the node to show (its parent). */
export function remove(tree: AnTree, id: number): { tree: AnTree; id: number } | null {
  const n = nodeAt(tree, id);
  if (!n || !deletable(n) || n.parent === null) return null;
  const nodes = tree.nodes.slice();
  const kill = (x: number): void => {
    const k = nodes[x];
    if (!k) return;
    for (const c of k.children) kill(c);
    nodes[x] = null;
  };
  kill(id);
  const p = nodes[n.parent] as AnNode;
  nodes[n.parent] = { ...p, children: p.children.filter((c) => c !== id) };
  return { tree: { ...tree, nodes }, id: n.parent };
}

/** The main-line node where the variation containing `id` branches off (the node itself if it is on the main line). */
export function mainAncestor(tree: AnTree, id: number): AnNode {
  let n = nodeAt(tree, id) as AnNode;
  while (!n.main && n.parent !== null) n = tree.nodes[n.parent] as AnNode;
  return n;
}

/** The first node of the variation containing `id`, i.e. the child of its main-line ancestor. */
function variationStart(tree: AnTree, id: number): AnNode | null {
  let n = nodeAt(tree, id);
  while (n && n.parent !== null) {
    const p = tree.nodes[n.parent] as AnNode;
    if (p.main) return n.main ? null : n;
    n = p;
  }
  return null;
}

/** For a node off the main line: the main-line move that was played instead at the branching point. */
export function mainMoveInstead(tree: AnTree, id: number): AnNode | null {
  const start = variationStart(tree, id);
  if (!start || start.parent === null) return null;
  const p = tree.nodes[start.parent] as AnNode;
  return liveChildren(tree, p).find((c) => c.main) ?? null;
}

/** Follows first children to the end of the current line. */
export function lineEnd(tree: AnTree, id: number): number {
  let n = nodeAt(tree, id) as AnNode;
  for (;;) {
    const c = liveChildren(tree, n)[0];
    if (!c) return n.id;
    n = c;
  }
}

/** Move number label before a node's move: «5.» for White, «5…» for Black (from the position before it). */
export function moveLabel(tree: AnTree, n: AnNode): string {
  const p = nodeAt(tree, n.parent);
  if (!p) return '';
  const full = Number(p.fen.split(' ')[5] ?? 1) || 1;
  return sideToMove(p.fen) === 'w' ? `${full}.` : `${full}…`;
}

/**
 * The move list as rows for drawing: the main line move by move, and after a main move each of its sibling
 * variations as one inline row. Inside a row, nested variations are in parentheses.
 */
export type Token = { kind: 'move'; node: AnNode; label: string } | { kind: 'open' } | { kind: 'close' };

export type Row = { kind: 'main'; node: AnNode; label: string } | { kind: 'var'; tokens: Token[] };

export function rows(tree: AnTree): Row[] {
  const out: Row[] = [];
  const cont = (start: AnNode, tokens: Token[]): void => {
    const emit = (n: AnNode, force: boolean): void => {
      const label = moveLabel(tree, n);
      tokens.push({ kind: 'move', node: n, label: force || label.endsWith('.') ? label : '' });
    };
    emit(start, true);
    let n = start;
    // after a nested variation the next move gets its number again: «2.Nf3 (2.Nc3) 2…Nc6»
    let force = false;
    for (;;) {
      const [next, ...alts] = liveChildren(tree, n);
      if (!next) break;
      emit(next, force);
      for (const a of alts) {
        tokens.push({ kind: 'open' });
        cont(a, tokens);
        tokens.push({ kind: 'close' });
      }
      force = alts.length > 0;
      n = next;
    }
  };
  let n = tree.nodes[0] as AnNode;
  for (;;) {
    const [next, ...alts] = liveChildren(tree, n);
    if (!next) break;
    out.push({ kind: 'main', node: next, label: moveLabel(tree, next) });
    for (const a of alts) {
      const tokens: Token[] = [];
      cont(a, tokens);
      out.push({ kind: 'var', tokens });
    }
    n = next;
  }
  return out;
}
