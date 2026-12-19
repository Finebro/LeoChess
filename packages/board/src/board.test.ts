import { replayUcis, START_FEN } from '@sevenchess/core';
import { describe, expect, it, vi } from 'vitest';
import { arrowPath } from './arrows';
import { isLight, SQUARES, squareAt, squareXY } from './geometry';
import { diffPlacement, parsePlacement, soundOf } from './placement';
import { BoardView } from './view';

describe('geometry', () => {
  it('maps squares to the screen for both sides', () => {
    expect(squareXY('a1', 'w')).toEqual({ x: 0, y: 7 });
    expect(squareXY('a1', 'b')).toEqual({ x: 7, y: 0 });
    expect(squareXY('e4', 'w')).toEqual({ x: 4, y: 4 });
    for (const sq of SQUARES)
      for (const side of ['w', 'b'] as const) {
        const { x, y } = squareXY(sq, side);
        expect(squareAt(x + 0.5, y + 0.5, side)).toBe(sq);
      }
    expect(squareAt(8.1, 3, 'w')).toBeNull();
    expect(isLight('h1')).toBe(true);
    expect(isLight('a1')).toBe(false);
  });
});

describe('placement', () => {
  it('parses FEN', () => {
    const p = parsePlacement(START_FEN);
    expect(Object.keys(p)).toHaveLength(32);
    expect(p.e1).toBe('wk');
    expect(p.d8).toBe('bq');
    expect(() => parsePlacement('8/8')).toThrow();
  });

  it('pairs moves, captures and castling, and picks the sound', () => {
    const f = replayUcis(START_FEN, ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'g1f3', 'f6d5', 'f1e2', 'b8c6', 'e1g1']);
    const step = (i: number) =>
      diffPlacement(parsePlacement(f[i] as string), parsePlacement(f[i + 1] as string));
    expect(step(0)).toEqual({ moved: [{ from: 'e2', to: 'e4', code: 'wp' }], added: [], removed: [] });
    expect(soundOf(step(0), true)).toBe('move');
    expect(step(2).removed).toEqual([{ sq: 'd5', code: 'bp' }]);
    expect(soundOf(step(2), true)).toBe('capture');
    expect(soundOf(step(8), true)).toBe('castle');
    const jump = diffPlacement(parsePlacement(START_FEN), parsePlacement(f[9] as string));
    expect(soundOf(jump, true)).toBeNull();
    expect(soundOf(step(0), false)).toBeNull();
  });
});

describe('arrows', () => {
  it('draws straight and knight arrows', () => {
    expect(arrowPath({ from: 'e2', to: 'e4' }, 'w')).toBe('M4.5 6.5L4.5 4.82');
    // Knight: long leg up two squares, then one to the right.
    expect(arrowPath({ from: 'g1', to: 'f3' }, 'w')).toBe('M6.5 7.5L6.5 5.5L5.82 5.5');
  });
});

function mount() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  root.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 800, height: 800, right: 800, bottom: 800, x: 0, y: 0 }) as DOMRect;
  return root;
}
const pointer = (type: string, x: number, y: number) =>
  new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', bubbles: true });
const centre = (file: number, rankFromTop: number) => [file * 100 + 50, rankFromTop * 100 + 50] as const;

describe('board view', () => {
  it('builds 64 squares once and draws the position', () => {
    const root = mount();
    const b = new BoardView(root);
    b.set({ fen: START_FEN });
    expect(root.querySelectorAll('.sq')).toHaveLength(64);
    expect(root.querySelectorAll('.pc')).toHaveLength(32);
    const e1 = root.querySelector('.pc[data-sq="e1"]') as HTMLElement;
    expect(e1.classList.contains('wk')).toBe(true);
    expect(e1.style.transform).toBe('translate(400%, 700%)');
    const squares = [...root.querySelectorAll('.sq')];
    b.set({ orientation: 'b' });
    expect([...root.querySelectorAll('.sq')]).toEqual(squares);
    expect(e1.style.transform).toBe('translate(300%, 0%)');
  });

  it('moves the same piece element and reports the sound', () => {
    const root = mount();
    const sounds: string[] = [];
    const b = new BoardView(root, { onMoveSound: (s) => sounds.push(s) });
    b.set({ fen: START_FEN });
    const pawn = root.querySelector('.pc[data-sq="e2"]');
    const [, f1] = replayUcis(START_FEN, ['e2e4']);
    b.set({ fen: f1 as string, lastMove: ['e2', 'e4'] });
    expect(root.querySelector('.pc[data-sq="e4"]')).toBe(pawn);
    expect(root.querySelector('[data-sq="e2"].sq')?.classList.contains('last')).toBe(true);
    expect(sounds).toEqual(['move']);
  });

  it('marks selection, moves, check, badges and arrows', () => {
    const root = mount();
    const b = new BoardView(root);
    b.set({
      fen: START_FEN,
      selected: 'g1',
      dests: ['f3', 'h3'],
      check: 'e1',
      badges: { f3: '??' },
      arrows: [{ from: 'g1', to: 'f3', brush: 'best' }],
    });
    const sq = (s: string) => root.querySelector(`.sq[data-sq="${s}"]`) as HTMLElement;
    expect(sq('g1').classList.contains('selected')).toBe(true);
    expect(sq('f3').classList.contains('dest')).toBe(true);
    expect(sq('e1').classList.contains('check')).toBe(true);
    expect(sq('f3').dataset.badge).toBe('??');
    expect(root.querySelectorAll('.sc-arrows path.arrow')).toHaveLength(1);
    b.set({ badges: {}, arrows: [] });
    expect(sq('f3').dataset.badge).toBeUndefined();
    expect(root.querySelectorAll('.sc-arrows path.arrow')).toHaveLength(0);
  });

  it('a tap is a click, a drag is a drop', () => {
    const root = mount();
    const onSquare = vi.fn();
    const onDrop = vi.fn();
    const b = new BoardView(root, { onSquare, onDrop });
    b.set({ fen: START_FEN, dests: ['e4'] });
    const [ex, ey] = centre(4, 6); // e2
    root.dispatchEvent(pointer('pointerdown', ex, ey));
    root.dispatchEvent(pointer('pointerup', ex + 2, ey + 1));
    expect(onSquare).toHaveBeenCalledWith('e2');
    expect(onDrop).not.toHaveBeenCalled();

    onSquare.mockClear();
    const [tx, ty] = centre(4, 4); // e4
    root.dispatchEvent(pointer('pointerdown', ex, ey));
    root.dispatchEvent(pointer('pointermove', ex, ey - 60));
    const pawn = root.querySelector('.pc[data-sq="e2"]') as HTMLElement;
    expect(pawn.classList.contains('drag')).toBe(true);
    expect(onSquare).toHaveBeenCalledWith('e2'); // lifting selects
    root.dispatchEvent(pointer('pointermove', tx, ty));
    expect(root.querySelector('.sc-ring')?.classList.contains('ok')).toBe(true);
    root.dispatchEvent(pointer('pointerup', tx, ty));
    expect(onDrop).toHaveBeenCalledWith('e2', 'e4');
    // The app did not apply the move: the pawn glides back home.
    expect(pawn.classList.contains('drag')).toBe(false);
    expect(pawn.style.transform).toBe('translate(400%, 600%)');
  });

  it('does not drag when not interactive or not allowed', () => {
    const root = mount();
    const onSquare = vi.fn();
    const b = new BoardView(root, { onSquare, canDrag: (_sq, p) => p[0] === 'b' });
    b.set({ fen: START_FEN });
    const [ex, ey] = centre(4, 6);
    root.dispatchEvent(pointer('pointerdown', ex, ey));
    root.dispatchEvent(pointer('pointermove', ex, ey - 80));
    expect(root.querySelector('.pc.drag')).toBeNull();
    root.dispatchEvent(pointer('pointerup', ex, ey - 80));
    b.set({ interactive: false });
    root.dispatchEvent(pointer('pointerdown', ex, ey));
    root.dispatchEvent(pointer('pointerup', ex, ey));
    expect(onSquare).not.toHaveBeenCalled();
    b.destroy();
    expect(root.children).toHaveLength(0);
  });
});
