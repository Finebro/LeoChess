import type { Color } from '@sevenchess/core';
import { type Arrow, arrowPath } from './arrows';
import { isLight, SQUARES, type Square, squareAt, squareXY } from './geometry';
import {
  diffPlacement,
  type MoveSound,
  type PieceCode,
  type Placement,
  parsePlacement,
  soundOf,
} from './placement';

export interface BoardState {
  fen: string;
  /** Side at the bottom of the screen. */
  orientation: Color;
  lastMove: [Square, Square] | null;
  selected: Square | null;
  /** Squares the selected piece can go to. */
  dests: readonly Square[];
  /** King in check. */
  check: Square | null;
  /** Extra highlighted squares (hints, «find the square» answers). */
  hints: readonly Square[];
  arrows: readonly Arrow[];
  /** A small badge in the corner of a square, e.g. the label of the last move ('blunder'). */
  badges: Partial<Record<Square, string>>;
  coordinates: boolean;
  /** Pieces can be tapped and dragged. */
  interactive: boolean;
}

export interface BoardEvents {
  /** A tap on a square (also the start and the end of a two-tap move). */
  onSquare?(sq: Square): void;
  /** A piece dragged from one square and dropped on another. */
  onDrop?(from: Square, to: Square): void;
  /** Whether the piece on this square may be dragged now. */
  canDrag?(sq: Square, piece: PieceCode): boolean;
  /** One move happened on the board (not a jump to another position). */
  onMoveSound?(sound: MoveSound): void;
}

const DEFAULT: BoardState = {
  fen: '8/8/8/8/8/8/8/8',
  orientation: 'w',
  lastMove: null,
  selected: null,
  dests: [],
  check: null,
  hints: [],
  arrows: [],
  badges: {},
  coordinates: true,
  interactive: true,
};

const DRAG_START_PX = 5;
const SVG = 'http://www.w3.org/2000/svg';

interface PieceEl {
  el: HTMLElement;
  code: PieceCode;
}

/**
 * The board as a plain DOM component: 64 squares are created once (re-laid only when the board turns),
 * a render only changes classes; pieces live on their own layer and move with `transform`, so a move is
 * one compositor animation. Frameworks wrap it (see the React wrapper in the app); it knows no chess rules.
 */
export class BoardView {
  readonly root: HTMLElement;
  private state: BoardState = { ...DEFAULT };
  private squares = new Map<Square, HTMLElement>();
  private pieces = new Map<Square, PieceEl>();
  private placement: Placement = {};
  private layer: HTMLElement;
  private arrowsSvg: SVGSVGElement;
  private ring: HTMLElement;
  private drag: {
    from: Square;
    piece: PieceEl;
    x0: number;
    y0: number;
    active: boolean;
    pointer: number;
  } | null = null;
  private snapEl: HTMLElement | null = null;
  private builtFor: Color | null = null;
  private readonly cleanup: (() => void)[] = [];

  constructor(
    root: HTMLElement,
    private readonly events: BoardEvents = {},
  ) {
    this.root = root;
    root.classList.add('sc-board');
    root.setAttribute('role', 'grid');
    const grid = document.createElement('div');
    grid.className = 'sc-squares';
    for (const sq of SQUARES) {
      const el = document.createElement('div');
      el.className = `sq ${isLight(sq) ? 'light' : 'dark'}`;
      el.dataset.sq = sq;
      el.setAttribute('role', 'gridcell');
      el.setAttribute('aria-label', sq);
      this.squares.set(sq, el);
      grid.appendChild(el);
    }
    this.layer = document.createElement('div');
    this.layer.className = 'sc-pieces';
    this.arrowsSvg = document.createElementNS(SVG, 'svg');
    this.arrowsSvg.setAttribute('class', 'sc-arrows');
    this.arrowsSvg.setAttribute('viewBox', '0 0 8 8');
    this.arrowsSvg.setAttribute('aria-hidden', 'true');
    this.arrowsSvg.innerHTML = ['best', 'good', 'bad', 'info']
      .map(
        (b) =>
          `<marker id="sc-head-${b}" class="head ${b}" viewBox="0 0 4 4" refX="1.2" refY="2" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L4 2L0 4z"/></marker>`,
      )
      .join('');
    this.arrowsSvg.innerHTML = `<defs>${this.arrowsSvg.innerHTML}</defs><g class="shafts"></g>`;
    this.ring = document.createElement('div');
    this.ring.className = 'sc-ring';
    this.ring.hidden = true;
    root.append(grid, this.layer, this.arrowsSvg, this.ring);

    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement | Window,
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
    ) => {
      target.addEventListener(type, fn as EventListener);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener));
    };
    on(root, 'pointerdown', (e) => this.pointerDown(e));
    on(root, 'pointermove', (e) => this.pointerMove(e));
    on(root, 'pointerup', (e) => this.pointerUp(e));
    on(root, 'pointercancel', () => this.cancelDrag());
    this.render(true);
  }

  get current(): Readonly<BoardState> {
    return this.state;
  }

  set(patch: Partial<BoardState>): void {
    const prev = this.state;
    this.state = { ...prev, ...patch };
    this.render(prev.fen !== this.state.fen || prev.orientation !== this.state.orientation);
  }

  destroy(): void {
    for (const c of this.cleanup) c();
    this.root.replaceChildren();
    this.root.classList.remove('sc-board');
  }

  private render(positionChanged: boolean): void {
    const s = this.state;
    if (this.builtFor !== s.orientation) this.layoutSquares();
    this.root.classList.toggle('interactive', s.interactive);
    this.root.classList.toggle('flipped', s.orientation === 'b');
    const dests = new Set(s.dests);
    const hints = new Set(s.hints);
    for (const [sq, el] of this.squares) {
      const c = el.classList;
      c.toggle('last', !!s.lastMove && (s.lastMove[0] === sq || s.lastMove[1] === sq));
      c.toggle('selected', s.selected === sq);
      c.toggle('dest', dests.has(sq));
      c.toggle('occupied', dests.has(sq) && !!this.placementOf(s.fen)[sq]);
      c.toggle('check', s.check === sq);
      c.toggle('hint', hints.has(sq));
      const badge = s.badges[sq];
      if ((el.dataset.badge ?? '') !== (badge ?? '')) {
        if (badge) el.dataset.badge = badge;
        else delete el.dataset.badge;
      }
    }
    if (positionChanged) this.renderPieces();
    this.renderArrows();
  }

  private cachedFen = '';
  private cachedPlacement: Placement = {};
  private placementOf(fen: string): Placement {
    if (fen !== this.cachedFen) {
      this.cachedFen = fen;
      this.cachedPlacement = parsePlacement(fen);
    }
    return this.cachedPlacement;
  }

  /** Squares are positioned by order; turning the board re-lays them and the coordinates. */
  private layoutSquares(): void {
    const bottom = this.state.orientation;
    for (const [sq, el] of this.squares) {
      const { x, y } = squareXY(sq, bottom);
      el.style.order = String(y * 8 + x);
      el.replaceChildren();
      if (y === 7) el.append(this.coord('file', sq[0] as string));
      if (x === 0) el.append(this.coord('rank', sq[1] as string));
    }
    this.builtFor = bottom;
    for (const [sq, p] of this.pieces) this.place(p.el, sq);
  }

  private coord(kind: 'file' | 'rank', text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = `coord ${kind}`;
    el.textContent = text;
    return el;
  }

  private place(el: HTMLElement, sq: Square): void {
    if (this.drag?.active && this.drag.piece.el === el) return;
    const { x, y } = squareXY(sq, this.state.orientation);
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }

  private renderPieces(): void {
    const next = this.placementOf(this.state.fen);
    const had = this.pieces.size > 0;
    const d = diffPlacement(this.placement, next);
    const kept = new Map<Square, PieceEl>();
    for (const [sq, p] of this.pieces)
      if (next[sq] === p.code && !d.moved.some((m) => m.from === sq)) kept.set(sq, p);
    for (const m of d.moved) {
      const p = this.pieces.get(m.from);
      if (!p) continue;
      const a = squareXY(m.from, this.state.orientation);
      const b = squareXY(m.to, this.state.orientation);
      const dur =
        p.el === this.snapEl ? 0.14 : Math.min(0.75, 0.38 + 0.07 * Math.hypot(b.x - a.x, b.y - a.y));
      p.el.style.setProperty('--dur', `${dur.toFixed(2)}s`);
      p.el.classList.add('moving');
      setTimeout(() => p.el.classList.remove('moving'), dur * 1000 + 30);
      kept.set(m.to, p);
    }
    this.snapEl = null;
    for (const r of d.removed) {
      const p = this.pieces.get(r.sq);
      if (!p) continue;
      p.el.classList.add('gone');
      setTimeout(() => p.el.remove(), 280);
    }
    for (const a of d.added) {
      const el = document.createElement('div');
      el.className = `pc ${a.code}`;
      el.dataset.piece = a.code;
      this.layer.appendChild(el);
      kept.set(a.sq, { el, code: a.code });
    }
    this.pieces = kept;
    for (const [sq, p] of kept) {
      this.place(p.el, sq);
      p.el.dataset.sq = sq;
    }
    this.placement = { ...next };
    const sound = soundOf(d, had);
    if (sound) this.events.onMoveSound?.(sound);
  }

  private renderArrows(): void {
    const g = this.arrowsSvg.querySelector('.shafts');
    if (!g) return;
    const key = this.state.arrows.map((a) => `${a.from}${a.to}${a.brush}`).join() + this.state.orientation;
    if (g.getAttribute('data-key') === key) return;
    g.setAttribute('data-key', key);
    g.replaceChildren(
      ...this.state.arrows.map((a) => {
        const p = document.createElementNS(SVG, 'path');
        p.setAttribute('class', `arrow ${a.brush}`);
        p.setAttribute('d', arrowPath(a, this.state.orientation));
        p.setAttribute('marker-end', `url(#sc-head-${a.brush})`);
        return p;
      }),
    );
  }

  // ---- pointer: a tap is a click on a square, a drag of more than a few pixels lifts the piece ----

  private squareFromPointer(e: { clientX: number; clientY: number }): Square | null {
    const r = this.root.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return squareAt(
      ((e.clientX - r.left) / r.width) * 8,
      ((e.clientY - r.top) / r.height) * 8,
      this.state.orientation,
    );
  }

  private pointerDown(e: PointerEvent): void {
    if (!this.state.interactive || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const sq = this.squareFromPointer(e);
    if (!sq) return;
    const piece = this.pieces.get(sq);
    if (piece && (this.events.canDrag?.(sq, piece.code) ?? true)) {
      this.drag = { from: sq, piece, x0: e.clientX, y0: e.clientY, active: false, pointer: e.pointerId };
      try {
        this.root.setPointerCapture(e.pointerId);
      } catch {
        /* not supported (tests) */
      }
    } else this.drag = null;
    this.pendingTap = sq;
  }

  private pendingTap: Square | null = null;

  private pointerMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_START_PX) return;
      d.active = true;
      d.piece.el.classList.add('drag');
      this.events.onSquare?.(d.from); // lifting a piece selects it (shows its moves)
    }
    const r = this.root.getBoundingClientRect();
    const size = r.width / 8;
    const x = e.clientX - r.left - size / 2;
    const y = e.clientY - r.top - size / 2;
    d.piece.el.style.transform = `translate(${x}px, ${y}px)`;
    const over = this.squareFromPointer(e);
    if (over) {
      const { x: cx, y: cy } = squareXY(over, this.state.orientation);
      this.ring.hidden = false;
      this.ring.style.transform = `translate(${cx * 100}%, ${cy * 100}%)`;
      this.ring.classList.toggle('ok', this.state.dests.includes(over));
    } else this.ring.hidden = true;
  }

  private pointerUp(e: PointerEvent): void {
    const d = this.drag;
    const sq = this.squareFromPointer(e);
    this.drag = null;
    this.ring.hidden = true;
    if (d?.active) {
      d.piece.el.classList.remove('drag');
      if (sq && sq !== d.from) {
        this.snapEl = d.piece.el;
        this.events.onDrop?.(d.from, sq);
      }
      // Not moved (illegal or same square): glide back.
      if (this.pieces.get(d.from) === d.piece) {
        d.piece.el.style.setProperty('--dur', '0.2s');
        this.place(d.piece.el, d.from);
      }
      this.pendingTap = null;
      return;
    }
    if (sq && sq === this.pendingTap) this.events.onSquare?.(sq);
    this.pendingTap = null;
  }

  private cancelDrag(): void {
    const d = this.drag;
    this.drag = null;
    this.ring.hidden = true;
    this.pendingTap = null;
    if (d?.active) {
      d.piece.el.classList.remove('drag');
      this.place(d.piece.el, d.from);
    }
  }
}
