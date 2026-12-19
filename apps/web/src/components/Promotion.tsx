import { type Square, squareXY } from '@sevenchess/board';
import type { Color } from '@sevenchess/core';
import { useEffect } from 'react';
import { t } from '../i18n';

export type PromoPiece = 'q' | 'n' | 'r' | 'b';
export interface PromotionAsk {
  to: Square;
  color: Color;
  onPick(piece: PromoPiece | null): void;
}

const PIECES: PromoPiece[] = ['q', 'n', 'r', 'b'];

/**
 * Four pieces over the promotion square, stacked towards the middle of the board (as on Lichess).
 * A tap beside them or Escape cancels the move.
 */
export function Promotion({ ask, orientation }: { ask: PromotionAsk; orientation: Color }) {
  const { x, y } = squareXY(ask.to, orientation);
  const dir = y === 0 ? 1 : -1;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        ask.onPick(null);
      }
    };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, [ask]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled on the document
    <div className="promo" role="dialog" aria-label={t('promo.title')} onClick={() => ask.onPick(null)}>
      {PIECES.map((p, k) => (
        <button
          type="button"
          key={p}
          className="promo-pc"
          aria-label={t(`promo.${p}`)}
          title={t(`promo.${p}`)}
          style={{ left: `${x * 12.5}%`, top: `${(y + dir * k) * 12.5}%` }}
          onClick={(e) => {
            e.stopPropagation();
            ask.onPick(p);
          }}
        >
          <i className={`pc ${ask.color}${p}`} />
        </button>
      ))}
    </div>
  );
}
