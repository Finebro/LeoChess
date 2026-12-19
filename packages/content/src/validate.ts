import type { Color } from '@sevenchess/core';
import type { Library, Line, Middlegame, Section, Study, StudyTree, StudyVariation } from './types';

/** Content that does not match the expected shape; `path` points at the broken field. */
export class ContentError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(`${path}: ${message}`);
    this.name = 'ContentError';
  }
}

type Obj = Record<string, unknown>;

const obj = (v: unknown, path: string): Obj => {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new ContentError(path, 'expected object');
  return v as Obj;
};
const arr = (v: unknown, path: string): unknown[] => {
  if (!Array.isArray(v)) throw new ContentError(path, 'expected list');
  return v;
};
const str = (v: unknown, path: string, nonEmpty = false): string => {
  if (typeof v !== 'string' || (nonEmpty && !v)) throw new ContentError(path, 'expected text');
  return v;
};
const int = (v: unknown, path: string): number => {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new ContentError(path, 'expected integer');
  return v;
};
const bool = (v: unknown, path: string): boolean => {
  if (typeof v !== 'boolean') throw new ContentError(path, 'expected true/false');
  return v;
};
const color = (v: unknown, path: string): Color => {
  if (v !== 'w' && v !== 'b') throw new ContentError(path, "expected 'w' or 'b'");
  return v;
};
const strs = (v: unknown, path: string): string[] => arr(v, path).map((x, i) => str(x, `${path}[${i}]`));
const textMap = (v: unknown, path: string): Record<string, string> => {
  const o = obj(v, path);
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(o)) out[k] = str(x, `${path}.${k}`);
  return out;
};

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const uciList = (v: unknown, path: string): string[] =>
  strs(v, path).map((u, i) => {
    if (!UCI.test(u)) throw new ContentError(`${path}[${i}]`, `«${u}» is not a UCI move`);
    return u;
  });

const middlegame = (v: unknown, path: string): Middlegame => {
  const o = obj(v, path);
  const uci = uciList(o.uci, `${path}.uci`);
  const n = uci.length;
  const sameLength = <T>(xs: T[], key: string): T[] => {
    if (xs.length !== n) throw new ContentError(`${path}.${key}`, `expected ${n} items, got ${xs.length}`);
    return xs;
  };
  const kind = sameLength(strs(o.kind, `${path}.kind`), 'kind').map((k, i) => {
    if (k !== 't' && k !== 'o' && k !== 'a')
      throw new ContentError(`${path}.kind[${i}]`, 'expected t, o or a');
    return k;
  });
  return {
    side: color(o.side, `${path}.side`),
    goal: str(o.goal, `${path}.goal`),
    t0: color(o.t0, `${path}.t0`),
    n0: int(o.n0, `${path}.n0`),
    custom: bool(o.custom, `${path}.custom`),
    fen: strs(o.fen, `${path}.fen`),
    uci,
    san: sameLength(strs(o.san, `${path}.san`), 'san'),
    kind,
    q: sameLength(strs(o.q, `${path}.q`), 'q'),
    why: sameLength(strs(o.why, `${path}.why`), 'why'),
    alts: sameLength(
      arr(o.alts, `${path}.alts`).map((a, i) => uciList(a, `${path}.alts[${i}]`)),
      'alts',
    ),
  };
};

const tree = (v: unknown, path: string): StudyTree => {
  const a = arr(v, path);
  const [u, c, ...kids] = a;
  if (typeof u !== 'string' || !UCI.test(u)) throw new ContentError(`${path}[0]`, 'expected UCI move');
  return [u, str(c, `${path}[1]`), ...kids.map((k, i) => tree(k, `${path}[${i + 2}]`))];
};

const study = (v: unknown, path: string): Study => {
  const o = obj(v, path);
  const goal = o.goal;
  if (goal !== 'win' && goal !== 'draw') throw new ContentError(`${path}.goal`, 'expected win or draw');
  const vars: Record<string, StudyVariation[]> = {};
  for (const [ply, list] of Object.entries(obj(o.vars, `${path}.vars`))) {
    vars[ply] = arr(list, `${path}.vars.${ply}`).map((x, i) => {
      const p = `${path}.vars.${ply}[${i}]`;
      const e = obj(x, p);
      return { u: uciList([e.u], `${p}.u`)[0] as string, m: str(e.m, `${p}.m`), t: str(e.t, `${p}.t`) };
    });
  }
  return {
    num: int(o.num, `${path}.num`),
    author: str(o.author, `${path}.author`, true),
    year: str(o.year, `${path}.year`),
    goal,
    about: str(o.about, `${path}.about`),
    vars,
    alt: arr(o.alt, `${path}.alt`).map((x, i) => {
      const p = `${path}.alt[${i}]`;
      const [ply, t] = arr(x, p);
      return [int(ply, `${p}[0]`), tree(t, `${p}[1]`)];
    }),
  };
};

const line = (v: unknown, path: string): Line => {
  const o = obj(v, path);
  const san = strs(o.san, `${path}.san`);
  const uci = uciList(o.uci, `${path}.uci`);
  const fen = strs(o.fen, `${path}.fen`);
  if (uci.length !== san.length) throw new ContentError(`${path}.uci`, 'uci and san differ in length');
  if (fen.length !== san.length + 1)
    throw new ContentError(`${path}.fen`, 'expected one position per ply + 1');
  const plan = obj(o.plan, `${path}.plan`);
  const out: Line = {
    id: str(o.id, `${path}.id`, true),
    name: str(o.name, `${path}.name`, true),
    side: color(o.side, `${path}.side`),
    plan: { w: str(plan.w, `${path}.plan.w`), b: str(plan.b, `${path}.plan.b`) },
    san,
    uci,
    fen,
    com: textMap(o.com, `${path}.com`),
  };
  if (o.mg !== undefined) out.mg = middlegame(o.mg, `${path}.mg`);
  if (o.fen0 !== undefined) out.fen0 = str(o.fen0, `${path}.fen0`, true);
  if (o.st !== undefined) out.st = study(o.st, `${path}.st`);
  return out;
};

const section = (v: unknown, path: string): Section => {
  const o = obj(v, path);
  const id = str(o.id, `${path}.id`, true);
  return {
    id,
    name: str(o.name, `${path}.name`, true),
    eco: str(o.eco, `${path}.eco`),
    intro: str(o.intro, `${path}.intro`),
    lines: arr(o.lines, `${path}.lines`).map((l, i) => line(l, `${id}.lines[${i}]`)),
  };
};

/**
 * Checks and types raw content (parsed `build/data.json`).
 * Throws ContentError with the path of the first broken field; ids must be unique across the library.
 */
export function parseLibrary(raw: unknown): Library {
  const lib = arr(raw, 'library').map((s, i) => section(s, `library[${i}]`));
  const seen = new Set<string>();
  for (const s of lib) {
    if (seen.has(s.id)) throw new ContentError(s.id, 'duplicate section id');
    seen.add(s.id);
    for (const l of s.lines) {
      if (seen.has(l.id)) throw new ContentError(`${s.id}.${l.id}`, 'duplicate id');
      seen.add(l.id);
    }
  }
  return lib;
}
