import { create } from 'zustand';

/**
 * What the board on «Граю» holds: a line of an adventure (a section of the library), a game against the computer,
 * puzzles or «Знайди поле». One tap in «Мої пригоди» switches it; there are no menus in between.
 */
export type Activity = 'lines' | 'play' | 'puzzles' | 'coords';
export const ACTIVITIES: readonly Activity[] = ['lines', 'play', 'puzzles', 'coords'];

const KEY = 'sevenchess.home';
function saved(): Activity {
  try {
    const a = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as { activity?: string }).activity;
    return ACTIVITIES.includes(a as Activity) ? (a as Activity) : 'lines';
  } catch {
    return 'lines';
  }
}

/** The activity is remembered: the child comes back to what she did last time. */
export const useHome = create<{ activity: Activity; open(a: Activity): void }>((set) => ({
  activity: saved(),
  open: (activity) => {
    set({ activity });
    try {
      localStorage.setItem(KEY, JSON.stringify({ activity }));
    } catch {
      /* private mode: remembered for this visit */
    }
  },
}));
