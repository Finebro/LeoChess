import { useEffect } from 'react';
import { create } from 'zustand';

/**
 * What the coach card says about the board right now: a board screen (a line being looked at) hands its comment
 * to the coach instead of printing it under the board. Null — the coach gives the general advice of the activity.
 */
export const useCoachNote = create<{ note: string | null }>(() => ({ note: null }));

/** A board screen tells the coach what to say while it is on screen. */
export function useCoachSays(note: string | null): void {
  useEffect(() => {
    useCoachNote.setState({ note });
  }, [note]);
  useEffect(() => () => useCoachNote.setState({ note: null }), []);
}
