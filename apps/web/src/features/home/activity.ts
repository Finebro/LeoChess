import { create } from 'zustand';

/** What the board on the «Грати» screen holds. One tap switches it; there are no menus in between. */
export type Activity = 'play' | 'puzzles' | 'coords';
export const ACTIVITIES: readonly Activity[] = ['play', 'puzzles', 'coords'];

const KEY = 'sevenchess.home';
function saved(): Activity {
  try {
    const a = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as { activity?: string }).activity;
    return ACTIVITIES.includes(a as Activity) ? (a as Activity) : 'play';
  } catch {
    return 'play';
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
