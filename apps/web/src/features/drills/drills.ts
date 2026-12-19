import { create } from 'zustand';

export type Drill = 'coords' | 'puzzles';

/** Which drill is open in the «Вправи» tab (shared, so the path can open one directly). */
export const useDrills = create<{ drill: Drill | null; open(d: Drill | null): void }>((set) => ({
  drill: null,
  open: (drill) => set({ drill }),
}));
