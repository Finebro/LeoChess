import { type LineKind, lineTags } from './tags';
import type { Library } from './types';

/**
 * Who the content is shown to. The look of the app follows the profile too, but content rules live here,
 * so the kids version, a school group or a coach's own set is a rule set, not a separate app.
 */
export type Audience = 'kids' | 'full';

export interface AudienceRules {
  /** Allowed first moves of White; undefined — any. Lines from their own position (studies) need `study`. */
  firstMoves?: readonly string[];
  kinds: readonly LineKind[];
}

export const AUDIENCES: Record<Audience, AudienceRules> = {
  // The kids version learns 1.e4 only: one repertoire, fewer choices, and classic e4 games.
  kids: { firstMoves: ['e4'], kinds: ['opening', 'game'] },
  full: { kinds: ['opening', 'game', 'study'] },
};

/** The library as an audience sees it: lines filtered by the rules, empty sections dropped. */
export function forAudience(lib: Library, rules: AudienceRules | Audience): Library {
  const r = typeof rules === 'string' ? AUDIENCES[rules] : rules;
  return lib
    .map((s) => ({
      ...s,
      lines: s.lines.filter((l) => {
        const t = lineTags(s, l);
        if (!r.kinds.includes(t.kind)) return false;
        if (!r.firstMoves || t.kind === 'study') return true;
        return t.firstMove !== null && r.firstMoves.includes(t.firstMove);
      }),
    }))
    .filter((s) => s.lines.length > 0);
}
