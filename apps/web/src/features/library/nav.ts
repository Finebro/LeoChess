import { allLines, type Library } from '@sevenchess/content';
import { create } from 'zustand';

export type LineMode = 'view' | 'train' | 'mg' | 'an';

/** Where the library is: shared so the path screen can open a line's training directly. */
export interface LibraryNav {
  sectionId: string | null;
  lineId: string | null;
  mode: LineMode;
  /** Main-line ply the analysis starts from (the viewer's position). */
  anPly: number;
  openSection(id: string | null): void;
  openLine(lineId: string | null, mode?: LineMode): void;
  setMode(mode: LineMode, anPly?: number): void;
  /** Opens a line by id wherever it is (from the path); false if the library has no such line. */
  reveal(lib: Library, lineId: string, mode: LineMode): boolean;
}

export const useLibraryNav = create<LibraryNav>((set) => ({
  sectionId: null,
  lineId: null,
  mode: 'view',
  anPly: 0,
  openSection: (sectionId) => set({ sectionId, lineId: null, mode: 'view' }),
  openLine: (lineId, mode = 'view') => set({ lineId, mode }),
  setMode: (mode, anPly = 0) => set({ mode, anPly }),
  reveal(lib, lineId, mode) {
    const hit = allLines(lib).find((r) => r.line.id === lineId);
    if (!hit) return false;
    set({ sectionId: hit.section.id, lineId, mode });
    return true;
  },
}));
