import { type BoardEvents, type BoardState, BoardView } from '@sevenchess/board';
import { useEffect, useRef } from 'react';
import '@sevenchess/board/board.css';
import '../generated/pieces.css';
import { sound } from '../app/sound';
import { Promotion, type PromotionAsk } from './Promotion';

type Props = Partial<BoardState> &
  BoardEvents & {
    label?: string;
    /** Choosing the piece for a pawn promotion: four pieces over the square. */
    promotion?: PromotionAsk | null;
  };

/**
 * React wrapper of the framework-free BoardView: the view is created once; every render passes the
 * current props and the view changes only what differs (classes, moved pieces, arrows).
 */
export function Board(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<BoardView | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    if (!host.current) return;
    const v = new BoardView(host.current, {
      onSquare: (sq) => latest.current.onSquare?.(sq),
      onDrop: (from, to) => latest.current.onDrop?.(from, to),
      canDrag: (sq, piece) => latest.current.canDrag?.(sq, piece) ?? true,
      // Every board sounds its moves; a screen may take the sound over with its own handler.
      onMoveSound: (s) => (latest.current.onMoveSound ?? sound.play)(s),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    const { onSquare, onDrop, canDrag, onMoveSound, label, promotion, ...state } = props;
    view.current?.set(state);
    // The view makes the host a grid; its name is set here (a plain div may not carry aria-label).
    host.current?.setAttribute('aria-label', label ?? 'Шахова дошка');
  });

  return (
    <div className="board-box">
      <div ref={host} className="board-host" />
      {props.promotion && <Promotion ask={props.promotion} orientation={props.orientation ?? 'w'} />}
    </div>
  );
}
